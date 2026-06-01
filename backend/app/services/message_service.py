from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select
from sqlalchemy.orm import selectinload
from app.models.message import Message
from app.models.reaction import Reaction
from typing import Optional, List

class MessageService:

    @staticmethod
    async def create_message(
        db: AsyncSession,
        chat_id: int,
        sender_id: int,
        content: Optional[str] = None,
        message_type: str = "text",
        file_url: Optional[str] = None,
        file_name: Optional[str] = None,
        file_size: Optional[int] = None,
        reply_to_id: Optional[int] = None
    ) -> Message:
        message = Message(
            chat_id=chat_id,
            sender_id=sender_id,
            content=content,
            message_type=message_type,
            file_url=file_url,
            file_name=file_name,
            file_size=file_size,
            reply_to_id=reply_to_id
        )
        db.add(message)
        await db.commit()
        await db.refresh(message)
        return message

    @staticmethod
    async def get_chat_messages(db: AsyncSession, chat_id: int, limit: int = 50, offset: int = 0) -> List[Message]:
        result = await db.execute(
            select(Message)
            .where(Message.chat_id == chat_id, Message.is_deleted == False)
            .options(selectinload(Message.sender))
            .options(selectinload(Message.reactions))
            .options(selectinload(Message.reply_to).selectinload(Message.sender))
            .order_by(Message.created_at.asc())
            .limit(limit)
            .offset(offset)
        )
        return result.scalars().all()

    @staticmethod
    async def add_reaction(db: AsyncSession, message_id: int, user_id: int, emoji: str) -> Reaction:
        existing = await db.execute(
            select(Reaction).where(
                Reaction.message_id == message_id,
                Reaction.user_id == user_id,
                Reaction.emoji == emoji
            )
        )
        reaction = existing.scalar_one_or_none()

        if reaction:
            await db.delete(reaction)
            await db.commit()
            return None

        reaction = Reaction(message_id=message_id, user_id=user_id, emoji=emoji)
        db.add(reaction)
        await db.commit()
        await db.refresh(reaction)
        return reaction

    @staticmethod
    async def delete_message(db: AsyncSession, message_id: int, user_id: int) -> bool:
        result = await db.execute(select(Message).where(Message.id == message_id))
        message = result.scalar_one_or_none()
        if message and message.sender_id == user_id:
            message.is_deleted = True
            await db.commit()
            return True
        return False

    @staticmethod
    async def edit_message(db: AsyncSession, message_id: int, user_id: int, new_content: str) -> Optional[Message]:
        from datetime import datetime
        result = await db.execute(select(Message).where(Message.id == message_id))
        message = result.scalar_one_or_none()
        if message and message.sender_id == user_id:
            message.content = new_content
            message.is_edited = True
            message.edited_at = datetime.utcnow()
            await db.commit()
            await db.refresh(message)
            return message
        return None