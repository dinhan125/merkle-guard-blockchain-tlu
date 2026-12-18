import React from "react";
import { GitBranch, Info } from "lucide-react";

/**
 * Trang giữ chỗ sạch sẽ cho các Module 2, 3, 4 nhằm đảm bảo không xung đột Git.
 * Đồng thời minh họa dữ liệu `treeData` và `proofTrace` đã sẵn sàng nhận từ Module 1.
 */
export default function ModulePlaceholderPage({
  moduleNumber,
  title,
  owner,
  branchName,
  description,
  treeData,
  proofTrace,
}) {
  return (
    <div className="rounded-2xl border border-slate-200 bg-white p-8 shadow-sm">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <span className="inline-flex items-center gap-1.5 rounded-full bg-indigo-50 px-3 py-1 text-xs font-semibold text-indigo-700">
            <GitBranch className="h-3.5 w-3.5" />
            Module {moduleNumber} · Nhánh {branchName}
          </span>
          <h2 className="mt-3 text-xl font-bold text-slate-900">{title}</h2>
          <p className="mt-1 text-sm text-slate-600">
            Phụ trách: <strong>{owner}</strong> — {description}
          </p>
        </div>
      </div>

      <div className="mt-6 rounded-xl border border-slate-200 bg-slate-50 p-4 text-xs text-slate-700">
        <div className="flex items-center gap-2 font-semibold text-slate-900">
          <Info className="h-4 w-4 text-indigo-600" />
          Dữ liệu dùng chung đang nhận trực tiếp từ Module 1 (Context Handoff):
        </div>
        {treeData ? (
          <div className="mt-2.5 space-y-1.5 font-mono">
            <div>
              <span className="text-slate-500">datasetName:</span> {treeData.datasetName} (
              {treeData.leafCount} lá)
            </div>
            <div className="break-all">
              <span className="text-slate-500">merkleRoot :</span>{" "}
              <span className="font-semibold text-emerald-700">{treeData.merkleRoot}</span>
            </div>
            {proofTrace && (
              <div>
                <span className="text-slate-500">selectedProof:</span> Leaf #{proofTrace.leafIndex} (
                {proofTrace.proof.length} bước Sibling)
              </div>
            )}
          </div>
        ) : (
          <p className="mt-2 text-slate-500">
            Chưa có cây Merkle nào được khởi tạo. Hãy dựng một cây ở tab{" "}
            <strong>Module 1: Khởi tạo &amp; Sơ đồ cây</strong> — <code>merkleRoot</code> và{" "}
            <code>proofTrace</code> sẽ tự động truyền sang đây.
          </p>
        )}
      </div>
    </div>
  );
}
