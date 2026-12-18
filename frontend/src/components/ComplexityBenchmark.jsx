import React, { useMemo, useState } from "react";
import {
  BarChart2,
  Cpu,
  Database,
  HardDrive,
  Info,
  Layers,
  SlidersHorizontal,
  Zap,
} from "lucide-react";

const MILESTONE_N_VALUES = [
  4,
  16,
  64,
  256,
  1024,
  4096,
  16384,
  65536,
  262144,
  1048576,
];

const HIGHLIGHT_N = 1048576;
const MIN_CUSTOM_N = 1;
const MAX_CUSTOM_N = 100000000;
const ON_CHAIN_BYTES = 32;
const BYTES_PER_HASH = 32;

const numberFormatter = new Intl.NumberFormat("vi-VN");

function formatNumberVN(value) {
  return numberFormatter.format(value);
}

function computeBenchmarkRow(n) {
  const safeN = Math.max(MIN_CUSTOM_N, Math.min(MAX_CUSTOM_N, Math.floor(n)));
  const proofSteps = safeN <= 1 ? 0 : Math.ceil(Math.log2(safeN));
  const proofBytes = proofSteps * BYTES_PER_HASH;
  const savingsPercent = ((safeN - proofSteps) / safeN) * 100;

  return {
    n: safeN,
    linearChecks: safeN,
    proofSteps,
    proofBytes,
    onChainBytes: ON_CHAIN_BYTES,
    savingsRate: `${savingsPercent.toFixed(4)}%`,
    powerOfTwo: Number.isInteger(Math.log2(safeN)) ? Math.log2(safeN) : null,
  };
}

function formatAxisTickVN(value) {
  if (value >= 1000000) {
    return `${(value / 1000000).toLocaleString("vi-VN", {
      maximumFractionDigits: 1,
    })}M`;
  }
  if (value >= 1024) {
    return formatNumberVN(value);
  }
  return String(value);
}

export default function ComplexityBenchmark() {
  const [customN, setCustomN] = useState(HIGHLIGHT_N);
  const [hoveredIndex, setHoveredIndex] = useState(null);
  const [yScaleMode, setYScaleMode] = useState("log"); // "log" | "linear"

  const benchmarkRows = useMemo(
    () => MILESTONE_N_VALUES.map((n) => computeBenchmarkRow(n)),
    []
  );

  const highlightMetrics = useMemo(
    () => computeBenchmarkRow(HIGHLIGHT_N),
    []
  );

  const customMetrics = useMemo(
    () => computeBenchmarkRow(customN),
    [customN]
  );

  // Slider operates on log10 scale [0 .. 8] to cover 1 .. 100.000.000 smoothly.
  const sliderLogValue = useMemo(
    () => Math.log10(Math.max(MIN_CUSTOM_N, customMetrics.n)),
    [customMetrics.n]
  );

  const handleSliderChange = (e) => {
    const exp = parseFloat(e.target.value);
    const nextN = Math.round(10 ** exp);
    setCustomN(Math.max(MIN_CUSTOM_N, Math.min(MAX_CUSTOM_N, nextN)));
  };

  const handleInputChange = (e) => {
    const raw = e.target.value.replace(/[^\d]/g, "");
    if (!raw) {
      setCustomN(MIN_CUSTOM_N);
      return;
    }
    const parsed = Number(raw);
    setCustomN(Math.max(MIN_CUSTOM_N, Math.min(MAX_CUSTOM_N, parsed)));
  };

  // SVG Chart geometry
  const chartWidth = 860;
  const chartHeight = 360;
  const pad = { top: 28, right: 32, bottom: 54, left: 78 };
  const plotWidth = chartWidth - pad.left - pad.right;
  const plotHeight = chartHeight - pad.top - pad.bottom;

  const chartPoints = useMemo(() => {
    const maxLinearY = HIGHLIGHT_N;
    const maxLogY = Math.log2(HIGHLIGHT_N); // 20

    const getYCoord = (value) => {
      if (yScaleMode === "linear") {
        const ratio = Math.max(0, Math.min(1, value / maxLinearY));
        return pad.top + plotHeight - ratio * plotHeight;
      }
      const logVal = Math.log2(Math.max(1, value));
      const ratio = Math.max(0, Math.min(1, logVal / maxLogY));
      return pad.top + plotHeight - ratio * plotHeight;
    };

    return benchmarkRows.map((row, idx) => {
      const x =
        pad.left + (idx / (benchmarkRows.length - 1)) * plotWidth;
      const yLinear = getYCoord(row.linearChecks);
      const yMerkle = getYCoord(Math.max(1, row.proofSteps));
      return {
        ...row,
        idx,
        x,
        yLinear,
        yMerkle,
      };
    });
  }, [benchmarkRows, plotWidth, plotHeight, pad.left, pad.top, yScaleMode]);

  const linearPath = useMemo(
    () =>
      chartPoints
        .map((p, i) => `${i === 0 ? "M" : "L"} ${p.x} ${p.yLinear}`)
        .join(" "),
    [chartPoints]
  );

  const merklePath = useMemo(
    () =>
      chartPoints
        .map((p, i) => `${i === 0 ? "M" : "L"} ${p.x} ${p.yMerkle}`)
        .join(" "),
    [chartPoints]
  );

  const yTicks = useMemo(() => {
    const values =
      yScaleMode === "log"
        ? [1, 16, 256, 4096, 65536, 1048576]
        : [0, 250000, 500000, 750000, 1048576];

    return values.map((val) => {
      let y;
      if (yScaleMode === "linear") {
        y = pad.top + plotHeight - (val / HIGHLIGHT_N) * plotHeight;
      } else {
        const ratio = Math.log2(Math.max(1, val)) / Math.log2(HIGHLIGHT_N);
        y = pad.top + plotHeight - ratio * plotHeight;
      }
      return { value: val, y };
    });
  }, [yScaleMode, pad.top, plotHeight]);

  const hoveredPoint =
    hoveredIndex !== null ? chartPoints[hoveredIndex] ?? null : null;

  return (
    <section className="mx-auto w-full max-w-7xl space-y-6 p-4 sm:p-6">
      {/* Tiêu đề */}
      <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
        <div className="inline-flex items-center gap-2 rounded-full bg-indigo-50 px-3 py-1 text-xs font-semibold text-indigo-700">
          <BarChart2 className="h-3.5 w-3.5" />
          <span>Module 4 — Đánh giá hiệu năng &amp; Độ phức tạp thuật toán</span>
        </div>
        <h1 className="mt-2 text-xl font-bold tracking-tight text-slate-900 sm:text-2xl">
          So sánh Hiệu năng Xác thực: Tuyến tính O(N) vs. Merkle Proof O(log₂ N)
        </h1>
        <p className="mt-1 text-sm text-slate-600">
          Đánh giá chi phí số phép băm, kích thước bằng chứng và dung lượng lưu
          trữ On-chain khi quy mô dữ liệu tăng từ 4 lên tới 1.048.576 khối.
        </p>
      </div>

      {/* 1. KPI Cards nổi bật mốc N = 1.048.576 */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-2xl border border-indigo-200 bg-indigo-50/70 p-4 shadow-sm">
          <div className="flex items-center justify-between text-xs font-semibold uppercase tracking-wide text-indigo-800">
            <span>Mốc quy mô lớn</span>
            <Layers className="h-4 w-4 text-indigo-600" />
          </div>
          <p className="mt-2 text-2xl font-extrabold text-slate-900">
            {formatNumberVN(highlightMetrics.n)} khối
          </p>
          <p className="mt-1 text-xs text-slate-600">
            Tương đương 2²⁰ phần tử; kiểm tra tuyến tính O(N) cần{" "}
            <span className="font-semibold text-red-700">
              {formatNumberVN(highlightMetrics.linearChecks)}
            </span>{" "}
            lượt đọc.
          </p>
        </div>

        <div className="rounded-2xl border border-emerald-200 bg-emerald-50/70 p-4 shadow-sm">
          <div className="flex items-center justify-between text-xs font-semibold uppercase tracking-wide text-emerald-800">
            <span>Số bước băm Proof</span>
            <Cpu className="h-4 w-4 text-emerald-600" />
          </div>
          <p className="mt-2 text-2xl font-extrabold text-emerald-900">
            {formatNumberVN(highlightMetrics.proofSteps)} phép băm
          </p>
          <p className="mt-1 text-xs text-emerald-800/80">
            Độ phức tạp O(log₂ N) = ⌈log₂(1.048.576)⌉ = 20 bước.
          </p>
        </div>

        <div className="rounded-2xl border border-sky-200 bg-sky-50/70 p-4 shadow-sm">
          <div className="flex items-center justify-between text-xs font-semibold uppercase tracking-wide text-sky-800">
            <span>Dung lượng Merkle Proof</span>
            <Zap className="h-4 w-4 text-sky-600" />
          </div>
          <p className="mt-2 text-2xl font-extrabold text-sky-900">
            {formatNumberVN(highlightMetrics.proofBytes)} bytes
          </p>
          <p className="mt-1 text-xs text-sky-800/80">
            20 × 32 bytes — Tiết kiệm{" "}
            <span className="font-bold">{highlightMetrics.savingsRate}</span>{" "}
            số khối cần tải.
          </p>
        </div>

        <div className="rounded-2xl border border-amber-200 bg-amber-50/70 p-4 shadow-sm">
          <div className="flex items-center justify-between text-xs font-semibold uppercase tracking-wide text-amber-800">
            <span>Lưu trữ On-chain</span>
            <Database className="h-4 w-4 text-amber-600" />
          </div>
          <p className="mt-2 text-2xl font-extrabold text-amber-950">
            {highlightMetrics.onChainBytes} bytes (cố định)
          </p>
          <p className="mt-1 text-xs text-amber-900/80">
            Độ phức tạp không gian O(1): đúng 1 biến{" "}
            <span className="font-mono font-semibold">bytes32</span> trên Smart
            Contract.
          </p>
        </div>
      </div>

      {/* 2. Biểu đồ tương tác SVG thuần */}
      <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
        <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="text-base font-bold text-slate-900">
              Biểu đồ tăng trưởng số bước kiểm tra theo quy mô dữ liệu N
            </h2>
            <p className="text-xs text-slate-500">
              Trục hoành theo thang logarit lũy thừa của 2 (2² → 2²⁰). Di chuột
              vào các điểm mốc để xem thông số chi tiết.
            </p>
          </div>

          <div className="flex items-center gap-2">
            <span className="text-xs font-medium text-slate-500">
              Trục tung:
            </span>
            <button
              type="button"
              onClick={() => setYScaleMode("log")}
              className={`rounded-lg border px-2.5 py-1 text-xs font-semibold transition-colors ${
                yScaleMode === "log"
                  ? "border-indigo-600 bg-indigo-600 text-white"
                  : "border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100"
              }`}
            >
              Logarit (log₂)
            </button>
            <button
              type="button"
              onClick={() => setYScaleMode("linear")}
              className={`rounded-lg border px-2.5 py-1 text-xs font-semibold transition-colors ${
                yScaleMode === "linear"
                  ? "border-indigo-600 bg-indigo-600 text-white"
                  : "border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100"
              }`}
            >
              Tuyến tính
            </button>
          </div>
        </div>

        {/* Chú giải */}
        <div className="mb-3 flex flex-wrap items-center gap-5 text-xs font-semibold">
          <span className="inline-flex items-center gap-2 text-red-700">
            <span className="h-0.5 w-6 bg-red-500" />
            Kiểm tra tuyến tính O(N)
          </span>
          <span className="inline-flex items-center gap-2 text-emerald-700">
            <span className="h-0.5 w-6 bg-emerald-600" />
            Merkle Proof O(log₂ N)
          </span>
          <span className="inline-flex items-center gap-2 text-indigo-700">
            <span className="h-2.5 w-2.5 rounded-full border-2 border-indigo-600 bg-white" />
            Mốc nổi bật N = 1.048.576
          </span>
        </div>

        <div className="relative overflow-x-auto">
          <div className="relative min-w-[680px]">
            <svg
              viewBox={`0 0 ${chartWidth} ${chartHeight}`}
              className="h-auto w-full select-none"
              role="img"
              aria-label="Biểu đồ so sánh độ phức tạp O(N) và O(log2 N)"
            >
              {/* Lưới ngang & nhãn trục Y */}
              {yTicks.map((tick) => (
                <g key={tick.value}>
                  <line
                    x1={pad.left}
                    y1={tick.y}
                    x2={chartWidth - pad.right}
                    y2={tick.y}
                    stroke="#e2e8f0"
                    strokeDasharray="4 4"
                  />
                  <text
                    x={pad.left - 10}
                    y={tick.y + 4}
                    textAnchor="end"
                    className="fill-slate-500 text-[11px] font-medium"
                  >
                    {formatAxisTickVN(tick.value)}
                  </text>
                </g>
              ))}

              {/* Trục X & Y */}
              <line
                x1={pad.left}
                y1={pad.top}
                x2={pad.left}
                y2={chartHeight - pad.bottom}
                stroke="#94a3b8"
                strokeWidth="1.2"
              />
              <line
                x1={pad.left}
                y1={chartHeight - pad.bottom}
                x2={chartWidth - pad.right}
                y2={chartHeight - pad.bottom}
                stroke="#94a3b8"
                strokeWidth="1.2"
              />

              {/* Nhãn trục */}
              <text
                x={18}
                y={pad.top + plotHeight / 2}
                textAnchor="middle"
                transform={`rotate(-90 18 ${pad.top + plotHeight / 2})`}
                className="fill-slate-600 text-[11px] font-semibold"
              >
                Số phép kiểm tra / băm
              </text>
              <text
                x={pad.left + plotWidth / 2}
                y={chartHeight - 8}
                textAnchor="middle"
                className="fill-slate-600 text-[11px] font-semibold"
              >
                Số lượng khối dữ liệu N (thang log₂)
              </text>

              {/* Vạch gióng dọc khi hover */}
              {hoveredPoint && (
                <line
                  x1={hoveredPoint.x}
                  y1={pad.top}
                  x2={hoveredPoint.x}
                  y2={chartHeight - pad.bottom}
                  stroke="#6366f1"
                  strokeWidth="1.5"
                  strokeDasharray="4 3"
                />
              )}

              {/* Đường O(N) */}
              <path
                d={linearPath}
                fill="none"
                stroke="#ef4444"
                strokeWidth="2.75"
                strokeLinecap="round"
                strokeLinejoin="round"
              />

              {/* Đường O(log2 N) */}
              <path
                d={merklePath}
                fill="none"
                stroke="#059669"
                strokeWidth="2.75"
                strokeLinecap="round"
                strokeLinejoin="round"
              />

              {/* Các điểm dữ liệu & vùng hover từng cột */}
              {chartPoints.map((pt) => {
                const isHighlight = pt.n === HIGHLIGHT_N;
                const isHovered = hoveredIndex === pt.idx;

                return (
                  <g key={pt.n}>
                    {/* Nhãn trục X */}
                    <text
                      x={pt.x}
                      y={chartHeight - pad.bottom + 18}
                      textAnchor="middle"
                      className={`text-[10.5px] font-semibold ${
                        isHighlight || isHovered
                          ? "fill-indigo-700"
                          : "fill-slate-600"
                      }`}
                    >
                      {formatAxisTickVN(pt.n)}
                    </text>
                    <text
                      x={pt.x}
                      y={chartHeight - pad.bottom + 31}
                      textAnchor="middle"
                      className="fill-slate-400 text-[9.5px]"
                    >
                      2^{pt.powerOfTwo}
                    </text>

                    {/* Điểm trên đường O(N) */}
                    <circle
                      cx={pt.x}
                      cy={pt.yLinear}
                      r={isHovered ? 6.5 : isHighlight ? 5.5 : 4}
                      fill={isHighlight ? "#ffffff" : "#ef4444"}
                      stroke="#ef4444"
                      strokeWidth={isHighlight ? 2.5 : 1.5}
                    />

                    {/* Điểm trên đường O(log2 N) */}
                    <circle
                      cx={pt.x}
                      cy={pt.yMerkle}
                      r={isHovered ? 6.5 : isHighlight ? 5.5 : 4}
                      fill={isHighlight ? "#ffffff" : "#059669"}
                      stroke="#059669"
                      strokeWidth={isHighlight ? 2.5 : 1.5}
                    />

                    {/* Vùng bắt hover rộng cho từng mốc */}
                    <rect
                      x={pt.x - plotWidth / (chartPoints.length * 2)}
                      y={pad.top}
                      width={plotWidth / chartPoints.length}
                      height={plotHeight + 24}
                      fill="transparent"
                      className="cursor-pointer"
                      onMouseEnter={() => setHoveredIndex(pt.idx)}
                      onMouseLeave={() => setHoveredIndex(null)}
                    />
                  </g>
                );
              })}
            </svg>

            {/* Hover Tooltip */}
            {hoveredPoint && (
              <div
                style={{
                  left: `${(hoveredPoint.x / chartWidth) * 100}%`,
                  transform:
                    hoveredPoint.idx >= chartPoints.length - 3
                      ? "translateX(-92%)"
                      : hoveredPoint.idx <= 1
                        ? "translateX(-8%)"
                        : "translateX(-50%)",
                }}
                className="pointer-events-none absolute top-3 z-20 w-64 rounded-xl border border-slate-200 bg-slate-900/95 p-3 text-xs text-white shadow-lg"
              >
                <p className="mb-1.5 border-b border-slate-700 pb-1 font-bold text-indigo-300">
                  Mốc N = {formatNumberVN(hoveredPoint.n)} khối (2^
                  {hoveredPoint.powerOfTwo})
                </p>
                <div className="space-y-1">
                  <div className="flex justify-between">
                    <span className="text-slate-300">Tuyến tính O(N):</span>
                    <span className="font-semibold text-red-300">
                      {formatNumberVN(hoveredPoint.linearChecks)} khối
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-300">Proof O(log₂ N):</span>
                    <span className="font-semibold text-emerald-300">
                      {formatNumberVN(hoveredPoint.proofSteps)} phép băm
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-300">Kích thước Proof:</span>
                    <span className="font-semibold text-sky-300">
                      {formatNumberVN(hoveredPoint.proofBytes)} bytes
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-300">Lưu On-chain:</span>
                    <span className="font-semibold text-amber-300">
                      {hoveredPoint.onChainBytes} bytes
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-300">Tiết kiệm:</span>
                    <span className="font-bold text-emerald-400">
                      {hoveredPoint.savingsRate}
                    </span>
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* 3. Máy tính & Thanh trượt thử số khối N bất kỳ */}
      <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
        <div className="mb-4 flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="flex items-center gap-2 text-base font-bold text-slate-900">
              <SlidersHorizontal className="h-4 w-4 text-indigo-600" />
              <span>Máy tính giả lập theo quy mô dữ liệu N bất kỳ</span>
            </h2>
            <p className="text-xs text-slate-500">
              Nhập hoặc kéo thanh trượt từ 1 đến 100.000.000 khối để tính tức
              thì số bước băm và dung lượng Merkle Proof.
            </p>
          </div>

          <div className="flex flex-wrap gap-1.5">
            {[100, 10000, 1048576, 10000000, 100000000].map((quickN) => (
              <button
                key={quickN}
                type="button"
                onClick={() => setCustomN(quickN)}
                className={`rounded-lg border px-2.5 py-1 text-xs font-semibold transition-colors ${
                  customMetrics.n === quickN
                    ? "border-indigo-600 bg-indigo-600 text-white"
                    : "border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100"
                }`}
              >
                {formatNumberVN(quickN)}
              </button>
            ))}
          </div>
        </div>

        <div className="grid grid-cols-1 items-center gap-6 lg:grid-cols-12">
          <div className="space-y-3 lg:col-span-5">
            <label
              htmlFor="custom-block-count"
              className="block text-xs font-semibold uppercase tracking-wide text-slate-600"
            >
              Số lượng khối dữ liệu (N)
            </label>
            <div className="flex items-center gap-3">
              <input
                id="custom-block-count"
                type="number"
                min={MIN_CUSTOM_N}
                max={MAX_CUSTOM_N}
                value={customMetrics.n}
                onChange={handleInputChange}
                className="w-full rounded-xl border border-slate-300 bg-slate-50 px-3.5 py-2 font-mono text-base font-bold text-slate-900 outline-none focus:border-indigo-500 focus:bg-white focus:ring-2 focus:ring-indigo-100"
              />
              <span className="shrink-0 text-sm font-semibold text-slate-600">
                khối
              </span>
            </div>

            <div>
              <input
                type="range"
                min={0}
                max={8}
                step={0.01}
                value={sliderLogValue}
                onChange={handleSliderChange}
                aria-label="Thanh trượt chọn số khối N theo thang logarit"
                className="h-2 w-full cursor-pointer accent-indigo-600"
              />
              <div className="mt-1 flex justify-between text-[11px] font-medium text-slate-400">
                <span>1</span>
                <span>100</span>
                <span>10.000</span>
                <span>1.000.000</span>
                <span>100.000.000</span>
              </div>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 lg:col-span-7">
            <div className="rounded-xl border border-slate-200 bg-slate-50 p-3">
              <p className="text-[11px] font-semibold uppercase text-slate-500">
                Tuyến tính O(N)
              </p>
              <p className="mt-1 font-mono text-base font-bold text-red-700">
                {formatNumberVN(customMetrics.linearChecks)}
              </p>
              <p className="text-[11px] text-slate-500">khối phải đọc</p>
            </div>

            <div className="rounded-xl border border-emerald-200 bg-emerald-50/70 p-3">
              <p className="text-[11px] font-semibold uppercase text-emerald-800">
                Bước Proof O(log₂ N)
              </p>
              <p className="mt-1 font-mono text-base font-bold text-emerald-900">
                {formatNumberVN(customMetrics.proofSteps)}
              </p>
              <p className="text-[11px] text-emerald-800/80">phép băm</p>
            </div>

            <div className="rounded-xl border border-sky-200 bg-sky-50/70 p-3">
              <p className="text-[11px] font-semibold uppercase text-sky-800">
                Dung lượng Proof
              </p>
              <p className="mt-1 font-mono text-base font-bold text-sky-900">
                {formatNumberVN(customMetrics.proofBytes)} B
              </p>
              <p className="text-[11px] text-sky-800/80">
                {(customMetrics.proofBytes / 1024).toLocaleString("vi-VN", {
                  maximumFractionDigits: 2,
                })}{" "}
                KB
              </p>
            </div>

            <div className="rounded-xl border border-amber-200 bg-amber-50/70 p-3">
              <p className="text-[11px] font-semibold uppercase text-amber-800">
                Tiết kiệm
              </p>
              <p className="mt-1 font-mono text-base font-bold text-amber-950">
                {customMetrics.savingsRate}
              </p>
              <p className="text-[11px] text-amber-900/80">
                On-chain: {customMetrics.onChainBytes} B
              </p>
            </div>
          </div>
        </div>
      </div>

      {/* 4. Bảng số liệu chi tiết */}
      <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
        <div className="mb-3 flex flex-col gap-1 sm:flex-row sm:items-center sm:justify-between">
          <h2 className="flex items-center gap-2 text-base font-bold text-slate-900">
            <HardDrive className="h-4 w-4 text-indigo-600" />
            <span>Bảng số liệu đối chiếu chi tiết theo từng mốc N</span>
          </h2>
          <span className="inline-flex items-center gap-1.5 text-xs text-slate-500">
            <Info className="h-3.5 w-3.5 text-indigo-500" />
            Mỗi bước Proof cần 1 mã băm anh em (Sibling Hash) = 32 bytes.
          </span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full min-w-[700px] border-collapse text-left text-sm">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50 text-xs font-bold uppercase tracking-wide text-slate-600">
                <th className="px-4 py-3">Số khối (N)</th>
                <th className="px-4 py-3">Kiểm tra tuyến tính O(N)</th>
                <th className="px-4 py-3">Bước Proof O(log₂ N)</th>
                <th className="px-4 py-3">Kích thước Proof</th>
                <th className="px-4 py-3">Lưu trữ On-chain O(1)</th>
                <th className="px-4 py-3 text-right">Tỷ lệ tiết kiệm</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {benchmarkRows.map((row, idx) => {
                const isHighlight = row.n === HIGHLIGHT_N;
                const isHovered = hoveredIndex === idx;

                return (
                  <tr
                    key={row.n}
                    onMouseEnter={() => setHoveredIndex(idx)}
                    onMouseLeave={() => setHoveredIndex(null)}
                    className={`transition-colors ${
                      isHighlight
                        ? "bg-indigo-50/90 font-semibold text-indigo-950 ring-1 ring-inset ring-indigo-300"
                        : isHovered
                          ? "bg-slate-50"
                          : "bg-white hover:bg-slate-50"
                    }`}
                  >
                    <td className="px-4 py-3 font-mono">
                      <div className="flex items-center gap-2">
                        <span>{formatNumberVN(row.n)}</span>
                        {isHighlight && (
                          <span className="rounded-full bg-indigo-600 px-2 py-0.5 text-[10px] font-bold uppercase text-white">
                            Mốc nổi bật
                          </span>
                        )}
                      </div>
                    </td>
                    <td className="px-4 py-3 font-mono text-red-700">
                      {formatNumberVN(row.linearChecks)} khối
                    </td>
                    <td className="px-4 py-3 font-mono text-emerald-700">
                      {formatNumberVN(row.proofSteps)} phép băm
                    </td>
                    <td className="px-4 py-3 font-mono text-sky-800">
                      {formatNumberVN(row.proofBytes)} bytes
                    </td>
                    <td className="px-4 py-3 font-mono text-amber-800">
                      {row.onChainBytes} bytes
                    </td>
                    <td className="px-4 py-3 text-right font-mono font-bold text-emerald-700">
                      {row.savingsRate}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
    </section>
  );
}
