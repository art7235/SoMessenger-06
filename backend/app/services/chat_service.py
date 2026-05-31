from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select, and_
from sqlalchemy.orm import selectinload
from app.models.chat import Chat, ChatMember
from app.models.user import User
from typing import Optional, List

class ChatService:

    @staticmethod
    async def get_or_create_private_chat(db: AsyncSession, user1_id: int, user2_id: int) -> Chat:
        members1 = select(ChatMember.chat_id).where(ChatMember.user_id == user1_id)
        members2 = select(ChatMember.chat_id).where(ChatMember.user_id == user2_id)

        result = await db.execute(
            select(Chat).where(
                and_(
                    Chat.is_group == False,
                    Chat.id.in_(members1),
                    Chat.id.in_(members2)
                )
            )
        )
        chat = result.scalar_one_or_none()

        if chat:
            return chat

        chat = Chat(is_group=False, created_by=user1_id)
        db.add(chat)
        await db.flush()

        member1 = ChatMember(chat_id=chat.id, user_id=user1_id)
        member2 = ChatMember(chat_id=chat.id, user_id=user2_id)
        db.add(member1)
        db.add(member2)
        await db.commit()
        await db.refresh(chat)
        return chat

    @staticmethod
    async def create_group_chat(db: AsyncSession, name: str, creator_id: int, member_ids: List[int]) -> Chat:
        chat = Chat(name=name, is_group=True, created_by=creator_id)
        db.add(chat)
        await db.flush()

        creator_member = ChatMember(chat_id=chat.id, user_id=creator_id, is_admin=True)
        db.add(creator_member)

        for uid in member_ids:
            if uid != creator_id:
                member = ChatMember(chat_id=chat.id, user_id=uid)
                db.add(member)

        await db.commit()
        await db.refresh(chat)
        return chat

    @staticmethod
    async def get_user_chats(db: AsyncSession, user_id: int) -> List[Chat]:
        result = await db.execute(
            select(Chat)
            .join(ChatMember, ChatMember.chat_id == Chat.id)
            .where(ChatMember.user_id == user_id)
            .options(selectinload(Chat.members).selectinload(ChatMember.user))
            .options(selectinload(Chat.messages))
        )
        return result.scalars().unique().all()

    @staticmethod
    async def is_chat_member(db: AsyncSession, chat_id: int, user_id: int) -> bool:
        result = await db.execute(
            select(ChatMember).where(
                and_(ChatMember.chat_id == chat_id, ChatMember.user_id == user_id)
            )
        )
        return result.scalar_one_or_none() is not None