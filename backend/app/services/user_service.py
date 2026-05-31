from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select, or_
from app.models.user import User
from app.core.security import get_password_hash, verify_password, generate_verification_code
from datetime import datetime, timedelta
from typing import Optional, List
import smtplib
from email.mime.text import MIMEText
from email.mime.multipart import MIMEMultipart
from app.core.config import settings


class UserService:

    @staticmethod
    async def create_user(db: AsyncSession, username: str, email: str, password: str, display_name: str) -> User:
        hashed_password = get_password_hash(password)
        code = generate_verification_code()
        expires = datetime.utcnow() + timedelta(minutes=10)

        user = User(
            username=username,
            email=email,
            hashed_password=hashed_password,
            display_name=display_name,
            verification_code=code,
            verification_code_expires=expires,
            is_active=False,
            is_verified=False
        )
        db.add(user)
        await db.commit()
        await db.refresh(user)

        # Печатаем код в консоль (для теста без SMTP)
        print(f"\n{'='*50}")
        print(f"📧 КОД ДЛЯ {email}: {code}")
        print(f"{'='*50}\n")

        # Пробуем отправить email (не критично если упадёт)
        try:
            await UserService.send_verification_email(email, code, display_name)
        except Exception as e:
            print(f"⚠️  Email не отправлен (SMTP не настроен): {e}")

        return user

    @staticmethod
    async def send_verification_email(email: str, code: str, name: str):
        if not settings.SMTP_USER or not settings.SMTP_PASSWORD:
            print("⚠️  SMTP не настроен в .env")
            return

        msg = MIMEMultipart("alternative")
        msg["Subject"] = "SoMessenger — Код подтверждения"
        msg["From"] = settings.SMTP_USER
        msg["To"] = email

        html = f"""
        <html><body style="background:#1a0533;font-family:Arial;color:#fff;padding:40px;">
        <div style="max-width:500px;margin:0 auto;background:#2d1054;border-radius:16px;padding:32px;text-align:center;">
            <h1 style="color:#b06ef3;margin-bottom:8px;">SoMessenger</h1>
            <p style="color:#ccc;">Привет, {name}!</p>
            <p style="color:#ccc;">Твой код подтверждения:</p>
            <div style="font-size:48px;font-weight:bold;color:#b06ef3;letter-spacing:12px;margin:24px 0;">{code}</div>
            <p style="color:#888;font-size:14px;">Код действителен 10 минут</p>
        </div></body></html>
        """
        msg.attach(MIMEText(html, "html"))

        with smtplib.SMTP(settings.SMTP_HOST, settings.SMTP_PORT) as server:
            server.starttls()
            server.login(settings.SMTP_USER, settings.SMTP_PASSWORD)
            server.sendmail(settings.SMTP_USER, email, msg.as_string())

    @staticmethod
    async def verify_user(db: AsyncSession, email: str, code: str) -> Optional[User]:
        result = await db.execute(select(User).where(User.email == email))
        user = result.scalar_one_or_none()

        if not user:
            return None
        if user.verification_code != code:
            return None
        if user.verification_code_expires and user.verification_code_expires < datetime.utcnow():
            return None

        user.is_verified = True
        user.is_active = True
        user.verification_code = None
        user.verification_code_expires = None
        await db.commit()
        await db.refresh(user)
        return user

    @staticmethod
    async def authenticate_user(db: AsyncSession, email: str, password: str) -> Optional[User]:
        result = await db.execute(select(User).where(User.email == email))
        user = result.scalar_one_or_none()
        if not user or not verify_password(password, user.hashed_password):
            return None
        if not user.is_verified:
            return None
        return user

    @staticmethod
    async def get_user_by_id(db: AsyncSession, user_id: int) -> Optional[User]:
        result = await db.execute(select(User).where(User.id == user_id))
        return result.scalar_one_or_none()

    @staticmethod
    async def search_users(db: AsyncSession, query: str, current_user_id: int) -> List[User]:
        result = await db.execute(
            select(User).where(
                or_(
                    User.username.ilike(f"%{query}%"),
                    User.display_name.ilike(f"%{query}%")
                ),
                User.id != current_user_id,
                User.is_active == True
            ).limit(20)
        )
        return result.scalars().all()

    @staticmethod
    async def update_online_status(db: AsyncSession, user_id: int, is_online: bool):
        result = await db.execute(select(User).where(User.id == user_id))
        user = result.scalar_one_or_none()
        if user:
            user.is_online = is_online
            user.last_seen = datetime.utcnow()
            await db.commit()