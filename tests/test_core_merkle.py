"""
Bộ kiểm thử toàn diện cho thư viện lõi `/core` (hasher, chunker, merkle_tree, differ).
Phụ trách: Module 1 (Đỗ Đình An)
"""

import io
import math
import tempfile
import unittest
from pathlib import Path

from core.chunker import (
    DEFAULT_CHUNK_SIZE,
    DataChunk,
    blocks_from_directory,
    blocks_from_files,
    chunk_bytes,
    chunk_file,
    chunk_stream,
)
from core.differ import diff_files, diff_merkle_trees, diff_trees
from core.hasher import (
    from_hex,
    hash_internal,
    hash_leaf,
    normalize_hex_hash,
    short_hash,
    to_hex,
)
from core.merkle_tree import MerkleTree, ProofStep


class ShortReadStream(io.RawIOBase):
    """Stream mô phỏng đọc từng mảnh nhỏ (short read) như socket/pipe để kiểm thử chunk_stream."""

    def __init__(self, data: bytes, max_read: int = 3) -> None:
        self._data = data
        self._pos = 0
        self._max_read = max_read

    def readable(self) -> bool:
        return True

    def read(self, size: int = -1) -> bytes:
        if self._pos >= len(self._data):
            return b""
        if size is None or size < 0:
            take = len(self._data) - self._pos
        else:
            take = min(size, self._max_read, len(self._data) - self._pos)
        out = self._data[self._pos : self._pos + take]
        self._pos += take
        return out


class TestHasher(unittest.TestCase):
    def test_domain_separation_prevents_second_preimage_attack(self) -> None:
        """
        Kiểm tra chống tấn công Second Pre-image (giả mạo chiều sâu cây):
        Nếu lấy L0 || L1 (64 bytes) đưa vào làm dữ liệu nút lá giả thì mã băm lá
        PHẢI KHÁC mã băm nút nhánh P01 = hash_internal(L0, L1).
        """
        l0 = hash_leaf(b"Block_A")
        l1 = hash_leaf(b"Block_B")
        internal_p01 = hash_internal(l0, l1)
        forged_leaf = hash_leaf(l0 + l1)
        self.assertNotEqual(internal_p01, forged_leaf)

    def test_hash_internal_rejects_wrong_length(self) -> None:
        with self.assertRaises(ValueError):
            hash_internal(b"short", b"\x00" * 32)
        with self.assertRaises(ValueError):
            hash_internal(b"\x00" * 32, b"\x00" * 31)

    def test_normalize_and_short_hash(self) -> None:
        h = hash_leaf(b"TLU")
        upper = "0X" + h.hex().upper()
        norm = normalize_hex_hash(upper)
        self.assertEqual(norm, to_hex(h))
        self.assertEqual(from_hex(norm), h)
        self.assertTrue(short_hash(norm).startswith("0x"))
        self.assertIn("...", short_hash(norm))

        with self.assertRaises(ValueError):
            normalize_hex_hash("0x1234")


class TestChunker(unittest.TestCase):
    def test_chunk_bytes_exact_and_non_exact_multiples(self) -> None:
        # Chia hết: 12 bytes / 4 = 3 chunks
        chunks = list(chunk_bytes(b"abcdefghijkl", chunk_size=4, label_prefix="test"))
        self.assertEqual(len(chunks), 3)
        self.assertEqual([(c.offset_start, c.offset_end, c.data) for c in chunks], [
            (0, 4, b"abcd"),
            (4, 8, b"efgh"),
            (8, 12, b"ijkl"),
        ])

        # Không chia hết: 10 bytes / 4 = 3 chunks (4, 4, 2)
        chunks2 = list(chunk_bytes(b"0123456789", chunk_size=4))
        self.assertEqual([c.size for c in chunks2], [4, 4, 2])
        self.assertEqual(chunks2[-1].offset_start, 8)
        self.assertEqual(chunks2[-1].offset_end, 10)

    def test_chunk_empty_bytes_and_empty_file(self) -> None:
        chunks = list(chunk_bytes(b"", chunk_size=64))
        self.assertEqual(len(chunks), 1)
        self.assertEqual(chunks[0].data, b"")
        self.assertEqual(chunks[0].offset_start, 0)
        self.assertEqual(chunks[0].offset_end, 0)

        with tempfile.TemporaryDirectory() as tmp:
            empty_path = Path(tmp) / "empty.bin"
            empty_path.write_bytes(b"")
            file_chunks = list(chunk_file(empty_path, chunk_size=64))
            self.assertEqual(len(file_chunks), 1)
            self.assertEqual(file_chunks[0].data, b"")

    def test_chunk_stream_handles_short_reads(self) -> None:
        payload = b"ABCDEFGHIJKLMNOPQRSTUVWXYZ012345"  # 32 bytes
        stream = ShortReadStream(payload, max_read=3)
        chunks = list(chunk_stream(stream, chunk_size=10))
        self.assertEqual([c.size for c in chunks], [10, 10, 10, 2])
        self.assertEqual(b"".join(c.data for c in chunks), payload)

    def test_invalid_chunk_size_and_paths(self) -> None:
        with self.assertRaises(ValueError):
            list(chunk_bytes(b"abc", chunk_size=0))
        with self.assertRaises(ValueError):
            list(chunk_bytes(b"abc", chunk_size=-10))
        with self.assertRaises(ValueError):
            list(chunk_bytes(b"abc", chunk_size=True))  # type: ignore[arg-type]
        with self.assertRaises(FileNotFoundError):
            list(chunk_file("khong_ton_tai_12345.bin"))

    def test_blocks_from_directory_deterministic_order(self) -> None:
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            (root / "sub").mkdir()
            (root / "b.txt").write_text("B", encoding="utf-8")
            (root / "a.txt").write_text("A", encoding="utf-8")
            (root / "sub" / "c.txt").write_text("C", encoding="utf-8")

            chunks = blocks_from_directory(root)
            self.assertEqual([c.label for c in chunks], ["a.txt", "b.txt", "sub/c.txt"])
            self.assertEqual([c.data for c in chunks], [b"A", b"B", b"C"])

            single_list = blocks_from_files([root / "b.txt", root / "a.txt"])
            self.assertEqual([c.label for c in single_list], ["b.txt", "a.txt"])


class TestMerkleTree(unittest.TestCase):
    def test_golden_test_vector_exact_match_readme(self) -> None:
        """Khớp tuyệt đối Mục 3.3 README.md cho ['Block_A', 'Block_B', 'Block_C']."""
        tree = MerkleTree(
            [b"Block_A", b"Block_B", b"Block_C"],
            labels=["Block_A", "Block_B", "Block_C"],
        )
        expected_root = "0x7435da1b4e57d0e38073aeceea78e3e0cf19212ccb2a6c60a74ef81d66973456"
        self.assertEqual(tree.root_hex, expected_root)
        self.assertEqual(tree.leaf_count, 3)
        self.assertEqual(tree.height, 3)

        proof_0 = tree.export_proof_dict(0)
        self.assertEqual(
            proof_0,
            {
                "algorithm": "SHA-256",
                "leafIndex": 0,
                "leafLabel": "Block_A",
                "leafHash": "0xb26b2a33353dfd5235b428a6fce921ed78122d9795c2b3302e370594d7cd5857",
                "merkleRoot": expected_root,
                "proof": [
                    {
                        "siblingHash": "0xa76ce2c4ff3595d95af3d78fa8a73afbd00df1d140791c41d2f16e58f028c59e",
                        "isLeft": False,
                    },
                    {
                        "siblingHash": "0xf12c8529949bfff3c06895e7de7823b6cdf19250891aaea9969593461654733f",
                        "isLeft": False,
                    },
                ],
            },
        )

        # Kiểm tra nút lẻ L2 được promote lên tầng 1 nên chỉ cần đúng 1 bước Proof (P01 bên trái)
        proof_2 = tree.get_proof(2)
        self.assertEqual(len(proof_2), 1)
        self.assertEqual(
            proof_2[0].sibling_hash,
            "0x102cd5517443ea2f50a0cc5b9145301523ffa0e0af6cb4035fe83be77d0e1d58",
        )
        self.assertTrue(proof_2[0].is_left)
        self.assertTrue(MerkleTree.verify_data_proof(b"Block_C", proof_2, expected_root))

    def test_single_leaf_tree(self) -> None:
        tree = MerkleTree([b"only_one"])
        self.assertEqual(tree.leaf_count, 1)
        self.assertEqual(tree.height, 1)
        self.assertEqual(tree.root_hex, to_hex(hash_leaf(b"only_one")))
        self.assertEqual(tree.get_proof(0), [])
        self.assertTrue(MerkleTree.verify_data_proof(b"only_one", [], tree.root_hex))

    def test_all_proofs_valid_across_many_tree_sizes(self) -> None:
        """Kiểm tra toàn bộ bằng chứng sinh ra cho nhiều kích thước chẵn/lẻ (kể cả multi-level promote như N=5, 9, 17)."""
        for n in [1, 2, 3, 4, 5, 6, 7, 8, 9, 15, 16, 17, 33, 64]:
            blocks = [f"item-{i}".encode("utf-8") for i in range(n)]
            tree = MerkleTree(blocks)
            max_expected_steps = math.ceil(math.log2(n)) if n > 1 else 0

            for i, raw in enumerate(blocks):
                proof = tree.get_proof(i)
                self.assertLessEqual(len(proof), max_expected_steps)
                self.assertTrue(MerkleTree.verify_data_proof(raw, proof, tree.root_hex))

                # Phải từ chối dữ liệu bị sửa đổi dù chỉ 1 byte
                tampered = raw + b"!"
                self.assertFalse(MerkleTree.verify_data_proof(tampered, proof, tree.root_hex))

                # Kiểm tra khôi phục từ leaf_hashes cho ra đúng cùng Root & Proof
                rebuilt = MerkleTree.from_leaf_hashes(tree.leaf_hashes)
                self.assertEqual(rebuilt.root_hex, tree.root_hex)
                self.assertEqual(rebuilt.get_proof(i), proof)

    def test_reject_invalid_index_and_tampered_proofs(self) -> None:
        tree = MerkleTree([b"A", b"B", b"C", b"D"])
        with self.assertRaises(IndexError):
            tree.get_proof(-1)
        with self.assertRaises(IndexError):
            tree.get_proof(4)
        with self.assertRaises(ValueError):
            MerkleTree([])

        valid_proof = tree.get_proof(0)
        # Đảo hướng isLeft -> phải thất bại
        flipped = [ProofStep(valid_proof[0].sibling_hash, not valid_proof[0].is_left)] + valid_proof[1:]
        self.assertFalse(MerkleTree.verify_data_proof(b"A", flipped, tree.root_hex))

        # Mã băm lỗi định dạng -> phải trả về False an toàn thay vì crash
        self.assertFalse(MerkleTree.verify_proof("not-a-hex", valid_proof, tree.root_hex))
        self.assertFalse(MerkleTree.verify_proof(tree.leaf_hashes[0], valid_proof, "0x1234"))

    def test_proof_trace_for_visualizer(self) -> None:
        tree = MerkleTree([b"Block_A", b"Block_B", b"Block_C"])
        trace_2 = tree.get_proof_trace(2)
        self.assertEqual(trace_2["trace"]["selectedNodeId"], "L0-N2")
        self.assertEqual(trace_2["trace"]["activeNodeIds"], ["L0-N2", "L1-N1", "L2-N0"])
        self.assertEqual(trace_2["trace"]["promotedNodeIds"], ["L1-N1"])
        self.assertEqual(trace_2["trace"]["siblingNodeIds"], ["L1-N0"])
        self.assertEqual(trace_2["trace"]["steps"][0]["action"], "promote")
        self.assertEqual(trace_2["trace"]["steps"][1]["action"], "hash_internal")


class TestDiffer(unittest.TestCase):
    def test_diff_merkle_trees_pruning_efficiency(self) -> None:
        """
        Kiểm chứng sức mạnh cắt tỉa O(log N) khi tìm 1 chunk bị sửa trong cây 1024 lá:
        Số nút phải so sánh phải nhỏ hơn rất nhiều so với N (1 + 2 * 10 = 21 << 1024).
        """
        orig_blocks = [f"chunk-{i:04d}".encode("utf-8") for i in range(1024)]
        suspect_blocks = list(orig_blocks)
        suspect_blocks[731] = b"chunk-0731-TAMPERED"

        t_orig = MerkleTree(orig_blocks)
        t_suspect = MerkleTree(suspect_blocks)

        report = diff_merkle_trees(t_orig, t_suspect)
        self.assertFalse(report.is_intact)
        self.assertEqual(len(report.tampered_blocks), 1)
        self.assertEqual(report.tampered_blocks[0].index, 731)
        self.assertEqual(report.tampered_blocks[0].status, "modified")
        self.assertEqual(report.intact_count, 1023)
        self.assertLessEqual(report.nodes_compared, 25)

    def test_diff_intact_is_o1(self) -> None:
        blocks = [f"row-{i}".encode("utf-8") for i in range(128)]
        t1 = MerkleTree(blocks)
        t2 = MerkleTree(blocks)
        report = diff_merkle_trees(t1, t2)
        self.assertTrue(report.is_intact)
        self.assertEqual(report.nodes_compared, 1)
        self.assertEqual(report.tampered_blocks, [])

    def test_diff_missing_and_added_chunks(self) -> None:
        t_orig = MerkleTree([b"0", b"1", b"2", b"3"])
        t_short = MerkleTree([b"0", b"1-mod"])
        r_short = diff_merkle_trees(t_orig, t_short)
        self.assertEqual(
            [(b.index, b.status) for b in r_short.tampered_blocks],
            [(1, "modified"), (2, "missing"), (3, "missing")],
        )

        t_long = MerkleTree([b"0", b"1", b"2", b"3", b"4", b"5"])
        r_long = diff_merkle_trees(t_orig, t_long)
        self.assertEqual(
            [(b.index, b.status) for b in r_long.tampered_blocks],
            [(4, "added"), (5, "added")],
        )

    def test_diff_sample_csv_files(self) -> None:
        report = diff_files("samples/bang_diem_goc.csv", "samples/bang_diem_bi_sua.csv", chunk_size=64)
        self.assertFalse(report.is_intact)
        self.assertEqual(len(report.tampered_blocks), 1)
        self.assertEqual(report.tampered_blocks[0].index, 2)
        self.assertEqual(report.tampered_blocks[0].offset_start, 128)
        self.assertEqual(report.tampered_blocks[0].offset_end, 192)

    def test_diff_trees_flat_leaf_lists(self) -> None:
        t1 = MerkleTree([b"A", b"B", b"C"])
        t2 = MerkleTree([b"A", b"B_mod", b"C", b"D"])
        diffs = diff_trees(t1.leaf_hashes, t2.leaf_hashes)
        self.assertEqual([(d.index, d.status) for d in diffs], [(1, "modified"), (3, "added")])


if __name__ == "__main__":
    unittest.main()
