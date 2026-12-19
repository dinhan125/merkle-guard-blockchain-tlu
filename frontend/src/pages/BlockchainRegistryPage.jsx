import { useState } from "react";
import {
  ShieldCheck,
  UploadCloud,
  Search,
  CheckCircle2,
  XCircle,
  History,
  FileCheck2,
} from "lucide-react";
import {
  anchorRoot,
  canUseLocalDemo,
  computeDatasetId,
  formatContractError,
  getContractAddress,
  getDatasetWithHistory,
  HARDHAT_CHAIN_ID,
  isWalletAuthorizationError,
  verifyProofOnChain,
} from "../services/blockchainService";

function formatTimestamp(unixSec) {
  if (!unixSec) return "-";
  return new Date(unixSec * 1000).toLocaleString("vi-VN");
}

export default function BlockchainRegistryPage({ wallet, onConnect, onDisconnect, connecting }) {
  const canAnchor = Boolean(wallet?.address) && wallet.chainId === HARDHAT_CHAIN_ID;
  const showLocalDemo = canUseLocalDemo();
  // 1. State cho Anchor Root
  const [datasetName, setDatasetName] = useState(showLocalDemo ? "bang_diem_k65_test.csv" : "bang_diem_k65.csv");
  const [merkleRoot, setMerkleRoot] = useState(
    "0x7435da1b4e57d0e38073aeceea78e3e0cf19212ccb2a6c60a74ef81d66973456"
  );
  const [totalLeaves, setTotalLeaves] = useState("3");
  const [chunkSize, setChunkSize] = useState("4096");
  const [anchorLoading, setAnchorLoading] = useState(false);
  const [anchorResult, setAnchorResult] = useState(null);
  const [anchorError, setAnchorError] = useState("");

  // 2. State cho Tra cứu & Audit Trail
  const [lookupQuery, setLookupQuery] = useState("bang_diem_k65.csv");
  const [lookupLoading, setLookupLoading] = useState(false);
  const [lookupData, setLookupData] = useState(null);
  const [lookupError, setLookupError] = useState("");

  // 3. State cho Xác thực On-chain (0 Gas)
  const [verifyDatasetQuery, setVerifyDatasetQuery] = useState("bang_diem_k65.csv");
  const [proofJsonText, setProofJsonText] = useState("");
  const [verifyLoading, setVerifyLoading] = useState(false);
  const [verifyResult, setVerifyResult] = useState(null);
  const [verifyError, setVerifyError] = useState("");

  let derivedDatasetId = "";
  try {
    derivedDatasetId = datasetName.trim() ? computeDatasetId(datasetName) : "";
  } catch {
    derivedDatasetId = "";
  }

  async function handleAnchorSubmit(e) {
    e.preventDefault();
    const useLocalTestAccount = e.nativeEvent.submitter?.value === "hardhat";
    if (anchorLoading || (useLocalTestAccount ? !showLocalDemo : !canAnchor)) return;
    setAnchorError("");
    setAnchorResult(null);
    setAnchorLoading(true);
    try {
      const res = await anchorRoot({
        datasetIdOrName: datasetName,
        merkleRoot,
        datasetName,
        totalLeaves: Number(totalLeaves),
        chunkSize: Number(chunkSize),
        walletAddress: wallet?.address,
        useLocalTestAccount,
      });
      setAnchorResult(res);
      setLookupQuery(datasetName);
    } catch (err) {
      if (!useLocalTestAccount && isWalletAuthorizationError(err)) onDisconnect();
      setAnchorError(formatContractError(err));
    } finally {
      setAnchorLoading(false);
    }
  }

  async function handleLookup(e) {
    e.preventDefault();
    setLookupError("");
    setLookupData(null);
    setLookupLoading(true);
    try {
      const data = await getDatasetWithHistory(lookupQuery);
      setLookupData(data);
    } catch (err) {
      setLookupError(formatContractError(err));
    } finally {
      setLookupLoading(false);
    }
  }

  async function handleVerifyOnChain(e) {
    e.preventDefault();
    setVerifyError("");
    setVerifyResult(null);
    setVerifyLoading(true);
    try {
      const parsed = JSON.parse(proofJsonText);
      const isValid = await verifyProofOnChain({
        datasetIdOrName: verifyDatasetQuery,
        leafHash: parsed.leafHash,
        proof: parsed.proof,
        expectedRoot: parsed.merkleRoot,
      });
      setVerifyResult(isValid);
    } catch (err) {
      setVerifyError(
        err instanceof SyntaxError
          ? "JSON Merkle Proof không đúng định dạng."
          : formatContractError(err)
      );
    } finally {
      setVerifyLoading(false);
    }
  }

  return (
    <div className="space-y-6">
      <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <ShieldCheck className="h-5 w-5 text-indigo-600" />
            <h2 className="text-base font-semibold text-slate-900">
              Bảo chứng Chuỗi khối (Smart Contract Registry)
            </h2>
          </div>
          <span className="font-mono text-xs text-slate-500">
            Contract: {getContractAddress()}
          </span>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        {/* Form 1: Neo Merkle Root */}
        <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
          <div className="mb-4 flex items-center gap-2">
            <UploadCloud className="h-5 w-5 text-indigo-600" />
            <h3 className="font-semibold text-slate-900">
              1. Neo Merkle Root lên Blockchain
            </h3>
          </div>

          <form onSubmit={handleAnchorSubmit} className="space-y-3">
            <div>
              <label className="block text-xs font-medium text-slate-700">
                Tên tập dữ liệu (Dataset Name)
              </label>
              <input
                type="text"
                value={datasetName}
                onChange={(e) => setDatasetName(e.target.value)}
                required
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none"
              />
              {derivedDatasetId && (
                <p className="mt-1 truncate font-mono text-[11px] text-slate-500">
                  datasetId (keccak256): {derivedDatasetId}
                </p>
              )}
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700">
                Merkle Root (bytes32)
              </label>
              <input
                type="text"
                value={merkleRoot}
                onChange={(e) => setMerkleRoot(e.target.value)}
                required
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-xs focus:border-indigo-500 focus:outline-none"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-slate-700">
                  Số nút lá (totalLeaves)
                </label>
                <input
                  type="number"
                  min="1"
                  value={totalLeaves}
                  onChange={(e) => setTotalLeaves(e.target.value)}
                  required
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700">
                  Kích thước chunk (bytes)
                </label>
                <input
                  type="number"
                  min="0"
                  value={chunkSize}
                  onChange={(e) => setChunkSize(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none"
                />
              </div>
            </div>

            <button
              type={canAnchor ? "submit" : "button"}
              onClick={canAnchor ? undefined : onConnect}
              disabled={anchorLoading || connecting}
              className="w-full rounded-lg bg-indigo-600 px-4 py-2 text-sm font-medium text-white hover:bg-indigo-700 disabled:cursor-not-allowed disabled:opacity-50"
            >
              {anchorLoading
                ? "Đang gửi giao dịch..."
                : connecting
                ? "Đang kết nối MetaMask..."
                : canAnchor
                ? "Ký & Neo Merkle Root"
                : wallet?.address
                ? "Chuyển sang mạng Hardhat (31337)"
                : "Kết nối MetaMask để neo Root"}
            </button>
            {showLocalDemo && (
              <button
                type="submit"
                value="hardhat"
                disabled={anchorLoading || connecting}
                className="w-full rounded-lg border border-indigo-200 bg-indigo-50 px-4 py-2 text-sm font-medium text-indigo-700 hover:bg-indigo-100 disabled:cursor-not-allowed disabled:opacity-50"
              >
                Neo thử bằng Hardhat
              </button>
            )}
          </form>

          {anchorError && (
            <div className="mt-3 rounded-lg border border-red-200 bg-red-50 p-3 text-xs text-red-700">
              {anchorError}
            </div>
          )}
          {anchorResult && (
            <div className="mt-3 space-y-1 rounded-lg border border-emerald-200 bg-emerald-50 p-3 text-xs text-emerald-800">
              <p className="font-semibold">Neo thành công lên Smart Contract!</p>
              <p className="font-mono break-all">TxHash: {anchorResult.txHash}</p>
              <p>Block: #{anchorResult.blockNumber}</p>
            </div>
          )}
        </section>

        {/* Form 2: Tra cứu & Lịch sử phiên bản */}
        <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
          <div className="mb-4 flex items-center gap-2">
            <Search className="h-5 w-5 text-indigo-600" />
            <h3 className="font-semibold text-slate-900">
              2. Tra cứu On-chain & Lịch sử phiên bản
            </h3>
          </div>

          <form onSubmit={handleLookup} className="flex gap-2">
            <input
              type="text"
              placeholder="Nhập tên tập dữ liệu hoặc datasetId (0x...)"
              value={lookupQuery}
              onChange={(e) => setLookupQuery(e.target.value)}
              className="flex-1 rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none"
            />
            <button
              type="submit"
              disabled={lookupLoading}
              className="rounded-lg bg-slate-800 px-4 py-2 text-sm font-medium text-white hover:bg-slate-900 disabled:opacity-60"
            >
              {lookupLoading ? "Đang tìm..." : "Tra cứu"}
            </button>
          </form>

          {lookupError && (
            <div className="mt-3 rounded-lg border border-red-200 bg-red-50 p-3 text-xs text-red-700">
              {lookupError}
            </div>
          )}

          {lookupData && (
            <div className="mt-4 space-y-3">
              <div className="rounded-lg border border-slate-200 bg-slate-50 p-3 text-xs space-y-1">
                <div className="flex justify-between">
                  <span className="font-semibold text-slate-800">
                    Phiên bản hiện tại: v{lookupData.current.version}
                  </span>
                  <span className="text-slate-500">
                    {formatTimestamp(lookupData.current.anchoredAt)}
                  </span>
                </div>
                <p className="font-mono break-all text-slate-700">
                  Root: {lookupData.current.merkleRoot}
                </p>
                <p className="font-mono break-all text-slate-600">
                  Uploader: {lookupData.current.uploader}
                </p>
                <p className="text-slate-600">
                  Leaves: {lookupData.current.totalLeaves} | Chunk:{" "}
                  {lookupData.current.chunkSize} bytes
                </p>
              </div>

              <div>
                <div className="mb-1.5 flex items-center gap-1.5 text-xs font-semibold text-slate-700">
                  <History className="h-3.5 w-3.5" />
                  Audit Trail ({lookupData.history.length} phiên bản)
                </div>
                <div className="max-h-44 overflow-y-auto rounded-lg border border-slate-200">
                  <table className="w-full text-left text-xs">
                    <thead className="bg-slate-50 text-slate-600">
                      <tr>
                        <th className="px-2.5 py-1.5">Ver</th>
                        <th className="px-2.5 py-1.5">Merkle Root</th>
                        <th className="px-2.5 py-1.5">Thời gian</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {lookupData.history.map((item) => (
                        <tr key={item.version}>
                          <td className="px-2.5 py-1.5 font-medium">
                            v{item.version}
                          </td>
                          <td className="px-2.5 py-1.5 font-mono">
                            {item.merkleRoot.slice(0, 14)}...
                          </td>
                          <td className="px-2.5 py-1.5 text-slate-500">
                            {formatTimestamp(item.anchoredAt)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}
        </section>
      </div>

      {/* Section 3: Xác thực Merkle Proof On-chain (0 Gas) */}
      <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
        <div className="mb-3 flex items-center gap-2">
          <FileCheck2 className="h-5 w-5 text-indigo-600" />
          <h3 className="font-semibold text-slate-900">
            3. Xác thực Merkle Proof trực tiếp trên Smart Contract (0 Gas)
          </h3>
        </div>

        <form onSubmit={handleVerifyOnChain} className="space-y-3">
          <div>
            <label className="block text-xs font-medium text-slate-700">
              Dataset Name / datasetId (để trống nếu muốn đối chiếu theo merkleRoot trong JSON)
            </label>
            <input
              type="text"
              value={verifyDatasetQuery}
              onChange={(e) => setVerifyDatasetQuery(e.target.value)}
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700">
              Nội dung JSON Merkle Proof (chứa leafHash và mảng proof)
            </label>
            <textarea
              rows={5}
              value={proofJsonText}
              onChange={(e) => setProofJsonText(e.target.value)}
              placeholder='{"leafHash":"0x...","merkleRoot":"0x...","proof":[{"siblingHash":"0x...","isLeft":false}]}'
              required
              className="mt-1 w-full rounded-lg border border-slate-300 p-3 font-mono text-xs focus:border-indigo-500 focus:outline-none"
            />
          </div>

          <button
            type="submit"
            disabled={verifyLoading}
            className="rounded-lg bg-emerald-600 px-4 py-2 text-sm font-medium text-white hover:bg-emerald-700 disabled:opacity-60"
          >
            {verifyLoading ? "Đang xác thực..." : "Xác thực On-chain (0 Gas)"}
          </button>
        </form>

        {verifyError && (
          <div className="mt-3 rounded-lg border border-red-200 bg-red-50 p-3 text-xs text-red-700">
            {verifyError}
          </div>
        )}

        {verifyResult !== null && (
          <div
            className={`mt-3 flex items-center gap-2 rounded-lg border p-3 text-sm font-medium ${
              verifyResult
                ? "border-emerald-200 bg-emerald-50 text-emerald-800"
                : "border-red-200 bg-red-50 text-red-800"
            }`}
          >
            {verifyResult ? (
              <>
                <CheckCircle2 className="h-5 w-5" />
                Hợp lệ 100%: Bằng chứng Merkle Proof khớp với Merkle Root trên Smart Contract.
              </>
            ) : (
              <>
                <XCircle className="h-5 w-5" />
                Không hợp lệ: Bằng chứng không khớp với Merkle Root đã đăng ký.
              </>
            )}
          </div>
        )}
      </section>
    </div>
  );
}
