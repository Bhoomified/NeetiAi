"""Bounded CSV imports. Only normalized expense columns are accepted."""
import csv
from datetime import datetime, timezone
from io import StringIO

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field
from sqlmodel import Session, select

from app.auth import current_user
from app.database import get_session
from app.ml_categorizer import categorize_transaction
from app.models import Transaction, User
from app.periods import IST
from app.schemas import TransactionCreate

router = APIRouter()


class Expenses(BaseModel):
    csv_text: str = Field(max_length=50000)


@router.post("/import/expenses")
def import_expenses(payload: Expenses, owner: User = Depends(current_user), session: Session = Depends(get_session)):
    reader = csv.reader(StringIO(payload.csv_text.lstrip("\ufeff")), strict=True)
    rows = []
    try:
        if next(reader, []) != ["date", "merchant_raw", "amount"]:
            raise HTTPException(422, "Use the header date,merchant_raw,amount")
        today = datetime.now(IST).date()
        for row in reader:
            if not row:
                continue
            date, merchant, amount = row
            local = datetime.strptime(date, "%Y-%m-%d").replace(tzinfo=IST)
            if local.year < 2000 or local.date() > today or len(rows) >= 100:
                raise ValueError
            item = TransactionCreate(user_id=owner.id, merchant_raw=merchant.strip(), amount=amount)
            rows.append((local.astimezone(timezone.utc).replace(tzinfo=None), item))
    except (csv.Error, ValueError):
        raise HTTPException(422, f"Check line {reader.line_num}. Use up to 100 dated expenses with positive INR amounts.") from None
    if not rows:
        raise HTTPException(422, "No expenses found.")

    existing = session.exec(select(Transaction).where(
        Transaction.user_id == owner.id, Transaction.date >= min(date for date, _ in rows)
    )).all()
    seen = {(t.date, t.merchant_raw, t.amount) for t in existing}
    count = 0
    for stamp, item in rows:
        key = (stamp, item.merchant_raw, item.amount)
        if key in seen:
            continue
        seen.add(key)
        category, score = categorize_transaction(item.merchant_raw, item.amount)
        session.add(Transaction(**item.model_dump(), date=stamp, category=category, confidence_score=score))
        count += 1
    session.commit()
    return {"added": count, "skipped": len(rows) - count}
