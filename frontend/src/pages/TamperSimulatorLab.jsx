import React, { useState } from "react";
import { BarChart2, GitBranch } from "lucide-react";
import TamperSimulator from "../components/TamperSimulator";
import ComplexityBenchmark from "../components/ComplexityBenchmark";

const TABS = [
  {
    id: "simulator",
    label: "Mô phỏng tấn công (Tamper Simulator)",
    icon: GitBranch,
  },
  {
    id: "benchmark",
    label: "Đánh giá hiệu năng O(log2 N)",
    icon: BarChart2,
  },
];

export default function TamperSimulatorLab() {
  const [activeTab, setActiveTab] = useState("simulator");

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900">
      {/* Thanh chuyển tab của Module 4 */}
      <div className="border-b border-slate-200 bg-white/95 backdrop-blur">
        <div className="mx-auto flex max-w-7xl flex-col gap-3 px-4 py-4 sm:flex-row sm:items-center sm:justify-between sm:px-6">
          <div>
            <p className="text-xs font-bold uppercase tracking-wider text-indigo-600">
              MerkleGuard — Module 4
            </p>
            <h1 className="text-lg font-extrabold text-slate-900 sm:text-xl">
              Phòng thí nghiệm Mô phỏng &amp; Đánh giá Hiệu năng
            </h1>
          </div>

          <div
            role="tablist"
            aria-label="Chức năng Module 4"
            className="inline-flex flex-wrap gap-2 rounded-2xl border border-slate-200 bg-slate-100 p-1.5"
          >
            {TABS.map((tab) => {
              const Icon = tab.icon;
              const isActive = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  role="tab"
                  aria-selected={isActive}
                  onClick={() => setActiveTab(tab.id)}
                  className={`inline-flex items-center gap-2 rounded-xl px-4 py-2 text-sm font-semibold transition-all ${
                    isActive
                      ? "bg-white text-indigo-700 shadow-sm ring-1 ring-slate-200"
                      : "text-slate-600 hover:bg-white/60 hover:text-slate-900"
                  }`}
                >
                  <Icon className="h-4 w-4" />
                  <span>{tab.label}</span>
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* Nội dung từng tab */}
      <main className="py-2">
        {activeTab === "simulator" ? (
          <TamperSimulator />
        ) : (
          <ComplexityBenchmark />
        )}
      </main>
    </div>
  );
}
