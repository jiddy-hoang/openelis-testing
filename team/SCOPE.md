# Phạm vi dự kiến — Quản lý mẫu và nhập–duyệt kết quả

## Mục tiêu

Kiểm thử một luồng nghiệp vụ thống nhất trên OpenELIS 3.3.0 xuyên suốt ba cấp
độ. Nhóm không xây ứng dụng mới và chưa thay đổi quy tắc nghiệp vụ của baseline.

## Trong phạm vi

1. Tra cứu/tạo dữ liệu bệnh nhân giả lập phục vụ luồng.
2. Tạo chỉ định, mẫu và liên kết xét nghiệm phù hợp.
3. Nhập, lưu và kiểm tra kết quả.
4. Xem danh sách cần duyệt, chấp nhận/từ chối theo quy tắc đã khảo sát.
5. Đối chiếu trạng thái xét nghiệm và mẫu sau thao tác.
6. Kiểm tra quyền bằng tài khoản khác nhau.

## Vai trò dự kiến

| Vai trò nghiệp vụ | Quyền/Role có trong mã nguồn để đối chiếu             |
| ----------------- | ----------------------------------------------------- |
| Quản trị          | `Global Administrator`, quản lý tài khoản và cấu hình |
| Tiếp nhận mẫu     | `Reception`                                           |
| Nhập kết quả      | `Results`                                             |
| Duyệt kết quả     | `Validation`                                          |
| Xem báo cáo       | `Reports`                                             |

Tên trên đối chiếu từ
`src/main/java/org/openelisglobal/common/constants/Constants.java`. Cần xác nhận
cách gán Role theo lab unit và hành vi thực tế trên bản chạy trước khi viết
expected result. Hiện mới xác minh khả năng chạy/đăng nhập admin, chưa coi các
tài khoản vai trò chuyên biệt hoặc dữ liệu nghiệp vụ đã được tạo sẵn.

## Kế hoạch ba giai đoạn

| Giai đoạn   | Đối tượng                                                        | Cách thực hiện                                                                               | Minh chứng                                                    |
| ----------- | ---------------------------------------------------------------- | -------------------------------------------------------------------------------------------- | ------------------------------------------------------------- |
| Unit        | Khoảng 10 hàm có logic trong mẫu, validation, kết quả/trạng thái | EC/BVA/DT khi phù hợp; phân tích nhánh và đo branch coverage. Mock phụ thuộc bên ngoài unit. | Bảng test, source test, log, JaCoCo HTML/XML                  |
| Integration | Các chuỗi Controller–Service–DAO–DB và service gọi service       | Thành phần trong chuỗi phải chạy thật; DB test độc lập, mỗi test sở hữu dữ liệu của nó.      | Sơ đồ dependency, ma trận phụ thuộc, log và assertion dữ liệu |
| System      | User Story tiếp nhận–nhập–duyệt, quyền được phép/bị từ chối      | Chỉ Playwright cho test mới; thao tác trên Web UI và assertion kết quả nhìn thấy được.       | Report, screenshot, video/trace, commit và cấu hình chạy      |

Các điểm bắt đầu khảo sát: `SampleServiceImpl`, `ResultValidationController`,
`ResultValidationServiceImpl`, các validator và dịch vụ trạng thái liên quan.
Danh sách khoảng 10 hàm cụ thể và User Story chưa chốt; không chọn getter/setter
chỉ để đủ số lượng. Coverage mục tiêu được quyết định sau khi lập danh sách
nhánh và kiểm tra tính khả thi, không tự coi phải đạt 100% mọi hàm.

## Ngoài phạm vi ban đầu

- Máy xét nghiệm thật, Analyzer Bridge và giao thức kết nối thiết bị.
- FHIR, EMR và các hệ thống bên ngoài.
- Thanh toán, SMS/email thật, đánh giá tính đúng đắn y khoa.
- Chứng nhận toàn bộ hệ thống hoặc tất cả module của OpenELIS.

## Việc nhóm cần chốt tiếp

- Tạo bộ dữ liệu giả lập và tài khoản Role riêng, có quy trình reset.
- Chọn khoảng 10 unit, chuỗi tích hợp và User Story tương ứng.
- Chốt expected result theo hành vi/quy tắc của bản cố định.
- Chốt tiêu chí coverage và cách phân biệt test gốc/test nhóm.
- Chia việc theo nhánh; chạy lại smoke khi nhận thay đổi cấu hình.
