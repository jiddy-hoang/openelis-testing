# US02 – 13/12/2026

OpenELIS 3.3.0, commit eeec65ee2a. Chạy `python team/system/run.py --story US02`
theo team/system/README.md. Một lượt chính thức, 38,5 giây, 3 Pass, 2 Fail,
không bỏ qua.

| Ca  | Kết quả | Quan sát                                                                                                                                                                          |
| --- | ------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 01  | Pass    | Tạo, tìm lại và đăng nhập với đúng Results tại Hematology.                                                                                                                        |
| 02  | Pass    | Đăng nhập được trước khi khóa, phiên mới bị từ chối sau khi khóa.                                                                                                                 |
| 03  | Fail    | Không tạo bản ghi trùng, quyền và thông tin đăng nhập cũ còn nguyên. Thông báo lỗi máy chủ chung không nêu tên đăng nhập trùng như thiết kế yêu cầu.                              |
| 04  | Pass    | Results không thấy Admin hoặc User Management trên thanh điều hướng.                                                                                                              |
| 05  | Fail    | User Account Administrator thấy liên kết nhưng nhận Access Denied khi vào User Management, chưa mở được Add. Xem systemuserrole.instruction.2 tại frontend/src/languages/en.json. |

Lượt cũ 19e4fda1c có ba ca bị chặn tại giao diện. Bản mới tách quyền khỏi thao
tác nghiệp vụ, dùng quản trị viên mặc định cho 01–03, không cấp thêm quyền cho
người dùng hạn chế. Ca 04 chỉ kiểm tra menu. API phục vụ chuẩn bị và đối chiếu,
không thay thao tác bị chặn. Riêng ca 03, nhóm chưa xác nhận được yêu cầu về
thông báo khi trùng tên.

Chỉ lưu ảnh chọn lọc, cases.json và summary.json. Không đưa báo cáo thô, phiên
đăng nhập hay mật khẩu vào Git.

## TC_S02_05 — Fail do lỗi phân quyền giao diện

Đối chiếu ngày 13/12/2026 trên OpenELIS 3.3.0. Giữ nguyên EO và kết quả
[lượt chạy gốc](cases.json).

Theo [mô tả vai trò](../../../../../frontend/src/languages/en.json#L8287), User
Account Administrator được quản lý tài khoản. Tài khoản `st_users` thấy User
Management nhưng [bị từ chối](TC_S02_05-users-menu.png) trước khi mở danh sách
và biểu mẫu thêm người dùng.

| Đối chiếu                             | Kết quả                                                                                                                 |
| ------------------------------------- | ----------------------------------------------------------------------------------------------------------------------- |
| Tài khoản và vai trò trong CSDL       | st_users, User Account Administrator (ID 2), cả hai đang hoạt động                                                      |
| Quyền module trong system_role_module | MasterList và UnifiedSystemUser có quyền xem, thêm và cập nhật (Y)                                                      |
| Giao diện đang chạy                   | [Trang quản trị chứa User Management](../../../../../frontend/src/App.jsx#L495-L504) chỉ chấp nhận Global Administrator |

Đã đối chiếu mã giao diện trong Docker (`index-BGHBYuWc.js`) với mã nguồn.
[SecureRoute](../../../../../frontend/src/components/security/SecureRoute.jsx#L80-L107)
chặn ngay khi mở trang. Đây là điểm không nhất quán giữa quyền đã cấp và điều
kiện mở trang. Chưa kiểm tra được các bước tiếp theo bằng vai trò này.

Đề xuất cho phép đúng vai trò mở riêng chức năng được cấp, giữ giới hạn đối với
các chức năng khác. Sau khi sửa, chạy lại cả TC_S02_05 và TC_S02_04 để kiểm tra
cả người có quyền và người không có quyền. Không cấp thêm quyền quản trị để làm
ca kiểm thử Pass.
