"""
Các endpoint khởi tạo Cây Merkle & trích xuất đường dẫn Merkle Proof.
Phụ trách: Module 1 (Đỗ Đình An)

Lưu ý chống xung đột Git:
- Module 1 phụ trách các endpoint dựng cây và trích xuất bằng chứng trong tệp này.
- Module 3 (Dương Nguyên Anh) thêm các endpoint giám định đối chiếu tệp (`verify-file`, `verify-proof`)
  tại tệp riêng `backend/routers/audit.py` rồi đăng ký vào `backend/main.py`.
"""

from pathlib import PurePath
from typing import List

from fastapi import APIRouter, File, Form, HTTPException, UploadFile

from core.chunker import DEFAULT_CHUNK_SIZE, DataChunk
from core.merkle_tree import MerkleTree

from ..schemas import (
    BuildTextBlocksRequest,
    MerkleProofWithTraceSchema,
    MerkleTreeResponseSchema,
    ProofFromLeavesRequest,
)

router = APIRouter(prefix="/api/merkle", tags=["Module 1 - Merkle Tree Builder"])

MIN_CHUNK_SIZE = 16
MAX_CHUNK_SIZE = 16 * 1024 * 1024  # 16 MB
MAX_UPLOAD_BYTES = 50 * 1024 * 1024  # 50 MB bảo vệ bộ nhớ API
MAX_VISUAL_LEAVES = 512  # Ngưỡng hiển thị trực tiếp toàn bộ nút lên sơ đồ cây


def _sanitize_filename(raw_name: str | None, fallback: str) -> str:
    if not raw_name:
        return fallback
    cleaned = raw_name.replace("\\", "/")
    name = PurePath(cleaned).name.strip()
    return name or fallback


def _validate_chunk_size_param(chunk_size: int) -> None:
    if chunk_size < MIN_CHUNK_SIZE or chunk_size > MAX_CHUNK_SIZE:
        raise HTTPException(
            status_code=422,
            detail=(
                f"chunk_size phải nằm trong khoảng [{MIN_CHUNK_SIZE}, {MAX_CHUNK_SIZE}] bytes, "
                f"nhận được {chunk_size}."
            ),
        )


@router.post("/file", response_model=MerkleTreeResponseSchema)
async def build_tree_from_file(
    file: UploadFile = File(..., description="Tệp bất kỳ cần chia chunk và dựng cây Merkle"),
    chunk_size: int = Form(DEFAULT_CHUNK_SIZE, description="Kích thước mỗi chunk (bytes)"),
) -> MerkleTreeResponseSchema:
    """
    Nhận 1 tệp tin tải lên, chia theo luồng thành các chunk kích thước `chunk_size` bytes,
    dựng cây Merkle chuẩn SHA-256 (0x00/0x01, Promote Odd Node) và trả về cấu trúc cây JSON.
    """
    _validate_chunk_size_param(chunk_size)

    try:
        # Kiểm tra kích thước tệp an toàn trước khi băm theo luồng
        file.file.seek(0, 2)
        total_bytes = file.file.tell()
        file.file.seek(0)
        if total_bytes > MAX_UPLOAD_BYTES:
            raise HTTPException(
                status_code=413,
                detail=f"Kích thước tệp vượt giới hạn cho phép ({MAX_UPLOAD_BYTES // (1024 * 1024)} MB).",
            )

        dataset_name = _sanitize_filename(file.filename, "uploaded_file")
        tree = MerkleTree.from_stream(
            file.file,
            dataset_name=dataset_name,
            chunk_size=chunk_size,
        )
        return MerkleTreeResponseSchema(**tree.to_dict(max_visual_leaves=MAX_VISUAL_LEAVES))
    except HTTPException:
        raise
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    finally:
        await file.close()


@router.post("/multi-files", response_model=MerkleTreeResponseSchema)
async def build_tree_from_multi_files(
    files: List[UploadFile] = File(..., description="Danh sách nhiều tệp tin (mỗi tệp là 1 nút lá)"),
    sort_by_name: bool = Form(False, description="Sắp xếp các tệp theo tên trước khi dựng cây"),
    dataset_name: str = Form("multi-file-dataset", description="Tên bộ dữ liệu"),
) -> MerkleTreeResponseSchema:
    """
    Nhận danh sách nhiều tệp tin, mỗi tệp đóng vai trò một nút lá độc lập trong cây Merkle.
    """
    if not files:
        raise HTTPException(status_code=400, detail="Cần tải lên ít nhất 1 tệp tin.")

    loaded: List[tuple[str, bytes]] = []
    accumulated_bytes = 0
    try:
        for idx, upload in enumerate(files):
            raw = await upload.read()
            accumulated_bytes += len(raw)
            if accumulated_bytes > MAX_UPLOAD_BYTES:
                raise HTTPException(
                    status_code=413,
                    detail=f"Tổng dung lượng các tệp vượt giới hạn ({MAX_UPLOAD_BYTES // (1024 * 1024)} MB).",
                )
            label = _sanitize_filename(upload.filename, f"file_{idx}")
            loaded.append((label, raw))
    finally:
        for upload in files:
            await upload.close()

    if sort_by_name:
        loaded.sort(key=lambda item: item[0].lower())

    chunks = [
        DataChunk(
            index=idx,
            offset_start=0,
            offset_end=len(raw),
            data=raw,
            label=label,
        )
        for idx, (label, raw) in enumerate(loaded)
    ]

    tree = MerkleTree.from_chunks(
        chunks,
        chunk_size=None,
        mode="multi-files",
        dataset_name=dataset_name.strip() or "multi-file-dataset",
    )
    return MerkleTreeResponseSchema(**tree.to_dict(max_visual_leaves=MAX_VISUAL_LEAVES))


@router.post("/blocks", response_model=MerkleTreeResponseSchema)
def build_tree_from_text_blocks(
    payload: BuildTextBlocksRequest,
) -> MerkleTreeResponseSchema:
    """
    Dựng cây Merkle trực tiếp từ danh sách khối văn bản UTF-8.
    Rất thuận tiện để kiểm thử nhanh Golden Test Vector ["Block_A", "Block_B", "Block_C"].
    """
    if payload.labels is not None and len(payload.labels) != len(payload.blocks):
        raise HTTPException(
            status_code=422,
            detail="Số lượng nhãn (labels) phải bằng số lượng khối văn bản (blocks).",
        )

    encoded_blocks = [item.encode("utf-8") for item in payload.blocks]
    resolved_labels = payload.labels or [
        (item if 0 < len(item) <= 32 else f"Block #{idx}")
        for idx, item in enumerate(payload.blocks)
    ]

    try:
        tree = MerkleTree(
            blocks=encoded_blocks,
            labels=resolved_labels,
            chunk_size=None,
            mode="blocks",
            dataset_name=payload.datasetName.strip() or "text-blocks",
        )
        return MerkleTreeResponseSchema(**tree.to_dict(max_visual_leaves=MAX_VISUAL_LEAVES))
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc


@router.post("/proof", response_model=MerkleProofWithTraceSchema)
def generate_proof_from_leaves(
    payload: ProofFromLeavesRequest,
) -> MerkleProofWithTraceSchema:
    """
    Khôi phục cây từ danh sách mã băm tầng lá để trích xuất tệp `merkle_proof.json` chuẩn
    kèm thông tin `trace` (Active Path + Sibling Path) phục vụ tô sáng trên Tree Visualizer.
    """
    try:
        tree = MerkleTree.from_leaf_hashes(
            leaf_hashes=payload.leafHashes,
            labels=payload.labels,
        )
        trace_payload = tree.get_proof_trace(payload.leafIndex)
        return MerkleProofWithTraceSchema(**trace_payload)
    except (ValueError, IndexError) as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
