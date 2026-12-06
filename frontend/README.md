# MerkleGuard Frontend (React + Vite + Tailwind + Ethers.js)

**Phụ trách:** Thành viên 4

## Cấu trúc thư mục `src/`
- `src/components/`: Sơ đồ cây Merkle trực quan, nút kết nối ví MetaMask, thẻ trạng thái Chunk.
- `src/pages/`: 3 không gian chính (`Build & Anchor`, `Verify & Localize`, `Tamper Simulator`).
- `src/contracts/`: Nơi nhận `DataIntegrityRegistry.json` (ABI) và `contract-address.json` xuất tự động từ thư mục `/contracts`.
- `src/services/`: Module gọi REST API Backend (`localhost:8000`) và tương tác Smart Contract qua `ethers.js`.
