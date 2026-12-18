# Bộ Dữ Liệu Mẫu Thử Nghiệm (`/samples`)

1. **Kiểm tra tệp đơn lẻ theo từng khối (Chunk-based File Audit):**
   - `bang_diem_goc.csv`: Bảng điểm gốc dùng để tạo Merkle Tree và neo `Merkle Root` lên Blockchain.
   - `bang_diem_bi_sua.csv`: Bản sao đã bị sửa điểm của sinh viên `2251172003` — dùng để kiểm thử khả năng phát hiện và khoanh vùng chính xác chỉ số `Chunk #i` và phạm vi byte bị thay đổi.

2. **Kiểm tra đa tệp & Bằng chứng độc lập (`ho_so_da_tep/`):**
   - `ho_so_01_van_bang.txt`, `ho_so_02_bang_diem.txt`, `ho_so_03_chung_chi.txt`: Bộ 3 văn bản hồ sơ sinh viên dùng để dựng cây Merkle đa tệp, xuất tệp `merkle_proof.json` cho riêng 1 hồ sơ và xác minh độc lập mà không cần tiết lộ 2 hồ sơ còn lại.
