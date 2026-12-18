"""
Module chia nhỏ tệp nhị phân thành các chunk cố định theo luồng (stream)
và đọc danh sách đa tệp / thư mục.
Phụ trách: Module 1 (Đỗ Đình An)
"""

from dataclasses import dataclass
from pathlib import Path
from typing import BinaryIO, Iterator, List, Optional, Sequence

DEFAULT_CHUNK_SIZE = 65536  # 64 KB


@dataclass(frozen=True)
class DataChunk:
    index: int
    offset_start: int
    offset_end: int
    data: bytes
    label: str

    @property
    def size(self) -> int:
        return len(self.data)


def _validate_chunk_size(chunk_size: int) -> None:
    if isinstance(chunk_size, bool) or not isinstance(chunk_size, int) or chunk_size <= 0:
        raise ValueError("chunk_size bắt buộc là số nguyên dương (> 0).")


def _read_exact_or_eof(stream: BinaryIO, size: int) -> bytes:
    """Đọc đủ `size` bytes từ stream (chịu được short read trên pipe/UploadFile) hoặc dừng tại EOF."""
    chunks: List[bytes] = []
    remaining = size
    while remaining > 0:
        part = stream.read(remaining)
        if not part:
            break
        chunks.append(part)
        remaining -= len(part)
    return b"".join(chunks)


def chunk_stream(
    stream: BinaryIO,
    chunk_size: int = DEFAULT_CHUNK_SIZE,
    label_prefix: str = "chunk",
) -> Iterator[DataChunk]:
    """
    Đọc luồng nhị phân theo từng đoạn `chunk_size` bytes để không tràn RAM với tệp lớn.
    Nếu luồng rỗng (0 byte), trả về 1 chunk rỗng duy nhất ở vị trí 0 để đảm bảo cây Merkle luôn hợp lệ.
    """
    _validate_chunk_size(chunk_size)

    index = 0
    offset = 0
    while True:
        data = _read_exact_or_eof(stream, chunk_size)
        if not data:
            break
        end_offset = offset + len(data)
        yield DataChunk(
            index=index,
            offset_start=offset,
            offset_end=end_offset,
            data=data,
            label=f"{label_prefix} #{index}",
        )
        offset = end_offset
        index += 1

    if index == 0:
        yield DataChunk(
            index=0,
            offset_start=0,
            offset_end=0,
            data=b"",
            label=f"{label_prefix} #0 (empty)",
        )


def chunk_bytes(
    data: bytes,
    chunk_size: int = DEFAULT_CHUNK_SIZE,
    label_prefix: str = "chunk",
) -> Iterator[DataChunk]:
    """Chia mảng bytes trong bộ nhớ thành các `DataChunk` cố định."""
    _validate_chunk_size(chunk_size)
    if not isinstance(data, (bytes, bytearray, memoryview)):
        raise TypeError("Dữ liệu đầu vào phải có kiểu bytes.")

    raw = bytes(data)
    if len(raw) == 0:
        yield DataChunk(
            index=0,
            offset_start=0,
            offset_end=0,
            data=b"",
            label=f"{label_prefix} #0 (empty)",
        )
        return

    index = 0
    for offset in range(0, len(raw), chunk_size):
        piece = raw[offset : offset + chunk_size]
        yield DataChunk(
            index=index,
            offset_start=offset,
            offset_end=offset + len(piece),
            data=piece,
            label=f"{label_prefix} #{index}",
        )
        index += 1


def chunk_file(
    file_path: str | Path,
    chunk_size: int = DEFAULT_CHUNK_SIZE,
) -> Iterator[DataChunk]:
    """
    Đọc tệp nhị phân theo luồng (stream) từng đoạn `chunk_size` bytes và yield các `DataChunk`.
    Xử lý an toàn cả tệp rỗng (0 byte) và báo lỗi rõ ràng nếu đường dẫn không tồn tại hoặc là thư mục.
    """
    _validate_chunk_size(chunk_size)
    path = Path(file_path)
    if not path.exists():
        raise FileNotFoundError(f"Không tìm thấy tệp: {path}")
    if path.is_dir():
        raise IsADirectoryError(f"Đường dẫn là thư mục, không phải tệp đơn lẻ: {path}")

    with path.open("rb") as handle:
        yield from chunk_stream(handle, chunk_size=chunk_size, label_prefix=path.name)


def blocks_from_files(
    file_paths: Sequence[str | Path],
    base_dir: Optional[str | Path] = None,
) -> List[DataChunk]:
    """
    Đọc danh sách nhiều tệp tin, mỗi tệp tương ứng 1 khối dữ liệu (1 nút lá).
    Nếu truyền `base_dir`, nhãn của lá sẽ dùng đường dẫn tương đối chuẩn POSIX.
    """
    if not file_paths:
        raise ValueError("Danh sách tệp tin không được rỗng.")

    base_path = Path(base_dir).resolve() if base_dir is not None else None
    result: List[DataChunk] = []

    for idx, raw_path in enumerate(file_paths):
        path = Path(raw_path)
        if not path.exists():
            raise FileNotFoundError(f"Không tìm thấy tệp: {path}")
        if path.is_dir():
            raise IsADirectoryError(f"Phần tử là thư mục, yêu cầu tệp tin: {path}")

        content = path.read_bytes()
        if base_path is not None:
            try:
                label = path.resolve().relative_to(base_path).as_posix()
            except ValueError:
                label = path.name
        else:
            label = path.name

        result.append(
            DataChunk(
                index=idx,
                offset_start=0,
                offset_end=len(content),
                data=content,
                label=label,
            )
        )

    return result


def blocks_from_directory(
    dir_path: str | Path,
    recursive: bool = True,
) -> List[DataChunk]:
    """
    Quét toàn bộ tệp trong thư mục (sắp xếp xác định theo đường dẫn tương đối POSIX)
    để tạo danh sách khối dữ liệu cho chế độ đa tệp.
    """
    root = Path(dir_path)
    if not root.exists():
        raise FileNotFoundError(f"Không tìm thấy thư mục: {root}")
    if not root.is_dir():
        raise NotADirectoryError(f"Đường dẫn không phải thư mục: {root}")

    pattern = "**/*" if recursive else "*"
    files = sorted(
        (p for p in root.glob(pattern) if p.is_file()),
        key=lambda p: p.relative_to(root).as_posix(),
    )
    if not files:
        raise ValueError(f"Thư mục không chứa tệp tin nào: {root}")

    return blocks_from_files(files, base_dir=root)
