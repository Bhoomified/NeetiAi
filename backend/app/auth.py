"""Verify access tokens with the configured Supabase Auth project."""
import os
from functools import lru_cache
from pathlib import Path

import httpx
from dotenv import dotenv_values
from fastapi import Depends, HTTPException
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from sqlmodel import Session, select

from app.database import get_session
from app.models import User


@lru_cache
def settings():
    # Reuse only the two public client settings in a local checkout.
    local = dotenv_values(Path(__file__).resolve().parents[2] / "frontend/.env.local", interpolate=False)
    url = os.getenv("SUPABASE_URL") or local.get("NEXT_PUBLIC_SUPABASE_URL")
    key = os.getenv("SUPABASE_ANON_KEY") or local.get("NEXT_PUBLIC_SUPABASE_ANON_KEY")
    if not url or not url.startswith("https://") or not key:
        raise HTTPException(503, "Authentication is not configured")
    return url.rstrip("/"), key


def identity(credentials: HTTPAuthorizationCredentials = Depends(HTTPBearer())):
    url, key = settings()
    try:
        response = httpx.get(
            url + "/auth/v1/user",
            headers={"apikey": key, "Authorization": f"Bearer {credentials.credentials}"},
            timeout=5,
        )
        if response.status_code in (401, 403):
            raise HTTPException(401, "Please sign in again")
        response.raise_for_status()
        data = response.json()
    except (httpx.HTTPError, ValueError):
        raise HTTPException(503, "Sign-in service unavailable") from None
    if not isinstance(data, dict) or not data.get("id") or not data.get("email"):
        raise HTTPException(401, "Invalid account")
    return data


def current_user(account=Depends(identity), session: Session = Depends(get_session)):
    user = session.exec(select(User).where(User.supabase_uid == account["id"])).first()
    if not user:
        raise HTTPException(403, "Account sync required")
    return user


def check_owner(owner_id: int, user: User):
    if owner_id != user.id:
        raise HTTPException(403, "Access denied")
