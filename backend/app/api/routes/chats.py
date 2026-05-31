from fastapi import APIRouter, Depends, HTTPException, UploadFile, File
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select
from sqlalchemy.orm import selectinload
from app.core.database import get_db
from app.models.user import User
from app.models.chat import Chat, ChatMember
from app.models.message import Message
from app.models.reaction import Reaction
from app.services.chat_service import ChatService
from app.services.message_service import MessageService
from app.api.routes.users import get_current_user
from app.websocket.manager import manager
from app.core.config import settings
from pydantic import BaseModel
from typing import Optional, List
import aiofiles
import os
import uuid

router = APIRouter(prefix="/chats", tags=["chats"])


class CreatePrivateChatRequest(BaseModel):
    user_id: int


class CreateGroupChatRequest(BaseModel):
    name: str
    member_ids: List[int]


class SendMessageRequest(BaseModel):
    content: Optional[str] = None
    message_type: str = "text"
    reply_to_id: Optional[int] = None


class AddReactionRequest(BaseModel):
    emoji: str


@router.post("/private")
async def create_private_chat(
    data: CreatePrivateChatRequest,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db)
):
    chat = await ChatService.get_or_create_private_chat(db, current_user.id, data.user_id)
    return {"chat_id": chat.id}


@router.post("/group")
async def create_group_chat(
    data: CreateGroupChatRequest,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db)
):
    chat = await ChatService.create_group_chat(db, data.name, current_user.id, data.member_ids)
    return {"chat_id": chat.id, "name": chat.name}


@router.get("/")
async def get_my_chats(
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db)
):
    chats = await ChatService.get_user_chats(db, current_user.id)
    result = []

    for chat in chats:
        chat_name = chat.name
        chat_avatar = chat.avatar_url
        other_user = None

        if not chat.is_group:
            for member in chat.members:
                if member.user_id != current_user.id:
                    other_user = member.user
                    chat_name = other_user.display_name
                    chat_avatar = other_user.avatar_url
                    break

        last_message = None
        if chat.messages:
            visible = [m for m in chat.messages if not m.is_deleted]
            if visible:
                last_msg = sorted(visible, key=lambda m: m.created_at)[-1]
                last_message = {
                    "content": last_msg.content,
                    "message_type": last_msg.message_type,
                    "created_at": last_msg.created_at.isoformat()
                }

        result.append({
            "id": chat.id,
            "name": chat_name,
            "avatar_url": chat_avatar,
            "is_group": chat.is_group,
            "last_message": last_message,
            "other_user_id": other_user.id if other_user else None,
            "other_user_online": other_user.is_online if other_user else None
        })

    return result


@router.get("/{chat_id}/messages")
async def get_messages(
    chat_id: int,
    limit: int = 50,
    offset: int = 0,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db)
):
    if not await ChatService.is_chat_member(db, chat_id, current_user.id):
        raise HTTPException(status_code=403, detail="Нет доступа к чату")

    messages = await MessageService.get_chat_messages(db, chat_id, limit, offset)
    return [_format_message(m) for m in messages]


@router.post("/{chat_id}/messages")
async def send_message(
    chat_id: int,
    data: SendMessageRequest,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db)
):
    if not await ChatService.is_chat_member(db, chat_id, current_user.id):
        raise HTTPException(status_code=403, detail="Нет доступа к чату")

    message = await MessageService.create_message(
        db, chat_id, current_user.id,
        content=data.content,
        message_type=data.message_type,
        reply_to_id=data.reply_to_id
    )

    members_result = await db.execute(
        select(ChatMember).where(ChatMember.chat_id == chat_id)
    )
    members = members_result.scalars().all()
    member_ids = [m.user_id for m in members]

    # Загружаем reply_to если есть
    reply_data = None
    if data.reply_to_id:
        reply_result = await db.execute(
            select(Message)
            .where(Message.id == data.reply_to_id)
            .options(selectinload(Message.sender))
        )
        reply_msg = reply_result.scalar_one_or_none()
        if reply_msg:
            reply_data = {
                "id": reply_msg.id,
                "content": reply_msg.content,
                "sender_id": reply_msg.sender_id,
                "sender_name": reply_msg.sender.display_name if reply_msg.sender else "Пользователь",
                "message_type": reply_msg.message_type
            }

    formatted = {
        "id": message.id,
        "chat_id": message.chat_id,
        "sender_id": message.sender_id,
        "sender_name": current_user.display_name,
        "sender_avatar": current_user.avatar_url,
        "content": message.content,
        "message_type": message.message_type,
        "file_url": message.file_url,
        "file_name": message.file_name,
        "file_size": message.file_size,
        "reply_to": reply_data,
        "is_edited": False,
        "reactions": {},
        "created_at": message.created_at.isoformat()
    }

    await manager.broadcast_to_chat_members(member_ids, {
        "type": "new_message",
        "chat_id": chat_id,
        "message": formatted
    })

    return formatted


@router.post("/{chat_id}/upload")
async def upload_file(
    chat_id: int,
    file: UploadFile = File(...),
    reply_to_id: Optional[int] = None,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db)
):
    if not await ChatService.is_chat_member(db, chat_id, current_user.id):
        raise HTTPException(status_code=403, detail="Нет доступа к чату")

    content_type = file.content_type or ""
    if content_type.startswith("image/"):
        msg_type = "image"
        folder = "media"
    elif content_type.startswith("video/"):
        msg_type = "video"
        folder = "media"
    elif content_type.startswith("audio/"):
        msg_type = "voice"
        folder = "voice"
    else:
        msg_type = "file"
        folder = "files"

    ext = os.path.splitext(file.filename)[1] if file.filename else ""
    filename = f"{uuid.uuid4()}{ext}"
    filepath = os.path.join(settings.UPLOAD_DIR, folder, filename)

    content = await file.read()
    if len(content) > settings.MAX_FILE_SIZE:
        raise HTTPException(status_code=413, detail="Файл слишком большой")

    os.makedirs(os.path.dirname(filepath), exist_ok=True)
    async with aiofiles.open(filepath, "wb") as f:
        await f.write(content)

    file_url = f"/uploads/{folder}/{filename}"

    message = await MessageService.create_message(
        db, chat_id, current_user.id,
        message_type=msg_type,
        file_url=file_url,
        file_name=file.filename,
        file_size=len(content),
        reply_to_id=reply_to_id
    )

    members_result = await db.execute(
        select(ChatMember).where(ChatMember.chat_id == chat_id)
    )
    members = members_result.scalars().all()
    member_ids = [m.user_id for m in members]

    formatted = {
        "id": message.id,
        "chat_id": message.chat_id,
        "sender_id": message.sender_id,
        "sender_name": current_user.display_name,
        "sender_avatar": current_user.avatar_url,
        "content": message.content,
        "message_type": message.message_type,
        "file_url": file_url,
        "file_name": file.filename,
        "file_size": len(content),
        "reply_to": None,
        "is_edited": False,
        "reactions": {},
        "created_at": message.created_at.isoformat()
    }

    await manager.broadcast_to_chat_members(member_ids, {
        "type": "new_message",
        "chat_id": chat_id,
        "message": formatted
    })

    return formatted


@router.post("/{chat_id}/messages/{message_id}/react")
async def react_to_message(
    chat_id: int,
    message_id: int,
    data: AddReactionRequest,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db)
):
    if not await ChatService.is_chat_member(db, chat_id, current_user.id):
        raise HTTPException(status_code=403, detail="Нет доступа")

    reaction = await MessageService.add_reaction(db, message_id, current_user.id, data.emoji)

    members_result = await db.execute(
        select(ChatMember).where(ChatMember.chat_id == chat_id)
    )
    members = members_result.scalars().all()
    member_ids = [m.user_id for m in members]

    await manager.broadcast_to_chat_members(member_ids, {
        "type": "reaction",
        "message_id": message_id,
        "emoji": data.emoji,
        "user_id": current_user.id,
        "added": reaction is not None
    })

    return {"status": "ok"}


@router.delete("/{chat_id}/messages/{message_id}")
async def delete_message(
    chat_id: int,
    message_id: int,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db)
):
    success = await MessageService.delete_message(db, message_id, current_user.id)
    if not success:
        raise HTTPException(status_code=403, detail="Нельзя удалить это сообщение")

    members_result = await db.execute(
        select(ChatMember).where(ChatMember.chat_id == chat_id)
    )
    members = members_result.scalars().all()
    member_ids = [m.user_id for m in members]

    await manager.broadcast_to_chat_members(member_ids, {
        "type": "message_deleted",
        "message_id": message_id,
        "chat_id": chat_id
    })

    return {"status": "deleted"}


@router.put("/{chat_id}/messages/{message_id}")
async def edit_message(
    chat_id: int,
    message_id: int,
    data: SendMessageRequest,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db)
):
    message = await MessageService.edit_message(db, message_id, current_user.id, data.content)
    if not message:
        raise HTTPException(status_code=403, detail="Нельзя редактировать")

    members_result = await db.execute(
        select(ChatMember).where(ChatMember.chat_id == chat_id)
    )
    members = members_result.scalars().all()
    member_ids = [m.user_id for m in members]

    await manager.broadcast_to_chat_members(member_ids, {
        "type": "message_edited",
        "message_id": message_id,
        "chat_id": chat_id,
        "content": data.content
    })

    return {"status": "edited"}


def _format_message(message: Message) -> dict:
    reactions_grouped = {}
    for r in (message.reactions or []):
        if r.emoji not in reactions_grouped:
            reactions_grouped[r.emoji] = 0
        reactions_grouped[r.emoji] += 1

    reply_data = None
    if message.reply_to:
        reply_data = {
            "id": message.reply_to.id,
            "content": message.reply_to.content,
            "sender_id": message.reply_to.sender_id,
            "sender_name": (
                message.reply_to.sender.display_name
                if message.reply_to.sender else "Пользователь"
            ),
            "message_type": message.reply_to.message_type
        }

    return {
        "id": message.id,
        "chat_id": message.chat_id,
        "sender_id": message.sender_id,
        "sender_name": message.sender.display_name if message.sender else "Unknown",
        "sender_avatar": message.sender.avatar_url if message.sender else None,
        "content": message.content,
        "message_type": message.message_type,
        "file_url": message.file_url,
        "file_name": message.file_name,
        "file_size": message.file_size,
        "reply_to": reply_data,
        "is_edited": message.is_edited,
        "reactions": reactions_grouped,
        "created_at": message.created_at.isoformat()
    }