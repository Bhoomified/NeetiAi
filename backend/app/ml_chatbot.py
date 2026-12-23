"""Local intent prediction and entity extraction."""
import os
import re
import joblib


import torch
from transformers import AutoTokenizer, AutoModelForSequenceClassification

ARTIFACT_DIR = os.path.join(os.path.dirname(__file__), "ml", "artifacts")
MODEL_DIR = os.path.join(ARTIFACT_DIR, "distilbert_intent")
ENCODER_PATH = os.path.join(ARTIFACT_DIR, "intent_label_encoder.pkl")

_tokenizer = None
_model = None
_label_encoder = None

if os.path.exists(MODEL_DIR) and os.path.exists(ENCODER_PATH):
    _tokenizer = AutoTokenizer.from_pretrained(MODEL_DIR)
    _model = AutoModelForSequenceClassification.from_pretrained(MODEL_DIR)
    _model.eval()
    _label_encoder = joblib.load(ENCODER_PATH)
    print(f"✅ Loaded DistilBERT intent classifier from {MODEL_DIR}")
else:
    print(f"⚠️  Chatbot model not found at {MODEL_DIR} — /chat will not work until it's added")


CATEGORY_KEYWORDS = {
    "food": ["food", "swiggy", "zomato", "eating", "restaurant"],
    "transport": ["transport", "uber", "ola", "travel", "bus", "cab"],
    "shopping": ["shopping", "amazon", "flipkart", "clothes"],
    "entertainment": ["entertainment", "netflix", "movies", "spotify"],
    "recharge": ["recharge", "jio", "airtel", "data", "wifi"],
    "education": ["education", "course", "fees", "books"],
    "rent": ["rent", "hostel", "pg"],
}

def extract_amount(text):
    match = re.search(r"(?:₹|\brs\.?|\binr)\s*([\d,]+(?:\.\d+)?)|\b([\d,]+(?:\.\d+)?)\s*(?:rs|rupees|₹)", text.lower())
    if match:
        value = (match[1] or match[2]).replace(",", "")
        if value and value[0].isdigit():
            return float(value)
    return None


def extract_category(text):
    text_lower = text.lower()
    for category, keywords in CATEGORY_KEYWORDS.items():
        if any(re.search(r"\b" + re.escape(kw) + r"\b", text_lower) for kw in keywords):
            return category
    return None


def extract_timeframe(text):
    text_lower = text.lower()
    if "today" in text_lower:
        return "today"
    if "week" in text_lower:
        return "week"
    if "month" in text_lower:
        return "month"
    return None


def predict_intent(text: str) -> tuple[str, float]:
    if _model is None:
        return "unclear", 0.0
    inputs = _tokenizer(text, return_tensors="pt", padding=True, truncation=True, max_length=32)
    with torch.no_grad():
        outputs = _model(**inputs)
        probs = torch.softmax(outputs.logits, dim=-1)
        pred_idx = probs.argmax().item()
        confidence = probs.max().item()
    intent = _label_encoder.inverse_transform([pred_idx])[0]
    return intent, confidence
