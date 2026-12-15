import React, { useMemo, useState } from "react";
import {
  CheckCircle2,
  Copy,
  Download,
  FileCode2,
  Files,
  FileUp,
  FolderKanban,
  Hash,
  Layers,
  Loader2,
  Plus,
  Search,
  Sparkles,
  Trash2,
  UploadCloud,
} from "lucide-react";
import MerkleTreeVisualizer from "../components/MerkleTreeVisualizer";
import ProofInspectorPanel from "../components/ProofInspectorPanel";
import {
  buildProofTraceFromTree,
  buildTreeFromBlocks,
  buildTreeFromFile,
  buildTreeFromMultiFiles,
  fetchProofWithTrace,
  formatBytes,
  shortHash,
} from "../services/merkleApi";

const CHUNK_PRESETS = [
  { label: "64 B (Demo file nhỏ)", value: 64 },
  { label: "128 B", value: 128 },
  { label: "256 B", value: 256 },
  { label: "1 KB", value: 1024 },
  { label: "4 KB", value: 4096 },
  { label: "64 KB (Chuẩn)", value: 65536 },
];

const GOLDEN_VECTOR_BLOCKS = ["Block_A", "Block_B", "Block_C"];
const SAMPLE_TX_BLOCKS = [
  "TX#01: An -> Binh (1.5 ETH)",
  "TX#02: Binh -> Cuong (0.8 ETH)",
  "TX#03: Cuong -> Duc (2.0 ETH)",
  "TX#04: Duc -> Em (0.4 ETH)",
  "TX#05: Em -> Phuong (1.2 ETH)",
  "TX#06: Phuong -> Giang (0.9 ETH)",
  "TX#07: Giang -> Ha (3.1 ETH)",
];

/**
 * Module 1 (Đỗ Đình An): Khởi Tạo Cây Merkle, Xử Lý File Đa Khối & Trực Quan Hóa Sơ Đồ Cây.
 */
export default function BuildTreePage({
  treeData,
  selectedLeafIndex,
  proofTrace,
  onTreeBuilt,
  onProofSelected,
}) {
  const [inputMode, setInputMode] = useState("file"); // "file" | "multi" | "blocks"

  // State cho chế độ 1 tệp (Chunk-based)
  const [singleFile, setSingleFile] = useState(null);
  const [chunkSize, setChunkSize] = useState(64);
  const [dragActive, setDragActive] = useState(false);

  // State cho chế độ Đa tệp (Multi-file)
  const [multiFiles, setMultiFiles] = useState([]);
  const [sortByName, setSortByName] = useState(true);
  const [multiDatasetName, setMultiDatasetName] = useState("bo-ho-so-tlu");

  // State cho chế độ Khối văn bản (Text Blocks)
  const [textBlocks, setTextBlocks] = useState(GOLDEN_VECTOR_BLOCKS);
  const [blocksDatasetName, setBlocksDatasetName] = useState("golden-test-vector");

  // State chung
  const [building, setBuilding] = useState(false);
  const [proofLoading, setProofLoading] = useState(false);
  const [error, setError] = useState("");
  const [copiedRoot, setCopiedRoot] = useState(false);
  const [leafSearch, setLeafSearch] = useState("");

  const selectLeafAndComputeProof = async (data, index) => {
    if (!data || index < 0 || index >= data.leafCount) return;

    // Nếu đã có sẵn toàn bộ levels trong treeData thì trích xuất tức thì (0ms)
    const instantTrace = buildProofTraceFromTree(data, index);
    if (instantTrace) {
      onProofSelected(index, instantTrace);
      return;
    }

    // Nếu cây quá lớn (visualTruncated=true), gọi API /api/merkle/proof từ leafHashes
    setProofLoading(true);
    try {
      const leafHashes = data.leaves.map((l) => l.hash);
      const labels = data.leaves.map((l) => l.label);
      const remoteTrace = await fetchProofWithTrace(leafHashes, index, labels);
      onProofSelected(index, remoteTrace);
    } catch (err) {
      setError(`Không thể trích xuất Merkle Proof: ${err.message}`);
    } finally {
      setProofLoading(false);
    }
  };

  const handleBuildResult = async (result) => {
    onTreeBuilt(result);
    await selectLeafAndComputeProof(result, 0);
  };

  const handleBuildSingleFile = async (e) => {
    e.preventDefault();
    if (!singleFile) {
      setError("Vui lòng chọn hoặc kéo-thả 1 tệp tin trước khi dựng cây.");
      return;
    }
    const parsedSize = Number(chunkSize);
    if (!Number.isInteger(parsedSize) || parsedSize < 16) {
      setError("Kích thước chunk phải là số nguyên >= 16 bytes.");
      return;
    }

    setError("");
    setBuilding(true);
    try {
      const result = await buildTreeFromFile(singleFile, parsedSize);
      await handleBuildResult(result);
    } catch (err) {
      setError(err.message || "Lỗi khi gửi tệp lên Backend FastAPI.");
    } finally {
      setBuilding(false);
    }
  };

  const handleBuildMultiFiles = async (e) => {
    e.preventDefault();
    if (multiFiles.length === 0) {
      setError("Vui lòng chọn ít nhất 1 tệp tin cho tập dữ liệu đa tệp.");
      return;
    }

    setError("");
    setBuilding(true);
    try {
      const result = await buildTreeFromMultiFiles(multiFiles, {
        sortByName,
        datasetName: multiDatasetName,
      });
      await handleBuildResult(result);
    } catch (err) {
      setError(err.message || "Lỗi khi xử lý danh sách tệp.");
    } finally {
      setBuilding(false);
    }
  };

  const handleBuildBlocks = async (overrideBlocks = null, overrideName = null) => {
    const targetBlocks = overrideBlocks ?? textBlocks;
    const targetName = overrideName ?? blocksDatasetName;
    if (!targetBlocks.length) {
      setError("Cần ít nhất 1 khối dữ liệu để dựng cây Merkle.");
      return;
    }

    setError("");
    setBuilding(true);
    try {
      const result = await buildTreeFromBlocks(targetBlocks, {
        datasetName: targetName,
      });
      await handleBuildResult(result);
    } catch (err) {
      setError(err.message || "Lỗi khi dựng cây từ các khối văn bản.");
    } finally {
      setBuilding(false);
    }
  };

  const handleCopyRoot = async () => {
    if (!treeData?.merkleRoot) return;
    await navigator.clipboard.writeText(treeData.merkleRoot);
    setCopiedRoot(true);
    setTimeout(() => setCopiedRoot(false), 1800);
  };

  const handleDownloadManifest = () => {
    if (!treeData) return;
    const blob = new Blob([JSON.stringify(treeData, null, 2)], {
      type: "application/json;charset=utf-8",
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `tree_manifest_${treeData.datasetName.replace(/[^\w.-]+/g, "_")}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const filteredLeaves = useMemo(() => {
    if (!treeData?.leaves) return [];
    const q = leafSearch.trim().toLowerCase();
    if (!q) return treeData.leaves;
    return treeData.leaves.filter(
      (leaf) =>
        String(leaf.index).includes(q) ||
        leaf.label.toLowerCase().includes(q) ||
        leaf.hash.toLowerCase().includes(q)
    );
  }, [treeData, leafSearch]);

  const selectedLeafMeta =
    treeData && selectedLeafIndex !== null ? treeData.leaves[selectedLeafIndex] : null;

  return (
    <div className="space-y-6">
      {/* Khu vực khởi tạo dữ liệu */}
      <section className="rounded-2xl border border-slate-200 bg-white shadow-sm overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 bg-slate-50/70 px-5 py-3.5">
          <div>
            <h2 className="text-base font-bold text-slate-900">
              Khởi Tạo Cây Merkle (SHA-256 · Prefix 0x00 / 0x01 · Promote Odd Node)
            </h2>
            <p className="text-xs text-slate-500">
              Chọn 1 tệp để băm theo từng chunk, tải nhiều tệp làm tập dữ liệu, hoặc chạy nhanh
              Golden Test Vector.
            </p>
          </div>

          {/* 3 Tab chọn nguồn dữ liệu */}
          <div className="inline-flex rounded-xl border border-slate-200 bg-white p-1 text-xs font-medium">
            <button
              type="button"
              onClick={() => setInputMode("file")}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 transition ${
                inputMode === "file"
                  ? "bg-indigo-600 text-white shadow-sm"
                  : "text-slate-600 hover:bg-slate-100"
              }`}
            >
              <FileUp className="h-3.5 w-3.5" />
              Tệp đơn lẻ (Chunk)
            </button>
            <button
              type="button"
              onClick={() => setInputMode("multi")}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 transition ${
                inputMode === "multi"
                  ? "bg-indigo-600 text-white shadow-sm"
                  : "text-slate-600 hover:bg-slate-100"
              }`}
            >
              <Files className="h-3.5 w-3.5" />
              Đa tệp (Multi-file)
            </button>
            <button
              type="button"
              onClick={() => setInputMode("blocks")}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 transition ${
                inputMode === "blocks"
                  ? "bg-indigo-600 text-white shadow-sm"
                  : "text-slate-600 hover:bg-slate-100"
              }`}
            >
              <FileCode2 className="h-3.5 w-3.5" />
              Khối văn bản / Golden Vector
            </button>
          </div>
        </div>

        <div className="p-5">
          {/* Chế độ 1: Tệp đơn lẻ */}
          {inputMode === "file" && (
            <form onSubmit={handleBuildSingleFile} className="grid gap-5 lg:grid-cols-12">
              <div className="lg:col-span-7">
                <label
                  onDragOver={(e) => {
                    e.preventDefault();
                    setDragActive(true);
                  }}
                  onDragLeave={() => setDragActive(false)}
                  onDrop={(e) => {
                    e.preventDefault();
                    setDragActive(false);
                    const dropped = e.dataTransfer.files?.[0];
                    if (dropped) setSingleFile(dropped);
                  }}
                  className={`flex cursor-pointer flex-col items-center justify-center rounded-xl border-2 border-dashed p-7 text-center transition ${
                    dragActive
                      ? "border-indigo-500 bg-indigo-50"
                      : singleFile
                      ? "border-emerald-400 bg-emerald-50/40"
                      : "border-slate-300 bg-slate-50/60 hover:border-indigo-400 hover:bg-indigo-50/30"
                  }`}
                >
                  <UploadCloud
                    className={`mb-2 h-9 w-9 ${
                      singleFile ? "text-emerald-600" : "text-indigo-500"
                    }`}
                  />
                  {singleFile ? (
                    <>
                      <div className="text-sm font-semibold text-slate-900">{singleFile.name}</div>
                      <div className="mt-1 text-xs text-slate-500">
                        Dung lượng: <strong>{formatBytes(singleFile.size)}</strong> · Dự kiến{" "}
                        <strong>
                          {Math.max(1, Math.ceil(singleFile.size / Math.max(16, Number(chunkSize) || 64)))}
                        </strong>{" "}
                        chunks (nhấn để chọn tệp khác)
                      </div>
                    </>
                  ) : (
                    <>
                      <div className="text-sm font-semibold text-slate-800">
                        Kéo-thả tệp vào đây hoặc nhấn để duyệt máy
                      </div>
                      <div className="mt-1 text-xs text-slate-500">
                        Hỗ trợ mọi định dạng (CSV, PDF, DOCX, ZIP, ảnh...) — thử ngay với{" "}
                        <code>samples/bang_diem_goc.csv</code>
                      </div>
                    </>
                  )}
                  <input
                    type="file"
                    className="hidden"
                    onChange={(e) => setSingleFile(e.target.files?.[0] || null)}
                  />
                </label>
              </div>

              <div className="flex flex-col justify-between gap-4 lg:col-span-5">
                <div className="space-y-2.5">
                  <label className="block text-xs font-semibold uppercase tracking-wider text-slate-600">
                    Kích thước mỗi Chunk (bytes)
                  </label>
                  <div className="flex flex-wrap gap-1.5">
                    {CHUNK_PRESETS.map((preset) => (
                      <button
                        key={preset.value}
                        type="button"
                        onClick={() => setChunkSize(preset.value)}
                        className={`rounded-lg border px-2.5 py-1 text-xs font-medium transition ${
                          Number(chunkSize) === preset.value
                            ? "border-indigo-600 bg-indigo-50 text-indigo-700"
                            : "border-slate-200 bg-white text-slate-600 hover:bg-slate-50"
                        }`}
                      >
                        {preset.label}
                      </button>
                    ))}
                  </div>
                  <input
                    type="number"
                    min={16}
                    max={16777216}
                    value={chunkSize}
                    onChange={(e) => setChunkSize(e.target.value)}
                    className="w-full rounded-xl border border-slate-300 px-3 py-2 font-mono text-sm focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-200"
                  />
                </div>

                <button
                  type="submit"
                  disabled={building}
                  className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-indigo-600 px-4 py-2.5 text-sm font-semibold text-white shadow-sm hover:bg-indigo-700 disabled:opacity-60"
                >
                  {building ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <Sparkles className="h-4 w-4" />
                  )}
                  {building ? "Đang băm & dựng cây Merkle..." : "Dựng Cây Merkle & Tính Root"}
                </button>
              </div>
            </form>
          )}

          {/* Chế độ 2: Đa tệp */}
          {inputMode === "multi" && (
            <form onSubmit={handleBuildMultiFiles} className="space-y-4">
              <div className="grid gap-4 md:grid-cols-12">
                <div className="md:col-span-6">
                  <label className="mb-1.5 block text-xs font-semibold text-slate-600">
                    Tên bộ dữ liệu
                  </label>
                  <input
                    type="text"
                    value={multiDatasetName}
                    onChange={(e) => setMultiDatasetName(e.target.value)}
                    className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-200"
                    placeholder="Ví dụ: bo-ho-so-tot-nghiep-k64"
                  />
                </div>
                <div className="flex items-end md:col-span-6">
                  <label className="inline-flex cursor-pointer items-center gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2 text-xs font-medium text-slate-700">
                    <input
                      type="checkbox"
                      checked={sortByName}
                      onChange={(e) => setSortByName(e.target.checked)}
                      className="rounded border-slate-300 text-indigo-600 focus:ring-indigo-500"
                    />
                    Sắp xếp xác định theo tên tệp (A → Z) trước khi dựng cây
                  </label>
                </div>
              </div>

              <label className="flex cursor-pointer flex-col items-center justify-center rounded-xl border-2 border-dashed border-slate-300 bg-slate-50/60 p-6 text-center hover:border-indigo-400 hover:bg-indigo-50/30">
                <FolderKanban className="mb-2 h-8 w-8 text-indigo-500" />
                <span className="text-sm font-semibold text-slate-800">
                  Chọn nhiều tệp tin cùng lúc (mỗi tệp trở thành 1 Nút Lá độc lập)
                </span>
                <span className="mt-1 text-xs text-slate-500">
                  Giúp trích xuất tệp <code>merkle_proof.json</code> riêng cho từng văn bản/hồ sơ
                </span>
                <input
                  type="file"
                  multiple
                  className="hidden"
                  onChange={(e) => {
                    const picked = Array.from(e.target.files || []);
                    if (picked.length) setMultiFiles((prev) => [...prev, ...picked]);
                  }}
                />
              </label>

              {multiFiles.length > 0 && (
                <div className="rounded-xl border border-slate-200 bg-slate-50 p-3">
                  <div className="mb-2 flex items-center justify-between text-xs">
                    <span className="font-semibold text-slate-700">
                      Đã chọn {multiFiles.length} tệp tin
                    </span>
                    <button
                      type="button"
                      onClick={() => setMultiFiles([])}
                      className="text-rose-600 hover:underline"
                    >
                      Xóa danh sách
                    </button>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {multiFiles.map((file, idx) => (
                      <span
                        key={`${file.name}-${idx}`}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs text-slate-700"
                      >
                        <span className="font-medium">{file.name}</span>
                        <span className="text-slate-400">({formatBytes(file.size)})</span>
                        <button
                          type="button"
                          onClick={() =>
                            setMultiFiles((prev) => prev.filter((_, i) => i !== idx))
                          }
                          className="text-slate-400 hover:text-rose-600"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </span>
                    ))}
                  </div>
                </div>
              )}

              <button
                type="submit"
                disabled={building || multiFiles.length === 0}
                className="inline-flex items-center gap-2 rounded-xl bg-indigo-600 px-5 py-2.5 text-sm font-semibold text-white shadow-sm hover:bg-indigo-700 disabled:opacity-60"
              >
                {building ? <Loader2 className="h-4 w-4 animate-spin" /> : <Sparkles className="h-4 w-4" />}
                Dựng Cây Merkle Đa Tệp ({multiFiles.length} lá)
              </button>
            </form>
          )}

          {/* Chế độ 3: Khối văn bản / Golden Test Vector */}
          {inputMode === "blocks" && (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setTextBlocks(GOLDEN_VECTOR_BLOCKS);
                      setBlocksDatasetName("golden-test-vector");
                      handleBuildBlocks(GOLDEN_VECTOR_BLOCKS, "golden-test-vector");
                    }}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-300 bg-emerald-50 px-3 py-1.5 text-xs font-semibold text-emerald-800 hover:bg-emerald-100"
                  >
                    <Sparkles className="h-3.5 w-3.5" />
                    Nạp &amp; Chạy Golden Test Vector (3 lá lẻ)
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setTextBlocks(SAMPLE_TX_BLOCKS);
                      setBlocksDatasetName("sample-7-transactions");
                      handleBuildBlocks(SAMPLE_TX_BLOCKS, "sample-7-transactions");
                    }}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-indigo-200 bg-indigo-50 px-3 py-1.5 text-xs font-semibold text-indigo-800 hover:bg-indigo-100"
                  >
                    Nạp mẫu 7 giao dịch (Promote đa tầng)
                  </button>
                </div>

                <button
                  type="button"
                  onClick={() =>
                    setTextBlocks((prev) => [...prev, `Block_${String.fromCharCode(65 + (prev.length % 26))}_${prev.length}`])
                  }
                  className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
                >
                  <Plus className="h-3.5 w-3.5" />
                  Thêm khối
                </button>
              </div>

              <div className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
                {textBlocks.map((val, idx) => (
                  <div
                    key={idx}
                    className="flex items-center gap-2 rounded-xl border border-slate-200 bg-slate-50 p-2"
                  >
                    <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-md bg-indigo-100 font-mono text-xs font-bold text-indigo-700">
                      {idx}
                    </span>
                    <input
                      type="text"
                      value={val}
                      onChange={(e) =>
                        setTextBlocks((prev) =>
                          prev.map((item, i) => (i === idx ? e.target.value : item))
                        )
                      }
                      className="min-w-0 flex-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs focus:border-indigo-500 focus:outline-none"
                    />
                    <button
                      type="button"
                      disabled={textBlocks.length <= 1}
                      onClick={() => setTextBlocks((prev) => prev.filter((_, i) => i !== idx))}
                      className="rounded p-1 text-slate-400 hover:bg-rose-50 hover:text-rose-600 disabled:opacity-30"
                      title="Xóa khối"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                ))}
              </div>

              <button
                type="button"
                disabled={building}
                onClick={() => handleBuildBlocks()}
                className="inline-flex items-center gap-2 rounded-xl bg-indigo-600 px-5 py-2.5 text-sm font-semibold text-white shadow-sm hover:bg-indigo-700 disabled:opacity-60"
              >
                {building ? <Loader2 className="h-4 w-4 animate-spin" /> : <Sparkles className="h-4 w-4" />}
                Dựng Cây Từ {textBlocks.length} Khối Văn Bản
              </button>
            </div>
          )}

          {error && (
            <div className="mt-4 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs font-medium text-rose-800">
              {error}
            </div>
          )}
        </div>
      </section>

      {/* Bảng chỉ số tóm tắt Merkle Root */}
      {treeData && (
        <section className="grid gap-4 md:grid-cols-12">
          <div className="rounded-2xl border border-indigo-200 bg-gradient-to-br from-indigo-950 via-slate-900 to-slate-900 p-5 text-white shadow-sm md:col-span-7">
            <div className="flex items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-indigo-300">
                <Hash className="h-3.5 w-3.5" />
                Merkle Root (32 Bytes — Sẵn sàng neo lên Smart Contract)
              </span>
              <span className="rounded-full bg-indigo-500/20 px-2.5 py-0.5 font-mono text-[11px] text-indigo-200">
                {treeData.datasetName}
              </span>
            </div>

            <div className="mt-2.5 break-all rounded-xl bg-white/10 px-3.5 py-2.5 font-mono text-sm font-semibold text-emerald-300">
              {treeData.merkleRoot}
            </div>

            <div className="mt-3.5 flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={handleCopyRoot}
                className="inline-flex items-center gap-1.5 rounded-lg bg-white/10 px-3 py-1.5 text-xs font-medium text-white hover:bg-white/20"
              >
                {copiedRoot ? (
                  <CheckCircle2 className="h-3.5 w-3.5 text-emerald-400" />
                ) : (
                  <Copy className="h-3.5 w-3.5" />
                )}
                {copiedRoot ? "Đã sao chép Root" : "Sao chép Merkle Root"}
              </button>
              <button
                type="button"
                onClick={handleDownloadManifest}
                className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-500 px-3 py-1.5 text-xs font-semibold text-white hover:bg-indigo-400"
              >
                <Download className="h-3.5 w-3.5" />
                Tải tree_manifest.json
              </button>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3 md:col-span-5">
            <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
              <div className="text-xs font-medium text-slate-500">Số Nút Lá (N)</div>
              <div className="mt-1 text-2xl font-bold text-slate-900">{treeData.leafCount}</div>
              <div className="mt-1 text-[11px] text-slate-400">Chế độ: {treeData.mode}</div>
            </div>

            <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
              <div className="text-xs font-medium text-slate-500">Chiều Cao Cây</div>
              <div className="mt-1 text-2xl font-bold text-indigo-700">{treeData.height} tầng</div>
              <div className="mt-1 text-[11px] text-slate-400">
                Proof tối đa: {Math.max(0, treeData.height - 1)} bước
              </div>
            </div>

            <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
              <div className="text-xs font-medium text-slate-500">Tổng Dung Lượng</div>
              <div className="mt-1 text-lg font-bold text-slate-900">
                {formatBytes(treeData.totalSize)}
              </div>
              <div className="mt-1 text-[11px] text-slate-400">
                {treeData.chunkSize ? `Chunk: ${formatBytes(treeData.chunkSize)}` : "Đa tệp / Văn bản"}
              </div>
            </div>

            <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
              <div className="text-xs font-medium text-slate-500">Lưu On-chain</div>
              <div className="mt-1 text-lg font-bold text-emerald-700">32 Bytes</div>
              <div className="mt-1 text-[11px] text-slate-400">Cố định O(1) Gas</div>
            </div>
          </div>
        </section>
      )}

      {/* Sơ đồ cây Merkle tương tác */}
      {treeData && (
        <MerkleTreeVisualizer
          treeData={treeData}
          selectedLeafIndex={selectedLeafIndex}
          proofTrace={proofTrace}
          onSelectLeaf={(idx) => selectLeafAndComputeProof(treeData, idx)}
        />
      )}

      {/* Bảng kiểm tra chi tiết Merkle Proof */}
      {treeData && (
        <ProofInspectorPanel
          leafMeta={selectedLeafMeta}
          proofTrace={proofTrace}
          loading={proofLoading}
        />
      )}

      {/* Danh sách toàn bộ Nút Lá để tìm kiếm và chọn nhanh */}
      {treeData && (
        <section className="rounded-2xl border border-slate-200 bg-white shadow-sm overflow-hidden">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 bg-slate-50/70 px-5 py-3">
            <div className="flex items-center gap-2">
              <Layers className="h-4 w-4 text-indigo-600" />
              <h3 className="text-sm font-semibold text-slate-900">
                Danh Sách Nút Lá ({treeData.leafCount} khối)
              </h3>
            </div>
            <div className="relative w-full sm:w-64">
              <Search className="pointer-events-none absolute left-3 top-2.5 h-3.5 w-3.5 text-slate-400" />
              <input
                type="text"
                value={leafSearch}
                onChange={(e) => setLeafSearch(e.target.value)}
                placeholder="Lọc theo index, tên hoặc hash..."
                className="w-full rounded-lg border border-slate-200 bg-white py-1.5 pl-8 pr-3 text-xs focus:border-indigo-500 focus:outline-none"
              />
            </div>
          </div>

          <div className="merkle-scroll max-h-72 overflow-auto">
            <table className="w-full text-left text-xs">
              <thead className="sticky top-0 bg-slate-50 text-[11px] uppercase tracking-wider text-slate-500">
                <tr>
                  <th className="px-4 py-2.5">Index</th>
                  <th className="px-4 py-2.5">Nhãn / Khối dữ liệu</th>
                  <th className="px-4 py-2.5">Phạm vi Byte</th>
                  <th className="px-4 py-2.5">Leaf Hash (SHA-256)</th>
                  <th className="px-4 py-2.5 text-right">Thao tác</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredLeaves.slice(0, 200).map((leaf) => {
                  const isCurrent = selectedLeafIndex === leaf.index;
                  return (
                    <tr
                      key={leaf.index}
                      onClick={() => selectLeafAndComputeProof(treeData, leaf.index)}
                      className={`cursor-pointer transition ${
                        isCurrent ? "bg-blue-50/80" : "hover:bg-slate-50"
                      }`}
                    >
                      <td className="px-4 py-2 font-mono font-semibold text-slate-700">
                        #{leaf.index}
                      </td>
                      <td className="px-4 py-2 font-medium text-slate-900">{leaf.label}</td>
                      <td className="px-4 py-2 font-mono text-slate-500">
                        {leaf.offsetStart !== null && leaf.offsetStart !== undefined
                          ? `[${leaf.offsetStart}..${leaf.offsetEnd})`
                          : formatBytes(leaf.size)}
                      </td>
                      <td className="px-4 py-2 font-mono text-slate-600" title={leaf.hash}>
                        {shortHash(leaf.hash, 12, 8)}
                      </td>
                      <td className="px-4 py-2 text-right">
                        <span
                          className={`inline-flex rounded-md px-2 py-0.5 text-[11px] font-semibold ${
                            isCurrent
                              ? "bg-blue-600 text-white"
                              : "bg-violet-50 text-violet-700 hover:bg-violet-100"
                          }`}
                        >
                          {isCurrent ? "Đang chọn" : "Xem Sibling Path"}
                        </span>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </section>
      )}
    </div>
  );
}
