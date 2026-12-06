"""
Hàm băm chuẩn SHA-256 kèm phân tách miền (Domain Separation).
Tuân thủ tuyệt đối Mục 3 trong README.md để khớp với Solidity Smart Contract.
"""

import hashlib


def hash_leaf(data: bytes) -> bytes:
    """Băm nút lá với tiền tố 0x00: SHA256(0x00 || data)."""
    return hashlib.sha256(b"\x00" + data).digest()


def hash_internal(left: bytes, right: bytes) -> bytes:
    """Băm nút nhánh với tiền tố 0x01: SHA256(0x01 || left || right)."""
    if len(left) != 32 or len(right) != 32:
        raise ValueError("Left và Right hash bắt buộc có độ dài đúng 32 bytes.")
    return hashlib.sha256(b"\x01" + left + right).digest()


def to_hex(digest: bytes) -> str:
    """Chuyển mảng 32 bytes sang chuỗi hex chữ thường có tiền tố 0x."""
    return "0x" + digest.hex()


def from_hex(hex_str: str) -> bytes:
    """Chuyển chuỗi hex (có hoặc không có 0x) về mảng bytes."""
    cleaned = hex_str[2:] if hex_str.startswith(("0x", "0X")) else hex_str
    return bytes.fromhex(cleaned)
