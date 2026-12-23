import os
import unittest
from datetime import timedelta
from unittest.mock import patch

os.environ.update(DATABASE_URL="sqlite://", PYTHON_DOTENV_DISABLED="1")
import httpx
from fastapi.testclient import TestClient
from sqlalchemy.pool import StaticPool
from sqlmodel import Session, SQLModel, create_engine
from app.main import app
from app.auth import identity
from app.database import get_session
from app.models import Transaction, IncomeSource
from app.periods import start_utc


class FinanceTests(unittest.TestCase):
    def setUp(self):
        engine = create_engine("sqlite://", connect_args={"check_same_thread": False}, poolclass=StaticPool)
        SQLModel.metadata.create_all(engine)
        self.db = Session(engine)
        self.addCleanup(engine.dispose)
        self.addCleanup(self.db.close)
        self.addCleanup(app.dependency_overrides.clear)
        self.client = TestClient(app)
        self.addCleanup(self.client.close)
        app.dependency_overrides[get_session] = lambda: self.db
        app.dependency_overrides[identity] = lambda: {"id": self.uid, "email": self.uid + "@example.invalid"}
        for self.uid in ("a", "b"):
            self.assertEqual(self.client.post("/users/sync").status_code, 200)

    def test_anonymous(self):
        del app.dependency_overrides[identity]
        self.assertEqual(self.client.get("/users/1").status_code, 401)

    def test_identity(self):
        user = self.client.post("/users/sync", json={"supabase_uid": "a"}).json()
        self.assertEqual(user["id"], 2)
        for path in ("users", "transactions", "forecast", "investments/opportunities", "income-sources"):
            self.assertEqual(self.client.get(f"/{path}/1").status_code, 403)
        for path, data in [("chat", dict(message="hi")), ("budget/optimize", dict(savings_target_pct=.2)),
                           ("transactions", dict(amount=5, merchant_raw="test"))]:
            self.assertEqual(self.client.post("/"+path, json=dict(user_id=1, **data)).status_code, 403)

    def test_resource_isolation(self):
        self.db.add(IncomeSource(user_id=1, label="Test", amount=100, frequency="weekly"))
        self.db.add(Transaction(user_id=1, merchant_raw="Test", amount=1))
        self.db.commit()
        self.assertEqual(self.client.delete("/income-sources/1").status_code, 404)
        self.assertEqual(self.client.get("/transactions/1/explain").status_code, 404)
        self.assertEqual(self.client.patch("/transactions/1", json={"category":"rent"}).status_code, 404)

    def test_income(self):
        for days in (0, 7):
            self.db.add(IncomeSource(user_id=2, label="Gift", amount=50, frequency="one_time",
                                     created_at=start_utc("week") - timedelta(days=days)))
        self.db.commit()
        self.assertEqual(self.client.get("/income-sources/2").json()["weekly_income"], 50)

    def test_correct(self):
        data = dict(user_id=2, merchant_raw="Uber", amount=-5)
        self.assertEqual(self.client.post("/transactions", json=data).status_code, 422)
        data["amount"] = 240
        tx = self.client.post("/transactions", json=data).json()
        self.assertEqual(tx["category"], "transport")
        updated = self.client.patch(f"/transactions/{tx['id']}", json={"category":"education"}).json()
        self.assertEqual(updated["category"], "education")
        self.assertIsNone(updated["confidence_score"])

    def test_chat(self):
        for days in (0, 7):
            self.db.add(Transaction(user_id=2, merchant_raw="test", category="food",
                                    amount=90, date=start_utc("week") - timedelta(days=days)))
        self.db.commit()
        with patch("app.routers.httpx.post") as predict:
            predict.return_value.json.return_value = dict(intent="category_query", entities=dict(category="food", timeframe="week"))
            data = dict(user_id=2, message="food this week")
            self.assertIn("₹90.00", self.client.post("/chat", json=data).json()["response"])
            predict.side_effect = httpx.ConnectError("offline")
            self.assertEqual(self.client.post("/chat", json=data).status_code, 503)

    def test_import(self):
        csv = "date,merchant_raw,amount\n2025-04-14,Uber,50\n"
        def send(text):
            return self.client.post("/import/expenses", json={"csv_text":text})
        self.assertEqual(send(csv + "2025-04-15,Bad,-1").status_code, 422)
        self.assertEqual(self.client.get("/transactions/2").json(), [])
        self.assertEqual(send(csv).json()["added"], 1)
        self.assertEqual(send(csv).json()["skipped"], 1)
        self.assertEqual(self.client.get("/transactions/2").json()[0]["user_id"], 2)

    def test_forecast(self):
        from app.ml_forecast import forecast_user, _transactions_to_weekly_df
        rows = [Transaction(date=start_utc("week") - timedelta(days=d), amount=amount, category=cat)
                for d, amount, cat in [(29, 10, "food"), (1, 30, "transport"), (0, 500, "food")]]
        self.assertEqual(_transactions_to_weekly_df(rows).y.tolist(), [10,0,0,0,30])
        forecast = forecast_user(rows)
        self.assertAlmostEqual(sum(c["predicted_amount"] for c in forecast["categories"]), forecast["predicted_total"])

    def test_rejected_token(self):
        del app.dependency_overrides[identity]
        with patch("app.auth.settings", return_value=("https://example.invalid", "public")), \
                patch("app.auth.httpx.get", return_value=httpx.Response(401)):
            result = self.client.get("/users/2", headers={"Authorization": "Bearer invalid"})
            self.assertEqual(result.status_code, 401)

    def test_unrelated_text(self):
        with patch("app.routers.httpx.post") as predict:
            predict.return_value.json.return_value = dict(intent="spending_complaint", entities=dict(category=None, timeframe=None))
            result = self.client.post("/chat", json=dict(user_id=2, message="xyzzy")).json()
            self.assertEqual(result["intent"], "unclear")
            self.assertNotIn("₹", result["response"])

    def test_month_end(self):
        from datetime import date
        from app.planning import advance
        from app.models import RecurringExpense
        bill = RecurringExpense(frequency="monthly", anchor_day=31)
        feb = advance(bill, date(2028, 1, 31))
        self.assertEqual(feb, date(2028, 2, 29))
        self.assertEqual(advance(bill, feb), date(2028, 3, 31))

    def bill(self):
        from datetime import datetime
        from app.periods import IST
        today = datetime.now(IST).date()
        payload = dict(label="Bus pass", frequency="weekly", amount_paise=10001, next_due=today.isoformat())
        response = self.client.post("/planning/bills", json=payload)
        self.assertEqual(response.status_code, 201)
        return today, response.json()

    def test_plan(self):
        today, bill = self.bill()
        plan = dict(balance_paise=50000, buffer_paise=5000, payday=(today + timedelta(days=7)).isoformat())
        def quote():
            return self.client.post("/planning/safe-to-spend", json=plan)
        answer = quote().json()
        self.assertEqual(answer["reserved"], 20002)
        self.assertEqual(answer["daily"], 24998 // 7)
        plan["balance_paise"] = 100
        self.assertEqual(quote().json()["shortfall"], 24902)
        self.assertEqual(quote().json()["daily"], 0)
        plan["payday"] = today.isoformat()
        self.assertEqual(quote().status_code, 422)

    def test_pay_once(self):
        today, bill = self.bill()
        path = f"/planning/bills/{bill['id']}"
        payment = dict(due=bill["next_due"], record=True)
        self.uid = "a"
        self.assertEqual(self.client.get("/planning/bills").json(), [])
        self.assertEqual(self.client.delete(path).status_code, 404)
        self.assertEqual(self.client.post(path+"/paid", json=payment).status_code, 404)
        self.uid = "b"
        self.assertEqual(self.client.post(path+"/paid", json=payment).status_code, 200)
        self.assertEqual(self.client.post(path+"/paid", json=payment).status_code, 409)
        next_due = (today + timedelta(days=7)).isoformat()
        self.assertEqual(self.client.get("/planning/bills").json()[0]["next_due"], next_due)
        self.assertEqual(self.client.post(path+"/paid", json=dict(due=next_due, record=False)).status_code, 200)
        self.assertEqual(self.client.delete(path).status_code, 200)
        rows = self.client.get("/transactions/2").json()
        self.assertEqual([t["amount"] for t in rows], [100.01])
