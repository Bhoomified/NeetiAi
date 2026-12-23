import os
from fastapi import FastAPI, HTTPException
from sqlalchemy import text
from sqlalchemy.exc import SQLAlchemyError
from app.database import engine
from fastapi.middleware.cors import CORSMiddleware
from app.database import create_db_and_tables
from app.routers import router
from app.imports import router as imports
from app.planning import router as planning

app = FastAPI(title="NeetiAi API")

app.add_middleware(
    CORSMiddleware,
    allow_origins=os.getenv("WEB_ORIGINS", "http://localhost:3000").split(","),
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(router)
app.include_router(imports)
app.include_router(planning)


@app.on_event("startup")
def on_startup():
    if engine.dialect.name == "sqlite":
        create_db_and_tables()


@app.get("/")
def root():
    return {"status": "NeetiAi backend running"}


@app.get("/ready")
def ready():
    try:
        with engine.connect() as connection:
            connection.execute(text('SELECT id, supabase_uid FROM "user" LIMIT 0'))
            connection.execute(text('SELECT id FROM "transaction" LIMIT 0'))
            connection.execute(text("SELECT id FROM recurringexpense LIMIT 0"))
    except SQLAlchemyError:
        raise HTTPException(503, "Database unavailable or not initialized") from None
    return {"ready": True}
