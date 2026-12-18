import { useEffect, useState } from "react";
import WalletConnectButton from "./components/WalletConnectButton";
import BlockchainRegistryPage from "./pages/BlockchainRegistryPage";
import { connectWallet, formatContractError } from "./services/blockchainService";

export default function App() {
  const [wallet, setWallet] = useState(null);
  const [connecting, setConnecting] = useState(false);
  const [walletError, setWalletError] = useState("");

  useEffect(() => {
    if (!window.ethereum) return;

    const handleAccountsChanged = (accounts) => {
      if (!accounts.length) {
        setWallet(null);
      } else {
        setWallet((prev) =>
          prev ? { ...prev, address: accounts[0] } : { address: accounts[0], chainId: 31337 }
        );
      }
    };

    const handleChainChanged = (chainHex) => {
      setWallet((prev) =>
        prev ? { ...prev, chainId: parseInt(chainHex, 16) } : null
      );
    };

    window.ethereum.on("accountsChanged", handleAccountsChanged);
    window.ethereum.on("chainChanged", handleChainChanged);
    return () => {
      window.ethereum.removeListener("accountsChanged", handleAccountsChanged);
      window.ethereum.removeListener("chainChanged", handleChainChanged);
    };
  }, []);

  async function handleConnect() {
    setWalletError("");
    setConnecting(true);
    try {
      const info = await connectWallet();
      setWallet(info);
    } catch (err) {
      setWalletError(formatContractError(err));
    } finally {
      setConnecting(false);
    }
  }

  return (
    <div className="min-h-screen bg-slate-50">
      <header className="border-b border-slate-200 bg-white">
        <div className="mx-auto flex max-w-6xl items-center justify-between px-4 py-3">
          <div>
            <h1 className="text-lg font-bold text-slate-900">MerkleGuard</h1>
            <p className="text-xs text-slate-500">
              Module 2 — Bảo chứng Chuỗi khối &amp; Ví Web3 (CSE - TLU)
            </p>
          </div>
          <WalletConnectButton
            wallet={wallet}
            onConnect={handleConnect}
            onDisconnect={() => setWallet(null)}
            loading={connecting}
          />
        </div>
        {walletError && (
          <div className="mx-auto max-w-6xl px-4 pb-3">
            <p className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">
              {walletError}
            </p>
          </div>
        )}
      </header>

      <main className="mx-auto max-w-6xl px-4 py-6">
        <BlockchainRegistryPage wallet={wallet} />
      </main>
    </div>
  );
}
