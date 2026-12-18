# Kịch Bản Kiểm Thử Người Dùng (UAT) — Module 4: TamperSimulatorLab

- **Dự án:** MerkleGuard — Công cụ kiểm tra tính toàn vẹn dữ liệu bằng Merkle Tree & Blockchain
- **Phạm vi kiểm thử:** Module 4 (`frontend/src/pages/TamperSimulatorLab.jsx`, `frontend/src/components/TamperSimulator.jsx`, `frontend/src/components/ComplexityBenchmark.jsx`, `frontend/src/utils/merkleLab.js`)
- **Nhánh phát triển:** `feat/tamper-simulator-lab`
- **Môi trường chạy:** Trình duyệt web hiện đại (Chrome / Edge), khởi chạy bằng `cd frontend && npm run dev` tại `http://localhost:5173/`

---

## Bảng Kịch Bản Kiểm Thử UAT

| Mã ca | Kịch bản kiểm thử | Các bước thao tác | Kết quả kỳ vọng | Trạng thái |
| :--- | :--- | :--- | :--- | :--- |
| **UAT-M4-01** | Kiểm tra Golden Test Vector 3 khối `["Block_A", "Block_B", "Block_C"]` | 1. Mở `http://localhost:5173/`, chọn tab **Mô phỏng tấn công (Tamper Simulator)**.<br>2. Đảm bảo đang chọn preset **3 khối chuẩn (Golden Vector)**.<br>3. Nhấp/di chuột lần lượt vào các node `L0-0`, `L0-1`, `L0-2`, `L1-0`, `L1-1`, `L2-0` trên sơ đồ cây. | - Trạng thái hiển thị xanh lá: **TOÀN VẸN — Dữ liệu nguyên bản**.<br>- Khớp chính xác mã băm 66 ký tự:<br>  + `L0` (`L0-0`): `0xb26b2a33353dfd5235b428a6fce921ed78122d9795c2b3302e370594d7cd5857`<br>  + `L1` (`L0-1`): `0xa76ce2c4ff3595d95af3d78fa8a73afbd00df1d140791c41d2f16e58f028c59e`<br>  + `L2` (`L0-2` & `L1-1` có nhãn **Promoted**): `0xf12c8529949bfff3c06895e7de7823b6cdf19250891aaea9969593461654733f`<br>  + `P01` (`L1-0`): `0x102cd5517443ea2f50a0cc5b9145301523ffa0e0af6cb4035fe83be77d0e1d58`<br>  + `Merkle Root` (`L2-0`): `0x7435da1b4e57d0e38073aeceea78e3e0cf19212ccb2a6c60a74ef81d66973456` | Chờ thực thi |
| **UAT-M4-02** | Hiệu ứng tuyết lở khi sửa 1 ký tự trong `Block_A` | 1. Từ trạng thái chuẩn của Golden Vector, gõ thêm 1 ký tự vào ô nhập của **Khối #0** (ví dụ `Block_A` → `Block_A!`).<br>2. Quan sát thẻ Khối #0, thanh đối chiếu Root và sơ đồ cây. | - Thẻ **Khối #0** hiện badge **Đã sửa**, đổi mã băm lá `L0` và hiển thị thêm `Mã gốc`.<br>- Thanh trạng thái chuyển đỏ: **PHÁT HIỆN CAN THIỆP — Lệch Merkle Root (3 node bị ảnh hưởng)**.<br>- Trên cây, đúng chuỗi `L0-0 -> L1-0 (P01) -> L2-0 (Root)` và đường nối SVG giữa chúng chuyển màu đỏ/cam.<br>- Các node `L1` (`L0-1`), `L2` (`L0-2`, `L1-1`) vẫn giữ màu xanh nguyên vẹn. | Chờ thực thi |
| **UAT-M4-03** | Hiệu ứng tuyết lở nhánh nút lẻ khi sửa `Block_C` | 1. Bấm **Khôi phục dữ liệu gốc (Reset)** để đưa cây về nguyên bản.<br>2. Sửa nội dung **Khối #2** (`Block_C` → `Block_C_edited`).<br>3. Quan sát sơ đồ cây và các đường nối. | - Chuỗi `L0-2 (L2) -> L1-1 (Promoted) -> L2-0 (Root)` đổi màu đỏ/cam (3 node bị ảnh hưởng), đường nối nét đứt `L2-0 -> L1-1` và `L1-1 -> L0-2` chuyển màu đỏ.<br>- Toàn bộ nhánh `P01` (`L1-0`, `L0-0`, `L0-1`) giữ nguyên màu xanh không đổi hash. | Chờ thực thi |
| **UAT-M4-04** | Khôi phục dữ liệu gốc (Reset) | 1. Sau khi sửa 1 hoặc nhiều khối (nút **Khôi phục dữ liệu gốc (Reset)** đang khả dụng).<br>2. Nhấp nút **Khôi phục dữ liệu gốc (Reset)**. | - Toàn bộ nội dung `<textarea>` trở về bản gốc.<br>- Mọi mã băm lá và `Merkle Root Hiện Tại` khớp lại `Merkle Root Gốc (On-chain Reference)`.<br>- Badge chuyển về xanh lá **TOÀN VẸN — Dữ liệu nguyên bản**, không còn node nào tô đỏ.<br>- Nút **Khôi phục dữ liệu gốc (Reset)** chuyển về trạng thái vô hiệu hóa (`disabled`). | Chờ thực thi |
| **UAT-M4-05** | Chuyển đổi qua lại giữa 2 bộ dữ liệu mẫu | 1. Nhấp nút **4 khối dữ liệu mẫu**.<br>2. Quan sát số lượng thẻ khối, sơ đồ cây và nhãn `Promoted`.<br>3. Sửa thử 1 khối, sau đó bấm chuyển lại **3 khối chuẩn (Golden Vector)**. | - Khi chọn **4 khối dữ liệu mẫu**: hiển thị 4 thẻ (`Khối #0`..`Khối #3`) với dữ liệu giao dịch tiếng Việt; sơ đồ cây có 4 lá (`L0-0`..`L0-3`), 2 nút nhánh (`L1-0`, `L1-1`), 1 Root (`L2-0`), không có nhãn **Promoted**; trạng thái là **TOÀN VẸN**.<br>- Khi chuyển lại **3 khối chuẩn (Golden Vector)**: dữ liệu chỉnh sửa trước đó được reset sạch, cây quay về 3 lá kèm `L1-1` có nhãn **Promoted**. | Chờ thực thi |
| **UAT-M4-06** | Chức năng nút Copy sao chép đủ 66 ký tự hex | 1. Nhấp nút **Copy** tại thẻ `Merkle Root Gốc (On-chain Reference)` hoặc `Merkle Root Hiện Tại`.<br>2. Dán nội dung clipboard ra trình soạn thảo văn bản để kiểm tra.<br>3. Thử tương tự với nút **Copy** trên thẻ `Khối #i` và trong bảng chi tiết node. | - Nút đổi sang trạng thái **Đã chép** trong khoảng ~1,6 giây.<br>- Chuỗi dán được là mã hex chữ thường đầy đủ **66 ký tự** bắt đầu bằng `0x` (gồm `0x` + 64 ký tự hex), khớp chính xác hash của Root/node tương ứng. | Chờ thực thi |
| **UAT-M4-07** | Bảng & biểu đồ $O(\log_2 N)$ tại mốc `N = 1.048.576` | 1. Chuyển sang tab **Đánh giá hiệu năng O(log2 N)**.<br>2. Kiểm tra 4 thẻ KPI trên cùng, biểu đồ SVG (cả chế độ trục tung `Logarit (log₂)` và `Tuyến tính`), hover vào điểm mốc `1,0M` (`2^20`), và kiểm tra bảng số liệu bên dưới. | - Thẻ KPI hiển thị: `1.048.576 khối`, `20 phép băm`, `640 bytes` Proof (tiết kiệm `99.9981%`), và `32 bytes (cố định)` On-chain.<br>- Hover điểm `N = 1.048.576` trên biểu đồ hiển thị tooltip đúng: Tuyến tính `1.048.576 khối`, Proof `20 phép băm`, Kích thước Proof `640 bytes`, Lưu On-chain `32 bytes`, Tiết kiệm `99.9981%`.<br>- Bảng số liệu tô nổi bật hàng **1.048.576** kèm badge **Mốc nổi bật** với giá trị khớp tuyệt đối. | Chờ thực thi |
| **UAT-M4-08** | Nhập số khối `N` tùy chỉnh & xử lý biên an toàn | 1. Tại mục **Máy tính giả lập theo quy mô dữ liệu N bất kỳ**, nhập `1` vào ô số khối.<br>2. Nhập `100000000` (hoặc bấm nút nhanh `100.000.000`).<br>3. Thử nhập `0`, xóa rỗng ô input, hoặc nhập số âm như `-50`. | - Khi `N = 1`: hiển thị `1` khối phải đọc, `0` phép băm, `0 B` (`0 KB`) Proof, On-chain `32 B`, Tiết kiệm `100.0000%`.<br>- Khi `N = 100.000.000`: hiển thị `100.000.000` khối phải đọc, `27` phép băm, `864 B` (`0,84 KB`) Proof, On-chain `32 B`, Tiết kiệm `100.0000%`.<br>- Khi nhập `0`, xóa rỗng hoặc nhập `-50`: ứng dụng không lỗi/không hiện `NaN` hay `Infinity`; ô nhập tự kẹp an toàn về giá trị tối thiểu `1` (`N = 1`). | Chờ thực thi |

---

## Hướng Dẫn Thực Thi Nhanh Trước Khi Merge
1. Khởi chạy giao diện:
   ```powershell
   cd frontend
   npm run dev
   ```
2. Lần lượt thực hiện từ `UAT-M4-01` đến `UAT-M4-08` trên trình duyệt và cập nhật cột **Trạng thái** thành `ĐẠT` / `CHƯA ĐẠT`.
3. Chạy kiểm tra build sản phẩm cuối cùng:
   ```powershell
   cd frontend
   npm run build
   ```
