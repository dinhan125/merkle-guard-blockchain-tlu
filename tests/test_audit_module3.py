r"""
Bộ kiểm thử tự động cho Module 3 — Giám Định Toàn Vẹn Tệp & Merkle Proof (Dương Nguyên Anh).
Chạy bằng: python -m pytest tests/test_audit_module3.py
"""

import json
from pathlib import Path

from fastapi.testclient import TestClient

from backend.main import app

client = TestClient(app)


def test_audit_verify_identical_files() -> None:
    sample_bytes = Path("samples/bang_diem_goc.csv").read_bytes()
    res = client.post(
        "/api/audit/verify-file",
        files=[
            ("original_file", ("bang_diem_goc.csv", sample_bytes, "text/csv")),
            ("suspect_file", ("bang_diem_goc.csv", sample_bytes, "text/csv")),
        ],
        data={"chunk_size": "64"},
    )
    assert res.status_code == 200
    body = res.json()
    assert body["isIntact"] is True
    assert body["tamperedCount"] == 0
    assert body["expectedRoot"] == body["actualRoot"]
    assert all(chunk["status"] == "valid" for chunk in body["chunks"])


def test_audit_verify_tampered_sample_csv() -> None:
    orig_bytes = Path("samples/bang_diem_goc.csv").read_bytes()
    susp_bytes = Path("samples/bang_diem_bi_sua.csv").read_bytes()

    res = client.post(
        "/api/audit/verify-file",
        files=[
            ("original_file", ("bang_diem_goc.csv", orig_bytes, "text/csv")),
            ("suspect_file", ("bang_diem_bi_sua.csv", susp_bytes, "text/csv")),
        ],
        data={"chunk_size": "64"},
    )
    assert res.status_code == 200
    body = res.json()
    assert body["isIntact"] is False
    assert body["tamperedCount"] >= 1
    assert body["expectedRoot"] != body["actualRoot"]

    tampered_chunks = [c for c in body["chunks"] if c["status"] != "valid"]
    assert len(tampered_chunks) == body["tamperedCount"]
    for c in tampered_chunks:
        assert c["offsetStart"] is not None
        assert c["offsetEnd"] is not None
        assert c["expectedHash"] != c["actualHash"]


def test_audit_verify_appended_and_truncated_files() -> None:
    base_data = b"A" * 128  # 2 chunks of 64 bytes
    appended_data = b"A" * 128 + b"B" * 32  # 3 chunks -> chunk #2 added

    res_add = client.post(
        "/api/audit/verify-file",
        files=[
            ("original_file", ("base.bin", base_data, "application/octet-stream")),
            ("suspect_file", ("appended.bin", appended_data, "application/octet-stream")),
        ],
        data={"chunk_size": "64"},
    )
    assert res_add.status_code == 200
    body_add = res_add.json()
    assert body_add["isIntact"] is False
    assert body_add["chunks"][2]["status"] == "added"

    res_trunc = client.post(
        "/api/audit/verify-file",
        files=[
            ("original_file", ("appended.bin", appended_data, "application/octet-stream")),
            ("suspect_file", ("base.bin", base_data, "application/octet-stream")),
        ],
        data={"chunk_size": "64"},
    )
    assert res_trunc.status_code == 200
    body_trunc = res_trunc.json()
    assert body_trunc["isIntact"] is False
    assert body_trunc["chunks"][2]["status"] == "missing"


def test_export_and_verify_multi_file_proof() -> None:
    ho_so_dir = Path("samples/ho_so_da_tep")
    f1 = (ho_so_dir / "ho_so_01_van_bang.txt").read_bytes()
    f2 = (ho_so_dir / "ho_so_02_bang_diem.txt").read_bytes()
    f3 = (ho_so_dir / "ho_so_03_chung_chi.txt").read_bytes()

    export_res = client.post(
        "/api/audit/export-multi-proof",
        files=[
            ("files", ("ho_so_01_van_bang.txt", f1, "text/plain")),
            ("files", ("ho_so_02_bang_diem.txt", f2, "text/plain")),
            ("files", ("ho_so_03_chung_chi.txt", f3, "text/plain")),
        ],
        data={"leaf_index": "1", "sort_by_name": "true"},
    )
    assert export_res.status_code == 200
    proof_payload = export_res.json()
    assert proof_payload["leafIndex"] == 1
    assert proof_payload["leafLabel"] == "ho_so_02_bang_diem.txt"
    proof_bytes = json.dumps(proof_payload).encode("utf-8")

    # 1. Xác minh tệp đúng kèm merkle_proof.json -> hợp lệ
    ok_res = client.post(
        "/api/audit/verify-proof",
        files=[
            ("file", ("ho_so_02_bang_diem.txt", f2, "text/plain")),
            ("proof_file", ("merkle_proof.json", proof_bytes, "application/json")),
        ],
    )
    assert ok_res.status_code == 200
    ok_body = ok_res.json()
    assert ok_body["isValid"] is True
    assert ok_body["leafMatchesProof"] is True
    assert ok_body["rootMatchesExpected"] is True
    assert len(ok_body["steps"]) == len(proof_payload["proof"])

    # 2. Xác minh tệp bị sửa 1 ký tự -> không hợp lệ
    tampered_f2 = f2.replace(b"9.5", b"10.0")
    fail_res = client.post(
        "/api/audit/verify-proof",
        files=[
            ("file", ("ho_so_02_bang_diem.txt", tampered_f2, "text/plain")),
            ("proof_file", ("merkle_proof.json", proof_bytes, "application/json")),
        ],
    )
    assert fail_res.status_code == 200
    fail_body = fail_res.json()
    assert fail_body["isValid"] is False
    assert fail_body["leafMatchesProof"] is False

    # 3. Đối chiếu với expected_root sai (giả sử root on-chain khác) -> không hợp lệ
    wrong_root = "0x" + "11" * 32
    wrong_root_res = client.post(
        "/api/audit/verify-proof",
        files=[
            ("file", ("ho_so_02_bang_diem.txt", f2, "text/plain")),
            ("proof_file", ("merkle_proof.json", proof_bytes, "application/json")),
        ],
        data={"expected_root": wrong_root},
    )
    assert wrong_root_res.status_code == 200
    assert wrong_root_res.json()["isValid"] is False
    assert wrong_root_res.json()["rootMatchesExpected"] is False
