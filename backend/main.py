"""
Điểm khởi chạy máy chủ FastAPI cho công cụ MerkleGuard.
Phụ trách: Thành viên 3
Cách chạy: uvicorn backend.main:app --reload --port 8000
"""

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from .routers.merkle import router as merkle_router

app = FastAPI(
    title="MerkleGuard API",
    description="API kiểm tra tính toàn vẹn dữ liệu bằng Merkle Tree & Blockchain (CSE - TLU)",
    version="0.1.0",
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://localhost:5173", "http://127.0.0.1:5173"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(merkle_router)


@app.get("/api/health", tags=["Health"])
def health_check() -> dict[str, str]:
    return {"status": "ok", "service": "merkleguard-backend"}
