from pydantic_settings import BaseSettings
from typing import Optional
import os

class Settings(BaseSettings):
    SECRET_KEY: str = "somessenger_super_secret_key_2024"
    DATABASE_URL: str = "sqlite+aiosqlite:///./somessenger.db"
    ACCESS_TOKEN_EXPIRE_MINUTES: int = 43200
    BASE_DIR: str = os.path.dirname(os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__)))))
    UPLOAD_DIR: str = os.path.join(BASE_DIR, "uploads")
    MAX_FILE_SIZE: int = 52428800
    SMTP_HOST: str = "smtp.gmail.com"
    SMTP_PORT: int = 587
    SMTP_USER: str = ""
    SMTP_PASSWORD: str = ""
    DONATION_ALERTS_URL: str = "https://www.donationalerts.com/r/placeholder"
    ALGORITHM: str = "HS256"

    class Config:
        env_file = ".env"
        extra = "allow"

settings = Settings()