"""
Hàm băm chuẩn SHA-256 kèm phân tách miền (Domain Separation).
Tuân thủ tuyệt đối Mục 3 trong README.md để khớp với Solidity Smart Contract.
"""

import hashlib

LEAF_PREFIX = b"\x00"
INTERNAL_PREFIX = b"\x01"
HASH_BYTE_LENGTH = 32


def hash_leaf(data: bytes) -> bytes:
    """Băm nút lá với tiền tố 0x00: SHA256(0x00 || data)."""
    if not isinstance(data, (bytes, bytearray, memoryview)):
        raise TypeError("Dữ liệu nút lá phải có kiểu bytes.")
    return hashlib.sha256(LEAF_PREFIX + bytes(data)).digest()


def hash_internal(left: bytes, right: bytes) -> bytes:
    """Băm nút nhánh với tiền tố 0x01: SHA256(0x01 || left || right)."""
    if not isinstance(left, (bytes, bytearray, memoryview)) or not isinstance(
        right, (bytes, bytearray, memoryview)
    ):
        raise TypeError("Left và Right hash phải có kiểu bytes.")
    left_bytes = bytes(left)
    right_bytes = bytes(right)
    if len(left_bytes) != HASH_BYTE_LENGTH or len(right_bytes) != HASH_BYTE_LENGTH:
        raise ValueError("Left và Right hash bắt buộc có độ dài đúng 32 bytes.")
    return hashlib.sha256(INTERNAL_PREFIX + left_bytes + right_bytes).digest()


def to_hex(digest: bytes) -> str:
    """Chuyển mảng bytes sang chuỗi hex chữ thường có tiền tố 0x."""
    return "0x" + bytes(digest).hex()


def from_hex(hex_str: str) -> bytes:
    """Chuyển chuỗi hex (có hoặc không có 0x) về mảng bytes."""
    if not isinstance(hex_str, str):
        raise TypeError("Chuỗi hex phải có kiểu str.")
    cleaned = hex_str.strip()
    if cleaned.startswith(("0x", "0X")):
        cleaned = cleaned[2:]
    if not cleaned or len(cleaned) % 2 != 0:
        raise ValueError(f"Chuỗi hex không hợp lệ: {hex_str!r}")
    return bytes.fromhex(cleaned)


def normalize_hex_hash(hex_str: str) -> str:
    """Chuẩn hóa chuỗi hash 32-byte về chữ thường có tiền tố 0x."""
    raw = from_hex(hex_str)
    if len(raw) != HASH_BYTE_LENGTH:
        raise ValueError(
            f"Mã băm SHA-256 phải có đúng 32 bytes (64 ký tự hex), nhận được {len(raw)} bytes."
        )
    return to_hex(raw)


def short_hash(hex_str: str, prefix_len: int = 10, suffix_len: int = 6) -> str:
    """Rút gọn chuỗi hash để hiển thị gọn trên giao diện/CLI (ví dụ: 0x7435da1b...973456)."""
    if len(hex_str) <= prefix_len + suffix_len + 3:
        return hex_str
    return f"{hex_str[:prefix_len]}...{hex_str[-suffix_len:]}"
