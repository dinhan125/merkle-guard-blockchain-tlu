import React, { useEffect, useState } from "react";
import {
  Blocks,
  FileSearch,
  FlaskConical,
  GitBranch,
  ShieldCheck,
  Wifi,
  WifiOff,
} from "lucide-react";
import BuildTreePage from "./pages/BuildTreePage";
import ModulePlaceholderPage from "./pages/ModulePlaceholderPage";
import { checkBackendHealth } from "./services/merkleApi";

const TABS = [
  {
    id: "module1",
    label: "1. Khởi tạo & Sơ đồ cây",
    icon: GitBranch,
    badge: "Module 1",
  },
  {
    id: "module2",
    label: "2. Bảo chứng Blockchain",
    icon: Blocks,
    badge: "Module 2",
  },
  {
    id: "module3",
    label: "3. Giám định & Proof",
    icon: FileSearch,
    badge: "Module 3",
  },
  {
    id: "module4",
    label: "4. Tamper Simulator",
    icon: FlaskConical,
    badge: "Module 4",
  },
];

export default function App() {
  const [activeTab, setActiveTab] = useState("module1");
  const [backendOnline, setBackendOnline] = useState(null);

  // State dùng chung giữa Module 1 và các Module 2, 3, 4 (tránh xung đột kiến trúc)
  const [treeData, setTreeData] = useState(null);
  const [selectedLeafIndex, setSelectedLeafIndex] = useState(null);
  const [proofTrace, setProofTrace] = useState(null);

  useEffect(() => {
    let mounted = true;
    checkBackendHealth()
      .then(() => mounted && setBackendOnline(true))
      .catch(() => mounted && setBackendOnline(false));
    return () => {
      mounted = false;
    };
  }, []);

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900">
      {/* Top Navigation Bar */}
      <header className="sticky top-0 z-20 border-b border-slate-200 bg-white/90 backdrop-blur">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-4 px-4 py-3 sm:px-6">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-indigo-600 text-white shadow-sm">
              <ShieldCheck className="h-6 w-6" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h1 className="text-base font-bold tracking-tight text-slate-900">MerkleGuard</h1>
                <span className="rounded-md bg-slate-100 px-2 py-0.5 text-[11px] font-semibold text-slate-600">
                  CSE - TLU · Blockchain
                </span>
              </div>
              <p className="text-xs text-slate-500">
                Công cụ kiểm tra tính toàn vẹn dữ liệu bằng Merkle Tree &amp; Smart Contract
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 text-xs">
            <span
              className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 font-medium ${
                backendOnline === true
                  ? "bg-emerald-50 text-emerald-700 border border-emerald-200"
                  : backendOnline === false
                  ? "bg-rose-50 text-rose-700 border border-rose-200"
                  : "bg-slate-100 text-slate-500"
              }`}
            >
              {backendOnline === false ? (
                <WifiOff className="h-3.5 w-3.5" />
              ) : (
                <Wifi className="h-3.5 w-3.5" />
              )}
              {backendOnline === true
                ? "FastAPI Backend: Online"
                : backendOnline === false
                ? "FastAPI Backend: Offline (Chạy port 8000)"
                : "Đang kiểm tra Backend..."}
            </span>
          </div>
        </div>

        {/* 4 Module Navigation Tabs */}
        <div className="mx-auto max-w-7xl px-4 sm:px-6">
          <nav className="-mb-px flex gap-1 overflow-x-auto">
            {TABS.map((tab) => {
              const Icon = tab.icon;
              const isActive = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setActiveTab(tab.id)}
                  className={`inline-flex shrink-0 items-center gap-2 border-b-2 px-4 py-2.5 text-xs font-semibold transition ${
                    isActive
                      ? "border-indigo-600 text-indigo-700"
                      : "border-transparent text-slate-500 hover:border-slate-300 hover:text-slate-700"
                  }`}
                >
                  <Icon className="h-4 w-4" />
                  {tab.label}
                </button>
              );
            })}
          </nav>
        </div>
      </header>

      {/* Main Content */}
      <main className="mx-auto max-w-7xl px-4 py-6 sm:px-6">
        {activeTab === "module1" && (
          <BuildTreePage
            treeData={treeData}
            selectedLeafIndex={selectedLeafIndex}
            proofTrace={proofTrace}
            onTreeBuilt={(data) => {
              setTreeData(data);
              setSelectedLeafIndex(null);
              setProofTrace(null);
            }}
            onProofSelected={(index, trace) => {
              setSelectedLeafIndex(index);
              setProofTrace(trace);
            }}
          />
        )}

        {/* Các slot giữ chỗ độc lập để TV2, TV3, TV4 gắn component trang của mình vào mà không xung đột */}
        {activeTab === "module2" && (
          <ModulePlaceholderPage
            moduleNumber={2}
            title="Bảo Chứng Chuỗi Khối, Smart Contract & Tích Hợp Ví Web3"
            owner="Phạm Quang Anh"
            branchName="feat/blockchain-registry"
            description="Kết nối MetaMask qua ethers.js để neo Merkle Root bất biến, quản lý lịch sử phiên bản và xác thực Merkle Proof 0 Gas trực tiếp trên DataIntegrityRegistry.sol."
            treeData={treeData}
            proofTrace={proofTrace}
          />
        )}

        {activeTab === "module3" && (
          <ModulePlaceholderPage
            moduleNumber={3}
            title="Giám Định Toàn Vẹn Tệp & Xác Minh Bằng Chứng Độc Lập"
            owner="Dương Nguyên Anh"
            branchName="feat/integrity-audit-proof"
            description="Đối chiếu tệp nghi ngờ để khoanh vùng chính xác chunk xanh/đỏ và xác thực tệp lẻ đi kèm tệp merkle_proof.json."
            treeData={treeData}
            proofTrace={proofTrace}
          />
        )}

        {activeTab === "module4" && (
          <ModulePlaceholderPage
            moduleNumber={4}
            title="Phòng Thí Nghiệm Mô Phỏng Tấn Công (Tamper Simulator) & Hiệu Năng"
            owner="Phạm Kim Anh"
            branchName="feat/tamper-simulator-lab"
            description="Sửa trực tiếp khối văn bản mẫu để quan sát hiệu ứng tuyết lở dây chuyền và biểu đồ phân tích độ phức tạp O(log₂ N)."
            treeData={treeData}
            proofTrace={proofTrace}
          />
        )}
      </main>
    </div>
  );
}
