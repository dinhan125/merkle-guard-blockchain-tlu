r"""
Bộ kiểm thử tự động cho Backend FastAPI (Module 1).
Chạy bằng: .\.venv\Scripts\python.exe -m pytest tests/test_backend_api.py
"""

from pathlib import Path
from fastapi.testclient import TestClient

from backend.main import app
from core.merkle_tree import MerkleTree

client = TestClient(app)


def test_health_endpoint() -> None:
    res = client.get("/api/health")
    assert res.status_code == 200
    assert res.json()["status"] == "ok"


def test_build_tree_from_text_blocks_golden_vector() -> None:
    res = client.post(
        "/api/merkle/blocks",
        json={
            "blocks": ["Block_A", "Block_B", "Block_C"],
            "labels": ["Block_A", "Block_B", "Block_C"],
            "datasetName": "golden-vector",
        },
    )
    assert res.status_code == 200
    body = res.json()
    assert body["merkleRoot"] == "0x7435da1b4e57d0e38073aeceea78e3e0cf19212ccb2a6c60a74ef81d66973456"
    assert body["leafCount"] == 3
    assert body["height"] == 3
    assert body["levels"][1][1]["promoted"] is True

    # Trích xuất Proof + Trace cho nút lá 0
    leaf_hashes = [leaf["hash"] for leaf in body["leaves"]]
    labels = [leaf["label"] for leaf in body["leaves"]]
    proof_res = client.post(
        "/api/merkle/proof",
        json={"leafHashes": leaf_hashes, "leafIndex": 0, "labels": labels},
    )
    assert proof_res.status_code == 200
    proof_body = proof_res.json()
    assert proof_body["merkleRoot"] == body["merkleRoot"]
    assert len(proof_body["proof"]) == 2
    assert proof_body["trace"]["selectedNodeId"] == "L0-N0"
    assert proof_body["trace"]["siblingNodeIds"] == ["L0-N1", "L1-N1"]
    assert MerkleTree.verify_proof(proof_body["leafHash"], proof_body["proof"], proof_body["merkleRoot"])


def test_build_tree_from_uploaded_file() -> None:
    sample_bytes = Path("samples/bang_diem_goc.csv").read_bytes()
    res = client.post(
        "/api/merkle/file",
        files={"file": ("bang_diem_goc.csv", sample_bytes, "text/csv")},
        data={"chunk_size": "64"},
    )
    assert res.status_code == 200
    body = res.json()
    assert body["mode"] == "file"
    assert body["datasetName"] == "bang_diem_goc.csv"
    assert body["leafCount"] == 4
    assert body["chunkSize"] == 64
    assert body["merkleRoot"] == MerkleTree.from_bytes(sample_bytes, chunk_size=64).root_hex


def test_build_tree_from_empty_file() -> None:
    res = client.post(
        "/api/merkle/file",
        files={"file": ("empty.txt", b"", "text/plain")},
        data={"chunk_size": "64"},
    )
    assert res.status_code == 200
    body = res.json()
    assert body["leafCount"] == 1
    assert body["totalSize"] == 0


def test_build_tree_invalid_chunk_size_returns_422() -> None:
    res = client.post(
        "/api/merkle/file",
        files={"file": ("a.txt", b"hello", "text/plain")},
        data={"chunk_size": "4"},
    )
    assert res.status_code == 422


def test_build_tree_from_multi_files() -> None:
    res = client.post(
        "/api/merkle/multi-files",
        files=[
            ("files", ("c.txt", b"Block_C", "text/plain")),
            ("files", ("a.txt", b"Block_A", "text/plain")),
            ("files", ("b.txt", b"Block_B", "text/plain")),
        ],
        data={"sort_by_name": "true", "dataset_name": "sorted-golden"},
    )
    assert res.status_code == 200
    body = res.json()
    assert body["mode"] == "multi-files"
    assert [leaf["label"] for leaf in body["leaves"]] == ["a.txt", "b.txt", "c.txt"]
    assert body["merkleRoot"] == "0x7435da1b4e57d0e38073aeceea78e3e0cf19212ccb2a6c60a74ef81d66973456"
