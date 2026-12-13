# Kiểm tra quyền trên giao diện · 13/12/2026

OpenELIS 3.3.0 local, Playwright. Chỉ chạy 3 ca đã chỉnh. Xem cases.json để đối
chiếu mã nguồn đã chạy theo SHA-256 chuẩn hóa LF và kết quả từng ca.

`npm --prefix team/system run pw:test -- --project=team-system --grep "TC_S09_03|TC_S10_03|TC_S11_03"`

Đăng nhập riêng từng vai trò và dùng menu. Dữ liệu giả được giữ để đối chiếu.
Các lần kiểm tra trực tiếp URL hoặc API trước đây được giữ riêng, không cộng vào
lượt này. Kết quả chỉ xác nhận hành vi của giao diện trong phạm vi đã thử.
