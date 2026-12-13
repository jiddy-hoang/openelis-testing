# US08 – Tra cứu kết quả nhập từ máy

Ngày 13/12/2026, US08 có 2 Pass và 1 Fail. Không bỏ qua ca nào.

| Ca        | Mong đợi                                                                | Thực tế                                                                        |
| --------- | ----------------------------------------------------------------------- | ------------------------------------------------------------------------------ |
| TC_S08_01 | Analyser Import tìm đúng mẫu, mã HGB, giá trị và trạng thái ghép        | Pass. Mẫu 52 có Hemoglobin 14.20, Matched, liên kết analysis 8.                |
| TC_S08_02 | Nhập mã chưa lưu sau khi tìm đúng mẫu, không hiển thị lại kết quả trước | Fail. Tìm mẫu 54, đổi sang 55 rồi bấm Search. Bảng vẫn còn mẫu 54 sau 20 giây. |
| TC_S08_03 | Reports không được đọc bản ghi, trạng thái không đổi                    | Pass. UI bị chặn, API trả 401. Đọc lại DB xác nhận bản ghi vẫn chưa duyệt.     |

Mã mẫu được viết tắt bằng hai số cuối. Reception tạo mẫu mới qua UI. Mỗi ca tạo
dữ liệu riêng cho một máy, mẫu, xét nghiệm và kết quả bằng giao dịch PostgreSQL
trong container của nhóm. Chỉ mô phỏng dữ liệu sau nhập, không dùng máy thật.

Ở TC_S08_02, nút Search trong frontend/src/components/analyserResults/Index.jsx
dùng mã để chuyển trang. Khi mã không nằm trong danh sách, hàm thoát mà không
xóa bảng. Kết quả Fail được tính theo tiêu chí nhóm đã chốt. Cần xác nhận chức
năng mong muốn là lọc hay chuyển trang trước khi kết luận lỗi sản phẩm.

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
