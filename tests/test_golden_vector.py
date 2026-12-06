"""
Kiểm thử Golden Test Vector (Mục 3.3 trong README.md).
Đảm bảo mọi thành viên cài đặt thuật toán băm khớp nhau 100%.
Cách chạy: python -m unittest tests/test_golden_vector.py (hoặc pytest)
"""

import unittest

from core.hasher import hash_internal, hash_leaf, to_hex


class TestGoldenVector(unittest.TestCase):
    def test_golden_merkle_root(self) -> None:
        l0 = hash_leaf(b"Block_A")
        l1 = hash_leaf(b"Block_B")
        l2 = hash_leaf(b"Block_C")

        self.assertEqual(
            to_hex(l0),
            "0xb26b2a33353dfd5235b428a6fce921ed78122d9795c2b3302e370594d7cd5857",
        )
        self.assertEqual(
            to_hex(l1),
            "0xa76ce2c4ff3595d95af3d78fa8a73afbd00df1d140791c41d2f16e58f028c59e",
        )
        self.assertEqual(
            to_hex(l2),
            "0xf12c8529949bfff3c06895e7de7823b6cdf19250891aaea9969593461654733f",
        )

        p01 = hash_internal(l0, l1)
        self.assertEqual(
            to_hex(p01),
            "0x102cd5517443ea2f50a0cc5b9145301523ffa0e0af6cb4035fe83be77d0e1d58",
        )

        # L2 là nút lẻ ở tầng 0 nên được promote thẳng lên tầng 1 để ghép với P01
        root = hash_internal(p01, l2)
        self.assertEqual(
            to_hex(root),
            "0x7435da1b4e57d0e38073aeceea78e3e0cf19212ccb2a6c60a74ef81d66973456",
        )


if __name__ == "__main__":
    unittest.main()
