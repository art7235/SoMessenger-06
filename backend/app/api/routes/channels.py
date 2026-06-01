from fastapi import APIRouter, Depends, HTTPException, UploadFile, File
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select
from sqlalchemy.orm import selectinload
from app.core.database import get_db
from app.models.user import User
from app.models.channel import Channel, ChannelPost, PostComment, ChannelSubscriber
from app.api.routes.users import get_current_user
from app.core.config import settings
from pydantic import BaseModel
from typing import Optional
import aiofiles
import os
import uuid

router = APIRouter(prefix="/channels", tags=["channels"])

class CreateChannelRequest(BaseModel):
    name: str
    description: Optional[str] = None
    username: Optional[str] = None
    is_public: bool = True

class CreatePostRequest(BaseModel):
    content: Optional[str] = None
    message_type: str = "text"

class CreateCommentRequest(BaseModel):
    content: str

@router.post("/")
async def create_channel(
    data: CreateChannelRequest,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db)
):
    if data.username:
        existing = await db.execute(
            select(Channel).where(Channel.username == data.username)
        )
        if existing.scalar_one_or_none():
            raise HTTPException(status_code=400, detail="Username уже занят")

    channel = Channel(
        name=data.name,
        description=data.description,
        username=data.username,
        is_public=data.is_public,
        owner_id=current_user.id
    )
    db.add(channel)
    await db.commit()
    await db.refresh(channel)
    return {"id": channel.id, "name": channel.name}

@router.get("/")
async def get_public_channels(
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db)
):
    result = await db.execute(
        select(Channel).where(Channel.is_public == True).limit(50)
    )
    channels = result.scalars().all()
    return [
        {
            "id": c.id,
            "name": c.name,
            "description": c.description,
            "username": c.username,
            "avatar_url": c.avatar_url,
            "subscribers_count": c.subscribers_count
        }
        for c in channels
    ]

@router.get("/my")
async def get_my_channels(
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db)
):
    result = await db.execute(
        select(Channel).where(Channel.owner_id == current_user.id)
    )
    channels = result.scalars().all()
    return [
        {
            "id": c.id,
            "name": c.name,
            "description": c.description,
            "username": c.username,
            "avatar_url": c.avatar_url,
            "subscribers_count": c.subscribers_count
        }
        for c in channels
    ]

@router.get("/joined")
async def get_joined_channels(
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db)
):
    result = await db.execute(
        select(Channel)
        .join(ChannelSubscriber)
        .where(ChannelSubscriber.user_id == current_user.id)
    )
    channels = result.scalars().all()
    return [
        {
            "id": c.id,
            "name": c.name,
            "description": c.description,
            "username": c.username,
            "avatar_url": c.avatar_url,
            "subscribers_count": c.subscribers_count
        }
        for c in channels
    ]

@router.get("/search")
async def search_channels(
    q: str,
    db: AsyncSession = Depends(get_db)
):
    result = await db.execute(
        select(Channel).where(
            (Channel.name.ilike(f"%{q}%")) | (Channel.username.ilike(f"%{q}%"))
        ).limit(20)
    )
    channels = result.scalars().all()
    return [
        {
            "id": c.id,
            "name": c.name,
            "username": c.username,
            "avatar_url": c.avatar_url,
            "subscribers_count": c.subscribers_count
        }
        for c in channels
    ]

@router.get("/{channel_id}")
async def get_channel(
    channel_id: int,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db)
):
    result = await db.execute(
        select(Channel).where(Channel.id == channel_id)
    )
    channel = result.scalar_one_or_none()
    if not channel:
        raise HTTPException(status_code=404, detail="Канал не найден")
    return {
        "id": channel.id,
        "name": channel.name,
        "description": channel.description,
        "username": channel.username,
        "avatar_url": channel.avatar_url,
        "subscribers_count": channel.subscribers_count,
        "owner_id": channel.owner_id,
        "is_owner": channel.owner_id == current_user.id
    }

@router.post("/{channel_id}/subscribe")
async def subscribe_to_channel(
    channel_id: int,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db)
):
    result = await db.execute(
        select(ChannelSubscriber).where(
            ChannelSubscriber.channel_id == channel_id,
            ChannelSubscriber.user_id == current_user.id
        )
    )
    if result.scalar_one_or_none():
        return {"message": "Уже подписан"}

    sub = ChannelSubscriber(channel_id=channel_id, user_id=current_user.id)
    db.add(sub)
    
    channel_result = await db.execute(select(Channel).where(Channel.id == channel_id))
    channel = channel_result.scalar_one_or_none()
    if channel:
        channel.subscribers_count += 1
        
    await db.commit()
    return {"status": "ok"}

@router.post("/{channel_id}/unsubscribe")
async def unsubscribe_from_channel(
    channel_id: int,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db)
):
    result = await db.execute(
        select(ChannelSubscriber).where(
            ChannelSubscriber.channel_id == channel_id,
            ChannelSubscriber.user_id == current_user.id
        )
    )
    sub = result.scalar_one_or_none()
    if sub:
        await db.delete(sub)
        channel_result = await db.execute(select(Channel).where(Channel.id == channel_id))
        channel = channel_result.scalar_one_or_none()
        if channel and channel.subscribers_count > 0:
            channel.subscribers_count -= 1
        await db.commit()
    return {"status": "ok"}

@router.post("/{channel_id}/avatar")
async def upload_channel_avatar(
    channel_id: int,
    file: UploadFile = File(...),
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db)
):
    result = await db.execute(select(Channel).where(Channel.id == channel_id))
    channel = result.scalar_one_or_none()
    if not channel or channel.owner_id != current_user.id:
        raise HTTPException(status_code=403, detail="Нет прав")

    ext = os.path.splitext(file.filename)[1] if file.filename else ".jpg"
    filename = f"channel_{channel_id}_{uuid.uuid4()}{ext}"
    filepath = os.path.join(settings.UPLOAD_DIR, "avatars", filename)

    content = await file.read()
    async with aiofiles.open(filepath, "wb") as f:
        await f.write(content)

    channel.avatar_url = f"/uploads/avatars/{filename}"
    await db.commit()
    return {"avatar_url": channel.avatar_url}

@router.get("/{channel_id}/posts")
async def get_channel_posts(
    channel_id: int,
    limit: int = 30,
    offset: int = 0,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db)
):
    result = await db.execute(
        select(ChannelPost)
        .where(ChannelPost.channel_id == channel_id)
        .options(selectinload(ChannelPost.comments))
        .options(selectinload(ChannelPost.reactions))
        .order_by(ChannelPost.created_at.desc())
        .limit(limit)
        .offset(offset)
    )
    posts = result.scalars().all()
    return [
        {
            "id": p.id,
            "channel_id": p.channel_id,
            "author_id": p.author_id,
            "content": p.content,
            "file_url": p.file_url,
            "message_type": p.message_type,
            "views_count": p.views_count,
            "comments_count": len(p.comments),
            "reactions": {},
            "created_at": p.created_at.isoformat() + "Z" # Add Z for UTC
        }
        for p in posts
    ]

@router.post("/{channel_id}/posts/{post_id}/view")
async def increment_post_view(
    channel_id: int,
    post_id: int,
    db: AsyncSession = Depends(get_db)
):
    from sqlalchemy import update
    await db.execute(
        update(ChannelPost)
        .where(ChannelPost.id == post_id)
        .values(views_count=ChannelPost.views_count + 1)
    )
    await db.commit()
    return {"status": "ok"}

@router.post("/{channel_id}/posts")
async def create_post(
    channel_id: int,
    data: CreatePostRequest,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db)
):
    result = await db.execute(select(Channel).where(Channel.id == channel_id))
    channel = result.scalar_one_or_none()
    if not channel:
        raise HTTPException(status_code=404, detail="Канал не найден")
    if channel.owner_id != current_user.id:
        raise HTTPException(status_code=403, detail="Нет прав")

    post = ChannelPost(
        channel_id=channel_id,
        author_id=current_user.id,
        content=data.content,
        message_type=data.message_type
    )
    db.add(post)
    await db.commit()
    await db.refresh(post)
    return {"id": post.id, "content": post.content, "created_at": post.created_at.isoformat()}

@router.post("/{channel_id}/posts/{post_id}/upload")
async def upload_post_media(
    channel_id: int,
    post_id: int,
    file: UploadFile = File(...),
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db)
):
    result = await db.execute(select(Channel).where(Channel.id == channel_id))
    channel = result.scalar_one_or_none()
    if not channel or channel.owner_id != current_user.id:
        raise HTTPException(status_code=403, detail="Нет прав")

    content_type = file.content_type or ""
    if content_type.startswith("image/"):
        folder = "media"
    elif content_type.startswith("video/"):
        folder = "media"
    else:
        folder = "files"

    ext = os.path.splitext(file.filename)[1] if file.filename else ""
    filename = f"{uuid.uuid4()}{ext}"
    filepath = os.path.join(settings.UPLOAD_DIR, folder, filename)

    content = await file.read()
    async with aiofiles.open(filepath, "wb") as f:
        await f.write(content)

    post_result = await db.execute(select(ChannelPost).where(ChannelPost.id == post_id))
    post = post_result.scalar_one_or_none()
    if post:
        post.file_url = f"/uploads/{folder}/{filename}"
        await db.commit()

    return {"file_url": f"/uploads/{folder}/{filename}"}

@router.post("/{channel_id}/posts/{post_id}/comments")
async def add_comment(
    channel_id: int,
    post_id: int,
    data: CreateCommentRequest,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db)
):
    comment = PostComment(
        post_id=post_id,
        author_id=current_user.id,
        content=data.content
    )
    db.add(comment)
    await db.commit()
    await db.refresh(comment)
    return {
        "id": comment.id,
        "content": comment.content,
        "author_id": comment.author_id,
        "created_at": comment.created_at.isoformat()
    }

@router.get("/{channel_id}/posts/{post_id}/comments")
async def get_comments(
    channel_id: int,
    post_id: int,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db)
):
    result = await db.execute(
        select(PostComment)
        .where(PostComment.post_id == post_id)
        .order_by(PostComment.created_at.asc())
    )
    comments = result.scalars().all()
    return [
        {
            "id": c.id,
            "content": c.content,
            "author_id": c.author_id,
            "created_at": c.created_at.isoformat()
        }
        for c in comments
    ]