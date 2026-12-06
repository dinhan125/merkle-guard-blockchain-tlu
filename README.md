# MerkleGuard — Công Cụ Kiểm Tra Tính Toàn Vẹn Dữ Liệu Bằng Merkle Tree & Blockchain

> **Học phần:** Công nghệ Blockchain  
> **Đơn vị:** Khoa Công nghệ Thông tin — Trường Đại học Thủy lợi (CSE - TLU)  
> **Quy mô nhóm:** 4 thành viên  
> **Kiến trúc:** Python (Core Engine, CLI & FastAPI) + Solidity/Hardhat (Smart Contract) + React/Vite (Web Visualizer)

---

## Mục Lục

1. [Kiến Thức Trọng Tâm Cần Nắm Vững](#1-kiến-thức-trọng-tâm-cần-nắm-vững)
   - [1.1. Bài toán tính toàn vẹn dữ liệu (Data Integrity)](#11-bài-toán-tính-toàn-vẹn-dữ-liệu-data-integrity)
   - [1.2. Hàm băm mật mã học (Cryptographic Hash Function)](#12-hàm-băm-mật-mã-học-cryptographic-hash-function)
   - [1.3. Cấu trúc dữ liệu Cây Merkle (Merkle Tree)](#13-cấu-trúc-dữ-liệu-cây-merkle-merkle-tree)
   - [1.4. Bằng chứng Merkle (Merkle Proof) & Định vị vùng dữ liệu lỗi](#14-bằng-chứng-merkle-merkle-proof--định-vị-vùng-dữ-liệu-lỗi)
   - [1.5. Tại sao kết hợp Merkle Tree với Blockchain & Smart Contract?](#15-tại-sao-kết-hợp-merkle-tree-với-blockchain--smart-contract)
2. [Tổng Quan Hệ Thống & Tính Năng Cốt Lõi](#2-tổng-quan-hệ-thống--tính-năng-cốt-lõi)
3. [Quy Ước Kỹ Thuật Chung (Bắt Buộc Tuân Thủ Khi Code)](#3-quy-ước-kỹ-thuật-chung-bắt-buộc-tuân-thủ-khi-code)
4. [Cấu Trúc Thư Mục Dự Án](#4-cấu-trúc-thư-mục-dự-án)
5. [Phân Công Nhiệm Vụ Cho 4 Thành Viên](#5-phân-công-nhiệm-vụ-cho-4-thành-viên)
6. [Hướng Dẫn Cài Đặt, Chạy Dự Án & Quy Trình Git](#6-hướng-dẫn-cài-đặt-chạy-dự-án--quy-trình-git)

---

## 1. Kiến Thức Trọng Tâm Cần Nắm Vững

> **Lưu ý cho các thành viên:** Hãy đọc kỹ mục này trước khi bắt tay vào lập trình. Toàn bộ nội dung dưới đây vừa là nền tảng thiết kế phần mềm của nhóm, vừa là kiến thức cốt lõi phục vụ báo cáo và bảo vệ đồ án môn Blockchain.

### 1.1. Bài toán tính toàn vẹn dữ liệu (Data Integrity)

**Tính toàn vẹn dữ liệu (Data Integrity)** là sự đảm bảo rằng dữ liệu không bị thay đổi, cắt xén, hỏng hóc hoặc giả mạo một cách trái phép kể từ lúc được khởi tạo, lưu trữ cho đến khi truyền tải tới người nhận.

**Hạn chế của cách băm đơn lẻ truyền thống (Single-file Checksum):**  
Thông thường, để kiểm tra một tệp tin hoặc tập dữ liệu, người ta băm toàn bộ tệp thành một mã `SHA-256` duy nhất. Cách làm này bộc lộ 3 nhược điểm lớn khi áp dụng cho dữ liệu lớn hoặc hệ thống phân tán:
1. **Không thể định vị vùng bị hỏng:** Nếu một tệp 10 GB bị lỗi đúng 1 byte trong quá trình tải xuống hoặc bị chỉnh sửa lén lút, mã băm tổng sẽ thay đổi nhưng ta **không thể biết byte lỗi nằm ở phần nào**, buộc phải tải và kiểm tra lại toàn bộ 10 GB ($O(N)$).
2. **Không thể chứng minh từng phần (Partial Verification):** Nếu một bộ hồ sơ gồm 10.000 văn bản (ví dụ: văn bằng, bảng điểm, giao dịch), không thể chứng minh 1 văn bản đơn lẻ thuộc bộ dữ liệu gốc nếu không công bố toàn bộ 9.999 văn bản còn lại (gây lộ dữ liệu nhạy cảm và tốn băng thông).
3. **Rủi ro bị ghi đè mã băm gốc:** Nếu mã băm chuẩn được lưu trên cùng máy chủ chứa dữ liệu, tin tặc hoặc quản trị viên gian lận có thể sửa tệp gốc rồi **tính lại mã băm mới đè lên mã băm cũ** mà không ai phát hiện được.

👉 **Giải pháp của dự án:** Sử dụng **Merkle Tree** để giải quyết vấn đề (1) & (2), đồng thời kết hợp **Smart Contract trên Blockchain** để giải quyết triệt để vấn đề (3).

---

### 1.2. Hàm băm mật mã học (Cryptographic Hash Function)

Cây Merkle được xây dựng hoàn toàn dựa trên hàm băm mật mã học. Dự án sử dụng chuẩn **`SHA-256`** (đầu ra cố định 256 bits = 32 bytes = 64 ký tự hệ thập lục phân hex) nhờ 4 tính chất toán học:

| Tính chất | Ý nghĩa kỹ thuật | Vai trò trong công cụ kiểm tra toàn vẹn |
| :--- | :--- | :--- |
| **Tính tất định** (*Deterministic*) | Cùng một đầu vào $x$ luôn sinh ra đúng một giá trị $H(x)$ duy nhất. | Mọi thành viên/máy khách băm cùng một tệp nguyên vẹn đều thu được cùng một `Merkle Root`. |
| **Hiệu ứng tuyết lở** (*Avalanche Effect*) | Thay đổi dù chỉ **1 bit** ở đầu vào sẽ làm thay đổi ngẫu nhiên khoảng **50% số bit** ở đầu ra. | Sửa 1 dấu chấm trong tệp sẽ làm đổi hoàn toàn mã băm của chunk đó, kéo theo sự thay đổi dây chuyền lên tới tận `Merkle Root`. |
| **Kháng tiền ảnh** (*Pre-image Resistance*) | Có $y = H(x)$, không thể tính ngược lại dữ liệu gốc $x$ (tính một chiều). | Lưu công khai `Merkle Root` lên Blockchain mà **không làm lộ nội dung** tệp tin gốc của người dùng. |
| **Kháng va chạm** (*Collision Resistance*) | Bất khả thi về mặt tính toán để tìm hai dữ liệu khác nhau $x_1 \neq x_2$ sao cho $H(x_1) = H(x_2)$. | Kẻ tấn công không thể chế tạo một tệp giả mạo có nội dung khác nhưng lại khớp với `Merkle Root` đã đăng ký. |

---

### 1.3. Cấu trúc dữ liệu Cây Merkle (Merkle Tree)

**Merkle Tree (Cây băm nhị phân — phát minh bởi Ralph Merkle, 1979)** là một cấu trúc cây trong đó mỗi **nút lá (Leaf Node)** mang giá trị băm của một khối dữ liệu, và mỗi **nút nhánh/trung gian (Internal Node)** mang giá trị băm được ghép từ hai nút con trực tiếp của nó.

```text
                       [ Merkle Root: H_ABCD ]                  <-- Đỉnh cây (32 bytes duy nhất neo lên Blockchain)
                         /                 \
                        /                   \
             [ Node H_AB ]                 [ Node H_CD ]        <-- Tầng nút nhánh: H(0x01 || Left || Right)
              /         \                   /         \
         [ H_A ]       [ H_B ]         [ H_C ]       [ H_D ]    <-- Tầng nút lá: H(0x00 || Data_i)
            |             |               |             |
        (Chunk 0)     (Chunk 1)       (Chunk 2)     (Chunk 3)   <-- Dữ liệu gốc (Các chunk của 1 file, hoặc các file rời)
```

#### Các thành phần chính trong cây:
1. **Khối dữ liệu gốc ($D_0, D_1, \dots, D_{N-1}$):**
   - Với **chế độ 1 tệp lớn**: Tệp nhị phân được cắt thành các mảnh cố định gọi là `chunk` (ví dụ `64 KB`/chunk).
   - Với **chế độ đa tệp / tập bản ghi**: Mỗi tệp tin độc lập (hoặc mỗi bản ghi giao dịch) đóng vai trò là một khối $D_i$.
2. **Nút lá (Leaf Nodes):** $L_i = \text{SHA256}(\texttt{0x00} \parallel D_i)$.
3. **Nút trung gian (Internal Nodes):** $P = \text{SHA256}(\texttt{0x01} \parallel \text{LeftChild} \parallel \text{RightChild})$.
4. **Nút gốc (Merkle Root):** Mã băm 32-byte duy nhất nằm ở đỉnh cây, đóng vai trò là **"dấu vân tay mật mã tổng hợp"** đại diện cho cả thứ tự lẫn nội dung của toàn bộ $N$ khối dữ liệu.

#### Hai chi tiết bảo mật cực kỳ quan trọng (thường được hỏi khi bảo vệ đồ án):
- **Kỹ thuật Phân tách miền (Domain Separation — Prefix `0x00` và `0x01`):**  
  Nếu tính nút lá đơn thuần là $H(D_i)$ và nút cha là $H(L_{\text{left}} \parallel L_{\text{right}})$, kẻ tấn công có thể thực hiện **Second Pre-image Attack**: lấy hai mã băm 32-byte ở tầng trong ghép lại thành một khối dữ liệu giả dài 64-byte để đánh lừa bộ kiểm tra rằng một nút nhánh chính là nút lá, làm sai lệch số lượng phần tử thực tế nhưng vẫn khớp `Merkle Root`. Việc gắn tiền tố `0x00` cho nút lá và `0x01` cho nút nhánh tách biệt hoàn toàn không gian đầu vào của hai loại nút, triệt tiêu lỗ hổng này.
- **Xử lý khi số lượng nút ở một tầng là số lẻ (Odd-node Handling):**  
  Trong thực tế, số chunk hoặc số tệp không phải lúc nào cũng là lũy thừa của 2 ($2^k$). Có 2 phương pháp phổ biến:
  - *Nhân đôi nút cuối* (kiểu Bitcoin: ghép nút lẻ cuối cùng với chính nó — cần cẩn trọng với lỗ hổng trùng lặp giao dịch CVE-2012-2459).
  - *Đẩy thẳng nút lẻ lên tầng trên (**Promote Odd Node** — được chọn trong dự án này)*: Nút lẻ không có cặp ở cuối tầng được chuyển nguyên giá trị lên tầng kế tiếp để ghép cặp ở tầng cao hơn. Cách này vừa tiết kiệm phép băm dư thừa, vừa giữ nguyên cấu trúc bằng chứng rõ ràng, không tạo nhánh giả.

---

### 1.4. Bằng chứng Merkle (Merkle Proof) & Định vị vùng dữ liệu lỗi

#### Cơ chế Bằng chứng bao hàm (Merkle Inclusion Proof / Audit Path)
Giả sử tập dữ liệu có 4 khối $(D_0, D_1, D_2, D_3)$ và người kiểm tra đã biết `Merkle Root` = $H_{ABCD}$ lấy từ Blockchain.  
Để chứng minh khối **$D_2$** (tương ứng lá $H_C$) là nguyên vẹn và thực sự nằm trong tập dữ liệu gốc, ta **không cần gửi $D_0, D_1, D_3$**. Ta chỉ cần cung cấp **Merkle Proof** gồm danh sách các **nút anh em (Sibling Hashes)** dọc đường đi từ $H_C$ lên gốc:

1. Người kiểm tra tự băm dữ liệu $D_2$ đang cầm để được $H_C = \text{SHA256}(\texttt{0x00} \parallel D_2)$.
2. Lấy phần tử Proof số 1 là $(H_D, \text{vị trí: phải})$ $\rightarrow$ Tính $H_{CD} = \text{SHA256}(\texttt{0x01} \parallel H_C \parallel H_D)$.
3. Lấy phần tử Proof số 2 là $(H_{AB}, \text{vị trí: trái})$ $\rightarrow$ Tính $H'_{ABCD} = \text{SHA256}(\texttt{0x01} \parallel H_{AB} \parallel H_{CD})$.
4. Đối chiếu: Nếu $H'_{ABCD} == \text{Merkle Root}$ trên Blockchain $\Rightarrow$ **$D_2$ chắc chắn 100% toàn vẹn!**

#### Bảng đối chiếu hiệu quả thuật toán (Với $N$ khối dữ liệu)

| Tiêu chí đánh giá | Băm đơn lẻ toàn bộ tập dữ liệu | Sử dụng Merkle Tree | Ví dụ thực tế với $N = 1.000.000$ khối |
| :--- | :---: | :---: | :--- |
| **Kích thước lưu trên Blockchain** | $O(1)$ (32 bytes) | **$O(1)$ (32 bytes)** | Chỉ tốn đúng 1 biến `bytes32` trên Smart Contract. |
| **Độ phức tạp kiểm tra 1 khối lẻ** | $O(N)$ (phải đọc toàn bộ) | **$O(\log_2 N)$** | Chỉ cần **20 phép băm** (~640 bytes Proof) thay vì tải 1 triệu khối! |
| **Khả năng chỉ ra vị trí dữ liệu bị sửa** | Không thể (chỉ biết đúng/sai) | **Chính xác từng Chunk/File** | Khoanh vùng đúng khối hỏng qua phép duyệt cây từ gốc xuống lá. |
| **Bảo mật riêng tư khi chứng minh** | Phải tiết lộ toàn bộ tập dữ liệu | **Chỉ tiết lộ đúng 1 phần tử cần chứng minh** | Các phần tử còn lại chỉ xuất hiện dưới dạng mã băm trung gian. |

---

### 1.5. Tại sao kết hợp Merkle Tree với Blockchain & Smart Contract?

```mermaid
flowchart LR
    subgraph OffChain["Tầng Off-Chain (Máy trạm / Python Engine)"]
        F["Tệp tin / Tập dữ liệu lớn"] --> C["Chia Chunks & Băm SHA-256"]
        C --> MT["Dựng Merkle Tree & Sinh Merkle Proof"]
    end

    subgraph OnChain["Tầng On-Chain (Ethereum / Hardhat Smart Contract)"]
        SC["DataIntegrityRegistry.sol"]
        ROOT["Lưu bất biến: Merkle Root (32 bytes) + Chủ sở hữu + Block Info"]
        VER["Hàm verifyInclusionProof() (0 Gas)"]
        SC --- ROOT
        SC --- VER
    end

    MT -- "1. Neo Merkle Root (Giao dịch ký bởi Ví)" --> SC
    MT -- "2. Gửi Leaf + Sibling Proof để kiểm chứng" --> VER
```

Sự kết hợp giữa **Merkle Tree (Off-chain)** và **Blockchain (On-chain)** tạo nên mô hình chuẩn mực trong kỹ thuật chuỗi khối hiện đại:
- **Blockchain giải quyết điểm yếu của Merkle Tree:** Cây Merkle tự bản thân nó không chống được việc kẻ tấn công sửa dữ liệu *rồi thay thế luôn cả `Merkle Root`*. Khi đưa `Merkle Root` lên Smart Contract, đặc tính **bất biến (Immutability)**, **phi tập trung (Decentralization)** và **chữ ký số người gửi (`msg.sender`)** biến `Merkle Root` thành một mỏ neo sự thật không thể chối bỏ hay tẩy xóa.
- **Merkle Tree giải quyết điểm yếu của Blockchain:** Lưu trữ dữ liệu trực tiếp trên chuỗi khối (On-chain storage) cực kỳ đắt đỏ và giới hạn dung lượng. Nhờ gom hàng gigabyte dữ liệu về đúng 32 bytes `Merkle Root`, chi phí lưu trữ trên Smart Contract giảm xuống mức tối thiểu cố định $O(1)$.
- **Liên hệ thực tiễn trong các nền tảng lớn:**
  - **Bitcoin:** Mỗi Block Header chỉ nặng 80 bytes (trong đó 32 bytes là `Merkle Root` của hàng nghìn giao dịch), giúp các ví nhẹ trên điện thoại (**SPV Light Nodes**) xác minh giao dịch mà không cần tải hàng trăm GB lịch sử chuỗi khối.
  - **Ethereum:** Sử dụng biến thể **Modified Merkle Patricia Trie** để quản lý trạng thái tài khoản (`State Root`), giao dịch (`Transactions Root`), biên lai (`Receipts Root`), và dùng `MerkleDistributor` cho Whitelist/Airdrop tiết kiệm Gas.
  - **IPFS & Git:** Quản lý phiên bản mã nguồn và tệp tin phân tán thông qua cấu trúc đồ thị băm có hướng (**Merkle DAG**).

---

## 2. Tổng Quan Hệ Thống & Tính Năng Cốt Lõi

Công cụ **MerkleGuard** cung cấp 4 nhóm chức năng chính phục vụ kiểm tra toàn vẹn dữ liệu đầu-cuối:

1. **Kiểm tra tệp tin theo khối & Định vị vùng bị can thiệp (Chunk-based File Integrity & Localization):**
   - Chia tệp tin bất kỳ (PDF, CSV, ZIP, DOCX, ảnh...) thành các khối nhị phân cố định (`chunk_size` mặc định `65536` bytes = 64 KB), dựng cây Merkle và trích xuất `Merkle Root`.
   - Khi kiểm tra một tệp nghi ngờ bị chỉnh sửa hoặc lỗi truyền tải, công cụ so sánh hai cây Merkle để **chỉ đích danh chỉ số khối (`Chunk #i`) và dải vị trí byte (`byte offset`)** bị thay đổi.
2. **Kiểm tra đa tệp & Xuất bằng chứng độc lập (Multi-file Integrity & Standalone Merkle Proof):**
   - Gom một danh sách nhiều tệp tin (hoặc nhiều bản ghi văn bản) vào chung một cây Merkle.
   - Cho phép xuất tệp bằng chứng gọn nhẹ `merkle_proof.json` cho bất kỳ tệp thành phần nào để bên thứ ba tự xác minh tính hợp lệ mà không cần giữ các tệp còn lại trong bộ dữ liệu.
3. **Bảo chứng & Xác thực trực tiếp trên Smart Contract (On-chain Root Anchoring & Verification):**
   - Kết nối ví MetaMask để đăng ký `Merkle Root` kèm siêu dữ liệu (`datasetId`, tên tập dữ liệu, số lượng lá, kích thước chunk, lịch sử cập nhật phiên bản) lên hợp đồng thông minh `DataIntegrityRegistry.sol`.
   - Hỗ trợ gọi trực tiếp hàm `verifyInclusionProof` trên Smart Contract để xác thực một phần tử và đường dẫn `Merkle Proof` hoàn toàn miễn phí Gas (`view`/`pure` call).
4. **Trực quan hóa Cây Merkle & Mô phỏng Tấn công (Interactive Tree Visualizer & Tamper Lab):**
   - Vẽ sơ đồ cây băm trực quan theo từng tầng trên giao diện Web; tô sáng đường đi của các nút anh em (`Sibling Path`) khi người dùng chọn một nút lá bất kỳ.
   - Cho phép sửa thử nội dung một khối dữ liệu ngay trên giao diện để quan sát trực tiếp **hiệu ứng tuyết lở dây chuyền** làm biến đổi màu sắc các nhánh băm từ lá lên gốc và báo lệch với `On-chain Root`.

---

## 3. Quy Ước Kỹ Thuật Chung (Bắt Buộc Tuân Thủ Khi Code)

> **CỰC KỲ QUAN TRỌNG:** Để mã băm sinh ra từ **Python Core (`/core`)**, **Backend (`/backend`)**, **Frontend (`/frontend`)** và **Solidity Smart Contract (`/contracts`)** khớp nhau tuyệt đối từng bit, cả 4 thành viên bắt buộc cài đặt đúng theo đặc tả dưới đây.

### 3.1. Quy tắc tính băm thống nhất
- **Thuật toán băm:** `SHA-256` tiêu chuẩn (đầu ra 32 bytes; khi biểu diễn chuỗi JSON luôn viết chữ thường có tiền tố `0x`, ví dụ: `0x7435da...`).
- **Công thức băm Nút lá (Leaf Hash):** Ghép 1 byte tiền tố `0x00` vào trước mảng byte dữ liệu gốc:
  $$\text{LeafHash}(D) = \text{SHA256}(\texttt{0x00} \parallel D)$$
- **Công thức băm Nút nhánh (Internal Node Hash):** Ghép 1 byte tiền tố `0x01` vào trước 32 bytes con trái và 32 bytes con phải (lưu ý: ghép trên **mảng 32 bytes nhị phân thô**, KHÔNG ghép trên chuỗi ký tự hex ASCII!):
  $$\text{NodeHash}(L, R) = \text{SHA256}(\texttt{0x01} \parallel L_{\text{bytes32}} \parallel R_{\text{bytes32}})$$
- **Quy tắc xử lý tầng có số nút lẻ (Promote Odd Node):**
  - Duyệt từng cặp từ trái sang phải: `(0, 1)`, `(2, 3)`, ...
  - Nếu còn dư 1 nút cuối cùng ở tầng hiện tại không có cặp, **đưa nguyên giá trị mã băm của nút đó lên tầng tiếp theo** (không băm lại, không nhân đôi).
  - Trường hợp đặc biệt tập dữ liệu chỉ có đúng 1 khối duy nhất ($N = 1$): `Merkle Root` chính là `LeafHash` của khối đó, mảng `proof` rỗng `[]`.

### 3.2. Code mẫu tham chiếu chuẩn (Python vs Solidity)

**Trong Python (`/core`):**
```python
import hashlib

def hash_leaf(data: bytes) -> bytes:
    return hashlib.sha256(b"\x00" + data).digest()

def hash_internal(left: bytes, right: bytes) -> bytes:
    assert len(left) == 32 and len(right) == 32
    return hashlib.sha256(b"\x01" + left + right).digest()
```

**Trong Solidity (`/contracts/contracts/DataIntegrityRegistry.sol`):**
```solidity
struct ProofStep {
    bytes32 siblingHash;
    bool isLeft; // true nếu sibling nằm bên trái, false nếu sibling nằm bên phải
}

function hashLeaf(bytes memory data) public pure returns (bytes32) {
    return sha256(abi.encodePacked(bytes1(0x00), data));
}

function hashInternal(bytes32 left, bytes32 right) public pure returns (bytes32) {
    return sha256(abi.encodePacked(bytes1(0x01), left, right));
}

function verifyInclusionProof(
    bytes32 leafHash,
    ProofStep[] calldata proof,
    bytes32 expectedRoot
) public pure returns (bool) {
    bytes32 computedHash = leafHash;
    for (uint256 i = 0; i < proof.length; i++) {
        if (proof[i].isLeft) {
            computedHash = hashInternal(proof[i].siblingHash, computedHash);
        } else {
            computedHash = hashInternal(computedHash, proof[i].siblingHash);
        }
    }
    return computedHash == expectedRoot;
}
```

### 3.3. Vector kiểm thử chuẩn (Golden Test Vector)

Mọi thành viên dùng bộ dữ liệu kiểm thử gồm 3 chuỗi UTF-8 `["Block_A", "Block_B", "Block_C"]` dưới đây để tự đối chiếu code của mình:

| Thành phần | Giá trị mã băm chuẩn (SHA-256 Hex) |
| :--- | :--- |
| `L0 = hash_leaf(b"Block_A")` | `0xb26b2a33353dfd5235b428a6fce921ed78122d9795c2b3302e370594d7cd5857` |
| `L1 = hash_leaf(b"Block_B")` | `0xa76ce2c4ff3595d95af3d78fa8a73afbd00df1d140791c41d2f16e58f028c59e` |
| `L2 = hash_leaf(b"Block_C")` *(nút lẻ được promote)* | `0xf12c8529949bfff3c06895e7de7823b6cdf19250891aaea9969593461654733f` |
| `P01 = hash_internal(L0, L1)` | `0x102cd5517443ea2f50a0cc5b9145301523ffa0e0af6cb4035fe83be77d0e1d58` |
| **`Merkle Root = hash_internal(P01, L2)`** | **`0x7435da1b4e57d0e38073aeceea78e3e0cf19212ccb2a6c60a74ef81d66973456`** |

- **Ví dụ `Merkle Proof` chuẩn cho phần tử thứ nhất (`"Block_A"`, `index = 0`):**
  ```json
  {
    "algorithm": "SHA-256",
    "leafIndex": 0,
    "leafLabel": "Block_A",
    "leafHash": "0xb26b2a33353dfd5235b428a6fce921ed78122d9795c2b3302e370594d7cd5857",
    "merkleRoot": "0x7435da1b4e57d0e38073aeceea78e3e0cf19212ccb2a6c60a74ef81d66973456",
    "proof": [
      {
        "siblingHash": "0xa76ce2c4ff3595d95af3d78fa8a73afbd00df1d140791c41d2f16e58f028c59e",
        "isLeft": false
      },
      {
        "siblingHash": "0xf12c8529949bfff3c06895e7de7823b6cdf19250891aaea9969593461654733f",
        "isLeft": false
      }
    ]
  }
  ```

---

## 4. Cấu Trúc Thư Mục Dự Án

Dự án được tổ chức theo mô hình **Monorepo**, trong đó 2 thành viên lập trình phát triển **end-to-end theo từng cụm chức năng nghiệp vụ (Feature Modules)** thay vì cắt ngang Frontend/Backend:

```text
Code/
├── README.md                  # Tài liệu kiến thức trọng tâm, đặc tả kỹ thuật & hướng dẫn nhóm
├── core/                      # [Module 1 - TV1] Lõi thuật toán Merkle Tree, chia chunk & diff
│   ├── __init__.py
│   ├── hasher.py              # Hàm băm SHA-256 kèm Domain Separation (0x00 / 0x01)
│   ├── chunker.py             # Chia nhỏ file theo chunk & quét danh sách đa tệp
│   ├── merkle_tree.py         # Dựng cây, xuất JSON các tầng, sinh & kiểm tra Merkle Proof
│   └── differ.py              # Đối chiếu 2 cây để khoanh vùng chính xác chunk/file bị sửa
├── cli/                       # [Module 1 - TV1] Công cụ dòng lệnh kiểm tra tệp trên Terminal
│   └── main.py                # Các lệnh: build, prove, verify, diff
├── contracts/                 # [Module 2 - TV2] Blockchain & Smart Contract (Hardhat + Solidity)
│   ├── contracts/
│   │   └── DataIntegrityRegistry.sol
│   ├── scripts/
│   │   └── deploy.js          # Script triển khai contract & tự động xuất ABI + địa chỉ
│   ├── test/
│   │   └── registry.test.js   # Kiểm thử Smart Contract với Golden Test Vector
│   └── hardhat.config.js
├── backend/                   # [Dùng chung theo chức năng - TV1 & TV2] REST API (Python FastAPI)
│   ├── main.py                # Khởi tạo FastAPI, cấu hình CORS & định tuyến
│   ├── schemas.py             # Định nghĩa cấu trúc dữ liệu Pydantic
│   ├── routers/               # Router xử lý tệp/cây (TV1) & đối chiếu siêu dữ liệu (TV2)
│   └── requirements.txt
├── frontend/                  # [Dùng chung theo chức năng - TV1 & TV2] Web App (React + Vite)
│   ├── src/
│   │   ├── components/        # Sơ đồ cây Merkle (TV1) & Thẻ ví MetaMask / Lịch sử chuỗi (TV2)
│   │   ├── pages/             # Trang Kiểm tra tệp (TV1) & Trang Bảo chứng / Tamper Lab (TV2)
│   │   ├── contracts/         # Chứa ABI.json và contract-address.json từ thư mục contracts
│   │   └── services/          # Gọi API kiểm tra tệp (TV1) & Tương tác ethers.js (TV2)
│   └── package.json
├── tests/                     # [TV1 & TV2] Kiểm thử tự động từng module chức năng
├── samples/                   # [TV3 & TV4] Bộ dữ liệu mẫu phục vụ kiểm thử & thuyết trình
└── docs/                      # [TV3 & TV4] Báo cáo tổng kết, hình ảnh thực nghiệm & slide
```

---

## 5. Phân Công Nhiệm Vụ Cho 4 Thành Viên

Nhóm gồm **2 thành viên thực hiện code** (chia theo **2 Module chức năng độc lập từ thuật toán/hợp đồng lên thẳng giao diện**, không chia cắt rời rạc Frontend — Backend) và **2 thành viên phụ trách nghiên cứu học liệu, báo cáo & thuyết trình bảo vệ đồ án**.

### A. Nhóm Phát Triển Phần Mềm Theo Chức Năng (2 Thành Viên Code)

#### Thành viên 1 — Module 1: Xử Lý Cây Merkle, Kiểm Tra Toàn Vẹn Tệp & Trực Quan Hóa Sơ Đồ Cây (Nhánh `feat/merkle-file-integrity`)
Phụ trách trọn vẹn luồng chức năng **từ xử lý tệp nhị phân dưới lõi đến màn hình kiểm tra & vẽ cây trên Web**:
- **Lõi thuật toán & Công cụ CLI (`/core`, `/cli`):**
  - Cài đặt thuật toán cây Merkle chuẩn `SHA-256` (`0x00`/`0x01`, Promote Odd Node), vượt qua **Golden Test Vector** (Mục 3.3).
  - Xây dựng bộ chia chunk tệp nhị phân theo luồng (`chunker.py`), quét đa tệp, sinh/xác thực `Merkle Proof`, thuật toán `differ.py` chỉ rõ `chunk_index` và `byte_range` bị can thiệp, cùng các lệnh CLI (`build`, `prove`, `verify`, `diff`).
- **API nghiệp vụ kiểm tra tệp (`/backend`):**
  - Xây dựng các API upload tệp đơn/đa tệp, trả về JSON phân tầng cây Merkle, xuất tệp `merkle_proof.json` và đối chiếu tệp nghi ngờ để khoanh vùng vị trí chunk hỏng.
- **Giao diện chức năng Kiểm tra tệp & Sơ đồ cây (`/frontend`):**
  - Xây dựng màn hình kéo-thả tệp kiểm tra toàn vẹn, component vẽ sơ đồ cây Merkle tương tác (`Tree Visualizer` tô sáng đường đi `Sibling Path`), và bảng kết quả giám định trực quan (tô xanh các chunk an toàn, tô đỏ chính xác các chunk bị chỉnh sửa).

#### Thành viên 2 — Module 2: Bảo Chứng Blockchain (Smart Contract) & Phòng Thí Nghiệm Mô Phỏng Tấn Công (Nhánh `feat/blockchain-tamper-lab`)
Phụ trách trọn vẹn luồng chức năng **từ hợp đồng thông minh trên chuỗi khối đến màn hình kết nối ví Web3 & mô phỏng tấn công trên Web**:
- **Smart Contract & Hạ tầng chuỗi khối (`/contracts`):**
  - Thiết kế hợp đồng `DataIntegrityRegistry.sol` (Solidity `^0.8.24`): đăng ký bất biến `Merkle Root` gắn với chủ sở hữu, lưu vết lịch sử cập nhật phiên bản (Audit Trail), và hàm `verifyInclusionProof` xác thực trực tiếp On-chain với chi phí 0 Gas; viết Hardhat tests và script xuất tự động `ABI`.
- **Chức năng Ví Web3, Bảo chứng & Xác thực On-chain (`/frontend`, `/backend`):**
  - Tích hợp `ethers.js` kết nối ví MetaMask, xây dựng chức năng ký giao dịch neo `Merkle Root` lên Smart Contract, hiển thị biên lai giao dịch (`TxHash`, `Block`, lịch sử phiên bản) và chức năng gửi `merkle_proof.json` lên xác thực trực tiếp với Smart Contract.
- **Giao diện chức năng Mô phỏng Tấn công (`/frontend`, `/tests`):**
  - Xây dựng màn hình **Tamper Simulator** cho phép sửa thử nội dung bất kỳ khối dữ liệu nào ngay trên giao diện để quan sát tức thì hiệu ứng tuyết lở dây chuyền làm đổi màu các nhánh băm từ lá lên gốc đối chiếu với `On-chain Root`; phối hợp viết kiểm thử tích hợp đầu-cuối.

### B. Nhóm Báo Cáo, Thực Nghiệm & Thuyết Trình (2 Thành Viên Thuyết Trình)

#### Thành viên 3 — Nghiên Cứu Lý Thuyết, Biên Soạn Báo Cáo & Thuyết Trình Phần 1 (`/docs`, `/samples`)
- **Trách nhiệm chính:**
  - Nghiên cứu sâu và biên soạn nội dung quyển Báo cáo tổng kết đồ án: Đặt vấn đề, Cơ sở lý thuyết mật mã học (`SHA-256`, cấu trúc Merkle Tree, kỹ thuật *Domain Separation*, chứng minh độ phức tạp $O(\log_2 N)$ của *Merkle Proof*), và Phân tích thiết kế hệ thống.
  - Xây dựng bộ dữ liệu kiểm thử đa dạng trong `/samples` (văn bản, bảng điểm CSV, tài liệu PDF, tệp bị can thiệp 1 byte) để kiểm tra sản phẩm của Module 1 & Module 2 và lập bảng thống kê số liệu thực nghiệm.
  - **Đảm nhận thuyết trình Phần 1** khi bảo vệ đồ án (Giới thiệu bài toán toàn vẹn dữ liệu, Nguyên lý hoạt động của Merkle Tree, Kiến trúc tổng thể giải pháp) và phụ trách trả lời các câu hỏi vấn đáp về mặt lý thuyết/thuật toán.

#### Thành viên 4 — Thiết Kế Slide, Kịch Bản Live Demo & Thuyết Trình Phần 2 (`/docs`, `/samples`)
- **Trách nhiệm chính:**
  - Thiết kế bộ Slide trình chiếu trực quan (sơ đồ hóa luồng băm cây Merkle, luồng tương tác Off-chain / On-chain, tối ưu trình bày hình ảnh thay cho văn bản dài) và hoàn thiện chương Kết quả thực nghiệm & Kết luận trong Báo cáo.
  - Xây dựng kịch bản trình diễn thực tế (Live Demo Script) và chuẩn bị sẵn video demo dự phòng cho đầy đủ các tình huống: tạo cây & neo `Merkle Root` qua MetaMask, phát hiện vị trí chunk bị sửa đổi, xác thực bằng chứng đơn lẻ và mô phỏng tấn công *Tamper Simulator*.
  - **Đảm nhận thuyết trình Phần 2 & Trình diễn trực tiếp sản phẩm (Live Demo)** khi bảo vệ đồ án (Cơ chế bảo chứng bất biến trên Smart Contract, Demo hệ thống thực tế, Đánh giá hiệu quả) và phối hợp trả lời câu hỏi vấn đáp ứng dụng.

### Thứ tự phối hợp giữa các thành viên (Integration Flow)
1. **Đồng bộ chuẩn đầu ra:** Thành viên 1 và Thành viên 2 kiểm chứng thuật toán băm khớp 100% với **Golden Test Vector (Mục 3.3)** và thống nhất cấu trúc JSON cây Merkle / Merkle Proof.
2. **Ghép nối 2 Module chức năng:** Module 1 (tạo cây, sinh `Merkle Root` & `Merkle Proof` từ tệp) truyền thẳng kết quả sang Module 2 để ký giao dịch bảo chứng lên Smart Contract và xác thực On-chain trên cùng giao diện ứng dụng.
3. **Bàn giao thực nghiệm & bảo vệ:** Sau khi gộp 2 nhánh chức năng về `main`, Thành viên 3 & 4 chạy thực nghiệm với bộ dữ liệu `/samples`, hoàn tất Báo cáo/Slide và tổ chức chạy thử kịch bản thuyết trình cùng cả nhóm.

---

## 6. Hướng Dẫn Cài Đặt, Chạy Dự Án & Quy Trình Git

### 6.1. Yêu cầu môi trường
- **Python:** `>= 3.10`
- **Node.js:** `>= 18.x` (đi kèm `npm`)
- **Trình duyệt Web:** Cài sẵn tiện ích ví **MetaMask** (cấu hình mạng Localhost RPC `http://127.0.0.1:8545`, Chain ID `31337`).

### 6.2. Khởi chạy 4 thành phần của hệ thống

**1. Chạy mạng Blockchain cục bộ & Triển khai Smart Contract (`/contracts`):**
```powershell
cd contracts
npm install
npx hardhat node
# Mở một cửa sổ terminal mới để triển khai Smart Contract lên mạng cục bộ:
cd contracts
npx hardhat run scripts/deploy.js --network localhost
```

**2. Chạy máy chủ Backend FastAPI (`/backend`):**
```powershell
python -m venv .venv
.\.venv\Scripts\Activate.ps1
pip install -r backend/requirements.txt
uvicorn backend.main:app --reload --port 8000
```
*(Tài liệu Swagger UI tự động có tại: `http://localhost:8000/docs`)*

**3. Chạy giao diện Web Frontend (`/frontend`):**
```powershell
cd frontend
npm install
npm run dev
```
*(Truy cập ứng dụng Web tại: `http://localhost:5173`)*

**4. Sử dụng nhanh qua công cụ dòng lệnh CLI (`/cli`):**
```powershell
# Dựng cây Merkle cho một tệp và in ra Merkle Root
python -m cli.main build samples/bang_diem_goc.csv --chunk-size 4096

# Xuất bằng chứng Merkle cho một khối/tệp cụ thể
python -m cli.main prove samples/bang_diem_goc.csv --index 2 --out proof_2.json

# Đối chiếu tệp nghi ngờ với tệp gốc để tìm chính xác vị trí chunk bị thay đổi
python -m cli.main diff samples/bang_diem_goc.csv samples/bang_diem_bi_sua.csv --chunk-size 4096
```

### 6.3. Quy tắc làm việc nhóm trên Git (Tránh xung đột mã nguồn)
1. **Chỉ sử dụng đúng 2 nhánh phát triển cho 2 thành viên code (không đẩy thẳng lên `main`):**
   - Thành viên 1 (Module Xử lý Cây Merkle, Kiểm tra toàn vẹn tệp & Sơ đồ cây): `feat/merkle-file-integrity`
   - Thành viên 2 (Module Bảo chứng Smart Contract, Web3 & Tamper Simulator): `feat/blockchain-tamper-lab`
2. **Tách tệp theo trang/component chức năng để không xung đột Git:** Trong `/frontend/src` và `/backend/routers`, mỗi thành viên tạo tệp component, trang và router riêng theo đúng module chức năng của mình; nếu cần sửa cấu trúc JSON chung ở Mục 3 thì thống nhất trước khi tạo Pull Request về `main`.
3. **Quy ước đặt tên Commit rõ ràng:**
   - `feat(core): cai dat ham bam merkle tree va xuat merkle proof`
   - `feat(contracts): them smart contract luu merkle root va verify on-chain`
   - `feat(backend): tao api upload file va khoanh vung chunk bi sua`
   - `feat(frontend): xay dung man hinh truc quan hoa cay va tamper simulator`
   - `docs: cap nhat tai lieu bao cao va bo du lieu mau`
