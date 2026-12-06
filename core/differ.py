"""
Module đối chiếu hai cây Merkle để định vị chính xác khối/chunk bị sửa đổi.
Phụ trách: Thành viên 1
"""

from dataclasses import dataclass
from typing import List


@dataclass
class TamperedBlockInfo:
    index: int
    expected_hash: str
    actual_hash: str
    status: str  # "modified" | "missing" | "added"


def diff_trees(expected_leaves: List[str], actual_leaves: List[str]) -> List[TamperedBlockInfo]:
    """
    TODO (Thành viên 1):
    So sánh cây/danh sách lá gốc với dữ liệu cần kiểm tra để trả về danh sách
    chính xác các chỉ số chunk hoặc tệp bị thay đổi, bị thiếu hoặc bị chèn thêm.
    """
    raise NotImplementedError("Thành viên 1 cài đặt hàm diff_trees")
