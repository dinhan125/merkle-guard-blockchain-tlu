"""
Module đối chiếu hai cây Merkle để định vị chính xác khối/chunk bị sửa đổi.
Phụ trách: Module 1 (Đỗ Đình An)

Hỗ trợ hai chế độ:
1. `diff_trees(expected_leaves, actual_leaves)`: So sánh danh sách mã băm lá.
2. `diff_merkle_trees(expected_tree, actual_tree)`: Duyệt cây từ gốc xuống lá (Top-down Pruning),
   bỏ qua toàn bộ cây con có mã băm khớp nhau để khoanh vùng lỗi với độ phức tạp O(k log N).
"""

from dataclasses import dataclass
from pathlib import Path
from typing import Any, Dict, List, Optional, Sequence

from .chunker import DEFAULT_CHUNK_SIZE
from .hasher import normalize_hex_hash
from .merkle_tree import MerkleTree


@dataclass(frozen=True)
class TamperedBlockInfo:
    index: int
    expected_hash: str
    actual_hash: str
    status: str  # "modified" | "missing" | "added"
    label: Optional[str] = None
    offset_start: Optional[int] = None
    offset_end: Optional[int] = None

    def to_dict(self) -> Dict[str, Any]:
        return {
            "index": self.index,
            "expectedHash": self.expected_hash,
            "actualHash": self.actual_hash,
            "status": self.status,
            "label": self.label,
            "offsetStart": self.offset_start,
            "offsetEnd": self.offset_end,
        }


@dataclass(frozen=True)
class DiffReport:
    is_intact: bool
    expected_root: str
    actual_root: str
    expected_leaf_count: int
    actual_leaf_count: int
    intact_count: int
    tampered_blocks: List[TamperedBlockInfo]
    nodes_compared: int

    def to_dict(self) -> Dict[str, Any]:
        return {
            "isIntact": self.is_intact,
            "expectedRoot": self.expected_root,
            "actualRoot": self.actual_root,
            "expectedLeafCount": self.expected_leaf_count,
            "actualLeafCount": self.actual_leaf_count,
            "intactCount": self.intact_count,
            "tamperedCount": len(self.tampered_blocks),
            "nodesCompared": self.nodes_compared,
            "tamperedBlocks": [item.to_dict() for item in self.tampered_blocks],
        }


def _safe_norm(hash_str: str) -> str:
    try:
        return normalize_hex_hash(hash_str)
    except (TypeError, ValueError):
        return str(hash_str).lower()


def diff_trees(
    expected_leaves: Sequence[str],
    actual_leaves: Sequence[str],
) -> List[TamperedBlockInfo]:
    """
    So sánh danh sách mã băm lá gốc với danh sách mã băm lá cần kiểm tra
    để trả về chính xác các chỉ số khối bị sửa đổi (`modified`), thiếu (`missing`) hoặc chèn thêm (`added`).
    """
    exp_len = len(expected_leaves)
    act_len = len(actual_leaves)
    common_len = min(exp_len, act_len)

    tampered: List[TamperedBlockInfo] = []

    for idx in range(common_len):
        exp_h = _safe_norm(expected_leaves[idx])
        act_h = _safe_norm(actual_leaves[idx])
        if exp_h != act_h:
            tampered.append(
                TamperedBlockInfo(
                    index=idx,
                    expected_hash=exp_h,
                    actual_hash=act_h,
                    status="modified",
                )
            )

    if exp_len > act_len:
        for idx in range(act_len, exp_len):
            tampered.append(
                TamperedBlockInfo(
                    index=idx,
                    expected_hash=_safe_norm(expected_leaves[idx]),
                    actual_hash="",
                    status="missing",
                )
            )
    elif act_len > exp_len:
        for idx in range(exp_len, act_len):
            tampered.append(
                TamperedBlockInfo(
                    index=idx,
                    expected_hash="",
                    actual_hash=_safe_norm(actual_leaves[idx]),
                    status="added",
                )
            )

    return tampered


def diff_merkle_trees(
    expected_tree: MerkleTree,
    actual_tree: MerkleTree,
) -> DiffReport:
    """
    Đối chiếu hai cây Merkle hoàn chỉnh.
    - Nếu số lá bằng nhau: dùng duyệt cây từ gốc xuống lá (Top-down Subtree Pruning)
      để bỏ qua nhánh con nguyên vẹn (O(k log N) phép so sánh).
    - Nếu số lá khác nhau: so sánh đồng bộ và báo đầy đủ modified / missing / added kèm vị trí byte.
    """
    exp_count = expected_tree.leaf_count
    act_count = actual_tree.leaf_count
    nodes_compared = 1

    # Trường hợp tối ưu O(1): 2 Merkle Root giống hệt nhau và cùng số lá
    if expected_tree.root_bytes == actual_tree.root_bytes and exp_count == act_count:
        return DiffReport(
            is_intact=True,
            expected_root=expected_tree.root_hex,
            actual_root=actual_tree.root_hex,
            expected_leaf_count=exp_count,
            actual_leaf_count=act_count,
            intact_count=exp_count,
            tampered_blocks=[],
            nodes_compared=nodes_compared,
        )

    tampered: List[TamperedBlockInfo] = []

    if exp_count == act_count:
        # Duyệt Top-down từ tầng đỉnh xuống tầng lá, cắt tỉa toàn bộ cây con khớp mã băm
        def _traverse(level_idx: int, node_idx: int) -> None:
            nonlocal nodes_compared
            exp_node = expected_tree.levels[level_idx][node_idx]
            act_node = actual_tree.levels[level_idx][node_idx]

            if level_idx == 0:
                if exp_node.hash_bytes != act_node.hash_bytes:
                    tampered.append(
                        TamperedBlockInfo(
                            index=exp_node.index,
                            expected_hash=exp_node.hash_hex,
                            actual_hash=act_node.hash_hex,
                            status="modified",
                            label=exp_node.label,
                            offset_start=exp_node.offset_start,
                            offset_end=exp_node.offset_end,
                        )
                    )
                return

            if exp_node.left_index is not None:
                left_idx = exp_node.left_index
                nodes_compared += 1
                if (
                    expected_tree.levels[level_idx - 1][left_idx].hash_bytes
                    != actual_tree.levels[level_idx - 1][left_idx].hash_bytes
                ):
                    _traverse(level_idx - 1, left_idx)

            if exp_node.right_index is not None:
                right_idx = exp_node.right_index
                nodes_compared += 1
                if (
                    expected_tree.levels[level_idx - 1][right_idx].hash_bytes
                    != actual_tree.levels[level_idx - 1][right_idx].hash_bytes
                ):
                    _traverse(level_idx - 1, right_idx)

        _traverse(expected_tree.height - 1, 0)
        tampered.sort(key=lambda item: item.index)
        intact_count = exp_count - len(tampered)
    else:
        # Số lượng lá thay đổi (tệp bị cắt ngắn hoặc nối thêm dữ liệu)
        common_len = min(exp_count, act_count)
        intact_count = 0
        for idx in range(common_len):
            nodes_compared += 1
            exp_leaf = expected_tree.levels[0][idx]
            act_leaf = actual_tree.levels[0][idx]
            if exp_leaf.hash_bytes != act_leaf.hash_bytes:
                tampered.append(
                    TamperedBlockInfo(
                        index=idx,
                        expected_hash=exp_leaf.hash_hex,
                        actual_hash=act_leaf.hash_hex,
                        status="modified",
                        label=exp_leaf.label,
                        offset_start=exp_leaf.offset_start,
                        offset_end=exp_leaf.offset_end,
                    )
                )
            else:
                intact_count += 1

        if exp_count > act_count:
            for idx in range(act_count, exp_count):
                exp_leaf = expected_tree.levels[0][idx]
                tampered.append(
                    TamperedBlockInfo(
                        index=idx,
                        expected_hash=exp_leaf.hash_hex,
                        actual_hash="",
                        status="missing",
                        label=exp_leaf.label,
                        offset_start=exp_leaf.offset_start,
                        offset_end=exp_leaf.offset_end,
                    )
                )
        else:
            for idx in range(exp_count, act_count):
                act_leaf = actual_tree.levels[0][idx]
                tampered.append(
                    TamperedBlockInfo(
                        index=idx,
                        expected_hash="",
                        actual_hash=act_leaf.hash_hex,
                        status="added",
                        label=act_leaf.label,
                        offset_start=act_leaf.offset_start,
                        offset_end=act_leaf.offset_end,
                    )
                )

    return DiffReport(
        is_intact=len(tampered) == 0 and expected_tree.root_bytes == actual_tree.root_bytes,
        expected_root=expected_tree.root_hex,
        actual_root=actual_tree.root_hex,
        expected_leaf_count=exp_count,
        actual_leaf_count=act_count,
        intact_count=intact_count,
        tampered_blocks=tampered,
        nodes_compared=nodes_compared,
    )


def diff_files(
    original_path: str | Path,
    suspect_path: str | Path,
    chunk_size: int = DEFAULT_CHUNK_SIZE,
) -> DiffReport:
    """Dựng cây Merkle cho 2 tệp tin và khoanh vùng chính xác các chunk bị thay đổi."""
    expected_tree = MerkleTree.from_file(original_path, chunk_size=chunk_size)
    actual_tree = MerkleTree.from_file(suspect_path, chunk_size=chunk_size)
    return diff_merkle_trees(expected_tree, actual_tree)
