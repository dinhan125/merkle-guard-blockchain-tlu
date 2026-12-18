import React, { useMemo, useState } from "react";
import {
  GitBranch,
  Layers,
  Maximize2,
  MousePointerClick,
  ZoomIn,
  ZoomOut,
  AlertTriangle,
} from "lucide-react";
import { shortHash } from "../services/merkleApi";

const NODE_W = 172;
const NODE_H = 74;
const GAP_X = 24;
const LEVEL_GAP_Y = 96;
const PADDING_X = 44;
const PADDING_Y = 38;
const MAX_INTERACTIVE_SVG_LEAVES = 32;

/**
 * Sơ đồ Cây Merkle tương tác (Module 1 - Đỗ Đình An).
 * - Hiển thị phân tầng từ Merkle Root (trên) xuống các nút lá (dưới).
 * - Khi chọn một nút lá, tự động tô sáng:
 *   + Nút lá đang chọn (Xanh dương)
 *   + Đường tính lại hướng lên Root - Active Path (Xanh ngọc)
 *   + Các nút anh em cần thiết cho Merkle Proof - Sibling Path (Tím violet kèm nhãn L/R)
 *   + Các nút lẻ đẩy tầng - Promoted Odd Node (Nét đứt màu hổ phách)
 */
export default function MerkleTreeVisualizer({
  treeData,
  selectedLeafIndex,
  proofTrace,
  onSelectLeaf,
}) {
  const [zoom, setZoom] = useState(1);
  const [viewMode, setViewMode] = useState("diagram"); // "diagram" | "layers"

  const canRenderSvg =
    treeData &&
    !treeData.visualTruncated &&
    Array.isArray(treeData.levels) &&
    treeData.levels.length > 0 &&
    treeData.leafCount <= MAX_INTERACTIVE_SVG_LEAVES;

  const effectiveViewMode = canRenderSvg ? viewMode : "layers";

  // Tập các ID nút cần tô sáng từ proofTrace
  const highlightSets = useMemo(() => {
    const trace = proofTrace?.trace;
    const activeIds = new Set(trace?.activeNodeIds || []);
    const siblingMap = new Map();
    const promotedIds = new Set(trace?.promotedNodeIds || []);

    if (trace?.steps) {
      for (const s of trace.steps) {
        if (s.action === "hash_internal" && s.siblingNodeId) {
          siblingMap.set(s.siblingNodeId, {
            step: s.step,
            isLeft: s.isLeft,
          });
        }
      }
    }

    return {
      hasSelection: Boolean(trace?.selectedNodeId),
      selectedId: trace?.selectedNodeId || null,
      activeIds,
      siblingMap,
      promotedIds,
    };
  }, [proofTrace]);

  // Tính tọa độ chính xác cho từng nút và đường nối SVG
  const layout = useMemo(() => {
    if (!canRenderSvg) return null;

    const levels = treeData.levels;
    const height = levels.length;
    const leafCount = levels[0].length;

    const coords = new Map(); // nodeId -> { x, y, node }
    const posByLevelIdx = Array.from({ length: height }, () => []);

    // Tầng 0 (các nút lá) trải đều theo trục X
    for (let i = 0; i < leafCount; i++) {
      const node = levels[0][i];
      const cx = PADDING_X + NODE_W / 2 + i * (NODE_W + GAP_X);
      const cy = PADDING_Y + NODE_H / 2 + (height - 1) * (NODE_H + LEVEL_GAP_Y);
      const item = { x: cx, y: cy, node };
      coords.set(node.id, item);
      posByLevelIdx[0][i] = item;
    }

    // Các tầng trên đặt đúng giữa hai nút con (hoặc thẳng đứng trên nút con nếu là Promoted Odd Node)
    for (let lv = 1; lv < height; lv++) {
      const rowFromTop = height - 1 - lv;
      const cy = PADDING_Y + NODE_H / 2 + rowFromTop * (NODE_H + LEVEL_GAP_Y);

      for (let i = 0; i < levels[lv].length; i++) {
        const node = levels[lv][i];
        const leftChild = posByLevelIdx[lv - 1][node.leftIndex];
        const rightChild =
          node.rightIndex !== null && node.rightIndex !== undefined
            ? posByLevelIdx[lv - 1][node.rightIndex]
            : null;

        const cx = rightChild ? (leftChild.x + rightChild.x) / 2 : leftChild.x;
        const item = { x: cx, y: cy, node };
        coords.set(node.id, item);
        posByLevelIdx[lv][i] = item;
      }
    }

    const edges = [];
    for (let lv = 1; lv < height; lv++) {
      for (let i = 0; i < levels[lv].length; i++) {
        const parent = posByLevelIdx[lv][i];
        const leftChild = posByLevelIdx[lv - 1][parent.node.leftIndex];
        edges.push({
          id: `${parent.node.id}->${leftChild.node.id}`,
          parent,
          child: leftChild,
          side: parent.node.promoted ? "promoted" : "left",
          promoted: Boolean(parent.node.promoted),
        });

        if (parent.node.rightIndex !== null && parent.node.rightIndex !== undefined) {
          const rightChild = posByLevelIdx[lv - 1][parent.node.rightIndex];
          edges.push({
            id: `${parent.node.id}->${rightChild.node.id}`,
            parent,
            child: rightChild,
            side: "right",
            promoted: false,
          });
        }
      }
    }

    const contentWidth = PADDING_X * 2 + leafCount * NODE_W + Math.max(0, leafCount - 1) * GAP_X;
    const width = Math.max(680, contentWidth);
    const offsetX = width > contentWidth ? (width - contentWidth) / 2 : 0;
    const totalHeight =
      PADDING_Y * 2 + height * NODE_H + Math.max(0, height - 1) * LEVEL_GAP_Y;

    return {
      width,
      height: totalHeight,
      offsetX,
      nodes: Array.from(coords.values()),
      edges,
      levelCount: height,
    };
  }, [canRenderSvg, treeData]);

  if (!treeData) return null;

  return (
    <div className="rounded-2xl border border-slate-200 bg-white shadow-sm overflow-hidden">
      {/* Header & Thanh công cụ */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 bg-slate-50/80 px-5 py-3.5">
        <div className="flex items-center gap-2.5">
          <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-indigo-100 text-indigo-700">
            <GitBranch className="h-5 w-5" />
          </div>
          <div>
            <h3 className="text-sm font-semibold text-slate-900">
              Sơ Đồ Cây Merkle Tương Tác (Tree Visualizer)
            </h3>
            <p className="text-xs text-slate-500 flex items-center gap-1">
              <MousePointerClick className="h-3.5 w-3.5 text-indigo-500" />
              Nhấn vào bất kỳ <strong>Nút Lá (Tầng 0)</strong> nào để tô sáng đường đi{" "}
              <span className="font-medium text-violet-700">Sibling Path</span> của Merkle Proof
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {canRenderSvg && (
            <div className="inline-flex rounded-lg border border-slate-200 bg-white p-0.5 text-xs">
              <button
                type="button"
                onClick={() => setViewMode("diagram")}
                className={`inline-flex items-center gap-1 rounded-md px-2.5 py-1 font-medium transition ${
                  effectiveViewMode === "diagram"
                    ? "bg-indigo-600 text-white"
                    : "text-slate-600 hover:bg-slate-100"
                }`}
              >
                <GitBranch className="h-3.5 w-3.5" />
                Sơ đồ cây
              </button>
              <button
                type="button"
                onClick={() => setViewMode("layers")}
                className={`inline-flex items-center gap-1 rounded-md px-2.5 py-1 font-medium transition ${
                  effectiveViewMode === "layers"
                    ? "bg-indigo-600 text-white"
                    : "text-slate-600 hover:bg-slate-100"
                }`}
              >
                <Layers className="h-3.5 w-3.5" />
                Theo tầng
              </button>
            </div>
          )}

          {effectiveViewMode === "diagram" && (
            <div className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-1.5 py-1 text-xs">
              <button
                type="button"
                onClick={() => setZoom((z) => Math.max(0.55, +(z - 0.15).toFixed(2)))}
                className="rounded p-1 text-slate-600 hover:bg-slate-100"
                title="Thu nhỏ"
              >
                <ZoomOut className="h-3.5 w-3.5" />
              </button>
              <span className="w-11 text-center font-mono text-[11px] font-semibold text-slate-700">
                {Math.round(zoom * 100)}%
              </span>
              <button
                type="button"
                onClick={() => setZoom((z) => Math.min(1.5, +(z + 0.15).toFixed(2)))}
                className="rounded p-1 text-slate-600 hover:bg-slate-100"
                title="Phóng to"
              >
                <ZoomIn className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                onClick={() => setZoom(1)}
                className="rounded p-1 text-slate-600 hover:bg-slate-100"
                title="Đặt lại 100%"
              >
                <Maximize2 className="h-3.5 w-3.5" />
              </button>
            </div>
          )}
        </div>
      </div>

      {/* Chú giải màu sắc */}
      <div className="flex flex-wrap items-center gap-x-5 gap-y-2 border-b border-slate-100 bg-white px-5 py-2.5 text-xs">
        <span className="inline-flex items-center gap-1.5 text-slate-700">
          <span className="h-3 w-3 rounded-full bg-blue-600 ring-2 ring-blue-200" />
          Nút lá đang chọn
        </span>
        <span className="inline-flex items-center gap-1.5 text-slate-700">
          <span className="h-3 w-3 rounded-full bg-violet-600 ring-2 ring-violet-200" />
          Nút anh em cần cho Proof (<strong>Sibling Path</strong>)
        </span>
        <span className="inline-flex items-center gap-1.5 text-slate-700">
          <span className="h-3 w-3 rounded-full bg-emerald-600 ring-2 ring-emerald-200" />
          Đường tính băm lên Merkle Root (Active Path)
        </span>
        <span className="inline-flex items-center gap-1.5 text-slate-700">
          <span className="h-3 w-3 rounded-full border-2 border-dashed border-amber-500 bg-amber-100" />
          Nút lẻ đẩy tầng (Promote Odd Node)
        </span>
      </div>

      {/* Cảnh báo nếu cây quá lớn cho chế độ SVG */}
      {!canRenderSvg && (
        <div className="flex items-start gap-2.5 border-b border-amber-200 bg-amber-50 px-5 py-3 text-xs text-amber-900">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
          <div>
            Cây hiện có <strong>{treeData.leafCount} nút lá</strong> (vượt ngưỡng vẽ trực tiếp{" "}
            {MAX_INTERACTIVE_SVG_LEAVES} lá để giữ giao diện mượt). Hãy chọn bất kỳ nút lá nào ở bảng{" "}
            <strong>Danh sách Nút Lá</strong> bên dưới để trích xuất và kiểm chứng đường đi{" "}
            <strong>Sibling Path</strong> ({Math.ceil(Math.log2(Math.max(2, treeData.leafCount)))}{" "}
            bước O(log₂ N)).
          </div>
        </div>
      )}

      {/* Vùng hiển thị sơ đồ cây SVG */}
      {effectiveViewMode === "diagram" && layout && (
        <div className="merkle-scroll overflow-auto bg-[radial-gradient(#e2e8f0_1px,transparent_1px)] [background-size:18px_18px] p-4">
          <div
            style={{
              width: layout.width * zoom,
              height: layout.height * zoom,
              margin: "0 auto",
              position: "relative",
            }}
          >
            <div
              style={{
                width: layout.width,
                height: layout.height,
                transform: `scale(${zoom})`,
                transformOrigin: "top left",
                position: "relative",
              }}
            >
              {/* Lớp SVG vẽ cạnh nối */}
              <svg
                width={layout.width}
                height={layout.height}
                className="pointer-events-none absolute inset-0"
              >
                {layout.edges.map((edge) => {
                  const x1 = edge.parent.x + layout.offsetX;
                  const y1 = edge.parent.y + NODE_H / 2;
                  const x2 = edge.child.x + layout.offsetX;
                  const y2 = edge.child.y - NODE_H / 2;
                  const midY = (y1 + y2) / 2;

                  const parentActive = highlightSets.activeIds.has(edge.parent.node.id);
                  const childActive = highlightSets.activeIds.has(edge.child.node.id);
                  const siblingMeta = highlightSets.siblingMap.get(edge.child.node.id);

                  const isActiveEdge = parentActive && childActive;
                  const isSiblingEdge = parentActive && Boolean(siblingMeta);

                  let stroke = "#cbd5e1";
                  let strokeWidth = 1.75;
                  let opacity = highlightSets.hasSelection ? 0.38 : 0.9;

                  if (isActiveEdge) {
                    stroke = edge.promoted ? "#d97706" : "#059669";
                    strokeWidth = 3;
                    opacity = 1;
                  } else if (isSiblingEdge) {
                    stroke = "#7c3aed";
                    strokeWidth = 3;
                    opacity = 1;
                  } else if (edge.promoted) {
                    stroke = "#f59e0b";
                    strokeWidth = 2;
                  }

                  const pathD = `M ${x1} ${y1} C ${x1} ${midY}, ${x2} ${midY}, ${x2} ${y2}`;
                  const labelX = (x1 + x2) / 2;
                  const labelY = midY;

                  return (
                    <g key={edge.id}>
                      <path
                        d={pathD}
                        fill="none"
                        stroke={stroke}
                        strokeWidth={strokeWidth}
                        strokeDasharray={edge.promoted ? "6 4" : undefined}
                        opacity={opacity}
                      />
                      {edge.promoted && (
                        <g transform={`translate(${labelX}, ${labelY})`}>
                          <rect
                            x={-34}
                            y={-10}
                            width={68}
                            height={20}
                            rx={10}
                            fill="#fffbeb"
                            stroke="#f59e0b"
                            strokeWidth={1.2}
                          />
                          <text
                            textAnchor="middle"
                            dominantBaseline="central"
                            fill="#b45309"
                            fontSize="9.5"
                            fontWeight="700"
                          >
                            PROMOTE
                          </text>
                        </g>
                      )}
                      {isSiblingEdge && siblingMeta && (
                        <g transform={`translate(${labelX}, ${labelY})`}>
                          <rect
                            x={-26}
                            y={-10}
                            width={52}
                            height={20}
                            rx={10}
                            fill="#7c3aed"
                          />
                          <text
                            textAnchor="middle"
                            dominantBaseline="central"
                            fill="#ffffff"
                            fontSize="10"
                            fontWeight="700"
                          >
                            #{siblingMeta.step} ({siblingMeta.isLeft ? "L" : "R"})
                          </text>
                        </g>
                      )}
                    </g>
                  );
                })}
              </svg>

              {/* Lớp thẻ HTML hiển thị từng nút */}
              {layout.nodes.map(({ x, y, node }) => {
                const isRoot = node.level === layout.levelCount - 1;
                const isLeaf = node.level === 0;
                const isSelected = highlightSets.selectedId === node.id;
                const isActive = highlightSets.activeIds.has(node.id);
                const siblingMeta = highlightSets.siblingMap.get(node.id);
                const isDimmed =
                  highlightSets.hasSelection && !isActive && !siblingMeta && !isSelected;

                let cardStyle =
                  "border-slate-200 bg-white text-slate-800 hover:border-indigo-300";
                let badge = null;

                if (isSelected) {
                  cardStyle =
                    "border-blue-600 bg-blue-50 text-blue-950 ring-2 ring-blue-300 shadow-md";
                  badge = (
                    <span className="rounded bg-blue-600 px-1.5 py-0.5 text-[9px] font-bold uppercase tracking-wide text-white">
                      Lá #{node.index}
                    </span>
                  );
                } else if (siblingMeta) {
                  cardStyle =
                    "border-violet-600 bg-violet-50 text-violet-950 ring-2 ring-violet-200 shadow-md";
                  badge = (
                    <span className="rounded bg-violet-600 px-1.5 py-0.5 text-[9px] font-bold uppercase tracking-wide text-white">
                      Sibling #{siblingMeta.step} ({siblingMeta.isLeft ? "Trái" : "Phải"})
                    </span>
                  );
                } else if (isActive) {
                  cardStyle = node.promoted
                    ? "border-amber-500 border-dashed bg-amber-50 text-amber-950 ring-2 ring-amber-200 shadow-sm"
                    : "border-emerald-600 bg-emerald-50 text-emerald-950 ring-2 ring-emerald-200 shadow-sm";
                  badge = (
                    <span
                      className={`rounded px-1.5 py-0.5 text-[9px] font-bold uppercase tracking-wide text-white ${
                        node.promoted ? "bg-amber-600" : "bg-emerald-600"
                      }`}
                    >
                      {isRoot ? "Merkle Root" : node.promoted ? "Promoted" : "Active"}
                    </span>
                  );
                } else if (isRoot) {
                  cardStyle = "border-indigo-500 bg-indigo-50/70 text-indigo-950 shadow-sm";
                  badge = (
                    <span className="rounded bg-indigo-600 px-1.5 py-0.5 text-[9px] font-bold uppercase tracking-wide text-white">
                      Root
                    </span>
                  );
                } else if (node.promoted) {
                  cardStyle = "border-amber-400 border-dashed bg-amber-50/50 text-amber-950";
                  badge = (
                    <span className="rounded bg-amber-100 px-1.5 py-0.5 text-[9px] font-semibold text-amber-800">
                      Promoted
                    </span>
                  );
                } else if (isLeaf) {
                  badge = (
                    <span className="rounded bg-slate-100 px-1.5 py-0.5 text-[9px] font-semibold text-slate-600">
                      Leaf #{node.index}
                    </span>
                  );
                } else {
                  badge = (
                    <span className="rounded bg-slate-100 px-1.5 py-0.5 text-[9px] font-semibold text-slate-600">
                      L{node.level}·N{node.index}
                    </span>
                  );
                }

                const titleText = `${node.label ? `${node.label}\n` : ""}Level ${node.level}, Index ${node.index}\nHash: ${node.hash}`;

                return (
                  <button
                    key={node.id}
                    type="button"
                    disabled={!isLeaf}
                    onClick={() => isLeaf && onSelectLeaf(node.index)}
                    title={titleText}
                    style={{
                      left: x + layout.offsetX - NODE_W / 2,
                      top: y - NODE_H / 2,
                      width: NODE_W,
                      height: NODE_H,
                    }}
                    className={`absolute flex flex-col justify-between rounded-xl border-2 px-2.5 py-2 text-left transition-all ${cardStyle} ${
                      isLeaf ? "cursor-pointer hover:-translate-y-0.5" : "cursor-default"
                    } ${isDimmed ? "opacity-40" : "opacity-100"}`}
                  >
                    <div className="flex items-center justify-between gap-1">
                      {badge}
                      <span className="font-mono text-[10px] text-slate-400">
                        {isLeaf ? "0x00" : node.promoted ? "pass" : "0x01"}
                      </span>
                    </div>

                    <div className="font-mono text-[11px] font-semibold tracking-tight">
                      {shortHash(node.hash, 8, 6)}
                    </div>

                    <div className="truncate text-[10px] text-slate-500">
                      {isLeaf
                        ? node.label || `Leaf #${node.index}`
                        : isRoot
                        ? "Đỉnh Merkle Root (32B)"
                        : node.promoted
                        ? `Đẩy từ L${node.level - 1}·N${node.leftIndex}`
                        : `H(N${node.leftIndex} ∥ N${node.rightIndex})`}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* Chế độ xem theo tầng (dùng cho cả cây lớn hoặc người thích nhìn dạng bảng tầng) */}
      {effectiveViewMode === "layers" && (
        <div className="divide-y divide-slate-100 p-4">
          {treeData.levels.length > 0 ? (
            [...treeData.levels]
              .reverse()
              .map((levelNodes) => {
                const lv = levelNodes[0]?.level ?? 0;
                const isRootLv = lv === treeData.levels.length - 1;
                return (
                  <div key={lv} className="py-3 first:pt-0 last:pb-0">
                    <div className="mb-2 flex items-center justify-between text-xs">
                      <span className="font-semibold text-slate-700">
                        {isRootLv
                          ? `Tầng ${lv} — Merkle Root`
                          : lv === 0
                          ? `Tầng 0 — Nút Lá (${levelNodes.length} khối)`
                          : `Tầng ${lv} — Nút Trung Gian (${levelNodes.length} nút)`}
                      </span>
                      <span className="font-mono text-[11px] text-slate-400">
                        {lv === 0 ? "SHA256(0x00 || data)" : "SHA256(0x01 || L || R)"}
                      </span>
                    </div>
                    <div className="flex flex-wrap gap-2">
                      {levelNodes.slice(0, 64).map((node) => {
                        const isSelected = highlightSets.selectedId === node.id;
                        const isActive = highlightSets.activeIds.has(node.id);
                        const siblingMeta = highlightSets.siblingMap.get(node.id);
                        return (
                          <button
                            key={node.id}
                            type="button"
                            disabled={lv !== 0}
                            onClick={() => lv === 0 && onSelectLeaf(node.index)}
                            className={`rounded-lg border px-2.5 py-1.5 font-mono text-xs transition ${
                              isSelected
                                ? "border-blue-600 bg-blue-50 text-blue-900 font-semibold"
                                : siblingMeta
                                ? "border-violet-600 bg-violet-50 text-violet-900 font-semibold"
                                : isActive
                                ? "border-emerald-600 bg-emerald-50 text-emerald-900"
                                : "border-slate-200 bg-slate-50 text-slate-700 hover:border-indigo-300"
                            }`}
                            title={node.hash}
                          >
                            <span className="mr-1.5 text-[10px] text-slate-400">#{node.index}</span>
                            {shortHash(node.hash, 8, 5)}
                          </button>
                        );
                      })}
                      {levelNodes.length > 64 && (
                        <span className="self-center text-xs text-slate-500">
                          ... (+{levelNodes.length - 64} nút khác)
                        </span>
                      )}
                    </div>
                  </div>
                );
              })
          ) : (
            <div className="py-4 text-center text-xs text-slate-500">
              Cây có {treeData.leafCount} nút lá (chiều cao {treeData.height} tầng). Hãy chọn bất kỳ
              nút lá nào trong bảng bên dưới để sinh và kiểm chứng <strong>Merkle Proof</strong>.
            </div>
          )}
        </div>
      )}
    </div>
  );
}
