# US07 – Tra cứu lịch sử thay đổi

Ngày 13/12/2026, US07 có 1 Pass và 2 Fail. Không bỏ qua ca nào. Cả hai thất bại
xảy ra trước khi tra cứu.

| Ca        | Mong đợi                                                                                 | Thực tế                                            |
| --------- | ---------------------------------------------------------------------------------------- | -------------------------------------------------- |
| TC_S07_01 | Audit Trail đọc đúng mẫu 47, đúng người tạo, đúng thứ tự, không lẫn mẫu 48               | Fail. Màn hình Access Denied, API trả 403.         |
| TC_S07_02 | Tra cứu mẫu 49 rồi mã chưa lưu 50 phải cho kết quả rỗng hoặc thông báo và xóa dữ liệu cũ | Fail. Không mở được màn hình để tìm lần đầu.       |
| TC_S07_03 | Results bị chặn khi xem và xuất lịch sử                                                  | Pass. UI bị chặn, xem trả 401, CSV và PDF trả 403. |

Mã mẫu được viết tắt bằng hai số cuối. Xem mã đầy đủ trong cases.json. Reception
tạo đơn qua UI. Trước khi kiểm tra quyền, script đã xác nhận sự kiện tạo SAMPLE,
người tạo và thời gian trong PostgreSQL. Truy vấn đối chứng bằng st_admin trả
401, không dùng kết quả này để thay cho Audit Trail.

Nhóm kỳ vọng Role Audit Trail được xem lịch sử đơn. Trên bản đã chạy, cần đối
chiếu yêu cầu phân quyền với cấu hình trước khi quy lỗi cho sản phẩm. Kiểm tra
nội dung, thứ tự và trạng thái rỗng đã có trong mã test nhưng chưa chạy tới. Giữ
nguyên quyền và kết quả. Sau khi xác nhận quyền hợp lệ, chạy lại US07 để đánh
giá các bước còn lại.

## Chạy lại và đọc minh chứng

Sau khi setup theo team/system/README.md, chạy
`python team/system/run.py --member tung`. Dùng Docker cục bộ của nhóm và image
3.3.0. Script ở commit `bc66578a2`, mã nguồn sạch, một worker, không retry. Dữ
liệu giả được giữ theo ID để truy vết. Mỗi lần chạy tạo dữ liệu riêng. Không xóa
volume hay đổi quyền tài khoản.

Hai thư mục US07 và US08 cùng lưu summary.json của **một lượt chạy 6 ca**. Xem
cases.json và ảnh theo mã ca cho từng US. Kết quả chung là 3 Pass, 3 Fail, 0
Skipped. Hai lần chạy khi phát triển và lượt US07 trước đó được tách khỏi số
liệu này.
