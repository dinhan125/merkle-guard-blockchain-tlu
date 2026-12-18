import React, { useMemo, useState } from "react";
import { AlertTriangle, CheckCircle2, Filter } from "lucide-react";

const STATUS_META = {
  valid: {
    label: "Nguyên vẹn",
    badgeClass: "bg-emerald-100 text-emerald-800 border-emerald-200",
    rowClass: "bg-emerald-50/40 hover:bg-emerald-50/80",
  },
  modified: {
    label: "Bị sửa đổi",
    badgeClass: "bg-rose-100 text-rose-800 border-rose-200",
    rowClass: "bg-rose-50/70 hover:bg-rose-50",
  },
  missing: {
    label: "Bị thiếu (Cắt mất)",
    badgeClass: "bg-amber-100 text-amber-800 border-amber-200",
    rowClass: "bg-amber-50/70 hover:bg-amber-50",
  },
  added: {
    label: "Bị chèn thêm",
    badgeClass: "bg-orange-100 text-orange-800 border-orange-200",
    rowClass: "bg-orange-50/70 hover:bg-orange-50",
  },
};

function shortHex(hex) {
  if (!hex) return "—";
  if (hex.length <= 20) return hex;
  return `${hex.slice(0, 12)}...${hex.slice(-8)}`;
}

export default function ChunkAuditTable({ chunks = [] }) {
  const [onlyTampered, setOnlyTampered] = useState(false);

  const visibleChunks = useMemo(() => {
    if (!onlyTampered) return chunks;
    return chunks.filter((c) => c.status !== "valid");
  }, [chunks, onlyTampered]);

  const tamperedCount = useMemo(
    () => chunks.filter((c) => c.status !== "valid").length,
    [chunks]
  );

  if (!chunks.length) return null;

  return (
    <div className="rounded-xl border border-slate-200 bg-white shadow-sm">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 px-4 py-3">
        <div>
          <h3 className="text-sm font-semibold text-slate-900">
            Bảng Giám Định Chi Tiết Từng Khối Dữ Liệu ({chunks.length} chunks)
          </h3>
          <p className="text-xs text-slate-500">
            Xanh lá: khối nguyên vẹn · Đỏ/Cam: khối bị sửa đổi, thiếu hoặc chèn thêm kèm phạm vi byte
          </p>
        </div>

        <button
          type="button"
          onClick={() => setOnlyTampered((v) => !v)}
          className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-medium transition ${
            onlyTampered
              ? "border-rose-300 bg-rose-50 text-rose-700"
              : "border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100"
          }`}
        >
          <Filter className="h-3.5 w-3.5" />
          {onlyTampered
            ? `Đang lọc khối lỗi (${tamperedCount})`
            : `Chỉ xem khối lỗi (${tamperedCount})`}
        </button>
      </div>

      <div className="overflow-x-auto">
        <table className="min-w-full divide-y divide-slate-200 text-xs">
          <thead className="bg-slate-50 text-left font-semibold text-slate-600">
            <tr>
              <th className="px-4 py-2.5">Khối</th>
              <th className="px-4 py-2.5">Trạng thái</th>
              <th className="px-4 py-2.5">Phạm vi Byte (Offset)</th>
              <th className="px-4 py-2.5">Hash Gốc (Expected)</th>
              <th className="px-4 py-2.5">Hash Kiểm Tra (Actual)</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {visibleChunks.map((chunk) => {
              const meta = STATUS_META[chunk.status] || STATUS_META.modified;
              const isOk = chunk.status === "valid";
              return (
                <tr key={chunk.index} className={meta.rowClass}>
                  <td className="whitespace-nowrap px-4 py-2.5 font-mono font-semibold text-slate-800">
                    Chunk #{chunk.index}
                  </td>
                  <td className="whitespace-nowrap px-4 py-2.5">
                    <span
                      className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${meta.badgeClass}`}
                    >
                      {isOk ? (
                        <CheckCircle2 className="h-3 w-3" />
                      ) : (
                        <AlertTriangle className="h-3 w-3" />
                      )}
                      {meta.label}
                    </span>
                  </td>
                  <td className="whitespace-nowrap px-4 py-2.5 font-mono text-slate-700">
                    {chunk.offsetStart != null && chunk.offsetEnd != null
                      ? `${chunk.offsetStart.toLocaleString()} – ${chunk.offsetEnd.toLocaleString()} (${
                          chunk.offsetEnd - chunk.offsetStart
                        } B)`
                      : "—"}
                  </td>
                  <td className="px-4 py-2.5 font-mono text-slate-600" title={chunk.expectedHash}>
                    {shortHex(chunk.expectedHash)}
                  </td>
                  <td
                    className={`px-4 py-2.5 font-mono ${
                      isOk ? "text-slate-600" : "font-semibold text-rose-700"
                    }`}
                    title={chunk.actualHash}
                  >
                    {shortHex(chunk.actualHash)}
                  </td>
                </tr>
              );
            })}
            {!visibleChunks.length && (
              <tr>
                <td colSpan={5} className="px-4 py-6 text-center text-slate-500">
                  Không có khối dữ liệu nào bị thay đổi.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
