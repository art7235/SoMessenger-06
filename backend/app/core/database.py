from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession, create_async_engine
from sqlalchemy.orm import sessionmaker, DeclarativeBase
from app.core.config import settings

engine = create_async_engine(
    settings.DATABASE_URL,
    echo=False,
    future=True
)

AsyncSessionLocal = sessionmaker(
    engine,
    class_=AsyncSession,
    expire_on_commit=False
)

class Base(DeclarativeBase):
    pass

async def get_db():
    async with AsyncSessionLocal() as session:
        try:
            yield session
        finally:
            await session.close()

async def create_tables():
    async with engine.begin() as conn:
        from app.models import user, chat, message, channel, sticker, reaction
        await conn.run_sync(Base.metadata.create_all)
    
    # Seed data
    async with AsyncSessionLocal() as db:
        from app.models.sticker import StickerPack, Sticker
        result = await db.execute(select(StickerPack))
        if not result.scalars().first():
            pack = StickerPack(name="Базовый набор", thumbnail_url="https://api.dicebear.com/7.x/bottts/svg?seed=stickers")
            db.add(pack)
            await db.commit()
            await db.refresh(pack)
            
            stickers = [
                Sticker(pack_id=pack.id, emoji="😊", file_url="https://api.dicebear.com/7.x/fun-emoji/svg?seed=1"),
                Sticker(pack_id=pack.id, emoji="😂", file_url="https://api.dicebear.com/7.x/fun-emoji/svg?seed=2"),
                Sticker(pack_id=pack.id, emoji="😎", file_url="https://api.dicebear.com/7.x/fun-emoji/svg?seed=3"),
                Sticker(pack_id=pack.id, emoji="🤔", file_url="https://api.dicebear.com/7.x/fun-emoji/svg?seed=4"),
                Sticker(pack_id=pack.id, emoji="🔥", file_url="https://api.dicebear.com/7.x/fun-emoji/svg?seed=5"),
            ]
            db.add_all(stickers)
            await db.commit()
            print("✅ Базовые стикеры добавлены")

        from app.models.channel import Channel
        result = await db.execute(select(Channel).where(Channel.username == "somessenger"))
        if not result.scalars().first():
            # Create a system user for the channel owner
            from app.models.user import User
            user_res = await db.execute(select(User).where(User.username == "admin"))
            admin = user_res.scalar_one_or_none()
            if not admin:
                from app.core.security import get_password_hash
                admin = User(
                    username="admin",
                    email="admin@so.me",
                    display_name="Admin",
                    hashed_password=get_password_hash("admin123"),
                    is_active=True,
                    is_verified=True
                )
                db.add(admin)
                await db.commit()
                await db.refresh(admin)
            
            news_channel = Channel(
                name="SoMessenger News",
                username="somessenger",
                description="Официальные новости мессенджера",
                owner_id=admin.id,
                is_public=True
            )
            db.add(news_channel)
            await db.commit()
            await db.refresh(news_channel)
            
            from app.models.channel import ChannelPost
            welcome_post = ChannelPost(
                channel_id=news_channel.id,
                author_id=admin.id,
                content="Добро пожаловать в SoMessenger! 🎉\n\nЭто официальный канал новостей. Здесь мы будем публиковать информацию об обновлениях и новых функциях.",
                message_type="text"
            )
            db.add(welcome_post)
            await db.commit()
            print("✅ Официальный канал создан")
