# US12 – Đối chiếu phân quyền qua giao diện

OpenELIS 3.3.0, commit ddd355d50f. Chạy
`python team/system/run.py --story US05 US12`. Lượt chung đạt 7/7 trong 160
giây, US05 đạt 5/5 và US12 đạt 2/2. Hai thư mục chứa cùng summary.json, không
cộng hai lần. cases.json tách theo User Story.

Dùng mẫu thử riêng và các phiên tách biệt. Người dùng thao tác qua menu
Validation. Tài khoản đúng khoa đối chiếu trạng thái trước và sau. Giữ dữ liệu
giả trên máy thử để rà soát. Lượt cũ có ba ca duyệt trực tiếp qua API ngoài
quyền dự kiến. Kết quả giao diện không xác nhận vấn đề phía máy chủ đã được xử
lý.

Sau khi Results bị chặn, báo cáo chỉ hiện trạng thái chờ duyệt. Validation đúng
khoa duyệt thì báo cáo mới hiển thị 14.8. Hai PDF trong ca 02 lấy từ cùng một
mẫu thử.
