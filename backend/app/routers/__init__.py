from pydantic import BaseModel

from fastapi import APIRouter, Depends, HTTPException # type: ignore
from sqlmodel import Session, select # type: ignore
from app.database import get_session
from app.models import User, Transaction
from app.schemas import UserRead, TransactionCreate, TransactionRead
from app.ml_categorizer import categorize_transaction
from app.ml_forecast import forecast_user
from app.ml_optimizer import optimize_budget
from app.schemas import ForecastRead, BudgetOptimizeRequest, BudgetOptimizeResponse
import os
import re
import httpx
from typing import Literal
from pydantic import Field
from sqlalchemy.exc import IntegrityError
from app.auth import identity, current_user, check_owner
from app.periods import start_utc
from app.ml_investments import classify_risk_profile, fetch_fund_nav_history, detect_opportunity, search_funds
from app.models import InvestmentWatchlist
from app.schemas import RiskQuizRequest, WatchlistCreate, WatchlistRead
from app.models import IncomeSource
from app.schemas import IncomeSourceCreate, IncomeSourceRead, TotalIncomeRead

from app.schemas import ExplainResponse


router = APIRouter(dependencies=[Depends(identity)])


def compute_income_breakdown(user_id: int, session: Session) -> dict:
    """Returns recurring weekly income and one-time income separately."""
    sources = session.exec(select(IncomeSource).where(IncomeSource.user_id == user_id)).all()
    recurring_weekly = 0.0
    one_time_total = 0.0
    for s in sources:
        if s.frequency == "weekly":
            recurring_weekly += s.amount
        elif s.frequency == "monthly":
            recurring_weekly += s.amount / 4.33
        elif s.frequency == "one_time" and s.created_at >= start_utc("week"):
            one_time_total += s.amount
    return {
        "recurring_weekly_income": recurring_weekly,
        "one_time_total": one_time_total,
        "weekly_income": recurring_weekly + one_time_total,
    }


def compute_weekly_income(user_id: int, session: Session) -> float:
    """Kept for backward compatibility — used by /budget/optimize and /chat."""
    return compute_income_breakdown(user_id, session)["weekly_income"]

@router.get("/users/{user_id}", response_model=UserRead)
def get_user(user_id: int, session: Session = Depends(get_session), owner: User = Depends(current_user)):
    check_owner(user_id, owner)
    user = session.get(User, user_id)
    if not user:
        raise HTTPException(status_code=404, detail="User not found")
    return user


@router.post("/transactions", response_model=TransactionRead)
def create_transaction(tx: TransactionCreate, session: Session = Depends(get_session), owner: User = Depends(current_user)):
    check_owner(tx.user_id, owner)
    category, confidence = categorize_transaction(tx.merchant_raw, tx.amount)
    db_tx = Transaction(
        user_id=tx.user_id,
        merchant_raw=tx.merchant_raw,
        amount=tx.amount,
        category=category,
        confidence_score=confidence,
    )
    session.add(db_tx)
    session.commit()
    session.refresh(db_tx)
    return db_tx


@router.get("/transactions/{user_id}", response_model=list[TransactionRead])
def get_transactions(user_id: int, session: Session = Depends(get_session), owner: User = Depends(current_user)):
    check_owner(user_id, owner)
    statement = select(Transaction).where(Transaction.user_id == user_id).order_by(Transaction.date.desc(), Transaction.id.desc())
    results = session.exec(statement).all()
    return results

@router.get("/transactions/{transaction_id}/explain", response_model=ExplainResponse)
def explain_transaction(transaction_id: int, session: Session = Depends(get_session), owner: User = Depends(current_user)):
    tx = session.get(Transaction, transaction_id)
    if not tx or tx.user_id != owner.id:
        raise HTTPException(status_code=404, detail="Transaction not found")
    if tx.confidence_score is None:
        return dict(category=tx.category, confidence=None, method="manual", contributors=[], note="You chose this category.")
    from app.ml_explain import explain_categorization
    return explain_categorization(tx.merchant_raw, tx.amount)

@router.get("/forecast/{user_id}", response_model=ForecastRead)
def get_forecast(user_id: int, session: Session = Depends(get_session), owner: User = Depends(current_user)):
    check_owner(user_id, owner)
    user = session.get(User, user_id)
    if not user:
        raise HTTPException(status_code=404, detail="User not found")

    transactions = session.exec(select(Transaction).where(Transaction.user_id == user_id)).all()
    result = forecast_user(transactions)
    return {"user_id": user_id, **result}


@router.post("/budget/optimize", response_model=BudgetOptimizeResponse)
def budget_optimize(payload: BudgetOptimizeRequest, session: Session = Depends(get_session), owner: User = Depends(current_user)):
    check_owner(payload.user_id, owner)
    user = session.get(User, payload.user_id)
    if not user:
        raise HTTPException(status_code=404, detail="User not found")

    transactions = session.exec(select(Transaction).where(Transaction.user_id == payload.user_id)).all()
    forecast = forecast_user(transactions)

    predicted_spend = {c["category"]: c["predicted_amount"] for c in forecast["categories"]}
    if not predicted_spend or not sum(predicted_spend.values()):
        raise HTTPException(status_code=400, detail="Import past expenses or finish a week of spending before building a plan.")

    weekly_income = payload.weekly_income or compute_weekly_income(payload.user_id, session)

    if weekly_income <= 0:
        raise HTTPException(400, "Add income for this week on your dashboard first.")
    result, error = optimize_budget(
        predicted_category_spend=predicted_spend,
        weekly_income=weekly_income,
        savings_target_pct=payload.savings_target_pct,
        category_weights=payload.category_weights,
    )
    if error:
        raise HTTPException(status_code=400, detail=error)
    return result


class ChatRequest(BaseModel):
    user_id: int
    message: str = Field(max_length=500, pattern=r"\S")


@router.post("/chat")
def chat_endpoint(payload: ChatRequest, session: Session = Depends(get_session), owner: User = Depends(current_user)):
    check_owner(payload.user_id, owner)
    user = session.get(User, payload.user_id)
    if not user:
        raise HTTPException(status_code=404, detail="User not found")

    try:
        url = os.getenv("INTENT_URL", "http://127.0.0.1:8010")
        res = httpx.post(url + "/predict", json={"message": payload.message}, timeout=4, trust_env=False)
        res.raise_for_status()
        result = res.json()
        intent = result["intent"]
        period = result["entities"]["timeframe"]
        category = result["entities"]["category"]
    except (httpx.HTTPError, ValueError, KeyError, TypeError):
        raise HTTPException(503, "Chat is temporarily unavailable. Your dashboard still works.") from None

    text = payload.message.lower()
    if not category and not re.search(r"\b(money|spent|spend|spending|budget|expenses?|save|saved|savings|income|kharcha)\b", text):
        return {**result, "intent": "unclear", "response": "Try asking ‘How much did I spend this week?’"}
    if re.search(r"\b(last|past|previous|yesterday|year|weeks|months|days)\b", text):
        reply = "I can show today, this week or this month. Which would you like?"
    elif intent == "savings_flex" or re.search(r"\bsav(?:e|ed|ings)\b", text):
        reply = "I can’t verify actual savings from planned income. Open Budget to model a savings target."
    elif intent == "budget_help" or "budget" in text:
        reply = "Open Budget to choose a savings target and review your weekly plan."
    elif intent in ("category_query", "spending_complaint") or re.search(r"\b(spent|spend|spending)\b", text):
        period = period or "week"
        query = select(Transaction).where(Transaction.user_id == user.id, Transaction.date >= start_utc(period))
        if category:
            query = query.where(Transaction.category == category)
        rows = session.exec(query).all()
        total = sum(t.amount for t in rows)
        label = {"today": "today", "week": "this week", "month": "this month"}[period]
        subject = f"on {category}" if category else "across all categories"
        unit = "entry" if len(rows) == 1 else "entries"
        reply = f"You logged ₹{total:,.2f} {subject} {label} ({len(rows)} {unit})."
    else:
        reply = "Try asking ‘How much did I spend on food this week?’"
    return {**result, "response": reply}


@router.post("/investments/risk-profile")
def risk_profile(payload: RiskQuizRequest):
    profile = classify_risk_profile(
        payload.age_score, payload.income_stability, payload.investment_horizon,
        payload.loss_reaction, payload.existing_savings_months,
    )
    return {"risk_profile": profile}


@router.post("/investments/watchlist", response_model=WatchlistRead)
def add_to_watchlist(payload: WatchlistCreate, session: Session = Depends(get_session), owner: User = Depends(current_user)):
    check_owner(payload.user_id, owner)
    existing = session.exec(
        select(InvestmentWatchlist).where(
            InvestmentWatchlist.user_id == payload.user_id,
            InvestmentWatchlist.symbol == payload.symbol,
        )
    ).first()
    if existing:
        raise HTTPException(status_code=400, detail="This fund is already on your watchlist.")

    entry = InvestmentWatchlist(user_id=payload.user_id, symbol=payload.symbol, note=payload.note)
    session.add(entry)
    session.commit()
    session.refresh(entry)
    return entry


@router.get("/investments/opportunities/{user_id}")
async def check_opportunities(user_id: int, session: Session = Depends(get_session), owner: User = Depends(current_user)):
    check_owner(user_id, owner)
    watchlist = session.exec(select(InvestmentWatchlist).where(InvestmentWatchlist.user_id == user_id)).all()
    if not watchlist:
        return {"opportunities": [], "note": "No funds on your watchlist yet."}

    results = []
    for entry in watchlist:
        try:
            nav_history, meta = await fetch_fund_nav_history(entry.symbol)
            signal = detect_opportunity(nav_history)
            results.append({
                "symbol": entry.symbol,
                "fund_name": meta.get("scheme_name", "Unknown"),
                "signal": signal,
            })
        except (ValueError, KeyError, httpx.HTTPError):
            results.append({"symbol": entry.symbol, "error": "Fund prices unavailable. Try later."})

    return {"opportunities": results}


@router.get("/investments/search")
async def search_investments(q: str):
    if len(q) < 2:
        return []
    results = await search_funds(q)
    return results[:10]


@router.post("/income-sources", response_model=IncomeSourceRead)
def add_income_source(payload: IncomeSourceCreate, session: Session = Depends(get_session), owner: User = Depends(current_user)):
    check_owner(payload.user_id, owner)
    if payload.frequency not in ("monthly", "weekly", "one_time"):
        raise HTTPException(400, "frequency must be 'monthly', 'weekly', or 'one_time'")
    source = IncomeSource(**payload.model_dump())
    session.add(source)
    session.commit()
    session.refresh(source)
    return source


@router.get("/income-sources/{user_id}", response_model=TotalIncomeRead)
def get_income_sources(user_id: int, session: Session = Depends(get_session), owner: User = Depends(current_user)):
    check_owner(user_id, owner)
    user = session.get(User, user_id)
    if not user:
        raise HTTPException(404, "User not found")
    sources = session.exec(select(IncomeSource).where(IncomeSource.user_id == user_id)).all()
    breakdown = compute_income_breakdown(user_id, session)
    return {
        "recurring_weekly_income": round(breakdown["recurring_weekly_income"], 2),
        "one_time_total": round(breakdown["one_time_total"], 2),
        "weekly_income": round(breakdown["weekly_income"], 2),
        "sources": sources,
    }


@router.delete("/income-sources/{source_id}")
def delete_income_source(source_id: int, session: Session = Depends(get_session), owner: User = Depends(current_user)):
    source = session.get(IncomeSource, source_id)
    if not source or source.user_id != owner.id:
        raise HTTPException(404, "Income source not found")
    session.delete(source)
    session.commit()
    return {"deleted": True}


class Correction(BaseModel):
    category: Literal["food", "transport", "shopping", "entertainment", "rent", "recharge", "education", "misc", "uncategorized"]


@router.patch("/transactions/{transaction_id}", response_model=TransactionRead)
def correct(transaction_id: int, payload: Correction, owner: User = Depends(current_user),
            session: Session = Depends(get_session)):
    tx = session.get(Transaction, transaction_id)
    if not tx or tx.user_id != owner.id:
        raise HTTPException(404, "Transaction not found")
    tx.category = payload.category
    tx.confidence_score = None
    session.commit()
    session.refresh(tx)
    return tx


@router.post("/users/sync", response_model=UserRead)
def sync_user(account=Depends(identity), session: Session = Depends(get_session)):
    query = select(User).where(User.supabase_uid == account["id"])
    existing = session.exec(query).first()
    if existing:
        return existing
    meta = account.get("user_metadata") or {}
    name = meta.get("first_name") or meta.get("full_name") or "there"
    user = User(supabase_uid=account["id"], email=account["email"], name=str(name)[:100])
    session.add(user)
    try:
        session.commit()
    except IntegrityError:
        session.rollback()
        existing = session.exec(query).first()
        if existing:
            return existing
        raise HTTPException(409, "Account conflict. Use your original sign-in method.") from None
    session.refresh(user)
    return user
