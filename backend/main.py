from fastapi import FastAPI
from fastapi.staticfiles import StaticFiles
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse, JSONResponse
from app.core.database import create_tables
from app.api.routes import auth, users, chats, channels, stickers, ws
from app.core.config import settings
import os

app = FastAPI(
    title="SoMessenger API",
    version="1.0.0"
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# API роуты
app.include_router(auth.router, prefix="/api")
app.include_router(users.router, prefix="/api")
app.include_router(chats.router, prefix="/api")
app.include_router(channels.router, prefix="/api")
app.include_router(stickers.router, prefix="/api")
app.include_router(ws.router)

# Uploads
os.makedirs(settings.UPLOAD_DIR, exist_ok=True)
for sub in ["media", "voice", "files", "avatars"]:
    os.makedirs(os.path.join(settings.UPLOAD_DIR, sub), exist_ok=True)
app.mount("/uploads", StaticFiles(directory=settings.UPLOAD_DIR), name="uploads")

# Frontend static
frontend_dir = os.path.join(os.path.dirname(__file__), "..", "frontend")
frontend_static = os.path.join(frontend_dir, "static")

if os.path.exists(frontend_static):
    app.mount("/static", StaticFiles(directory=frontend_static), name="static")

@app.get("/")
async def serve_index():
    index_path = os.path.join(frontend_dir, "index.html")
    if os.path.exists(index_path):
        return FileResponse(index_path)
    return JSONResponse({"message": "SoMessenger API работает! Фронтенд не найден."})

@app.get("/api/health")
async def health():
    return {"status": "ok", "message": "SoMessenger работает"}

@app.get("/{path:path}")
async def serve_spa(path: str):
    # Не трогаем API запросы
    if path.startswith("api/") or path.startswith("ws"):
        return JSONResponse({"detail": "Not found"}, status_code=404)
    
    # Ищем файл во фронтенде
    file_path = os.path.join(frontend_dir, path)
    if os.path.exists(file_path) and os.path.isfile(file_path):
        return FileResponse(file_path)
    
    # Fallback на index.html
    index_path = os.path.join(frontend_dir, "index.html")
    if os.path.exists(index_path):
        return FileResponse(index_path)
    
    return JSONResponse({"detail": "Not found"}, status_code=404)

@app.on_event("startup")
async def startup():
    await create_tables()
    print("✅ SoMessenger запущен!")
    print(f"📡 API: http://localhost:8000/api")
    print(f"🌐 Фронт: http://localhost:8000")
    print(f"📁 Uploads: {settings.UPLOAD_DIR}")
    print(f"🖥️ Frontend: {frontend_dir}")