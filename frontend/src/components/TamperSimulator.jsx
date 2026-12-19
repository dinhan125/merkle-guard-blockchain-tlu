import React, {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import {
  AlertTriangle,
  Check,
  Copy,
  GitBranch,
  Hash,
  Info,
  Layers,
  RotateCcw,
  ShieldAlert,
  ShieldCheck,
  X,
} from "lucide-react";
import {
  buildMerkleTreeFromTexts,
  getAffectedNodeIds,
  GOLDEN_TEST_VECTOR,
  PRESET_DEMO_BLOCKS,
} from "../utils/merkleLab";

const PRESETS = {
  golden: {
    id: "golden",
    label: "3 khối chuẩn (Golden Vector)",
    description: 'Vector kiểm thử chuẩn ["Block_A", "Block_B", "Block_C"]',
    blocks: GOLDEN_TEST_VECTOR,
  },
  demo: {
    id: "demo",
    label: "4 khối dữ liệu mẫu",
    description: "4 bản ghi giao dịch mẫu bằng tiếng Việt",
    blocks: PRESET_DEMO_BLOCKS,
  },
};

function shortenHash(hash, start = 10, end = 8) {
  if (!hash) return "—";
  if (hash.length <= start + end + 3) return hash;
  return `${hash.slice(0, start)}...${hash.slice(-end)}`;
}

function getNodeRoleLabel(node, totalLevels) {
  if (node.level === totalLevels - 1) return "Merkle Root";
  if (node.level === 0) return `Nút lá (Khối #${node.index})`;
  return "Nút nhánh trung gian";
}

function CopyHashButton({ value, title = "Sao chép mã băm đầy đủ" }) {
  const [copied, setCopied] = useState(false);

  const handleCopy = async (e) => {
    e.stopPropagation();
    if (!value || !navigator?.clipboard) return;
    try {
      await navigator.clipboard.writeText(value);
      setCopied(true);
      setTimeout(() => setCopied(false), 1600);
    } catch {
      // Clipboard API may be unavailable in insecure contexts.
    }
  };

  return (
    <button
      type="button"
      onClick={handleCopy}
      disabled={!value}
      title={title}
      className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-white px-2 py-1 text-xs font-medium text-slate-600 transition-colors hover:border-slate-300 hover:bg-slate-50 hover:text-slate-900 disabled:cursor-not-allowed disabled:opacity-40"
    >
      {copied ? (
        <>
          <Check className="h-3.5 w-3.5 text-emerald-600" />
          <span className="text-emerald-700">Đã chép</span>
        </>
      ) : (
        <>
          <Copy className="h-3.5 w-3.5" />
          <span>Copy</span>
        </>
      )}
    </button>
  );
}

export default function TamperSimulator() {
  const [presetKey, setPresetKey] = useState("golden");
  const [originalTexts, setOriginalTexts] = useState(() => [
    ...PRESETS.golden.blocks,
  ]);
  const [currentTexts, setCurrentTexts] = useState(() => [
    ...PRESETS.golden.blocks,
  ]);

  const [originalTree, setOriginalTree] = useState(null);
  const [currentTree, setCurrentTree] = useState(null);

  const [pinnedNodeId, setPinnedNodeId] = useState(null);
  const [hoveredNodeId, setHoveredNodeId] = useState(null);

  const treeContainerRef = useRef(null);
  const nodeElementRefs = useRef({});
  const [edges, setEdges] = useState([]);

  // Build reference Merkle Tree whenever originalTexts changes.
  useEffect(() => {
    let cancelled = false;
    buildMerkleTreeFromTexts(originalTexts).then((tree) => {
      if (!cancelled) {
        setOriginalTree(tree);
      }
    });
    return () => {
      cancelled = true;
    };
  }, [originalTexts]);

  // Build live Merkle Tree in real time whenever user edits any block.
  useEffect(() => {
    let cancelled = false;
    buildMerkleTreeFromTexts(currentTexts).then((tree) => {
      if (!cancelled) {
        setCurrentTree(tree);
      }
    });
    return () => {
      cancelled = true;
    };
  }, [currentTexts]);

  const affectedNodeIds = useMemo(
    () => getAffectedNodeIds(originalTree, currentTree),
    [originalTree, currentTree]
  );

  const modifiedBlockIndices = useMemo(() => {
    const indices = new Set();
    currentTexts.forEach((text, idx) => {
      if (text !== originalTexts[idx]) {
        indices.add(idx);
      }
    });
    return indices;
  }, [currentTexts, originalTexts]);

  const hasChanges = modifiedBlockIndices.size > 0;
  const isRootMatch =
    Boolean(originalTree?.root) && originalTree?.root === currentTree?.root;
  const isIntegrityValid = isRootMatch && !hasChanges;

  const originalNodeMap = useMemo(() => {
    const map = new Map();
    for (const level of originalTree?.levels ?? []) {
      for (const node of level) {
        map.set(node.id, node);
      }
    }
    return map;
  }, [originalTree]);

  const currentNodeMap = useMemo(() => {
    const map = new Map();
    for (const level of currentTree?.levels ?? []) {
      for (const node of level) {
        map.set(node.id, node);
      }
    }
    return map;
  }, [currentTree]);

  const activeNodeId = pinnedNodeId || hoveredNodeId;
  const inspectedNode = activeNodeId
    ? currentNodeMap.get(activeNodeId) ?? null
    : null;
  const inspectedOriginalNode = activeNodeId
    ? originalNodeMap.get(activeNodeId) ?? null
    : null;

  // Render from Root (top) down to Leaves (bottom).
  const displayLevels = useMemo(() => {
    if (!currentTree?.levels?.length) return [];
    return [...currentTree.levels].reverse();
  }, [currentTree]);

  const computeSvgEdges = useCallback(() => {
    const container = treeContainerRef.current;
    if (!container || !currentTree?.levels?.length) {
      setEdges([]);
      return;
    }

    const containerRect = container.getBoundingClientRect();
    const nextEdges = [];

    for (const level of currentTree.levels) {
      for (const node of level) {
        if (node.level === 0) continue;
        const parentEl = nodeElementRefs.current[node.id];
        if (!parentEl) continue;

        const parentRect = parentEl.getBoundingClientRect();
        const x1 = parentRect.left - containerRect.left + parentRect.width / 2;
        const y1 = parentRect.bottom - containerRect.top;

        const childIds = [node.leftChildId, node.rightChildId].filter(Boolean);
        for (const childId of childIds) {
          const childEl = nodeElementRefs.current[childId];
          if (!childEl) continue;

          const childRect = childEl.getBoundingClientRect();
          const x2 = childRect.left - containerRect.left + childRect.width / 2;
          const y2 = childRect.top - containerRect.top;

          const isEdgeAffected =
            affectedNodeIds.has(node.id) && affectedNodeIds.has(childId);

          nextEdges.push({
            id: `${node.id}->${childId}`,
            x1,
            y1,
            x2,
            y2,
            isAffected: isEdgeAffected,
            isPromoted: node.isPromoted,
          });
        }
      }
    }

    setEdges(nextEdges);
  }, [currentTree, affectedNodeIds]);

  useLayoutEffect(() => {
    computeSvgEdges();
  }, [computeSvgEdges, displayLevels]);

  useEffect(() => {
    const container = treeContainerRef.current;
    if (!container) return undefined;

    const handleResize = () => computeSvgEdges();
    window.addEventListener("resize", handleResize);

    let observer;
    if (typeof ResizeObserver !== "undefined") {
      observer = new ResizeObserver(handleResize);
      observer.observe(container);
    }

    return () => {
      window.removeEventListener("resize", handleResize);
      if (observer) observer.disconnect();
    };
  }, [computeSvgEdges]);

  const handleSelectPreset = (key) => {
    const targetPreset = PRESETS[key];
    if (!targetPreset) return;
    setPresetKey(key);
    setOriginalTexts([...targetPreset.blocks]);
    setCurrentTexts([...targetPreset.blocks]);
    setPinnedNodeId(null);
    setHoveredNodeId(null);
  };

  const handleBlockChange = (index, value) => {
    setCurrentTexts((prev) => {
      const next = [...prev];
      next[index] = value;
      return next;
    });
  };

  const handleReset = () => {
    setCurrentTexts([...originalTexts]);
    setPinnedNodeId(null);
  };

  const setNodeRef = (nodeId) => (el) => {
    if (el) {
      nodeElementRefs.current[nodeId] = el;
    } else {
      delete nodeElementRefs.current[nodeId];
    }
  };

  const leafNodes = currentTree?.levels?.[0] ?? [];
  const originalLeafNodes = originalTree?.levels?.[0] ?? [];

  return (
    <section className="mx-auto w-full max-w-7xl space-y-6 p-4 sm:p-6">
      {/* Header & Bộ chuyển đổi dữ liệu mẫu */}
      <div className="flex flex-col gap-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm lg:flex-row lg:items-center lg:justify-between">
        <div className="space-y-1">
          <div className="inline-flex items-center gap-2 rounded-full bg-indigo-50 px-3 py-1 text-xs font-semibold text-indigo-700">
            <GitBranch className="h-3.5 w-3.5" />
            <span>Module 4 — Phòng thí nghiệm Mô phỏng Tấn công</span>
          </div>
          <h1 className="text-xl font-bold tracking-tight text-slate-900 sm:text-2xl">
            Tamper Simulator &amp; Hiệu ứng Tuyết lở (Avalanche Effect)
          </h1>
          <p className="text-sm text-slate-600">
            Chỉnh sửa trực tiếp nội dung bất kỳ khối dữ liệu nào để quan sát mã
            băm SHA-256 thay đổi dây chuyền từ nút lá lên tới Merkle Root.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {Object.values(PRESETS).map((preset) => {
            const isActive = presetKey === preset.id;
            return (
              <button
                key={preset.id}
                type="button"
                onClick={() => handleSelectPreset(preset.id)}
                title={preset.description}
                className={`rounded-xl border px-3.5 py-2 text-sm font-semibold transition-colors ${
                  isActive
                    ? "border-indigo-600 bg-indigo-600 text-white shadow-sm"
                    : "border-slate-200 bg-slate-50 text-slate-700 hover:border-slate-300 hover:bg-slate-100"
                }`}
              >
                {preset.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* Thanh đối chiếu Merkle Root */}
      <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
        <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex flex-wrap items-center gap-2.5">
            {isIntegrityValid ? (
              <span className="inline-flex items-center gap-2 rounded-full border border-emerald-200 bg-emerald-50 px-3.5 py-1.5 text-sm font-bold text-emerald-800">
                <ShieldCheck className="h-4 w-4 text-emerald-600" />
                TOÀN VẸN — Dữ liệu nguyên bản
              </span>
            ) : (
              <span className="inline-flex items-center gap-2 rounded-full border border-red-200 bg-red-50 px-3.5 py-1.5 text-sm font-bold text-red-700">
                <ShieldAlert className="h-4 w-4 text-red-600" />
                PHÁT HIỆN CAN THIỆP — Lệch Merkle Root ({affectedNodeIds.size}{" "}
                node bị ảnh hưởng)
              </span>
            )}
          </div>

          <button
            type="button"
            onClick={handleReset}
            disabled={!hasChanges}
            className="inline-flex items-center justify-center gap-2 rounded-xl border border-slate-300 bg-white px-4 py-2 text-sm font-semibold text-slate-700 transition-colors hover:bg-slate-50 hover:text-slate-900 disabled:cursor-not-allowed disabled:border-slate-200 disabled:bg-slate-100 disabled:text-slate-400"
          >
            <RotateCcw className="h-4 w-4" />
            <span>Khôi phục dữ liệu gốc (Reset)</span>
          </button>
        </div>

        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          {/* Merkle Root Gốc */}
          <div className="rounded-xl border border-emerald-200 bg-emerald-50/50 p-4">
            <div className="mb-2 flex items-center justify-between gap-2">
              <span className="text-xs font-semibold uppercase tracking-wide text-emerald-800">
                Merkle Root Gốc (On-chain Reference)
              </span>
              <CopyHashButton value={originalTree?.root} />
            </div>
            <p
              className="font-mono text-sm font-semibold text-slate-900 sm:text-base"
              title={originalTree?.root ?? ""}
            >
              {shortenHash(originalTree?.root, 14, 12)}
            </p>
            <p className="mt-1 truncate font-mono text-xs text-slate-500">
              {originalTree?.root ?? "Đang tính toán..."}
            </p>
          </div>

          {/* Merkle Root Hiện Tại */}
          <div
            className={`rounded-xl border p-4 transition-colors duration-300 ${
              isIntegrityValid
                ? "border-emerald-200 bg-emerald-50/50"
                : "border-red-300 bg-red-50/80"
            }`}
          >
            <div className="mb-2 flex items-center justify-between gap-2">
              <span
                className={`text-xs font-semibold uppercase tracking-wide ${
                  isIntegrityValid ? "text-emerald-800" : "text-red-800"
                }`}
              >
                Merkle Root Hiện Tại
              </span>
              <CopyHashButton value={currentTree?.root} />
            </div>
            <p
              className={`font-mono text-sm font-semibold sm:text-base ${
                isIntegrityValid ? "text-slate-900" : "text-red-700"
              }`}
              title={currentTree?.root ?? ""}
            >
              {shortenHash(currentTree?.root, 14, 12)}
            </p>
            <p
              className={`mt-1 truncate font-mono text-xs ${
                isIntegrityValid ? "text-slate-500" : "text-red-600"
              }`}
            >
              {currentTree?.root ?? "Đang tính toán..."}
            </p>
          </div>
        </div>
      </div>

      {/* Lưới thẻ khối dữ liệu (Data Blocks Editor) */}
      <div className="space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="flex items-center gap-2 text-base font-bold text-slate-900">
            <Layers className="h-4 w-4 text-indigo-600" />
            <span>Các khối dữ liệu nguồn (Chỉnh sửa trực tiếp)</span>
          </h2>
          <span className="text-xs font-medium text-slate-500">
            Tổng số khối: {currentTexts.length} | Đã sửa:{" "}
            {modifiedBlockIndices.size}
          </span>
        </div>

        <div
          className={`grid grid-cols-1 gap-4 md:grid-cols-2 ${
            currentTexts.length === 3 ? "lg:grid-cols-3" : "lg:grid-cols-4"
          }`}
        >
          {currentTexts.map((text, index) => {
            const isModified = modifiedBlockIndices.has(index);
            const currentLeafHash = leafNodes[index]?.hash;
            const originalLeafHash = originalLeafNodes[index]?.hash;

            return (
              <div
                key={`${presetKey}-${index}`}
                className={`flex flex-col justify-between rounded-2xl border p-4 shadow-sm transition-colors duration-300 ${
                  isModified
                    ? "border-orange-300 bg-orange-50/60"
                    : "border-slate-200 bg-white"
                }`}
              >
                <div className="space-y-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-sm font-bold text-slate-900">
                      Khối #{index}
                    </span>
                    {isModified ? (
                      <span className="inline-flex items-center gap-1 rounded-full border border-red-200 bg-red-100 px-2.5 py-0.5 text-xs font-semibold text-red-700">
                        <AlertTriangle className="h-3 w-3" />
                        Đã sửa
                      </span>
                    ) : (
                      <span className="inline-flex items-center rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-0.5 text-xs font-semibold text-emerald-700">
                        Nguyên bản
                      </span>
                    )}
                  </div>

                  <textarea
                    rows={3}
                    value={text}
                    onChange={(e) => handleBlockChange(index, e.target.value)}
                    aria-label={`Nội dung Khối #${index}`}
                    placeholder={`Nhập nội dung cho Khối #${index}...`}
                    className={`w-full resize-none rounded-xl border p-2.5 text-sm leading-relaxed text-slate-900 outline-none transition-colors ${
                      isModified
                        ? "border-orange-300 bg-white focus:border-red-500 focus:ring-2 focus:ring-red-200"
                        : "border-slate-200 bg-slate-50 focus:border-indigo-500 focus:bg-white focus:ring-2 focus:ring-indigo-100"
                    }`}
                  />
                </div>

                <div className="mt-3 space-y-1.5 border-t border-slate-200/80 pt-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                      Mã băm lá hiện tại (L{index})
                    </span>
                    <CopyHashButton value={currentLeafHash} />
                  </div>
                  <p
                    className={`break-all font-mono text-xs ${
                      isModified
                        ? "font-semibold text-red-700"
                        : "text-slate-700"
                    }`}
                  >
                    {shortenHash(currentLeafHash, 12, 10)}
                  </p>

                  {isModified && originalLeafHash && (
                    <div className="rounded-lg bg-white/80 px-2 py-1.5 text-[11px] text-slate-600">
                      <span className="font-semibold text-emerald-700">
                        Mã gốc:{" "}
                      </span>
                      <span className="font-mono">
                        {shortenHash(originalLeafHash, 10, 8)}
                      </span>
                    </div>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Sơ đồ cây Merkle trực quan & Hiệu ứng tuyết lở */}
      <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
        <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="flex items-center gap-2 text-base font-bold text-slate-900">
              <Hash className="h-4 w-4 text-indigo-600" />
              <span>Sơ đồ cây Merkle &amp; Luồng lan truyền tuyết lở</span>
            </h2>
            <p className="text-xs text-slate-500">
              Di chuột hoặc nhấp vào từng node để xem chi tiết mã băm 32-byte,
              tầng (level) và chỉ số (index).
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3 text-xs font-medium">
            <span className="inline-flex items-center gap-1.5 text-emerald-800">
              <span className="h-3 w-3 rounded-sm border border-emerald-400 bg-emerald-100" />
              Nguyên vẹn
            </span>
            <span className="inline-flex items-center gap-1.5 text-red-700">
              <span className="h-3 w-3 rounded-sm border border-red-500 bg-red-100" />
              Bị đổi hash (Tuyết lở)
            </span>
            <span className="inline-flex items-center gap-1.5 text-amber-800">
              <span className="rounded bg-amber-100 px-1.5 py-0.5 text-[10px] font-bold text-amber-800">
                Promoted
              </span>
              Nút lẻ đẩy thẳng lên tầng trên
            </span>
          </div>
        </div>

        <div className="overflow-x-auto pb-2">
          <div
            ref={treeContainerRef}
            className="relative mx-auto min-w-[600px] space-y-10 rounded-xl border border-slate-100 bg-slate-50/60 px-4 py-6"
          >
            {/* Đường nối SVG từ Root xuống Lá */}
            <svg
              className="pointer-events-none absolute inset-0 h-full w-full"
              aria-hidden="true"
            >
              {edges.map((edge) => {
                const midY = (edge.y1 + edge.y2) / 2;
                const d = `M ${edge.x1} ${edge.y1} C ${edge.x1} ${midY}, ${edge.x2} ${midY}, ${edge.x2} ${edge.y2}`;
                return (
                  <path
                    key={edge.id}
                    d={d}
                    fill="none"
                    stroke={edge.isAffected ? "#ef4444" : "#94a3b8"}
                    strokeWidth={edge.isAffected ? 2.5 : 1.75}
                    strokeDasharray={edge.isPromoted ? "5 4" : undefined}
                    className="transition-colors duration-300"
                  />
                );
              })}
            </svg>

            {displayLevels.map((levelNodes) => {
              const levelNumber = levelNodes[0]?.level ?? 0;
              const isRootLevel =
                levelNumber === (currentTree?.levels?.length ?? 1) - 1;
              const levelTitle = isRootLevel
                ? `Tầng ${levelNumber} (Root)`
                : levelNumber === 0
                  ? "Tầng 0 (Lá)"
                  : `Tầng ${levelNumber}`;

              return (
                <div
                  key={levelNumber}
                  className="relative z-10 flex items-center gap-4"
                >
                  <div className="w-24 shrink-0 text-right text-xs font-semibold text-slate-500">
                    {levelTitle}
                  </div>

                  <div className="flex flex-1 items-center justify-around gap-4">
                    {levelNodes.map((node) => {
                      const isAffected = affectedNodeIds.has(node.id);
                      const isSelected = activeNodeId === node.id;

                      return (
                        <button
                          key={node.id}
                          ref={setNodeRef(node.id)}
                          type="button"
                          onClick={() =>
                            setPinnedNodeId((prev) =>
                              prev === node.id ? null : node.id
                            )
                          }
                          onMouseEnter={() => setHoveredNodeId(node.id)}
                          onMouseLeave={() => setHoveredNodeId(null)}
                          className={`group relative flex min-w-[165px] max-w-[210px] flex-col items-start rounded-xl border px-3 py-2.5 text-left shadow-sm transition-colors duration-300 ${
                            isAffected
                              ? "border-red-500 bg-red-50 text-red-900 ring-2 ring-orange-300/80"
                              : "border-emerald-300 bg-emerald-50/80 text-emerald-950 hover:border-emerald-500 hover:bg-emerald-50"
                          } ${
                            isSelected
                              ? "outline outline-2 outline-offset-2 outline-indigo-600"
                              : ""
                          }`}
                        >
                          <div className="mb-1 flex w-full items-center justify-between gap-1.5">
                            <span className="text-[11px] font-bold uppercase tracking-wide">
                              {node.id}
                            </span>
                            <div className="flex items-center gap-1">
                              {node.isPromoted && (
                                <span className="rounded bg-amber-100 px-1.5 py-0.5 text-[10px] font-bold text-amber-800 ring-1 ring-amber-300">
                                  Promoted
                                </span>
                              )}
                              {isAffected && (
                                <span className="rounded bg-red-600 px-1.5 py-0.5 text-[10px] font-bold text-white">
                                  Đổi
                                </span>
                              )}
                            </div>
                          </div>

                          <span className="w-full truncate font-mono text-xs font-semibold">
                            {shortenHash(node.hash, 8, 6)}
                          </span>

                          <span className="mt-1 text-[10px] opacity-75">
                            level: {node.level} | index: {node.index}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Bảng chi tiết node đang chọn / hover */}
        <div className="mt-4 rounded-xl border border-slate-200 bg-slate-50 p-4">
          {inspectedNode ? (
            <div className="space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="inline-flex items-center gap-1.5 text-sm font-bold text-slate-900">
                    <Info className="h-4 w-4 text-indigo-600" />
                    Chi tiết Node {inspectedNode.id}
                  </span>
                  <span className="rounded-md bg-slate-200 px-2 py-0.5 text-xs font-medium text-slate-700">
                    {getNodeRoleLabel(
                      inspectedNode,
                      currentTree?.levels?.length ?? 1
                    )}
                  </span>
                  <span className="rounded-md bg-indigo-100 px-2 py-0.5 font-mono text-xs font-semibold text-indigo-800">
                    level: {inspectedNode.level}, index: {inspectedNode.index}
                  </span>
                  {inspectedNode.isPromoted && (
                    <span className="rounded-md bg-amber-100 px-2 py-0.5 text-xs font-semibold text-amber-800">
                      Promoted (đẩy thẳng từ nút lẻ)
                    </span>
                  )}
                </div>

                <div className="flex items-center gap-2">
                  <CopyHashButton value={inspectedNode.hash} />
                  {pinnedNodeId && (
                    <button
                      type="button"
                      onClick={() => setPinnedNodeId(null)}
                      title="Bỏ ghim chi tiết node"
                      className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-white px-2 py-1 text-xs font-medium text-slate-600 hover:bg-slate-100"
                    >
                      <X className="h-3.5 w-3.5" />
                      <span>Bỏ ghim</span>
                    </button>
                  )}
                </div>
              </div>

              <div className="rounded-lg border border-slate-200 bg-white p-3">
                <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                  Full Hash Hiện Tại (66 ký tự)
                </p>
                <p
                  className={`mt-0.5 break-all font-mono text-xs sm:text-sm ${
                    affectedNodeIds.has(inspectedNode.id)
                      ? "font-semibold text-red-700"
                      : "text-slate-900"
                  }`}
                >
                  {inspectedNode.hash}
                </p>

                {inspectedOriginalNode &&
                  inspectedOriginalNode.hash !== inspectedNode.hash && (
                    <div className="mt-2 border-t border-slate-100 pt-2">
                      <p className="text-[11px] font-semibold uppercase tracking-wide text-emerald-700">
                        Full Hash Gốc Ban Đầu
                      </p>
                      <p className="mt-0.5 break-all font-mono text-xs text-slate-600">
                        {inspectedOriginalNode.hash}
                      </p>
                    </div>
                  )}
              </div>
            </div>
          ) : (
            <p className="flex items-center gap-2 text-xs text-slate-500 sm:text-sm">
              <Info className="h-4 w-4 shrink-0 text-slate-400" />
              <span>
                Di chuột hoặc nhấp vào một node bất kỳ trên sơ đồ cây để kiểm
                tra đầy đủ mã băm 66 ký tự, tầng (level) và vị trí (index).
              </span>
            </p>
          )}
        </div>
      </div>
    </section>
  );
}
