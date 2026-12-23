from typing import Literal
from pydantic import Field, PositiveFloat
from pydantic import BaseModel
from typing import Optional
from datetime import datetime


class UserCreate(BaseModel):
    name: str
    email: str


class UserRead(BaseModel):
    id: int
    uuid: str
    name: str
    email: str
   


class TransactionCreate(BaseModel):
    user_id: int
    merchant_raw: str = Field(max_length=160, pattern=r"\S")
    amount: float = Field(gt=0, le=100000000, multiple_of=0.01)


class TransactionRead(BaseModel):
    id: int
    user_id: int
    merchant_raw: str
    amount: float
    category: Optional[str]
    confidence_score: Optional[float]   # NEW
    date: datetime

class UserCreate(BaseModel):
    name: str
    email: str
    


class ForecastCategoryPrediction(BaseModel):
    category: str
    predicted_amount: float
    method: str   # "random_forest" or "rolling_average_fallback"


class ForecastRead(BaseModel):
    user_id: int
    weeks_of_history: int
    predicted_total: float
    total_method: str
    categories: list[ForecastCategoryPrediction]


class BudgetOptimizeRequest(BaseModel):
    user_id: int
    savings_target_pct: float = Field(ge=0, lt=1)          # user-set, e.g. 0.15 for 15% — REQUIRED, no default baked in
    weekly_income: Optional[float] = Field(default=None, gt=0, le=100000000)   # if omitted, derived from user.monthly_income / 4.33
    category_weights: Optional[dict[str, PositiveFloat]] = None   # optional override of default priorities


class BudgetAllocation(BaseModel):
    category: str
    predicted_amount: float
    budget_cap: float
    cut_percent: float


class BudgetOptimizeResponse(BaseModel):
    weekly_income: float
    savings_target: float
    projected_savings: float
    target_met: bool
    allocations: list[BudgetAllocation]

class RiskQuizRequest(BaseModel):
    age_score: int = Field(ge=1, le=5)        # 1-5
    income_stability: int = Field(ge=1, le=5)  # 1-5
    investment_horizon: int = Field(ge=1, le=5)  # 1-5
    loss_reaction: int = Field(ge=1, le=5)      # 1-5
    existing_savings_months: int = Field(ge=1, le=5)  # 1-5


class WatchlistCreate(BaseModel):
    user_id: int
    symbol: str = Field(pattern=r"^[0-9]{1,12}$")          # mfapi.in scheme code, e.g. "119551"
    note: Optional[str] = None


class WatchlistRead(BaseModel):
    id: int
    user_id: int
    symbol: str
    note: Optional[str]

class IncomeSourceCreate(BaseModel):
    user_id: int
    label: str = Field(max_length=80, pattern=r"\S")
    amount: float = Field(gt=0, le=100000000, multiple_of=0.01)
    frequency: Literal["weekly", "monthly", "one_time"]  # "monthly" | "weekly" | "one_time"


class IncomeSourceRead(BaseModel):
    id: int
    user_id: int
    label: str
    amount: float
    frequency: str


class TotalIncomeRead(BaseModel):
    recurring_weekly_income: float
    one_time_total: float
    weekly_income: float  # recurring + one_time, for backward compatibility with optimizer calls
    sources: list[IncomeSourceRead]
class UserSync(BaseModel):
    supabase_uid: str
    email: str
    first_name: str
    last_name: str

class ExplainContributor(BaseModel):
    feature: str
    contribution: float
    is_amount: bool


class ExplainResponse(BaseModel):
    category: Optional[str]
    confidence: Optional[float]
    method: str
    contributors: list[ExplainContributor]
    note: Optional[str] = None

class PeerRecommendation(BaseModel):
    available: bool
    category: Optional[str] = None
    avg_cut_pct: Optional[float] = None
    peer_count: Optional[int] = None
    similarity_confidence: Optional[float] = None
    note: Optional[str] = None

