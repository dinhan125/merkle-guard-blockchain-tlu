import { Wallet, LogOut, AlertTriangle, CheckCircle2 } from "lucide-react";
import { HARDHAT_CHAIN_ID } from "../services/blockchainService";

function truncateAddress(addr) {
  if (!addr) return "";
  return `${addr.slice(0, 6)}...${addr.slice(-4)}`;
}

export default function WalletConnectButton({
  wallet,
  onConnect,
  onDisconnect,
  loading,
}) {
  if (!wallet?.address) {
    return (
      <button
        type="button"
        onClick={onConnect}
        disabled={loading}
        className="inline-flex items-center gap-2 rounded-lg bg-indigo-600 px-4 py-2 text-sm font-medium text-white shadow-sm hover:bg-indigo-700 disabled:opacity-60"
      >
        <Wallet className="h-4 w-4" />
        {loading ? "Đang kết nối..." : "Kết nối MetaMask"}
      </button>
    );
  }

  const isLocalHardhat = wallet.chainId === HARDHAT_CHAIN_ID;

  return (
    <div className="flex items-center gap-2">
      <span
        className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-medium ${
          isLocalHardhat
            ? "bg-emerald-50 text-emerald-700 border border-emerald-200"
            : "bg-amber-50 text-amber-700 border border-amber-200"
        }`}
      >
        {isLocalHardhat ? (
          <CheckCircle2 className="h-3.5 w-3.5" />
        ) : (
          <AlertTriangle className="h-3.5 w-3.5" />
        )}
        {isLocalHardhat ? "Hardhat 31337" : `Chain ${wallet.chainId}`}
      </span>

      <span className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 font-mono text-xs text-slate-700">
        {truncateAddress(wallet.address)}
      </span>

      <button
        type="button"
        onClick={onDisconnect}
        title="Ngắt kết nối hiển thị"
        className="rounded-lg border border-slate-200 p-1.5 text-slate-500 hover:bg-slate-100 hover:text-slate-700"
      >
        <LogOut className="h-4 w-4" />
      </button>
    </div>
  );
}
