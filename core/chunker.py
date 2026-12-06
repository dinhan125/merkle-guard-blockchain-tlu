"""
Module chia nhỏ tệp nhị phân thành các chunk cố định và đọc danh sách đa tệp.
Phụ trách: Thành viên 1
"""

from dataclasses import dataclass
from pathlib import Path
from typing import Iterator, List

DEFAULT_CHUNK_SIZE = 65536  # 64 KB


@dataclass
class DataChunk:
    index: int
    offset_start: int
    offset_end: int
    data: bytes
    label: str


def chunk_file(file_path: str | Path, chunk_size: int = DEFAULT_CHUNK_SIZE) -> Iterator[DataChunk]:
    """
    TODO (Thành viên 1):
    Đọc tệp theo luồng (stream) từng đoạn `chunk_size` bytes và yield các `DataChunk`.
    Lưu ý xử lý trường hợp tệp rỗng (0 byte).
    """
    raise NotImplementedError("Thành viên 1 cài đặt hàm chunk_file")


def blocks_from_files(file_paths: List[str | Path]) -> List[DataChunk]:
    """
    TODO (Thành viên 1):
    Đọc danh sách nhiều tệp tin, mỗi tệp tương ứng 1 khối dữ liệu (1 nút lá).
    """
    raise NotImplementedError("Thành viên 1 cài đặt hàm blocks_from_files")
