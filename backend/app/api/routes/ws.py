from fastapi import APIRouter, WebSocket, WebSocketDisconnect, Query
from app.websocket.manager import manager
from app.core.security import decode_token
from app.core.database import AsyncSessionLocal
from app.services.user_service import UserService
import json

router = APIRouter()

@router.websocket("/ws")
async def websocket_endpoint(websocket: WebSocket, token: str = Query(...)):
    payload = decode_token(token)
    if not payload:
        await websocket.close(code=4001)
        return

    user_id = int(payload["sub"])

    async with AsyncSessionLocal() as db:
        await UserService.update_online_status(db, user_id, True)

    await manager.connect(websocket, user_id)

    try:
        while True:
            data = await websocket.receive_text()
            try:
                msg = json.loads(data)
                if msg.get("type") == "ping":
                    await websocket.send_text(json.dumps({"type": "pong"}))
                elif msg.get("type") == "typing":
                    chat_id = msg.get("chat_id")
                    member_ids = msg.get("member_ids", [])
                    await manager.broadcast_to_chat_members(member_ids, {
                        "type": "typing",
                        "user_id": user_id,
                        "chat_id": chat_id
                    })
            except Exception:
                pass
    except WebSocketDisconnect:
        manager.disconnect(websocket, user_id)
        async with AsyncSessionLocal() as db:
            await UserService.update_online_status(db, user_id, False)