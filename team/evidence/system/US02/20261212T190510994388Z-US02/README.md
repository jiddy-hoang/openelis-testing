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
không thay thao tác bị chặn. Cần xác nhận chính sách bản 3.3.0 và thông báo dành
cho trường hợp trùng tên.

Chỉ lưu ảnh chọn lọc, cases.json và summary.json. Không đưa báo cáo thô, phiên
đăng nhập hay mật khẩu vào Git.
