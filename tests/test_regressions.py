"""
Bộ kiểm thử hồi quy (Regression Tests).
Mọi lỗi hoặc trường hợp biên tinh vi phát hiện trong quá trình kiểm thử sẽ được ghi nhận
vĩnh viễn tại đây để ngăn tái phát ở các phiên bản sau của cả 4 Module.
"""

import json
import tempfile
from pathlib import Path

from fastapi.testclient import TestClient

from backend.main import app
from cli.main import main as cli_main
from core.differ import diff_merkle_trees
from core.hasher import hash_leaf, to_hex
from core.merkle_tree import MerkleTree

client = TestClient(app)


def test_regression_odd_promoted_leaf_diff_single_modification() -> None:
    """
    Regression #1: Khi nút lẻ cuối cùng (được promote nhiều tầng, ví dụ L4 trong cây 5 lá)
    bị sửa đổi, hàm duyệt Top-down Pruning trong `diff_merkle_trees` vẫn phải đi xuống được
    đúng nút lá lẻ đó (left_index != None, right_index == None) thay vì bỏ sót.
    """
    orig = MerkleTree([b"0", b"1", b"2", b"3", b"4"])
    mod = MerkleTree([b"0", b"1", b"2", b"3", b"4_TAMPERED"])
    report = diff_merkle_trees(orig, mod)
    assert not report.is_intact
    assert [(b.index, b.status) for b in report.tampered_blocks] == [(4, "modified")]


def test_regression_api_proof_out_of_range_index_returns_400() -> None:
    """
    Regression #2: Gọi POST /api/merkle/proof với leafIndex vượt quá số lá
    phải trả mã 400 rõ ràng thay vì lỗi 500 Internal Server Error.
    """
    h = to_hex(hash_leaf(b"single"))
    res = client.post("/api/merkle/proof", json={"leafHashes": [h], "leafIndex": 3})
    assert res.status_code == 400


def test_regression_api_empty_text_block_label_not_empty() -> None:
    """
    Regression #3: Khi người dùng gửi 1 chuỗi rỗng "" trong /api/merkle/blocks mà không truyền labels,
    nhãn tự động không được là chuỗi rỗng "" (phải fallback thành 'Block #i').
    """
    res = client.post("/api/merkle/blocks", json={"blocks": ["", "Block_B"]})
    assert res.status_code == 200
    body = res.json()
    assert body["leaves"][0]["label"] == "Block #0"
    assert body["leaves"][1]["label"] == "Block_B"


def test_regression_cli_verify_rejects_corrupted_hex_in_proof_without_crash() -> None:
    """
    Regression #4: Nếu tệp proof JSON chứa siblingHash bị sửa sai độ dài/ký tự không hợp lệ,
    lệnh `cli verify` phải báo không hợp lệ (exit code 1), không crash unhandled exception.
    """
    with tempfile.TemporaryDirectory() as tmp:
        proof_file = Path(tmp) / "bad_proof.json"
        proof_file.write_text(
            json.dumps(
                {
                    "algorithm": "SHA-256",
                    "leafIndex": 0,
                    "leafLabel": "Block_A",
                    "leafHash": to_hex(hash_leaf(b"Block_A")),
                    "merkleRoot": "0x7435da1b4e57d0e38073aeceea78e3e0cf19212ccb2a6c60a74ef81d66973456",
                    "proof": [{"siblingHash": "0xZZZZ_CORRUPTED", "isLeft": False}],
                }
            ),
            encoding="utf-8",
        )
        code = cli_main(["verify", "--proof", str(proof_file)])
        assert code == 1


def test_regression_cli_verify_corrupted_root_or_leaf_returns_exit_1_with_json() -> None:
    """
    Regression #5: Khi tệp proof chứa merkleRoot hoặc leafHash bị sửa sai định dạng hex,
    `cli verify --json` phải trả exit code 1 và in JSON `{"valid": false, ...}` thay vì crash exit code 2.
    """
    import io
    from contextlib import redirect_stdout

    with tempfile.TemporaryDirectory() as tmp:
        proof_file = Path(tmp) / "corrupted_root.json"
        proof_file.write_text(
            json.dumps(
                {
                    "algorithm": "SHA-256",
                    "leafIndex": 0,
                    "leafLabel": "Block_A",
                    "leafHash": "0xNOT_HEX_LEAF",
                    "merkleRoot": "0xNOT_HEX_ROOT",
                    "proof": [],
                }
            ),
            encoding="utf-8",
        )
        out = io.StringIO()
        with redirect_stdout(out):
            code = cli_main(["verify", "--proof", str(proof_file), "--data", "Block_A", "--json"])
        assert code == 1
        parsed = json.loads(out.getvalue())
        assert parsed["valid"] is False


def test_regression_api_sanitizes_client_filepath_traversal() -> None:
    """
    Regression #6: Tên tệp upload chứa đường dẫn Windows/POSIX (ví dụ C:\\secret\\file.csv hoặc ../../file.csv)
    phải được chuẩn hóa chỉ giữ basename, không lộ đường dẫn thư mục máy khách.
    """
    res = client.post(
        "/api/merkle/file",
        files={"file": (r"C:\Users\Secret\..\..\bang_diem.csv", b"hello world", "text/csv")},
        data={"chunk_size": "64"},
    )
    assert res.status_code == 200
    body = res.json()
    assert body["datasetName"] == "bang_diem.csv"
    assert body["leaves"][0]["label"].startswith("bang_diem.csv")


def test_regression_merkle_tree_rejects_raw_bytes_instead_of_sequence() -> None:
    """
    Regression #7: Truyền nhầm 1 bytes đơn `MerkleTree(b'abc')` thay vì `[b'abc']`
    phải ném TypeError rõ ràng thay vì lặp từng byte int.
    """
    import pytest

    with pytest.raises(TypeError):
        MerkleTree(b"Block_A")  # type: ignore[arg-type]


def test_regression_diff_multiple_tampered_chunks_across_subtrees() -> None:
    """
    Regression #8: Khi nhiều chunk nằm rải rác ở cả nhánh trái và nhánh phải của cây (kể cả cây lẻ)
    cùng bị sửa đổi, `diff_merkle_trees` phải tìm đủ tất cả chỉ số theo đúng thứ tự tăng dần.
    """
    orig_blocks = [f"b-{i}".encode("utf-8") for i in range(9)]
    mod_blocks = list(orig_blocks)
    for bad_idx in [0, 3, 5, 8]:
        mod_blocks[bad_idx] = f"b-{bad_idx}-HACKED".encode("utf-8")

    report = diff_merkle_trees(MerkleTree(orig_blocks), MerkleTree(mod_blocks))
    assert not report.is_intact
    assert [item.index for item in report.tampered_blocks] == [0, 3, 5, 8]
    assert report.intact_count == 5

