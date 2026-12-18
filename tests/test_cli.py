"""
Bộ kiểm thử đầu-cuối cho công cụ dòng lệnh `/cli/main.py`.
Phụ trách: Module 1 (Đỗ Đình An)
"""

import io
import json
import tempfile
import unittest
from contextlib import redirect_stderr, redirect_stdout
from pathlib import Path

from cli.main import main as cli_main


def run_cli(argv: list[str]) -> tuple[int, str, str]:
    out_buf = io.StringIO()
    err_buf = io.StringIO()
    with redirect_stdout(out_buf), redirect_stderr(err_buf):
        code = cli_main(argv)
    return code, out_buf.getvalue(), err_buf.getvalue()


class TestCLI(unittest.TestCase):
    def test_build_prove_verify_directory_workflow(self) -> None:
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            data_dir = root / "dataset"
            data_dir.mkdir()
            (data_dir / "01_a.txt").write_bytes(b"Block_A")
            (data_dir / "02_b.txt").write_bytes(b"Block_B")
            (data_dir / "03_c.txt").write_bytes(b"Block_C")

            manifest_path = root / "manifest.json"
            proof_path = root / "proof_0.json"

            # 1. Build trên thư mục (đa tệp)
            code, out, err = run_cli(["build", str(data_dir), "--out", str(manifest_path), "--json"])
            self.assertEqual(code, 0, msg=err)
            manifest = json.loads(out)
            self.assertEqual(
                manifest["merkleRoot"],
                "0x7435da1b4e57d0e38073aeceea78e3e0cf19212ccb2a6c60a74ef81d66973456",
            )
            self.assertTrue(manifest_path.exists())

            # 2. Prove cho tệp đầu tiên (01_a.txt)
            code, out, err = run_cli(["prove", str(data_dir), "--index", "0", "--out", str(proof_path), "--json"])
            self.assertEqual(code, 0, msg=err)
            proof = json.loads(out)
            self.assertEqual(len(proof["proof"]), 2)

            # 3. Verify tệp nguyên vẹn với tệp proof
            code, out, err = run_cli(
                ["verify", "--proof", str(proof_path), "--file", str(data_dir / "01_a.txt"), "--json"]
            )
            self.assertEqual(code, 0, msg=err)
            self.assertTrue(json.loads(out)["valid"])

            # 4. Verify khi tệp bị sửa đổi -> phải thất bại (exit code 1)
            tampered_file = root / "tampered.txt"
            tampered_file.write_bytes(b"Block_A_HACKED")
            code, out, _ = run_cli(
                ["verify", "--proof", str(proof_path), "--file", str(tampered_file), "--json"]
            )
            self.assertEqual(code, 1)
            self.assertFalse(json.loads(out)["valid"])

            # 5. Verify với On-chain Root sai -> phải thất bại (exit code 1)
            wrong_root = "0x" + "00" * 32
            code, out, _ = run_cli(
                ["verify", "--proof", str(proof_path), "--root", wrong_root, "--json"]
            )
            self.assertEqual(code, 1)
            self.assertFalse(json.loads(out)["valid"])

    def test_diff_command_intact_and_tampered(self) -> None:
        # So sánh chính nó -> exit 0
        code, out, err = run_cli(
            ["diff", "samples/bang_diem_goc.csv", "samples/bang_diem_goc.csv", "--chunk-size", "64", "--json"]
        )
        self.assertEqual(code, 0, msg=err)
        self.assertTrue(json.loads(out)["isIntact"])

        # So sánh bản bị sửa -> exit 1 và chỉ đúng Chunk #2
        code, out, err = run_cli(
            ["diff", "samples/bang_diem_goc.csv", "samples/bang_diem_bi_sua.csv", "--chunk-size", "64", "--json"]
        )
        self.assertEqual(code, 1, msg=err)
        report = json.loads(out)
        self.assertFalse(report["isIntact"])
        self.assertEqual(report["tamperedBlocks"][0]["index"], 2)


if __name__ == "__main__":
    unittest.main()
