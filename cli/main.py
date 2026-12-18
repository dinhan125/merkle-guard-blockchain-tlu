"""
Giao diện dòng lệnh (CLI) cho công cụ MerkleGuard.
Phụ trách: Module 1 (Đỗ Đình An)
Cách chạy: python -m cli.main --help
"""

import argparse
import json
import sys
from pathlib import Path
from typing import Optional, Sequence

from core.chunker import DEFAULT_CHUNK_SIZE
from core.differ import diff_files
from core.hasher import hash_leaf, normalize_hex_hash, short_hash, to_hex
from core.merkle_tree import MerkleTree


def _configure_utf8_output() -> None:
    """Đảm bảo in tiếng Việt không bị lỗi mã hóa trên Windows PowerShell."""
    if hasattr(sys.stdout, "reconfigure"):
        try:
            sys.stdout.reconfigure(encoding="utf-8", errors="replace")
        except Exception:
            pass
    if hasattr(sys.stderr, "reconfigure"):
        try:
            sys.stderr.reconfigure(encoding="utf-8", errors="replace")
        except Exception:
            pass


def _build_tree_from_path(target: str, chunk_size: int) -> MerkleTree:
    path = Path(target)
    if not path.exists():
        raise FileNotFoundError(f"Không tìm thấy đường dẫn: {path}")
    if path.is_dir():
        return MerkleTree.from_directory(path)
    return MerkleTree.from_file(path, chunk_size=chunk_size)


def cmd_build(args: argparse.Namespace) -> int:
    tree = _build_tree_from_path(args.path, chunk_size=args.chunk_size)
    manifest = tree.to_dict()

    if args.out:
        out_path = Path(args.out)
        out_path.parent.mkdir(parents=True, exist_ok=True)
        out_path.write_text(json.dumps(manifest, indent=2, ensure_ascii=False), encoding="utf-8")

    if args.json:
        print(json.dumps(manifest, indent=2, ensure_ascii=False))
    else:
        print("=== MERKLEGUARD — DỰNG CÂY MERKLE ===")
        print(f"Nguồn dữ liệu : {args.path} ({tree.mode})")
        print(f"Thuật toán    : {tree.ALGORITHM} (Prefix 0x00/0x01, Promote Odd Node)")
        if tree.chunk_size is not None:
            print(f"Kích thước    : {tree.chunk_size} bytes/chunk")
        print(f"Số nút lá     : {tree.leaf_count}")
        print(f"Chiều cao cây : {tree.height} tầng")
        print(f"Merkle Root   : {tree.root_hex}")
        if args.out:
            print(f"Đã lưu tệp    : {args.out}")

    return 0


def cmd_prove(args: argparse.Namespace) -> int:
    tree = _build_tree_from_path(args.path, chunk_size=args.chunk_size)
    proof_payload = tree.export_proof_dict(args.index)

    out_path = Path(args.out)
    out_path.parent.mkdir(parents=True, exist_ok=True)
    out_path.write_text(json.dumps(proof_payload, indent=2, ensure_ascii=False), encoding="utf-8")

    if args.json:
        print(json.dumps(proof_payload, indent=2, ensure_ascii=False))
    else:
        print("=== MERKLEGUARD — XUẤT BẰNG CHỨNG MERKLE PROOF ===")
        print(f"Phần tử       : #{proof_payload['leafIndex']} ({proof_payload['leafLabel']})")
        print(f"Leaf Hash     : {proof_payload['leafHash']}")
        print(f"Merkle Root   : {proof_payload['merkleRoot']}")
        print(f"Số bước Proof : {len(proof_payload['proof'])} (O(log2 N))")
        print(f"Đã xuất tệp   : {out_path}")

    return 0


def cmd_verify(args: argparse.Namespace) -> int:
    proof_path = Path(args.proof)
    if not proof_path.exists():
        raise FileNotFoundError(f"Không tìm thấy tệp bằng chứng: {proof_path}")

    proof_data = json.loads(proof_path.read_text(encoding="utf-8"))
    proof_steps = proof_data.get("proof")
    if not isinstance(proof_steps, list):
        raise ValueError("Tệp bằng chứng thiếu trường danh sách 'proof'.")

    expected_root = args.root or proof_data.get("merkleRoot")
    if not expected_root:
        raise ValueError("Thiếu Merkle Root để đối chiếu (trong tệp proof hoặc tham số --root).")

    try:
        expected_root_norm = normalize_hex_hash(expected_root)
        root_format_valid = True
    except (TypeError, ValueError):
        expected_root_norm = str(expected_root)
        root_format_valid = False

    def _matches_declared_leaf(computed_hex: str) -> bool:
        if "leafHash" not in proof_data:
            return True
        try:
            return normalize_hex_hash(proof_data["leafHash"]) == computed_hex
        except (TypeError, ValueError):
            return False

    # Nếu người dùng cung cấp tệp hoặc chuỗi dữ liệu thô, băm lại trực tiếp để kiểm chứng dữ liệu gốc
    if args.file is not None:
        raw_bytes = Path(args.file).read_bytes()
        computed_leaf_hex = to_hex(hash_leaf(raw_bytes))
        leaf_matches_proof = _matches_declared_leaf(computed_leaf_hex)
        proof_valid = root_format_valid and MerkleTree.verify_proof(
            computed_leaf_hex, proof_steps, expected_root_norm
        )
        is_valid = leaf_matches_proof and proof_valid
        leaf_hash_used = computed_leaf_hex
    elif args.data is not None:
        computed_leaf_hex = to_hex(hash_leaf(args.data.encode("utf-8")))
        leaf_matches_proof = _matches_declared_leaf(computed_leaf_hex)
        proof_valid = root_format_valid and MerkleTree.verify_proof(
            computed_leaf_hex, proof_steps, expected_root_norm
        )
        is_valid = leaf_matches_proof and proof_valid
        leaf_hash_used = computed_leaf_hex
    else:
        leaf_hash_used = str(proof_data.get("leafHash", ""))
        is_valid = root_format_valid and MerkleTree.verify_proof(
            leaf_hash_used, proof_steps, expected_root_norm
        )

    result = {
        "valid": is_valid,
        "leafHash": leaf_hash_used,
        "expectedRoot": expected_root_norm,
        "proofSteps": len(proof_steps),
    }

    if args.json:
        print(json.dumps(result, indent=2, ensure_ascii=False))
    else:
        status_label = "HỢP LỆ (TOÀN VẸN)" if is_valid else "KHÔNG HỢP LỆ (DỮ LIỆU HOẶC PROOF BỊ SAI LỆCH)"
        print("=== MERKLEGUARD — XÁC THỰC MERKLE PROOF ===")
        print(f"Kết quả       : {status_label}")
        print(f"Leaf Hash     : {leaf_hash_used}")
        print(f"Expected Root : {expected_root_norm}")
        print(f"Số bước Proof : {len(proof_steps)}")

    return 0 if is_valid else 1


def cmd_diff(args: argparse.Namespace) -> int:
    report = diff_files(args.original, args.suspect, chunk_size=args.chunk_size)
    payload = report.to_dict()

    if args.json:
        print(json.dumps(payload, indent=2, ensure_ascii=False))
    else:
        print("=== MERKLEGUARD — ĐỐI CHIẾU & KHOANH VÙNG DỮ LIỆU ===")
        print(f"Tệp gốc       : {args.original}")
        print(f"Tệp nghi ngờ  : {args.suspect}")
        print(f"Root gốc      : {report.expected_root}")
        print(f"Root kiểm tra : {report.actual_root}")
        print(f"Số nút so sánh: {report.nodes_compared} / {report.expected_leaf_count} lá")

        if report.is_intact:
            print(f"Kết quả       : TOÀN VẸN 100% ({report.intact_count}/{report.expected_leaf_count} chunks khớp).")
        else:
            print(
                f"Kết quả       : PHÁT HIỆN THAY ĐỔI — {len(report.tampered_blocks)} khối bất thường "
                f"({report.intact_count}/{report.expected_leaf_count} chunks nguyên vẹn):"
            )
            for item in report.tampered_blocks:
                byte_info = (
                    f" [byte {item.offset_start}..{item.offset_end})"
                    if item.offset_start is not None and item.offset_end is not None
                    else ""
                )
                exp_s = short_hash(item.expected_hash) if item.expected_hash else "(không có)"
                act_s = short_hash(item.actual_hash) if item.actual_hash else "(không có)"
                print(
                    f"  - Chunk #{item.index}{byte_info} [{item.status.upper()}]: "
                    f"gốc={exp_s} | thực tế={act_s}"
                )

    return 0 if report.is_intact else 1


def build_parser() -> argparse.ArgumentParser:
    parser = argparse.ArgumentParser(
        prog="merkleguard",
        description="Công cụ kiểm tra tính toàn vẹn dữ liệu bằng Merkle Tree (Module 1 - CSE TLU)",
    )
    subparsers = parser.add_subparsers(dest="command", required=True)

    # Lệnh build
    p_build = subparsers.add_parser("build", help="Dựng cây Merkle và in ra Merkle Root")
    p_build.add_argument("path", help="Đường dẫn tệp hoặc thư mục")
    p_build.add_argument(
        "--chunk-size",
        type=int,
        default=DEFAULT_CHUNK_SIZE,
        help="Kích thước mỗi chunk tính theo bytes (mặc định: 65536)",
    )
    p_build.add_argument("--out", help="Lưu cấu trúc manifest cây Merkle ra tệp JSON")
    p_build.add_argument("--json", action="store_true", help="In kết quả dưới dạng JSON")

    # Lệnh prove
    p_prove = subparsers.add_parser("prove", help="Xuất tệp bằng chứng Merkle Proof cho một khối")
    p_prove.add_argument("path", help="Đường dẫn tệp hoặc thư mục gốc")
    p_prove.add_argument("--index", type=int, required=True, help="Chỉ số khối cần tạo bằng chứng")
    p_prove.add_argument(
        "--chunk-size",
        type=int,
        default=DEFAULT_CHUNK_SIZE,
        help="Kích thước mỗi chunk (bytes)",
    )
    p_prove.add_argument("--out", default="merkle_proof.json", help="Đường dẫn tệp JSON đầu ra")
    p_prove.add_argument("--json", action="store_true", help="In nội dung bằng chứng ra JSON")

    # Lệnh verify
    p_verify = subparsers.add_parser("verify", help="Xác thực khối dữ liệu với tệp Merkle Proof")
    p_verify.add_argument("--proof", required=True, help="Đường dẫn tệp merkle_proof.json")
    p_verify.add_argument("--root", help="Merkle Root chuẩn cần đối chiếu (ví dụ lấy từ Smart Contract)")
    p_verify.add_argument("--file", help="Tệp dữ liệu gốc cần băm lại để kiểm tra khớp với bằng chứng")
    p_verify.add_argument("--data", help="Chuỗi văn bản UTF-8 cần băm lại để kiểm tra khớp với bằng chứng")
    p_verify.add_argument("--json", action="store_true", help="In kết quả dưới dạng JSON")

    # Lệnh diff
    p_diff = subparsers.add_parser("diff", help="Đối chiếu 2 tệp để tìm vị trí chunk bị thay đổi")
    p_diff.add_argument("original", help="Tệp gốc đáng tin cậy")
    p_diff.add_argument("suspect", help="Tệp nghi ngờ bị thay đổi")
    p_diff.add_argument(
        "--chunk-size",
        type=int,
        default=DEFAULT_CHUNK_SIZE,
        help="Kích thước mỗi chunk (bytes)",
    )
    p_diff.add_argument("--json", action="store_true", help="In kết quả dưới dạng JSON")

    return parser


def main(argv: Optional[Sequence[str]] = None) -> int:
    _configure_utf8_output()
    parser = build_parser()
    args = parser.parse_args(argv)

    handlers = {
        "build": cmd_build,
        "prove": cmd_prove,
        "verify": cmd_verify,
        "diff": cmd_diff,
    }

    try:
        return handlers[args.command](args)
    except Exception as exc:
        print(f"[Lỗi] {exc}", file=sys.stderr)
        return 2


if __name__ == "__main__":
    raise SystemExit(main())
