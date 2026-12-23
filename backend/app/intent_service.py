"""Private, stateless inference service. Bind to loopback or a private network."""
from fastapi import FastAPI, HTTPException
from pydantic import BaseModel, Field
from app.ml_chatbot import predict_intent, extract_category, extract_amount, extract_timeframe, _model

app = FastAPI(title="Neeti intent")


class Query(BaseModel):
    message: str = Field(min_length=1, max_length=500)


@app.get("/ready")
def ready():
    if _model is None:
        raise HTTPException(503, "Missing intent weights")
    return {"ready": True}


@app.post("/predict")
def predict(query: Query):
    ready()
    text = query.message
    intent, confidence = predict_intent(text)
    return dict(intent=intent, confidence=confidence, entities=dict(
        category=extract_category(text), amount=extract_amount(text), timeframe=extract_timeframe(text)
    ))
