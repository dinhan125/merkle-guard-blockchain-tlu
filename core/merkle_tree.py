"""
Cấu trúc dữ liệu Cây Merkle (Merkle Tree) và Bằng chứng bao hàm (Merkle Proof).
Phụ trách: Thành viên 1
"""

from dataclasses import dataclass
from typing import Any, Dict, List


@dataclass
class ProofStep:
    sibling_hash: str  # Chuỗi hex có tiền tố 0x
    is_left: bool      # True nếu nút anh em nằm bên trái, False nếu nằm bên phải


class MerkleTree:
    """
    TODO (Thành viên 1):
    - Nhận danh sách khối dữ liệu `List[bytes]` (hoặc `List[DataChunk]`).
    - Tính tầng lá bằng `hash_leaf`.
    - Dựng các tầng trên bằng `hash_internal`, áp dụng quy tắc Promote Odd Node khi lẻ nút.
    - Cung cấp các phương thức:
        + `root_hex` -> str
        + `get_proof(leaf_index: int)` -> List[ProofStep]
        + `verify_proof(leaf_hash_hex: str, proof: List[ProofStep], expected_root_hex: str)` -> bool
        + `to_dict()` -> Dict[str, Any] (phục vụ vẽ sơ đồ cây trên Frontend)
    """

    def __init__(self, blocks: List[bytes]) -> None:
        self.blocks = blocks
        # TODO: Khởi tạo và dựng các tầng của cây Merkle
