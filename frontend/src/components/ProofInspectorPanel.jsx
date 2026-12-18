import React, { useEffect, useState } from "react";
import {
  ArrowRight,
  CheckCircle2,
  Copy,
  Download,
  FileKey2,
  ShieldAlert,
  ShieldCheck,
} from "lucide-react";
import { formatBytes, shortHash, verifyProofLocally } from "../services/merkleApi";

/**
 * Bảng kiểm tra chi tiết đường đi Sibling Path và xuất tệp `merkle_proof.json` chuẩn Mục 3.3 README.
 */
export default function ProofInspectorPanel({ leafMeta, proofTrace, loading }) {
  const [localVerify, setLocalVerify] = useState(null);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    let active = true;
    if (!proofTrace) {
      setLocalVerify(null);
      return;
    }

    verifyProofLocally(proofTrace.leafHash, proofTrace.proof, proofTrace.merkleRoot).then((res) => {
      if (active) setLocalVerify(res);
    });

    return () => {
      active = false;
    };
  }, [proofTrace]);

  if (loading) {
    return (
      <div className="rounded-2xl border border-slate-200 bg-white p-6 text-center text-sm text-slate-500 shadow-sm">
        Đang trích xuất đường đi Sibling Path từ Backend...
      </div>
    );
  }

  if (!proofTrace) {
    return (
      <div className="rounded-2xl border border-dashed border-slate-300 bg-white/70 p-6 text-center text-sm text-slate-500">
        Chọn một <strong>Nút Lá</strong> trên sơ đồ cây hoặc trong bảng danh sách bên dưới để xem
        công thức tính từng bước và xuất <code>merkle_proof.json</code>.
      </div>
    );
  }

  // Xuất đúng JSON schema chuẩn Mục 3.3 README.md (dùng chung cho Module 2 & Module 3)
  const standardProofJson = {
    algorithm: proofTrace.algorithm || "SHA-256",
    leafIndex: proofTrace.leafIndex,
    leafLabel: proofTrace.leafLabel,
    leafHash: proofTrace.leafHash,
    merkleRoot: proofTrace.merkleRoot,
    proof: proofTrace.proof,
  };

  const handleCopyProof = async () => {
    await navigator.clipboard.writeText(JSON.stringify(standardProofJson, null, 2));
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  };

  const handleDownloadProof = () => {
    const blob = new Blob([JSON.stringify(standardProofJson, null, 2)], {
      type: "application/json;charset=utf-8",
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `merkle_proof_leaf_${proofTrace.leafIndex}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="rounded-2xl border border-slate-200 bg-white shadow-sm overflow-hidden">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 bg-gradient-to-r from-violet-50 via-white to-emerald-50 px-5 py-3.5">
        <div className="flex items-center gap-2.5">
          <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-violet-100 text-violet-700">
            <FileKey2 className="h-5 w-5" />
          </div>
          <div>
            <h3 className="text-sm font-semibold text-slate-900">
              Chi Tiết Bằng Chứng Merkle Proof — Nút Lá #{proofTrace.leafIndex} (
              <span className="text-blue-700">{proofTrace.leafLabel}</span>)
            </h3>
            <p className="text-xs text-slate-500">
              Số bước Sibling cần gửi: <strong>{proofTrace.proof.length}</strong> phép băm (
              {proofTrace.proof.length * 32} bytes)
              {leafMeta?.offsetStart !== null && leafMeta?.offsetStart !== undefined && (
                <>
                  {" "}
                  · Vị trí tệp:{" "}
                  <span className="font-mono">
                    byte [{leafMeta.offsetStart}..{leafMeta.offsetEnd})
                  </span>{" "}
                  ({formatBytes(leafMeta.size)})
                </>
              )}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {localVerify && (
            <span
              className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-semibold ${
                localVerify.valid
                  ? "bg-emerald-100 text-emerald-800"
                  : "bg-rose-100 text-rose-800"
              }`}
            >
              {localVerify.valid ? (
                <>
                  <ShieldCheck className="h-3.5 w-3.5" />
                  Trình duyệt tự kiểm chứng: Hợp lệ
                </>
              ) : (
                <>
                  <ShieldAlert className="h-3.5 w-3.5" />
                  Kiểm chứng thất bại
                </>
              )}
            </span>
          )}

          <button
            type="button"
            onClick={handleCopyProof}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
          >
            {copied ? <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" /> : <Copy className="h-3.5 w-3.5" />}
            {copied ? "Đã sao chép" : "Sao chép JSON"}
          </button>

          <button
            type="button"
            onClick={handleDownloadProof}
            className="inline-flex items-center gap-1.5 rounded-lg bg-violet-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-violet-700"
          >
            <Download className="h-3.5 w-3.5" />
            Tải merkle_proof.json
          </button>
        </div>
      </div>

      {/* Các bước tính lại từ Leaf lên Merkle Root */}
      <div className="grid gap-5 p-5 lg:grid-cols-12">
        <div className="space-y-2.5 lg:col-span-7">
          <div className="text-xs font-semibold uppercase tracking-wider text-slate-500">
            Lộ trình tính toán Sibling Path (Từ lá lên đỉnh)
          </div>

          {/* Bước 0: Nút lá */}
          <div className="rounded-xl border border-blue-200 bg-blue-50/70 p-3 text-xs">
            <div className="flex items-center justify-between">
              <span className="font-semibold text-blue-900">
                Bước 0 — Nút Lá #{proofTrace.leafIndex} (Prefix <code>0x00</code>)
              </span>
              <span className="font-mono text-[11px] text-blue-700">L0·N{proofTrace.leafIndex}</span>
            </div>
            <div className="mt-1 break-all font-mono text-[11px] text-blue-950">
              {proofTrace.leafHash}
            </div>
          </div>

          {/* Các tầng ghép nối */}
          {proofTrace.trace?.steps?.length === 0 && (
            <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-xs text-emerald-900">
              Cây chỉ có duy nhất 1 nút lá (N = 1) nên <code>Merkle Root = Leaf Hash</code>, mảng{" "}
              <code>proof</code> rỗng <code>[]</code>.
            </div>
          )}

          {proofTrace.trace?.steps?.map((step, i) => (
            <div
              key={`${step.parentNodeId}-${i}`}
              className={`rounded-xl border p-3 text-xs ${
                step.action === "promote"
                  ? "border-amber-200 border-dashed bg-amber-50/60"
                  : "border-slate-200 bg-slate-50/70"
              }`}
            >
              {step.action === "promote" ? (
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-semibold text-amber-900">
                    Tầng {step.level} → {step.level + 1}: Promote Odd Node (không cần ghép Sibling)
                  </span>
                  <span className="font-mono text-[11px] text-amber-800">
                    {shortHash(step.parentHash)} → {step.parentNodeId}
                  </span>
                </div>
              ) : (
                <div className="space-y-1.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-semibold text-slate-800">
                      Bước #{step.step} — Ghép Sibling nằm bên{" "}
                      <span className="rounded bg-violet-100 px-1.5 py-0.5 text-violet-800">
                        {step.isLeft ? "TRÁI (isLeft: true)" : "PHẢI (isLeft: false)"}
                      </span>
                    </span>
                    <span className="font-mono text-[11px] text-slate-500">
                      {step.siblingNodeId} → {step.parentNodeId}
                    </span>
                  </div>

                  <div className="flex flex-wrap items-center gap-1.5 font-mono text-[11px]">
                    <span className="rounded bg-slate-200 px-1.5 py-0.5 text-slate-700">
                      SHA256(0x01 ∥
                    </span>
                    <span
                      className={`rounded px-1.5 py-0.5 ${
                        step.isLeft
                          ? "bg-violet-100 font-semibold text-violet-900"
                          : "bg-emerald-100 font-semibold text-emerald-900"
                      }`}
                      title={step.leftHash}
                    >
                      {shortHash(step.leftHash, 8, 5)}
                    </span>
                    <span className="text-slate-400">∥</span>
                    <span
                      className={`rounded px-1.5 py-0.5 ${
                        !step.isLeft
                          ? "bg-violet-100 font-semibold text-violet-900"
                          : "bg-emerald-100 font-semibold text-emerald-900"
                      }`}
                      title={step.rightHash}
                    >
                      {shortHash(step.rightHash, 8, 5)}
                    </span>
                    <span className="rounded bg-slate-200 px-1.5 py-0.5 text-slate-700">)</span>
                    <ArrowRight className="h-3.5 w-3.5 text-slate-400" />
                    <span
                      className="rounded bg-emerald-600 px-1.5 py-0.5 font-semibold text-white"
                      title={step.parentHash}
                    >
                      {shortHash(step.parentHash, 8, 5)}
                    </span>
                  </div>
                </div>
              )}
            </div>
          ))}
        </div>

        {/* Khung xem trước JSON chuẩn Mục 3.3 */}
        <div className="flex flex-col lg:col-span-5">
          <div className="mb-2 flex items-center justify-between text-xs">
            <span className="font-semibold uppercase tracking-wider text-slate-500">
              Định dạng JSON chuẩn (Mục 3.3 README)
            </span>
            <span className="font-mono text-[11px] text-slate-400">Solidity &amp; Python Compatible</span>
          </div>
          <pre className="merkle-scroll flex-1 overflow-auto rounded-xl bg-slate-900 p-3.5 font-mono text-[11px] leading-relaxed text-emerald-300">
            {JSON.stringify(standardProofJson, null, 2)}
          </pre>
        </div>
      </div>
    </div>
  );
}
