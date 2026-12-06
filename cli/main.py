"""
Giao diện dòng lệnh (CLI) cho công cụ MerkleGuard.
Phụ trách: Thành viên 1
Cách chạy: python -m cli.main --help
"""

import argparse


def build_parser() -> argparse.ArgumentParser:
    parser = argparse.ArgumentParser(
        prog="merkleguard",
        description="Công cụ kiểm tra tính toàn vẹn dữ liệu bằng Merkle Tree",
    )
    subparsers = parser.add_subparsers(dest="command", required=True)

    # Lệnh build
    p_build = subparsers.add_parser("build", help="Dựng cây Merkle và in ra Merkle Root")
    p_build.add_argument("path", help="Đường dẫn tệp hoặc thư mục")
    p_build.add_argument("--chunk-size", type=int, default=65536, help="Kích thước mỗi chunk (bytes)")

    # Lệnh prove
    p_prove = subparsers.add_parser("prove", help="Xuất tệp bằng chứng Merkle Proof cho một khối")
    p_prove.add_argument("path", help="Đường dẫn tệp gốc")
    p_prove.add_argument("--index", type=int, required=True, help="Chỉ số khối cần tạo bằng chứng")
    p_prove.add_argument("--out", default="merkle_proof.json", help="Đường dẫn tệp JSON đầu ra")

    # Lệnh verify
    p_verify = subparsers.add_parser("verify", help="Xác thực khối dữ liệu với tệp Merkle Proof")
    p_verify.add_argument("--proof", required=True, help="Đường dẫn tệp merkle_proof.json")

    # Lệnh diff
    p_diff = subparsers.add_parser("diff", help="Đối chiếu 2 tệp để tìm vị trí chunk bị thay đổi")
    p_diff.add_argument("original", help="Tệp gốc đáng tin cậy")
    p_diff.add_argument("suspect", help="Tệp nghi ngờ bị thay đổi")
    p_diff.add_argument("--chunk-size", type=int, default=65536, help="Kích thước mỗi chunk (bytes)")

    return parser


def main() -> None:
    parser = build_parser()
    args = parser.parse_args()
    # TODO (Thành viên 1): Kết nối từng lệnh CLI với các hàm trong thư mục /core
    print(f"[MerkleGuard CLI] Đã nhận lệnh: {args.command} — Đang chờ cài đặt từ /core.")


if __name__ == "__main__":
    main()
