from sqlmodel import SQLModel, Field  # pyright: ignore[reportMissingImports]
from typing import Optional
from datetime import datetime, date
import uuid


class User(SQLModel, table=True):
    id: Optional[int] = Field(default=None, primary_key=True)
    uuid: str = Field(default_factory=lambda: str(uuid.uuid4()), unique=True)
    supabase_uid: Optional[str] = Field(default=None, unique=True, index=True)  # NEW — links to Supabase Auth
    name: str
    email: str = Field(unique=True)
    created_at: datetime = Field(default_factory=datetime.utcnow)

class Transaction(SQLModel, table=True):
    id: Optional[int] = Field(default=None, primary_key=True)
    user_id: int = Field(foreign_key="user.id")
    merchant_raw: str
    amount: float
    category: Optional[str] = None
    confidence_score: Optional[float] = None
    date: datetime = Field(default_factory=datetime.utcnow)
    created_at: datetime = Field(default_factory=datetime.utcnow)


class Budget(SQLModel, table=True):
    id: Optional[int] = Field(default=None, primary_key=True)
    user_id: int = Field(foreign_key="user.id")
    category: str
    monthly_limit: float
    created_at: datetime = Field(default_factory=datetime.utcnow)


class ChatLog(SQLModel, table=True):
    id: Optional[int] = Field(default=None, primary_key=True)
    user_id: int = Field(foreign_key="user.id")
    role: str
    message: str
    created_at: datetime = Field(default_factory=datetime.utcnow)


class InvestmentWatchlist(SQLModel, table=True):
    id: Optional[int] = Field(default=None, primary_key=True)
    user_id: int = Field(foreign_key="user.id")
    symbol: str
    note: Optional[str] = None
    created_at: datetime = Field(default_factory=datetime.utcnow)


class ModelMetadata(SQLModel, table=True):
    id: Optional[int] = Field(default=None, primary_key=True)
    model_name: str
    version: str
    trained_at: datetime = Field(default_factory=datetime.utcnow)
    accuracy: Optional[float] = None

class IncomeSource(SQLModel, table=True):
    id: Optional[int] = Field(default=None, primary_key=True)
    user_id: int = Field(foreign_key="user.id")
    label: str                    # e.g. "Part-time tutoring", "Family allowance"
    amount: float
    frequency: str                # "monthly" or "weekly"
    created_at: datetime = Field(default_factory=datetime.utcnow)

class RecurringExpense(SQLModel, table=True):
    id: Optional[int] = Field(default=None, primary_key=True)
    user_id: int = Field(foreign_key="user.id", index=True)
    label: str
    amount_paise: int
    frequency: str
    next_due: date
    anchor_day: int
