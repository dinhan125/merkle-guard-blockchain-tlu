"""
Các endpoint xử lý Merkle Tree và kiểm tra tính toàn vẹn dữ liệu.
Phụ trách: Thành viên 3
"""

from fastapi import APIRouter

router = APIRouter(prefix="/api/merkle", tags=["Merkle Integrity"])


# TODO (Thành viên 3):
# 1. POST /api/merkle/file        -> Upload 1 tệp, chia chunk, trả về cây Merkle & Root
# 2. POST /api/merkle/multi-files -> Upload nhiều tệp, trả về cây & danh sách Proof
# 3. POST /api/merkle/verify-file -> Đối chiếu tệp nghi ngờ để chỉ ra chunk bị sửa đổi
# 4. POST /api/merkle/verify-proof -> Kiểm tra 1 tệp lẻ kèm merkle_proof.json
