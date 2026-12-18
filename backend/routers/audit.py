"""
Các endpoint Giám định Toàn vẹn Tệp & Xuất/Kiểm tra Bằng chứng Merkle Proof.
Phụ trách: Module 3 (Dương Nguyên Anh)
"""

import json
from pathlib import PurePath
from typing import Any, Dict, List, Optional

from fastapi import APIRouter, File, Form, HTTPException, UploadFile

from core.chunker import DEFAULT_CHUNK_SIZE, DataChunk
from core.differ import diff_merkle_trees
from core.hasher import from_hex, hash_internal, hash_leaf, normalize_hex_hash, to_hex
from core.merkle_tree import MerkleTree, ProofStep

from ..schemas import (
    ChunkAuditItemSchema,
    FileAuditResponseSchema,
    MerkleProofSchema,
    ProofVerificationStepSchema,
    VerifyProofResponseSchema,
)

router = APIRouter(prefix="/api/audit", tags=["Module 3 - Integrity Audit & Proof"])

MIN_CHUNK_SIZE = 16
MAX_CHUNK_SIZE = 16 * 1024 * 1024  # 16 MB
MAX_UPLOAD_BYTES = 50 * 1024 * 1024  # 50 MB


def _sanitize_filename(raw_name: Optional[str], fallback: str) -> str:
    if not raw_name:
        return fallback
    cleaned = raw_name.replace("\\", "/")
    name = PurePath(cleaned).name.strip()
    return name or fallback


def _validate_chunk_size(chunk_size: int) -> None:
    if chunk_size < MIN_CHUNK_SIZE or chunk_size > MAX_CHUNK_SIZE:
        raise HTTPException(
            status_code=422,
            detail=(
                f"chunk_size phải nằm trong khoảng [{MIN_CHUNK_SIZE}, {MAX_CHUNK_SIZE}] bytes, "
                f"nhận được {chunk_size}."
            ),
        )


def _check_upload_size(upload: UploadFile) -> int:
    upload.file.seek(0, 2)
    total_bytes = upload.file.tell()
    upload.file.seek(0)
    if total_bytes > MAX_UPLOAD_BYTES:
        raise HTTPException(
            status_code=413,
            detail=f"Kích thước tệp vượt giới hạn cho phép ({MAX_UPLOAD_BYTES // (1024 * 1024)} MB).",
        )
    return total_bytes


@router.post("/verify-file", response_model=FileAuditResponseSchema)
async def audit_compare_files(
    original_file: UploadFile = File(..., description="Tệp gốc chuẩn để đối chiếu"),
    suspect_file: UploadFile = File(..., description="Tệp nghi ngờ cần giám định toàn vẹn"),
    chunk_size: int = Form(DEFAULT_CHUNK_SIZE, description="Kích thước mỗi chunk (bytes)"),
) -> FileAuditResponseSchema:
    """
    Đối chiếu tệp nghi ngờ với tệp gốc theo từng chunk cố định.
    Sử dụng `diff_merkle_trees` (Top-down Pruning) để khoanh vùng chính xác chỉ số `Chunk #i`
    và phạm vi byte (`offsetStart` .. `offsetEnd`) bị sửa đổi, thiếu hoặc chèn thêm.
    """
    _validate_chunk_size(chunk_size)

    try:
        _check_upload_size(original_file)
        _check_upload_size(suspect_file)

        orig_name = _sanitize_filename(original_file.filename, "original_file")
        susp_name = _sanitize_filename(suspect_file.filename, "suspect_file")

        expected_tree = MerkleTree.from_stream(
            original_file.file,
            dataset_name=orig_name,
            chunk_size=chunk_size,
        )
        actual_tree = MerkleTree.from_stream(
            suspect_file.file,
            dataset_name=susp_name,
            chunk_size=chunk_size,
        )
    except HTTPException:
        raise
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    finally:
        await original_file.close()
        await suspect_file.close()

    report = diff_merkle_trees(expected_tree, actual_tree)
    tampered_by_index = {item.index: item for item in report.tampered_blocks}

    exp_leaves = expected_tree.levels[0]
    act_leaves = actual_tree.levels[0]
    total_slots = max(len(exp_leaves), len(act_leaves))

    chunks: List[ChunkAuditItemSchema] = []
    for idx in range(total_slots):
        tampered = tampered_by_index.get(idx)
        if tampered is not None:
            ref_node = exp_leaves[idx] if idx < len(exp_leaves) else act_leaves[idx]
            chunks.append(
                ChunkAuditItemSchema(
                    index=idx,
                    label=tampered.label or ref_node.label or f"chunk #{idx}",
                    status=tampered.status,
                    offsetStart=tampered.offset_start if tampered.offset_start is not None else ref_node.offset_start,
                    offsetEnd=tampered.offset_end if tampered.offset_end is not None else ref_node.offset_end,
                    size=ref_node.size,
                    expectedHash=tampered.expected_hash,
                    actualHash=tampered.actual_hash,
                )
            )
        else:
            exp_node = exp_leaves[idx]
            act_node = act_leaves[idx]
            chunks.append(
                ChunkAuditItemSchema(
                    index=idx,
                    label=exp_node.label or f"chunk #{idx}",
                    status="valid",
                    offsetStart=exp_node.offset_start,
                    offsetEnd=exp_node.offset_end,
                    size=exp_node.size,
                    expectedHash=exp_node.hash_hex,
                    actualHash=act_node.hash_hex,
                )
            )

    return FileAuditResponseSchema(
        algorithm=MerkleTree.ALGORITHM,
        originalFileName=orig_name,
        suspectFileName=susp_name,
        chunkSize=chunk_size,
        isIntact=report.is_intact,
        expectedRoot=report.expected_root,
        actualRoot=report.actual_root,
        expectedLeafCount=report.expected_leaf_count,
        actualLeafCount=report.actual_leaf_count,
        intactCount=report.intact_count,
        tamperedCount=len(report.tampered_blocks),
        nodesCompared=report.nodes_compared,
        chunks=chunks,
    )


@router.post("/export-proof", response_model=MerkleProofSchema)
async def export_single_file_proof(
    file: UploadFile = File(..., description="Tệp tin cần xuất Merkle Proof cho 1 chunk"),
    leaf_index: int = Form(0, ge=0, description="Chỉ số chunk cần xuất bằng chứng"),
    chunk_size: int = Form(DEFAULT_CHUNK_SIZE, description="Kích thước mỗi chunk (bytes)"),
) -> MerkleProofSchema:
    """Xuất tệp bằng chứng `merkle_proof.json` cho một chunk cụ thể của tệp tin."""
    _validate_chunk_size(chunk_size)

    try:
        _check_upload_size(file)
        name = _sanitize_filename(file.filename, "uploaded_file")
        tree = MerkleTree.from_stream(file.file, dataset_name=name, chunk_size=chunk_size)
        if leaf_index >= tree.leaf_count:
            raise HTTPException(
                status_code=400,
                detail=f"leaf_index ({leaf_index}) vượt quá số lượng chunk ({tree.leaf_count}).",
            )
        return MerkleProofSchema(**tree.export_proof_dict(leaf_index))
    except HTTPException:
        raise
    except (ValueError, IndexError) as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    finally:
        await file.close()


@router.post("/export-multi-proof", response_model=MerkleProofSchema)
async def export_multi_file_proof(
    files: List[UploadFile] = File(..., description="Danh sách nhiều tệp (mỗi tệp là 1 nút lá)"),
    leaf_index: int = Form(0, ge=0, description="Chỉ số tệp cần xuất bằng chứng"),
    sort_by_name: bool = Form(False, description="Sắp xếp tệp theo tên trước khi dựng cây"),
) -> MerkleProofSchema:
    """Xuất `merkle_proof.json` cho một tệp thành phần trong bộ dữ liệu đa tệp."""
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

    if leaf_index >= len(loaded):
        raise HTTPException(
            status_code=400,
            detail=f"leaf_index ({leaf_index}) vượt quá số lượng tệp ({len(loaded)}).",
        )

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
    tree = MerkleTree.from_chunks(chunks, chunk_size=None, mode="multi-files")
    return MerkleProofSchema(**tree.export_proof_dict(leaf_index))


@router.post("/verify-proof", response_model=VerifyProofResponseSchema)
async def verify_standalone_proof(
    file: UploadFile = File(..., description="Tệp đơn lẻ hoặc khối dữ liệu cần xác minh"),
    proof_file: Optional[UploadFile] = File(None, description="Tệp merkle_proof.json"),
    proof_json: Optional[str] = Form(None, description="Chuỗi JSON của merkle_proof.json (thay thế proof_file)"),
    expected_root: Optional[str] = Form(None, description="Merkle Root kỳ vọng (ví dụ lấy từ Smart Contract)"),
) -> VerifyProofResponseSchema:
    """
    Xác minh độc lập một tệp tin/khối dữ liệu đi kèm `merkle_proof.json`
    mà không cần giữ toàn bộ các tệp còn lại trong bộ dữ liệu.
    """
    raw_proof_payload: Optional[Dict[str, Any]] = None
    try:
        _check_upload_size(file)
        file_bytes = await file.read()

        if proof_file is not None:
            proof_bytes = await proof_file.read()
            try:
                raw_proof_payload = json.loads(proof_bytes.decode("utf-8"))
            except (UnicodeDecodeError, json.JSONDecodeError) as exc:
                raise HTTPException(status_code=400, detail="Tệp merkle_proof.json không đúng định dạng JSON UTF-8.") from exc
        elif proof_json:
            try:
                raw_proof_payload = json.loads(proof_json)
            except json.JSONDecodeError as exc:
                raise HTTPException(status_code=400, detail="Chuỗi proof_json không đúng định dạng JSON.") from exc
        else:
            raise HTTPException(status_code=400, detail="Cần cung cấp proof_file (merkle_proof.json) hoặc proof_json.")
    finally:
        await file.close()
        if proof_file is not None:
            await proof_file.close()

    if not isinstance(raw_proof_payload, dict):
        raise HTTPException(status_code=400, detail="Nội dung merkle_proof.json phải là một JSON object.")

    try:
        proof_root_hex = normalize_hex_hash(str(raw_proof_payload["merkleRoot"]))
        proof_leaf_hex = normalize_hex_hash(str(raw_proof_payload["leafHash"]))
        raw_steps = raw_proof_payload.get("proof", [])
        if not isinstance(raw_steps, list):
            raise ValueError("Trường `proof` phải là một mảng.")
        parsed_steps = [ProofStep.from_dict(item) for item in raw_steps]
        leaf_index = int(raw_proof_payload.get("leafIndex", 0))
        leaf_label = str(raw_proof_payload.get("leafLabel", _sanitize_filename(file.filename, "leaf")))
        algorithm = str(raw_proof_payload.get("algorithm", MerkleTree.ALGORITHM))

        target_root_hex = (
            normalize_hex_hash(expected_root)
            if expected_root and expected_root.strip()
            else proof_root_hex
        )
    except (KeyError, TypeError, ValueError) as exc:
        raise HTTPException(status_code=400, detail=f"Cấu trúc merkle_proof.json không hợp lệ: {exc}") from exc

    computed_leaf_bytes = hash_leaf(file_bytes)
    computed_leaf_hex = to_hex(computed_leaf_bytes)
    leaf_matches_proof = computed_leaf_hex == proof_leaf_hex

    current_bytes = computed_leaf_bytes
    verification_steps: List[ProofVerificationStepSchema] = []

    for idx, step in enumerate(parsed_steps, start=1):
        sibling_bytes = from_hex(step.sibling_hash)
        if step.is_left:
            next_bytes = hash_internal(sibling_bytes, current_bytes)
        else:
            next_bytes = hash_internal(current_bytes, sibling_bytes)

        verification_steps.append(
            ProofVerificationStepSchema(
                step=idx,
                currentHash=to_hex(current_bytes),
                siblingHash=step.sibling_hash,
                isLeft=step.is_left,
                nextHash=to_hex(next_bytes),
            )
        )
        current_bytes = next_bytes

    computed_root_hex = to_hex(current_bytes)
    root_matches_expected = computed_root_hex == target_root_hex
    is_valid = leaf_matches_proof and root_matches_expected

    return VerifyProofResponseSchema(
        algorithm=algorithm,
        isValid=is_valid,
        leafMatchesProof=leaf_matches_proof,
        rootMatchesExpected=root_matches_expected,
        leafIndex=leaf_index,
        leafLabel=leaf_label,
        computedLeafHash=computed_leaf_hex,
        proofLeafHash=proof_leaf_hex,
        computedRoot=computed_root_hex,
        expectedRoot=target_root_hex,
        proofRoot=proof_root_hex,
        steps=verification_steps,
    )
