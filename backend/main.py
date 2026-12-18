"""
Điểm khởi chạy máy chủ FastAPI cho công cụ MerkleGuard.
Cách chạy: uvicorn backend.main:app --reload --port 8000
"""

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from .routers.audit import router as audit_router
from .routers.merkle import router as merkle_router

app = FastAPI(
    title="MerkleGuard API",
    description="API kiểm tra tính toàn vẹn dữ liệu bằng Merkle Tree & Blockchain (CSE - TLU)",
    version="0.2.0",
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=[
        "http://localhost:5173",
        "http://127.0.0.1:5173",
        "http://localhost:3000",
        "http://127.0.0.1:3000",
    ],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# Module 1: Khởi tạo Cây Merkle & Trích xuất Merkle Proof
app.include_router(merkle_router)

# Module 3: Giám định Toàn vẹn Tệp & Xuất/Kiểm tra Bằng chứng Merkle Proof
app.include_router(audit_router)


@app.get("/api/health", tags=["Health"])
def health_check() -> dict[str, str]:
    return {"status": "ok", "service": "merkleguard-backend"}
