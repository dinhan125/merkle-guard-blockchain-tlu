import React, { useState } from "react";
import {
  AlertCircle,
  CheckCircle2,
  Download,
  FileCheck2,
  FileSearch,
  FileUp,
  Layers,
  ShieldAlert,
  ShieldCheck,
} from "lucide-react";
import ChunkAuditTable from "../components/ChunkAuditTable";
import {
  exportMultiFileProof,
  exportSingleFileProof,
  verifyFileIntegrity,
  verifyStandaloneProof,
} from "../services/auditService";
import { formatContractError, verifyProofOnChain } from "../services/blockchainService";

const CHUNK_PRESETS = [
  { label: "64 bytes (Demo tệp nhỏ)", value: 64 },
  { label: "256 bytes (Demo CSV)", value: 256 },
  { label: "4 KB (4096 B)", value: 4096 },
  { label: "64 KB (Mặc định - 65536 B)", value: 65536 },
];

export default function IntegrityAuditPage({ treeData }) {
  const [subTab, setSubTab] = useState("diff");

  // --- State Tab 1: Giám định đối chiếu tệp ---
  const [originalFile, setOriginalFile] = useState(null);
  const [suspectFile, setSuspectFile] = useState(null);
  const [chunkSize, setChunkSize] = useState(256);
  const [auditLoading, setAuditLoading] = useState(false);
  const [auditError, setAuditError] = useState("");
  const [auditResult, setAuditResult] = useState(null);

  // --- State Tab 2A: Xuất merkle_proof.json ---
  const [exportMode, setExportMode] = useState("single"); // "single" | "multi"
  const [exportFile, setExportFile] = useState(null);
  const [exportMultiFiles, setExportMultiFiles] = useState([]);
  const [exportChunkSize, setExportChunkSize] = useState(256);
  const [exportLeafIndex, setExportLeafIndex] = useState(0);
  const [sortByName, setSortByName] = useState(false);
  const [exportLoading, setExportLoading] = useState(false);
  const [exportError, setExportError] = useState("");
  const [exportedProof, setExportedProof] = useState(null);

  // --- State Tab 2B: Xác minh độc lập tệp + merkle_proof.json ---
  const [verifyTargetFile, setVerifyTargetFile] = useState(null);
  const [verifyProofFile, setVerifyProofFile] = useState(null);
  const [expectedRootOverride, setExpectedRootOverride] = useState("");
  const [verifyLoading, setVerifyLoading] = useState(false);
  const [verifyError, setVerifyError] = useState("");
  const [verifyResult, setVerifyResult] = useState(null);
  const [onChainStatus, setOnChainStatus] = useState(null); // { loading, valid, error }
  const [parsedProofForChain, setParsedProofForChain] = useState(null);

  async function handleRunAudit(e) {
    e.preventDefault();
    setAuditError("");
    setAuditResult(null);
    if (!originalFile || !suspectFile) {
      setAuditError("Vui lòng chọn cả Tệp gốc và Tệp nghi ngờ để đối chiếu.");
      return;
    }
    setAuditLoading(true);
    try {
      const data = await verifyFileIntegrity(originalFile, suspectFile, chunkSize);
      setAuditResult(data);
    } catch (err) {
      setAuditError(err.message || "Lỗi khi giám định tệp.");
    } finally {
      setAuditLoading(false);
    }
  }

  async function handleExportProof(e) {
    e.preventDefault();
    setExportError("");
    setExportedProof(null);
    setExportLoading(true);
    try {
      let data;
      if (exportMode === "single") {
        if (!exportFile) {
          throw new Error("Vui lòng chọn tệp cần xuất Merkle Proof.");
        }
        data = await exportSingleFileProof(exportFile, Number(exportLeafIndex), Number(exportChunkSize));
      } else {
        if (!exportMultiFiles.length) {
          throw new Error("Vui lòng chọn danh sách nhiều tệp.");
        }
        data = await exportMultiFileProof(exportMultiFiles, Number(exportLeafIndex), sortByName);
      }
      setExportedProof(data);
    } catch (err) {
      setExportError(err.message || "Không thể xuất Merkle Proof.");
    } finally {
      setExportLoading(false);
    }
  }

  function handleDownloadProofJson() {
    if (!exportedProof) return;
    const blob = new Blob([JSON.stringify(exportedProof, null, 2)], {
      type: "application/json",
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `merkle_proof_leaf_${exportedProof.leafIndex}.json`;
    a.click();
    URL.revokeObjectURL(url);
  }

  async function handleVerifyProof(e) {
    e.preventDefault();
    setVerifyError("");
    setVerifyResult(null);
    setOnChainStatus(null);

    if (!verifyTargetFile || !verifyProofFile) {
      setVerifyError("Vui lòng tải lên cả Tệp cần kiểm tra và tệp merkle_proof.json.");
      return;
    }

    setVerifyLoading(true);
    try {
      const proofText = await verifyProofFile.text();
      setParsedProofForChain(JSON.parse(proofText));
      const data = await verifyStandaloneProof(
        verifyTargetFile,
        verifyProofFile,
        expectedRootOverride
      );
      setVerifyResult(data);
    } catch (err) {
      setVerifyError(err.message || "Xác minh bằng chứng thất bại.");
    } finally {
      setVerifyLoading(false);
    }
  }

  async function handleVerifyOnChain() {
    if (!verifyResult || !parsedProofForChain) return;
    setOnChainStatus({ loading: true, valid: null, error: "" });
    try {
      const rootToUse = verifyResult.expectedRoot;
      const valid = await verifyProofOnChain({
        leafHash: verifyResult.computedLeafHash,
        proof: parsedProofForChain.proof || [],
        expectedRoot: verifyResult.expectedRoot,
      });
      setOnChainStatus({ loading: false, valid, error: "" });
    } catch (err) {
      setOnChainStatus({ loading: false, valid: null, error: formatContractError(err) });
    }
  }

  return (
    <div className="space-y-6">
      {/* Header & Sub-tabs */}
      <div className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
        <div>
          <h2 className="text-base font-bold text-slate-900">
            Module 3 — Giám Định Toàn Vẹn Tệp &amp; Bằng Chứng Merkle Proof
          </h2>
          <p className="text-xs text-slate-500">
            Phụ trách: Dương Nguyên Anh · Định vị chính xác Chunk #i lỗi và xác thực độc lập qua{" "}
            <code className="font-mono text-indigo-600">merkle_proof.json</code>
          </p>
        </div>

        <div className="flex rounded-lg border border-slate-200 bg-slate-100 p-1 text-xs font-semibold">
          <button
            type="button"
            onClick={() => setSubTab("diff")}
            className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 transition ${
              subTab === "diff"
                ? "bg-white text-indigo-700 shadow-sm"
                : "text-slate-600 hover:text-slate-900"
            }`}
          >
            <FileSearch className="h-3.5 w-3.5" />
            1. Giám định đối chiếu tệp
          </button>
          <button
            type="button"
            onClick={() => setSubTab("proof")}
            className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 transition ${
              subTab === "proof"
                ? "bg-white text-indigo-700 shadow-sm"
                : "text-slate-600 hover:text-slate-900"
            }`}
          >
            <FileCheck2 className="h-3.5 w-3.5" />
            2. Xuất &amp; Xác minh Proof
          </button>
        </div>
      </div>

      {/* TAB 1: GIÁM ĐỊNH ĐỐI CHIẾU TỆP */}
      {subTab === "diff" && (
        <div className="space-y-6">
          <form
            onSubmit={handleRunAudit}
            className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm"
          >
            <div className="grid gap-4 md:grid-cols-3">
              <div>
                <label className="mb-1.5 block text-xs font-semibold text-slate-700">
                  Tệp gốc chuẩn (Original)
                </label>
                <input
                  type="file"
                  onChange={(e) => setOriginalFile(e.target.files?.[0] || null)}
                  className="block w-full rounded-lg border border-slate-300 bg-slate-50 px-3 py-2 text-xs text-slate-700 file:mr-3 file:rounded-md file:border-0 file:bg-indigo-50 file:px-2.5 file:py-1 file:text-xs file:font-semibold file:text-indigo-700 hover:file:bg-indigo-100"
                />
              </div>

              <div>
                <label className="mb-1.5 block text-xs font-semibold text-slate-700">
                  Tệp nghi ngờ cần kiểm tra (Suspect)
                </label>
                <input
                  type="file"
                  onChange={(e) => setSuspectFile(e.target.files?.[0] || null)}
                  className="block w-full rounded-lg border border-slate-300 bg-slate-50 px-3 py-2 text-xs text-slate-700 file:mr-3 file:rounded-md file:border-0 file:bg-rose-50 file:px-2.5 file:py-1 file:text-xs file:font-semibold file:text-rose-700 hover:file:bg-rose-100"
                />
              </div>

              <div>
                <label className="mb-1.5 block text-xs font-semibold text-slate-700">
                  Kích thước mỗi Chunk
                </label>
                <select
                  value={chunkSize}
                  onChange={(e) => setChunkSize(Number(e.target.value))}
                  className="block w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-slate-800 focus:border-indigo-500 focus:outline-none"
                >
                  {CHUNK_PRESETS.map((p) => (
                    <option key={p.value} value={p.value}>
                      {p.label}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {auditError && (
              <div className="mt-4 flex items-center gap-2 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700">
                <AlertCircle className="h-4 w-4 shrink-0" />
                <span>{auditError}</span>
              </div>
            )}

            <div className="mt-4 flex items-center justify-between gap-3">
              <p className="text-xs text-slate-500">
                Gợi ý: Có thể dùng cặp tệp mẫu{" "}
                <code className="font-mono text-slate-700">samples/bang_diem_goc.csv</code> và{" "}
                <code className="font-mono text-slate-700">samples/bang_diem_bi_sua.csv</code> với
                Chunk 256 bytes.
              </p>
              <button
                type="submit"
                disabled={auditLoading}
                className="inline-flex items-center gap-2 rounded-lg bg-indigo-600 px-4 py-2 text-xs font-semibold text-white shadow-sm transition hover:bg-indigo-700 disabled:opacity-50"
              >
                <FileSearch className="h-4 w-4" />
                {auditLoading ? "Đang đối chiếu..." : "Chạy Giám Định Toàn Vẹn"}
              </button>
            </div>
          </form>

          {auditResult && (
            <div className="space-y-4">
              {/* Banner Kết luận */}
              <div
                className={`flex flex-wrap items-center justify-between gap-4 rounded-xl border p-4 ${
                  auditResult.isIntact
                    ? "border-emerald-200 bg-emerald-50 text-emerald-900"
                    : "border-rose-200 bg-rose-50 text-rose-900"
                }`}
              >
                <div className="flex items-center gap-3">
                  {auditResult.isIntact ? (
                    <ShieldCheck className="h-8 w-8 text-emerald-600" />
                  ) : (
                    <ShieldAlert className="h-8 w-8 text-rose-600" />
                  )}
                  <div>
                    <h3 className="text-sm font-bold">
                      {auditResult.isIntact
                        ? "KẾT LUẬN: TỆP NGUYÊN VẸN 100% — KHÔNG PHÁT HIỆN THAY ĐỔI"
                        : `CẢNH BÁO: PHÁT HIỆN ${auditResult.tamperedCount} KHỐI DỮ LIỆU BỊ CAN THIỆP!`}
                    </h3>
                    <p className="text-xs opacity-85">
                      Nguyên vẹn: {auditResult.intactCount}/{auditResult.expectedLeafCount} chunks ·
                      Số nút đã đối chiếu (Top-down Pruning): {auditResult.nodesCompared}
                    </p>
                  </div>
                </div>
              </div>

              {/* So sánh 2 Merkle Root */}
              <div className="grid gap-3 md:grid-cols-2">
                <div className="rounded-xl border border-slate-200 bg-white p-3.5">
                  <div className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                    Merkle Root Tệp Gốc ({auditResult.originalFileName})
                  </div>
                  <div className="mt-1 break-all font-mono text-xs text-slate-800">
                    {auditResult.expectedRoot}
                  </div>
                </div>
                <div className="rounded-xl border border-slate-200 bg-white p-3.5">
                  <div className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                    Merkle Root Tệp Nghi Ngờ ({auditResult.suspectFileName})
                  </div>
                  <div
                    className={`mt-1 break-all font-mono text-xs ${
                      auditResult.isIntact ? "text-emerald-700" : "font-semibold text-rose-700"
                    }`}
                  >
                    {auditResult.actualRoot}
                  </div>
                </div>
              </div>

              <ChunkAuditTable chunks={auditResult.chunks} />
            </div>
          )}
        </div>
      )}

      {/* TAB 2: XUẤT & XÁC MINH MERKLE PROOF */}
      {subTab === "proof" && (
        <div className="grid gap-6 lg:grid-cols-2">
          {/* Cột Trái: Xuất merkle_proof.json */}
          <div className="space-y-4 rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold text-slate-900">
                Xuất Bằng Chứng <code className="font-mono text-indigo-600">merkle_proof.json</code>
              </h3>
              <div className="flex rounded-md border border-slate-200 bg-slate-50 p-0.5 text-[11px] font-semibold">
                <button
                  type="button"
                  onClick={() => setExportMode("single")}
                  className={`rounded px-2 py-1 ${
                    exportMode === "single" ? "bg-white text-indigo-700 shadow-sm" : "text-slate-600"
                  }`}
                >
                  1 Tệp (Chunk)
                </button>
                <button
                  type="button"
                  onClick={() => setExportMode("multi")}
                  className={`rounded px-2 py-1 ${
                    exportMode === "multi" ? "bg-white text-indigo-700 shadow-sm" : "text-slate-600"
                  }`}
                >
                  Đa Tệp (Multi-file)
                </button>
              </div>
            </div>

            {treeData?.merkleRoot && (
              <div className="rounded-lg border border-indigo-100 bg-indigo-50/70 px-3 py-2 text-[11px] text-indigo-800">
                Cây gần nhất từ Module 1:{" "}
                <span className="font-semibold">{treeData.datasetName}</span> ({treeData.leafCount}{" "}
                lá) · Root:{" "}
                <code className="font-mono">{treeData.merkleRoot.slice(0, 14)}...</code>
              </div>
            )}

            <form onSubmit={handleExportProof} className="space-y-3">
              {exportMode === "single" ? (
                <>
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-slate-700">
                      Chọn tệp tin
                    </label>
                    <input
                      type="file"
                      onChange={(e) => setExportFile(e.target.files?.[0] || null)}
                      className="block w-full rounded-lg border border-slate-300 bg-slate-50 px-3 py-2 text-xs"
                    />
                  </div>
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="mb-1 block text-xs font-semibold text-slate-700">
                        Chunk Size (bytes)
                      </label>
                      <select
                        value={exportChunkSize}
                        onChange={(e) => setExportChunkSize(Number(e.target.value))}
                        className="block w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
                      >
                        {CHUNK_PRESETS.map((p) => (
                          <option key={p.value} value={p.value}>
                            {p.label}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="mb-1 block text-xs font-semibold text-slate-700">
                        Chỉ số Chunk (leafIndex)
                      </label>
                      <input
                        type="number"
                        min={0}
                        value={exportLeafIndex}
                        onChange={(e) => setExportLeafIndex(Number(e.target.value))}
                        className="block w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs"
                      />
                    </div>
                  </div>
                </>
              ) : (
                <>
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-slate-700">
                      Chọn nhiều tệp tin (giữ Ctrl để chọn nhiều)
                    </label>
                    <input
                      type="file"
                      multiple
                      onChange={(e) => setExportMultiFiles(Array.from(e.target.files || []))}
                      className="block w-full rounded-lg border border-slate-300 bg-slate-50 px-3 py-2 text-xs"
                    />
                  </div>
                  <div className="grid grid-cols-2 items-center gap-3">
                    <div>
                      <label className="mb-1 block text-xs font-semibold text-slate-700">
                        Chỉ số tệp (leafIndex)
                      </label>
                      <input
                        type="number"
                        min={0}
                        value={exportLeafIndex}
                        onChange={(e) => setExportLeafIndex(Number(e.target.value))}
                        className="block w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs"
                      />
                    </div>
                    <label className="mt-4 inline-flex items-center gap-2 text-xs text-slate-700">
                      <input
                        type="checkbox"
                        checked={sortByName}
                        onChange={(e) => setSortByName(e.target.checked)}
                        className="rounded border-slate-300"
                      />
                      Sắp xếp theo tên tệp
                    </label>
                  </div>
                </>
              )}

              {exportError && (
                <p className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700">
                  {exportError}
                </p>
              )}

              <button
                type="submit"
                disabled={exportLoading}
                className="inline-flex w-full items-center justify-center gap-2 rounded-lg bg-slate-900 px-4 py-2 text-xs font-semibold text-white transition hover:bg-slate-800 disabled:opacity-50"
              >
                <Layers className="h-4 w-4" />
                {exportLoading ? "Đang tạo Proof..." : "Sinh Bằng Chứng Merkle Proof"}
              </button>
            </form>

            {exportedProof && (
              <div className="space-y-2 border-t border-slate-100 pt-3">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold text-emerald-700">
                    Đã tạo Proof cho lá #{exportedProof.leafIndex} ({exportedProof.leafLabel})
                  </span>
                  <button
                    type="button"
                    onClick={handleDownloadProofJson}
                    className="inline-flex items-center gap-1.5 rounded-md bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-700"
                  >
                    <Download className="h-3.5 w-3.5" />
                    Tải merkle_proof.json
                  </button>
                </div>
                <pre className="max-h-60 overflow-auto rounded-lg bg-slate-900 p-3 font-mono text-[11px] text-slate-100">
                  {JSON.stringify(exportedProof, null, 2)}
                </pre>
              </div>
            )}
          </div>

          {/* Cột Phải: Xác minh độc lập tệp + merkle_proof.json */}
          <div className="space-y-4 rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
            <div>
              <h3 className="text-sm font-bold text-slate-900">
                Xác Minh Độc Lập Tệp Kèm Bằng Chứng
              </h3>
              <p className="text-xs text-slate-500">
                Chỉ cần 1 tệp lẻ + <code className="font-mono">merkle_proof.json</code>, không cần
                toàn bộ tập dữ liệu gốc.
              </p>
            </div>

            <form onSubmit={handleVerifyProof} className="space-y-3">
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">
                  1. Tệp đơn lẻ / khối dữ liệu cần kiểm tra
                </label>
                <input
                  type="file"
                  onChange={(e) => setVerifyTargetFile(e.target.files?.[0] || null)}
                  className="block w-full rounded-lg border border-slate-300 bg-slate-50 px-3 py-2 text-xs"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">
                  2. Tệp bằng chứng (merkle_proof.json)
                </label>
                <input
                  type="file"
                  accept=".json,application/json"
                  onChange={(e) => setVerifyProofFile(e.target.files?.[0] || null)}
                  className="block w-full rounded-lg border border-slate-300 bg-slate-50 px-3 py-2 text-xs"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">
                  3. Merkle Root đối chiếu (Tùy chọn — mặc định lấy từ proof.json)
                </label>
                <input
                  type="text"
                  placeholder="0x... (có thể dán Merkle Root lấy từ Smart Contract)"
                  value={expectedRootOverride}
                  onChange={(e) => setExpectedRootOverride(e.target.value)}
                  className="block w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-xs"
                />
              </div>

              {verifyError && (
                <p className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700">
                  {verifyError}
                </p>
              )}

              <button
                type="submit"
                disabled={verifyLoading}
                className="inline-flex w-full items-center justify-center gap-2 rounded-lg bg-indigo-600 px-4 py-2 text-xs font-semibold text-white transition hover:bg-indigo-700 disabled:opacity-50"
              >
                <FileUp className="h-4 w-4" />
                {verifyLoading ? "Đang xác minh..." : "Xác Minh Bằng Chứng"}
              </button>
            </form>

            {verifyResult && (
              <div className="space-y-3 border-t border-slate-100 pt-3">
                <div
                  className={`flex items-center justify-between gap-3 rounded-lg border p-3 ${
                    verifyResult.isValid
                      ? "border-emerald-200 bg-emerald-50 text-emerald-900"
                      : "border-rose-200 bg-rose-50 text-rose-900"
                  }`}
                >
                  <div className="flex items-center gap-2">
                    {verifyResult.isValid ? (
                      <CheckCircle2 className="h-5 w-5 text-emerald-600" />
                    ) : (
                      <AlertCircle className="h-5 w-5 text-rose-600" />
                    )}
                    <div>
                      <div className="text-xs font-bold">
                        {verifyResult.isValid
                          ? "HỢP LỆ — Dữ liệu khớp 100% với Merkle Proof & Root!"
                          : "KHÔNG HỢP LỆ — Dữ liệu hoặc Proof bị sai lệch!"}
                      </div>
                      <div className="text-[11px] opacity-80">
                        Leaf #{verifyResult.leafIndex} ({verifyResult.leafLabel})
                      </div>
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={handleVerifyOnChain}
                    disabled={onChainStatus?.loading}
                    className="shrink-0 rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-[11px] font-semibold text-slate-800 hover:bg-slate-50"
                  >
                    {onChainStatus?.loading ? "Đang gọi..." : "Verify 0-Gas On-chain"}
                  </button>
                </div>

                {onChainStatus && !onChainStatus.loading && (
                  <div
                    className={`rounded-lg border px-3 py-2 text-xs ${
                      onChainStatus.error
                        ? "border-amber-200 bg-amber-50 text-amber-800"
                        : onChainStatus.valid
                        ? "border-emerald-200 bg-emerald-50 text-emerald-800"
                        : "border-rose-200 bg-rose-50 text-rose-800"
                    }`}
                  >
                    {onChainStatus.error
                      ? `On-chain: ${onChainStatus.error}`
                      : onChainStatus.valid
                      ? "Smart Contract verifyInclusionProof() xác nhận: TRUE (Hợp lệ On-chain)"
                      : "Smart Contract verifyInclusionProof() xác nhận: FALSE (Không khớp Root)"}
                  </div>
                )}

                <div className="space-y-1.5 rounded-lg bg-slate-50 p-3 font-mono text-[11px] text-slate-700">
                  <div>
                    <span className="font-semibold">Computed Leaf:</span>{" "}
                    {verifyResult.computedLeafHash}
                  </div>
                  <div>
                    <span className="font-semibold">Computed Root:</span>{" "}
                    {verifyResult.computedRoot}
                  </div>
                  <div>
                    <span className="font-semibold">Expected Root:</span>{" "}
                    {verifyResult.expectedRoot}
                  </div>
                </div>

                {verifyResult.steps?.length > 0 && (
                  <div className="space-y-1">
                    <div className="text-xs font-semibold text-slate-700">
                      Các bước tính ngược lên Merkle Root ({verifyResult.steps.length} bước):
                    </div>
                    <div className="max-h-40 space-y-1 overflow-auto">
                      {verifyResult.steps.map((s) => (
                        <div
                          key={s.step}
                          className="rounded border border-slate-200 bg-slate-50 px-2.5 py-1.5 font-mono text-[11px] text-slate-600"
                        >
                          Bước {s.step}: ghép {s.isLeft ? "Sibling (Trái)" : "Sibling (Phải)"}{" "}
                          <span className="text-indigo-700">{s.siblingHash.slice(0, 14)}...</span>{" "}
                          → <span className="text-slate-900">{s.nextHash.slice(0, 14)}...</span>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
