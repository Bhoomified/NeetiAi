"""Cash already available, less each unpaid obligation and a user-defined buffer."""
from calendar import monthrange
from datetime import date, datetime, timedelta
from typing import Literal

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field
from sqlalchemy import update
from sqlmodel import Session, select

from app.auth import current_user
from app.database import get_session
from app.models import RecurringExpense, Transaction, User
from app.periods import IST

router = APIRouter(prefix="/planning")


class Bill(BaseModel):
    label: str = Field(max_length=80, pattern=r"\S")
    amount_paise: int = Field(gt=0, le=1_000_000_000, strict=True)
    frequency: Literal["weekly", "monthly"]
    next_due: date


class Payment(BaseModel):
    due: date
    record: bool


class Plan(BaseModel):
    balance_paise: int = Field(ge=0, le=10_000_000_000, strict=True)
    buffer_paise: int = Field(ge=0, le=10_000_000_000, strict=True)
    payday: date


def advance(bill, due):
    if bill.frequency == "weekly":
        return due + timedelta(days=7)
    year = due.year + (due.month == 12)
    month = due.month % 12 + 1
    return date(year, month, min(bill.anchor_day, monthrange(year, month)[1]))


def calculate(plan, bills, today):
    days = (plan.payday - today).days
    if not 1 <= days <= 366:
        raise HTTPException(422, "Choose a future income date within 366 days.")
    breakdown = []
    for bill in bills:
        due = bill.next_due
        count = 0
        # Reserve overdue charges and payday debits that might clear before income.
        while due <= plan.payday:
            count += 1
            due = advance(bill, due)
        if count:
            breakdown.append(dict(label=bill.label, count=count, paise=bill.amount_paise * count))
    reserved = sum(row["paise"] for row in breakdown)
    left = plan.balance_paise - plan.buffer_paise - reserved
    return dict(days=days, bills=breakdown, reserved=reserved, available=max(left, 0),
                daily=max(left, 0) // days, shortfall=max(-left, 0))


@router.get("/bills")
def bills(owner: User = Depends(current_user), session: Session = Depends(get_session)):
    return session.exec(select(RecurringExpense).where(
        RecurringExpense.user_id == owner.id
    ).order_by(RecurringExpense.next_due, RecurringExpense.id)).all()


@router.post("/safe-to-spend")
def safe(plan: Plan, entries=Depends(bills)):
    return calculate(plan, entries, datetime.now(IST).date())


@router.post("/bills", status_code=201)
def create(data: Bill, owner: User = Depends(current_user), session: Session = Depends(get_session)):
    if abs((data.next_due - datetime.now(IST).date()).days) > 366:
        raise HTTPException(422, "Choose a due date within one year of today.")
    bill = RecurringExpense(**data.model_dump(), user_id=owner.id, anchor_day=data.next_due.day)
    session.add(bill)
    session.commit()
    session.refresh(bill)
    return bill


def owned(bill_id: int, owner: User = Depends(current_user), session: Session = Depends(get_session)):
    bill = session.get(RecurringExpense, bill_id)
    if not bill or bill.user_id != owner.id:
        raise HTTPException(404, "Bill not found")
    return bill


@router.delete("/bills/{bill_id}")
def remove(bill=Depends(owned), session: Session = Depends(get_session)):
    session.delete(bill)
    session.commit()
    return {"deleted": True}


@router.post("/bills/{bill_id}/paid")
def paid(data: Payment, bill=Depends(owned), session: Session = Depends(get_session)):
    # Compare and advance in the same transaction as the optional ledger write.
    result = session.execute(update(RecurringExpense).where(
        RecurringExpense.id == bill.id, RecurringExpense.user_id == bill.user_id,
        RecurringExpense.next_due == data.due
    ).values(next_due=advance(bill, data.due)))
    if result.rowcount != 1:
        raise HTTPException(409, "This bill changed. Refresh before paying again.")
    if data.record:
        session.add(Transaction(user_id=bill.user_id, merchant_raw=bill.label,
                                amount=bill.amount_paise / 100, category="uncategorized"))
    session.commit()
    return {"recorded": data.record}
