"""Reproducible CPU benchmark. Supply a CSV path as argv[1] on Kaggle."""
import re
import sys
from pathlib import Path
import pandas as pd
from sklearn.feature_extraction.text import TfidfVectorizer
from sklearn.linear_model import LogisticRegression
from sklearn.metrics import f1_score
from sklearn.model_selection import GroupShuffleSplit, train_test_split
from sklearn.pipeline import make_pipeline


def normalize(value):
    return " ".join(re.sub("[^a-z]+", " ", value.lower()).split()) or "unknown"


def run(path):
    data = pd.read_csv(path, usecols=["merchant_raw", "category"]).dropna()
    x = data.merchant_raw.map(normalize)
    y = data.category
    groups = x.str.replace(r"\b(upi|imps|pos|neft)\b", "", regex=True).str.strip().str.split().str[0].fillna("unknown")
    print(len(y), "rows,", groups.nunique(), "first-token groups")
    random = train_test_split(range(len(x)), test_size=.2, random_state=42, stratify=y)
    held_out = GroupShuffleSplit(n_splits=3, test_size=.2, random_state=42).split(x, y, groups)
    for i, (train, test) in enumerate([random, *held_out]):
        model = make_pipeline(TfidfVectorizer(analyzer="char_wb", ngram_range=(3, 5)),
                              LogisticRegression(max_iter=500, class_weight="balanced"))
        model.fit(x.iloc[train], y.iloc[train])
        pred = model.predict(x.iloc[test])
        score = f1_score(y.iloc[test], pred, average="macro", labels=y.unique(), zero_division=0)
        print("random" if not i else f"group {i}", len(test), "test rows, macro F1", round(score, 4))


if __name__ == "__main__":
    run(sys.argv[1] if len(sys.argv) > 1 else next(Path(__file__).with_name("data").glob("*synthetic*.csv")))
