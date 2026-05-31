from fastapi import APIRouter, Depends
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select
from sqlalchemy.orm import selectinload
from app.core.database import get_db
from app.models.user import User
from app.models.sticker import StickerPack, Sticker
from app.api.routes.users import get_current_user

router = APIRouter(prefix="/stickers", tags=["stickers"])

@router.get("/")
async def get_sticker_packs(
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db)
):
    result = await db.execute(
        select(StickerPack).options(selectinload(StickerPack.stickers))
    )
    packs = result.scalars().all()
    return [
        {
            "id": pack.id,
            "name": pack.name,
            "thumbnail_url": pack.thumbnail_url,
            "stickers": [
                {
                    "id": s.id,
                    "emoji": s.emoji,
                    "file_url": s.file_url
                }
                for s in pack.stickers
            ]
        }
        for pack in packs
    ]