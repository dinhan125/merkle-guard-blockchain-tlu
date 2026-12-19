import { ethers } from "ethers";
import DataIntegrityRegistryArtifact from "../contracts/DataIntegrityRegistry.json";
import contractAddresses from "../contracts/contract-address.json";

export const HARDHAT_CHAIN_ID = 31337;
export const HARDHAT_CHAIN_HEX = "0x7a69";
export const LOCAL_RPC_URL = "http://127.0.0.1:8545";

export function canUseLocalDemo() {
  return import.meta.env.DEV && ["127.0.0.1", "localhost"].includes(window.location?.hostname);
}

export function getContractAddress() {
  return contractAddresses.DataIntegrityRegistry;
}

export function computeDatasetId(nameOrId) {
  const trimmed = (nameOrId || "").trim();
  if (!trimmed) {
    throw new Error("Vui lòng nhập tên tập dữ liệu hoặc datasetId.");
  }
  if (/^0x[0-9a-fA-F]{64}$/.test(trimmed)) {
    return trimmed.toLowerCase();
  }
  return ethers.keccak256(ethers.toUtf8Bytes(trimmed));
}

export function isWalletAuthorizationError(err) {
  const rpcError = err?.info?.error ?? err?.error;
  return (
    Number(err?.code) === 4100 ||
    Number(rpcError?.code) === 4100 ||
    /not been authorized by the user/i.test(rpcError?.message ?? err?.message ?? "")
  );
}

export function formatContractError(err) {
  if (!err) return "Lỗi không xác định.";
  if (err.code === 4001 || err.code === "ACTION_REJECTED") {
    return "Người dùng đã từ chối ký giao dịch trên MetaMask.";
  }
  if (isWalletAuthorizationError(err)) {
    return "MetaMask chưa cấp quyền cho tài khoản này. Hãy kết nối lại và chọn đúng tài khoản trong MetaMask.";
  }
  const msg = err.shortMessage || err.reason || err.message || String(err);
  const rpcMessage = err.info?.error?.message ?? err.error?.message;
  if (
    err.code === "INSUFFICIENT_FUNDS" ||
    /insufficient funds/i.test(rpcMessage ?? msg)
  ) {
    return "Ví không đủ ETH thử nghiệm để trả phí gas trên mạng Hardhat local.";
  }
  if (err.revert?.name === "UnauthorizedUploader" || msg.includes("UnauthorizedUploader")) {
    return "Từ chối cập nhật: Ví hiện tại không phải chủ sở hữu ban đầu của datasetId này.";
  }
  if (err.revert?.name === "DatasetNotFound" || msg.includes("DatasetNotFound")) {
    return "Chưa tìm thấy tập dữ liệu này trên blockchain. Hãy neo Merkle Root của tập dữ liệu trước.";
  }
  if (err.revert?.name === "InvalidMerkleRoot" || msg.includes("InvalidMerkleRoot")) {
    return "Merkle Root không hợp lệ (không được bằng 0x0).";
  }
  if (err.revert?.name === "EmptyDatasetName" || msg.includes("EmptyDatasetName")) {
    return "Tên tập dữ liệu không được để trống.";
  }
  if (err.revert?.name === "InvalidTotalLeaves" || msg.includes("InvalidTotalLeaves")) {
    return "Số lượng nút lá (totalLeaves) phải lớn hơn 0.";
  }
  return err.code === "UNKNOWN_ERROR" && rpcMessage ? rpcMessage : msg;
}

export async function switchToHardhatNetwork() {
  if (!window.ethereum) return;
  try {
    await window.ethereum.request({
      method: "wallet_switchEthereumChain",
      params: [{ chainId: HARDHAT_CHAIN_HEX }],
    });
  } catch (switchErr) {
    if (switchErr.code === 4902) {
      await window.ethereum.request({
        method: "wallet_addEthereumChain",
        params: [
          {
            chainId: HARDHAT_CHAIN_HEX,
            chainName: "Hardhat Localhost (31337)",
            rpcUrls: [LOCAL_RPC_URL],
            nativeCurrency: { name: "ETH", symbol: "ETH", decimals: 18 },
          },
        ],
      });
    } else {
      throw switchErr;
    }
  }
}

export async function connectWallet() {
  if (!window.ethereum) {
    throw new Error("Không tìm thấy ví MetaMask. Vui lòng cài đặt tiện ích MetaMask trên trình duyệt.");
  }
  await window.ethereum.request({ method: "eth_requestAccounts" });
  const provider = new ethers.BrowserProvider(window.ethereum);
  let network = await provider.getNetwork();

  if (Number(network.chainId) !== HARDHAT_CHAIN_ID) {
    await switchToHardhatNetwork();
    network = await new ethers.BrowserProvider(window.ethereum).getNetwork();
  }

  const signer = await new ethers.BrowserProvider(window.ethereum).getSigner();
  const address = await signer.getAddress();

  return {
    address,
    chainId: Number(network.chainId),
  };
}

function getRegistryContract(runner = new ethers.JsonRpcProvider(LOCAL_RPC_URL)) {
  return new ethers.Contract(
    getContractAddress(),
    DataIntegrityRegistryArtifact.abi,
    runner
  );
}

async function getSignedContract(walletAddress) {
  if (!window.ethereum) {
    throw new Error("Vui lòng kết nối ví MetaMask trước khi thực hiện giao dịch.");
  }
  const provider = new ethers.BrowserProvider(window.ethereum);
  const { chainId } = await provider.getNetwork();
  if (Number(chainId) !== HARDHAT_CHAIN_ID) {
    throw new Error("Hãy chuyển MetaMask sang mạng Hardhat (31337) trước khi neo Merkle Root.");
  }
  const accounts = await provider.send("eth_accounts", []);
  const account = walletAddress
    ? accounts.find((address) => address.toLowerCase() === walletAddress.toLowerCase())
    : accounts[0];
  if (!account) {
    throw Object.assign(new Error("Wallet account has not been authorized by the user."), {
      code: 4100,
    });
  }
  const signer = await provider.getSigner(account);
  const balance = await provider.getBalance(account);
  if (balance === 0n) {
    throw new Error("Ví chưa có ETH thử nghiệm để trả phí gas trên mạng Hardhat local.");
  }
  return getRegistryContract(signer);
}

export async function anchorRoot({
  datasetIdOrName,
  merkleRoot,
  datasetName,
  totalLeaves,
  chunkSize,
  walletAddress,
  useLocalTestAccount = false,
}) {
  const datasetId = computeDatasetId(datasetIdOrName || datasetName);
  if (!/^0x[0-9a-fA-F]{64}$/.test((merkleRoot || "").trim())) {
    throw new Error("Merkle Root phải là chuỗi hex 32-byte (0x + 64 ký tự hex).");
  }
  if (useLocalTestAccount && !canUseLocalDemo()) {
    throw new Error("Chế độ neo thử chỉ dùng được khi chạy MerkleGuard trên máy local.");
  }

  const localProvider = useLocalTestAccount ? new ethers.JsonRpcProvider(LOCAL_RPC_URL) : null;
  try {
    let contract;
    if (localProvider) {
      const { chainId } = await localProvider.getNetwork();
      const client = await localProvider.send("web3_clientVersion", []);
      if (Number(chainId) !== HARDHAT_CHAIN_ID || !/hardhat/i.test(client)) {
        throw new Error("Hãy khởi chạy Hardhat local trên mạng 31337 để neo thử.");
      }
      contract = getRegistryContract(await localProvider.getSigner());
    } else {
      contract = await getSignedContract(walletAddress);
    }

    const tx = await contract.anchorRoot(
      datasetId,
      merkleRoot.trim(),
      datasetName.trim(),
      BigInt(totalLeaves),
      BigInt(chunkSize || 0)
    );
    const receipt = await tx.wait();
    return {
      txHash: receipt.hash,
      blockNumber: receipt.blockNumber,
      datasetId,
    };
  } finally {
    localProvider?.destroy();
  }
}

function normalizeRecord(rec) {
  return {
    merkleRoot: rec.merkleRoot,
    datasetName: rec.datasetName,
    totalLeaves: Number(rec.totalLeaves),
    chunkSize: Number(rec.chunkSize),
    uploader: rec.uploader,
    version: Number(rec.version),
    anchoredAt: Number(rec.anchoredAt),
    exists: rec.exists,
  };
}

export async function getDatasetWithHistory(datasetIdOrName) {
  const datasetId = computeDatasetId(datasetIdOrName);
  const contract = getRegistryContract();
  const record = await contract.getRecord(datasetId);
  const history = await contract.getVersionHistory(datasetId);
  return {
    datasetId,
    current: normalizeRecord(record),
    history: history.map(normalizeRecord),
  };
}

export async function verifyProofOnChain({
  datasetIdOrName,
  leafHash,
  proof,
  expectedRoot,
}) {
  if (!/^0x[0-9a-fA-F]{64}$/.test((leafHash || "").trim())) {
    throw new Error("leafHash phải là chuỗi hex 32-byte hợp lệ.");
  }
  if (!Array.isArray(proof)) {
    throw new Error("proof phải là một mảng JSON các bước { siblingHash, isLeft }.");
  }

  const normalizedProof = proof.map((step) => ({
    siblingHash: step.siblingHash,
    isLeft: Boolean(step.isLeft),
  }));

  const contract = getRegistryContract();
  if (datasetIdOrName && datasetIdOrName.trim()) {
    const datasetId = computeDatasetId(datasetIdOrName);
    return await contract.verifyAgainstDataset(
      datasetId,
      leafHash.trim(),
      normalizedProof
    );
  }
  if (!/^0x[0-9a-fA-F]{64}$/.test((expectedRoot || "").trim())) {
    throw new Error("Cần nhập datasetId hoặc expectedRoot hợp lệ để xác thực.");
  }
  return await contract.verifyInclusionProof(
    leafHash.trim(),
    normalizedProof,
    expectedRoot.trim()
  );
}
