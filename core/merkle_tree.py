"""
Cấu trúc dữ liệu Cây Merkle (Merkle Tree) và Bằng chứng bao hàm (Merkle Proof).
Phụ trách: Module 1 (Đỗ Đình An)

Tuân thủ tuyệt đối Quy ước kỹ thuật chung (Mục 3 README.md):
- Thuật toán: SHA-256
- Leaf Node: SHA256(0x00 || data)
- Internal Node: SHA256(0x01 || left_bytes32 || right_bytes32)
- Odd-node Handling: Promote Odd Node (đẩy nguyên nút lẻ lên tầng kế tiếp)
"""

from dataclasses import dataclass
from pathlib import Path
from typing import Any, BinaryIO, Dict, Iterable, List, Optional, Sequence, Union

from .chunker import (
    DEFAULT_CHUNK_SIZE,
    DataChunk,
    blocks_from_directory,
    blocks_from_files,
    chunk_bytes,
    chunk_file,
    chunk_stream,
)
from .hasher import (
    from_hex,
    hash_internal,
    hash_leaf,
    normalize_hex_hash,
    short_hash,
    to_hex,
)


@dataclass(frozen=True)
class ProofStep:
    sibling_hash: str  # Chuỗi hex chữ thường có tiền tố 0x
    is_left: bool      # True nếu nút anh em nằm bên trái, False nếu nằm bên phải

    def to_dict(self) -> Dict[str, Any]:
        return {
            "siblingHash": self.sibling_hash,
            "isLeft": self.is_left,
        }

    @classmethod
    def from_dict(cls, data: Dict[str, Any]) -> "ProofStep":
        sibling_raw = data.get("siblingHash", data.get("sibling_hash"))
        is_left_raw = data.get("isLeft", data.get("is_left"))
        if not isinstance(sibling_raw, str) or not isinstance(is_left_raw, bool):
            raise ValueError(f"Bước ProofStep không hợp lệ: {data!r}")
        return cls(sibling_hash=normalize_hex_hash(sibling_raw), is_left=is_left_raw)


@dataclass(frozen=True)
class LeafMetadata:
    index: int
    label: str
    hash_hex: str
    offset_start: Optional[int] = None
    offset_end: Optional[int] = None
    size: Optional[int] = None

    def to_dict(self) -> Dict[str, Any]:
        return {
            "index": self.index,
            "label": self.label,
            "hash": self.hash_hex,
            "shortHash": short_hash(self.hash_hex),
            "offsetStart": self.offset_start,
            "offsetEnd": self.offset_end,
            "size": self.size,
        }


@dataclass(frozen=True)
class MerkleNode:
    level: int
    index: int
    hash_bytes: bytes
    left_index: Optional[int] = None
    right_index: Optional[int] = None
    promoted: bool = False
    label: Optional[str] = None
    offset_start: Optional[int] = None
    offset_end: Optional[int] = None
    size: Optional[int] = None

    @property
    def hash_hex(self) -> str:
        return to_hex(self.hash_bytes)

    @property
    def node_id(self) -> str:
        return f"L{self.level}-N{self.index}"

    def to_dict(self) -> Dict[str, Any]:
        return {
            "id": self.node_id,
            "level": self.level,
            "index": self.index,
            "hash": self.hash_hex,
            "shortHash": short_hash(self.hash_hex),
            "leftIndex": self.left_index,
            "rightIndex": self.right_index,
            "promoted": self.promoted,
            "label": self.label,
            "offsetStart": self.offset_start,
            "offsetEnd": self.offset_end,
            "size": self.size,
        }


class MerkleTree:
    """
    Cây Merkle nhị phân chuẩn SHA-256 kèm Domain Separation (0x00 / 0x01)
    và quy tắc Promote Odd Node.
    """

    ALGORITHM = "SHA-256"

    def __init__(
        self,
        blocks: Sequence[Union[bytes, DataChunk]],
        labels: Optional[Sequence[str]] = None,
        chunk_size: Optional[int] = None,
        mode: str = "blocks",
        dataset_name: Optional[str] = None,
        _precomputed_leaves: Optional[List[MerkleNode]] = None,
    ) -> None:
        self.chunk_size = chunk_size
        self.mode = mode
        self.dataset_name = dataset_name or "dataset"

        if _precomputed_leaves is not None:
            if not _precomputed_leaves:
                raise ValueError("Không thể dựng cây Merkle từ danh sách lá rỗng.")
            leaf_nodes = _precomputed_leaves
        else:
            if isinstance(blocks, (bytes, bytearray, memoryview, str)):
                raise TypeError(
                    "Tham số `blocks` phải là danh sách các khối (ví dụ: [b'Block_A']), không truyền trực tiếp 1 chuỗi/bytes đơn."
                )
            blocks_list = list(blocks)
            if not blocks_list:
                raise ValueError("Không thể dựng cây Merkle từ danh sách khối rỗng.")
            if labels is not None and len(labels) != len(blocks_list):
                raise ValueError("Số lượng nhãn (labels) phải khớp số lượng khối dữ liệu.")

            leaf_nodes = []
            for idx, item in enumerate(blocks_list):
                if isinstance(item, DataChunk):
                    raw = item.data
                    label = labels[idx] if labels is not None else item.label
                    offset_start = item.offset_start
                    offset_end = item.offset_end
                    size = item.size
                elif isinstance(item, (bytes, bytearray, memoryview)):
                    raw = bytes(item)
                    label = labels[idx] if labels is not None else f"Block #{idx}"
                    offset_start = None
                    offset_end = None
                    size = len(raw)
                else:
                    raise TypeError(
                        f"Phần tử thứ {idx} phải là bytes hoặc DataChunk, nhận được {type(item).__name__}."
                    )

                digest = hash_leaf(raw)
                leaf_nodes.append(
                    MerkleNode(
                        level=0,
                        index=idx,
                        hash_bytes=digest,
                        left_index=None,
                        right_index=None,
                        promoted=False,
                        label=label,
                        offset_start=offset_start,
                        offset_end=offset_end,
                        size=size,
                    )
                )

        self.levels: List[List[MerkleNode]] = self._build_levels(leaf_nodes)

    @staticmethod
    def _build_levels(leaf_nodes: List[MerkleNode]) -> List[List[MerkleNode]]:
        levels: List[List[MerkleNode]] = [leaf_nodes]
        current = leaf_nodes
        level_num = 0

        while len(current) > 1:
            next_level: List[MerkleNode] = []
            level_num += 1
            parent_idx = 0

            for i in range(0, len(current), 2):
                left_node = current[i]
                if i + 1 < len(current):
                    right_node = current[i + 1]
                    parent_hash = hash_internal(left_node.hash_bytes, right_node.hash_bytes)
                    next_level.append(
                        MerkleNode(
                            level=level_num,
                            index=parent_idx,
                            hash_bytes=parent_hash,
                            left_index=i,
                            right_index=i + 1,
                            promoted=False,
                        )
                    )
                else:
                    # Quy tắc Promote Odd Node: đẩy nguyên mã băm nút lẻ lên tầng trên
                    next_level.append(
                        MerkleNode(
                            level=level_num,
                            index=parent_idx,
                            hash_bytes=left_node.hash_bytes,
                            left_index=i,
                            right_index=None,
                            promoted=True,
                            label=left_node.label,
                        )
                    )
                parent_idx += 1

            levels.append(next_level)
            current = next_level

        return levels

    @classmethod
    def from_chunks(
        cls,
        chunks: Iterable[DataChunk],
        chunk_size: Optional[int] = None,
        mode: str = "file",
        dataset_name: Optional[str] = None,
    ) -> "MerkleTree":
        """Dựng cây trực tiếp từ iterator DataChunk (băm ngay từng chunk, không giữ byte gốc trong RAM)."""
        leaf_nodes: List[MerkleNode] = []
        for idx, chunk in enumerate(chunks):
            leaf_nodes.append(
                MerkleNode(
                    level=0,
                    index=idx,
                    hash_bytes=hash_leaf(chunk.data),
                    left_index=None,
                    right_index=None,
                    promoted=False,
                    label=chunk.label,
                    offset_start=chunk.offset_start,
                    offset_end=chunk.offset_end,
                    size=chunk.size,
                )
            )
        return cls(
            blocks=[],
            chunk_size=chunk_size,
            mode=mode,
            dataset_name=dataset_name,
            _precomputed_leaves=leaf_nodes,
        )

    @classmethod
    def from_file(
        cls,
        file_path: str | Path,
        chunk_size: int = DEFAULT_CHUNK_SIZE,
    ) -> "MerkleTree":
        path = Path(file_path)
        return cls.from_chunks(
            chunk_file(path, chunk_size=chunk_size),
            chunk_size=chunk_size,
            mode="file",
            dataset_name=path.name,
        )

    @classmethod
    def from_stream(
        cls,
        stream: BinaryIO,
        dataset_name: str = "uploaded_file",
        chunk_size: int = DEFAULT_CHUNK_SIZE,
    ) -> "MerkleTree":
        return cls.from_chunks(
            chunk_stream(stream, chunk_size=chunk_size, label_prefix=dataset_name),
            chunk_size=chunk_size,
            mode="file",
            dataset_name=dataset_name,
        )

    @classmethod
    def from_bytes(
        cls,
        data: bytes,
        dataset_name: str = "data",
        chunk_size: int = DEFAULT_CHUNK_SIZE,
    ) -> "MerkleTree":
        return cls.from_chunks(
            chunk_bytes(data, chunk_size=chunk_size, label_prefix=dataset_name),
            chunk_size=chunk_size,
            mode="file",
            dataset_name=dataset_name,
        )

    @classmethod
    def from_files(
        cls,
        file_paths: Sequence[str | Path],
        dataset_name: str = "multi-files",
        base_dir: Optional[str | Path] = None,
    ) -> "MerkleTree":
        chunks = blocks_from_files(file_paths, base_dir=base_dir)
        return cls.from_chunks(
            chunks,
            chunk_size=None,
            mode="multi-files",
            dataset_name=dataset_name,
        )

    @classmethod
    def from_directory(
        cls,
        dir_path: str | Path,
        recursive: bool = True,
    ) -> "MerkleTree":
        path = Path(dir_path)
        chunks = blocks_from_directory(path, recursive=recursive)
        return cls.from_chunks(
            chunks,
            chunk_size=None,
            mode="multi-files",
            dataset_name=path.name,
        )

    @classmethod
    def from_leaf_hashes(
        cls,
        leaf_hashes: Sequence[Union[str, bytes]],
        labels: Optional[Sequence[str]] = None,
        chunk_size: Optional[int] = None,
        mode: str = "hashes",
        dataset_name: str = "dataset",
    ) -> "MerkleTree":
        """Khôi phục đầy đủ cây Merkle & tạo Proof trực tiếp từ danh sách mã băm nút lá."""
        if not leaf_hashes:
            raise ValueError("Danh sách mã băm nút lá không được rỗng.")
        if labels is not None and len(labels) != len(leaf_hashes):
            raise ValueError("Số lượng nhãn phải khớp số lượng mã băm lá.")

        leaf_nodes: List[MerkleNode] = []
        for idx, item in enumerate(leaf_hashes):
            if isinstance(item, str):
                raw = from_hex(normalize_hex_hash(item))
            elif isinstance(item, (bytes, bytearray, memoryview)):
                raw = bytes(item)
                if len(raw) != 32:
                    raise ValueError(f"Mã băm lá thứ {idx} phải dài đúng 32 bytes.")
            else:
                raise TypeError(f"Mã băm lá thứ {idx} phải là str hoặc bytes.")

            label = labels[idx] if labels is not None else f"Leaf #{idx}"
            leaf_nodes.append(
                MerkleNode(
                    level=0,
                    index=idx,
                    hash_bytes=raw,
                    left_index=None,
                    right_index=None,
                    promoted=False,
                    label=label,
                )
            )

        return cls(
            blocks=[],
            chunk_size=chunk_size,
            mode=mode,
            dataset_name=dataset_name,
            _precomputed_leaves=leaf_nodes,
        )

    @property
    def root_node(self) -> MerkleNode:
        return self.levels[-1][0]

    @property
    def root_bytes(self) -> bytes:
        return self.root_node.hash_bytes

    @property
    def root_hex(self) -> str:
        return self.root_node.hash_hex

    @property
    def leaf_nodes(self) -> List[MerkleNode]:
        return self.levels[0]

    @property
    def leaf_hashes(self) -> List[str]:
        return [node.hash_hex for node in self.levels[0]]

    @property
    def leaf_count(self) -> int:
        return len(self.levels[0])

    @property
    def height(self) -> int:
        return len(self.levels)

    @property
    def leaves_metadata(self) -> List[LeafMetadata]:
        return [
            LeafMetadata(
                index=node.index,
                label=node.label or f"Leaf #{node.index}",
                hash_hex=node.hash_hex,
                offset_start=node.offset_start,
                offset_end=node.offset_end,
                size=node.size,
            )
            for node in self.levels[0]
        ]

    def _validate_leaf_index(self, leaf_index: int) -> None:
        if isinstance(leaf_index, bool) or not isinstance(leaf_index, int):
            raise TypeError("leaf_index phải là số nguyên.")
        if leaf_index < 0 or leaf_index >= self.leaf_count:
            raise IndexError(
                f"leaf_index={leaf_index} vượt phạm vi hợp lệ [0, {self.leaf_count - 1}]."
            )

    def get_proof(self, leaf_index: int) -> List[ProofStep]:
        """Sinh danh sách ProofStep từ nút lá `leaf_index` lên tới Merkle Root."""
        self._validate_leaf_index(leaf_index)
        proof: List[ProofStep] = []
        idx = leaf_index

        for level_idx in range(len(self.levels) - 1):
            level = self.levels[level_idx]
            is_right_child = (idx % 2) == 1

            if is_right_child:
                sibling = level[idx - 1]
                proof.append(ProofStep(sibling_hash=sibling.hash_hex, is_left=True))
            else:
                if idx + 1 < len(level):
                    sibling = level[idx + 1]
                    proof.append(ProofStep(sibling_hash=sibling.hash_hex, is_left=False))
                # Nếu không có nút bên phải (nút lẻ được promote), không thêm bước băm ở tầng này

            idx //= 2

        return proof

    def get_proof_trace(self, leaf_index: int) -> Dict[str, Any]:
        """
        Trả về đầy đủ thông tin đường dẫn xác thực (Active Path + Sibling Path + công thức từng bước)
        phục vụ tô sáng tương tác trên Tree Visualizer.
        """
        self._validate_leaf_index(leaf_index)
        leaf = self.levels[0][leaf_index]
        idx = leaf_index

        active_node_ids: List[str] = [leaf.node_id]
        sibling_node_ids: List[str] = []
        promoted_node_ids: List[str] = []
        proof_steps: List[Dict[str, Any]] = []
        computation_steps: List[Dict[str, Any]] = []

        for level_idx in range(len(self.levels) - 1):
            level = self.levels[level_idx]
            next_level = self.levels[level_idx + 1]
            parent_idx = idx // 2
            parent_node = next_level[parent_idx]
            current_node = level[idx]

            is_right_child = (idx % 2) == 1
            if is_right_child:
                sibling_node = level[idx - 1]
                sibling_node_ids.append(sibling_node.node_id)
                step_num = len(proof_steps)
                proof_steps.append(
                    {
                        "siblingHash": sibling_node.hash_hex,
                        "isLeft": True,
                    }
                )
                computation_steps.append(
                    {
                        "step": step_num + 1,
                        "level": level_idx,
                        "action": "hash_internal",
                        "siblingNodeId": sibling_node.node_id,
                        "siblingIndex": sibling_node.index,
                        "siblingHash": sibling_node.hash_hex,
                        "isLeft": True,
                        "leftHash": sibling_node.hash_hex,
                        "rightHash": current_node.hash_hex,
                        "parentNodeId": parent_node.node_id,
                        "parentHash": parent_node.hash_hex,
                    }
                )
            elif idx + 1 < len(level):
                sibling_node = level[idx + 1]
                sibling_node_ids.append(sibling_node.node_id)
                step_num = len(proof_steps)
                proof_steps.append(
                    {
                        "siblingHash": sibling_node.hash_hex,
                        "isLeft": False,
                    }
                )
                computation_steps.append(
                    {
                        "step": step_num + 1,
                        "level": level_idx,
                        "action": "hash_internal",
                        "siblingNodeId": sibling_node.node_id,
                        "siblingIndex": sibling_node.index,
                        "siblingHash": sibling_node.hash_hex,
                        "isLeft": False,
                        "leftHash": current_node.hash_hex,
                        "rightHash": sibling_node.hash_hex,
                        "parentNodeId": parent_node.node_id,
                        "parentHash": parent_node.hash_hex,
                    }
                )
            else:
                promoted_node_ids.append(parent_node.node_id)
                computation_steps.append(
                    {
                        "step": None,
                        "level": level_idx,
                        "action": "promote",
                        "siblingNodeId": None,
                        "siblingIndex": None,
                        "siblingHash": None,
                        "isLeft": None,
                        "leftHash": current_node.hash_hex,
                        "rightHash": None,
                        "parentNodeId": parent_node.node_id,
                        "parentHash": parent_node.hash_hex,
                    }
                )

            active_node_ids.append(parent_node.node_id)
            idx = parent_idx

        return {
            "algorithm": self.ALGORITHM,
            "leafIndex": leaf_index,
            "leafLabel": leaf.label or f"Leaf #{leaf_index}",
            "leafHash": leaf.hash_hex,
            "merkleRoot": self.root_hex,
            "proof": proof_steps,
            "trace": {
                "selectedNodeId": leaf.node_id,
                "activeNodeIds": active_node_ids,
                "siblingNodeIds": sibling_node_ids,
                "promotedNodeIds": promoted_node_ids,
                "steps": computation_steps,
            },
        }

    def export_proof_dict(self, leaf_index: int) -> Dict[str, Any]:
        """Xuất bằng chứng Merkle Proof theo đúng định dạng JSON chuẩn tại Mục 3.3 README.md."""
        self._validate_leaf_index(leaf_index)
        leaf = self.levels[0][leaf_index]
        proof = self.get_proof(leaf_index)
        return {
            "algorithm": self.ALGORITHM,
            "leafIndex": leaf_index,
            "leafLabel": leaf.label or f"Leaf #{leaf_index}",
            "leafHash": leaf.hash_hex,
            "merkleRoot": self.root_hex,
            "proof": [step.to_dict() for step in proof],
        }

    @staticmethod
    def verify_proof(
        leaf_hash_hex: str,
        proof: Sequence[Union[ProofStep, Dict[str, Any]]],
        expected_root_hex: str,
    ) -> bool:
        """
        Xác thực Merkle Proof theo đúng thuật toán đối xứng với hàm Solidity `verifyInclusionProof`.
        Trả về False an toàn nếu mã băm hoặc định dạng bằng chứng sai/bị làm hỏng.
        """
        try:
            computed = from_hex(normalize_hex_hash(leaf_hash_hex))
            expected_root = from_hex(normalize_hex_hash(expected_root_hex))

            for raw_step in proof:
                step = (
                    raw_step
                    if isinstance(raw_step, ProofStep)
                    else ProofStep.from_dict(raw_step)
                )
                sibling = from_hex(normalize_hex_hash(step.sibling_hash))
                if step.is_left:
                    computed = hash_internal(sibling, computed)
                else:
                    computed = hash_internal(computed, sibling)

            return computed == expected_root
        except (TypeError, ValueError, KeyError):
            return False

    @classmethod
    def verify_data_proof(
        cls,
        data: bytes,
        proof: Sequence[Union[ProofStep, Dict[str, Any]]],
        expected_root_hex: str,
    ) -> bool:
        """Băm dữ liệu thô thành nút lá rồi xác thực với Merkle Proof và Merkle Root kỳ vọng."""
        if not isinstance(data, (bytes, bytearray, memoryview)):
            return False
        leaf_hex = to_hex(hash_leaf(bytes(data)))
        return cls.verify_proof(leaf_hex, proof, expected_root_hex)

    def to_dict(
        self,
        max_visual_leaves: Optional[int] = None,
    ) -> Dict[str, Any]:
        """
        Xuất toàn bộ cây Merkle dưới dạng JSON phục vụ lưu manifest và vẽ sơ đồ cây trên Frontend.
        Nếu `max_visual_leaves` được thiết lập và `leaf_count > max_visual_leaves`,
        trường `levels` sẽ được bỏ trống kèm cờ `visualTruncated=True` để tránh nặng JSON.
        """
        visual_truncated = (
            max_visual_leaves is not None and self.leaf_count > max_visual_leaves
        )
        levels_payload: List[List[Dict[str, Any]]] = (
            []
            if visual_truncated
            else [[node.to_dict() for node in level] for level in self.levels]
        )

        total_size = sum(
            (node.size or 0) for node in self.levels[0] if node.size is not None
        )

        return {
            "algorithm": self.ALGORITHM,
            "mode": self.mode,
            "datasetName": self.dataset_name,
            "merkleRoot": self.root_hex,
            "leafCount": self.leaf_count,
            "height": self.height,
            "chunkSize": self.chunk_size,
            "totalSize": total_size,
            "visualTruncated": visual_truncated,
            "leaves": [meta.to_dict() for meta in self.leaves_metadata],
            "levels": levels_payload,
        }
