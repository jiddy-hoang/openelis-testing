# Xác minh môi trường Integration

Ngày 09/12/2026 (UTC+7), G03 chạy trên commit `f76b1969f` của nhánh
integration/setup, baseline nghiệp vụ
`ab77c88bb4dc8d7004a9eaf14847dda3e0ad3bdb`. Hai lượt dưới đây bắt đầu trên
source sạch, dùng cùng code và DB container mới cho mỗi lệnh Maven. Kết quả từ
log và Surefire XML, không suy ra từ Unit Test.

| Nội dung       | Kết quả                                                                                                        |
| -------------- | -------------------------------------------------------------------------------------------------------------- |
| Java / Maven   | Oracle JDK 21.0.8 / Maven 3.9.11                                                                               |
| Docker         | Docker Desktop Linux containers, context desktop-linux, Engine 29.9.2                                          |
| PostgreSQL     | 14.4, khóa digest trong environment.json                                                                       |
| Spring context | TeamIntegrationDatabaseConfig + AppTestConfig, profile test                                                    |
| Schema/seed    | postgre-db-init + Liquibase base-changelog, context test                                                       |
| Smoke lượt 1   | 1 test, 0 failure, 0 error, 0 skipped                                                                          |
| Smoke lượt 2   | 1 test, 0 failure, 0 error, 0 skipped                                                                          |
| Bean           | Guard xác nhận 24 loại bean chính không phải Mockito mock/spy                                                  |
| Ghi và đọc     | Category + Dictionary + Localization qua service thật, flush/clear, đọc lại DAO; ResultService trả entry từ DB |
| Cleanup        | Sau transaction rollback, query mới xác nhận cả ba ID không còn                                                |
| Runner         | Thu XML mới đúng suite; All từ chối khi suite nghiệp vụ chưa được viết                                         |
| Định dạng      | Spotless apply trước commit source; kiểm tra lại trước commit minh chứng                                       |

[Minh chứng chung](../evidence/integration/common/summary.json) ghi commit đầy
đủ, công cụ, lần chạy và checksum. Các thư mục
[run-1](../evidence/integration/common/run-1) và
[run-2](../evidence/integration/common/run-2) có Maven log, Surefire XML,
PostgreSQL log và summary của runner. Hai session PostgreSQL trong log khác
nhau.

## Điều kiện bàn giao

G03 đã được xác minh thực chạy trên máy này. G04 có
[flow matrix](flow-matrix.csv), [thật/mock](real-mock.md),
[fixture/cleanup](fixtures.md) và [24 kịch bản](scenarios.md) để thành viên
triển khai test mới. I01–I05 vẫn ở trạng thái thiết kế: các suite nghiệp vụ,
fixture cụ thể của từng ca và kết quả nghiệp vụ do thành viên phụ trách thực
hiện.

Cấu hình dùng chung cần nhóm review và merge vào team-main trước khi tạo các
nhánh integration/ten-ban. Sau merge, chạy lại smoke trên commit chung; mỗi máy
thành viên chạy smoke để kiểm tra Docker, quyền và dependency riêng. Không suy
ra toàn bộ nghiệp vụ hoặc cả năm máy đã pass từ hai lượt smoke này.

## Chẩn đoán lỗi thường gặp

- Docker chưa chạy: mở Docker Desktop Linux containers; kiểm tra đúng context.
  Không chuyển sang mock DAO để vượt lỗi.
- Dependency dataexport thiếu: init đúng pin submodule rồi dựng module theo
  README. Chạy Maven online ở lượt đầu; offline chỉ khi cache đủ.
- Image khóa digest với Testcontainers của baseline cần
  asCompatibleSubstituteFor("postgres"); cấu hình nhóm đã khai báo sẵn.
- Không có XML mới, 0 test hoặc skipped: runner báo lỗi; kiểm tra tên lớp,
  selector và log thay vì dùng report cũ.
- Cleanup không đạt: giữ log/ID của ca và sửa ranh giới transaction hoặc dữ
  liệu; không xóa volume hay bảng DB ứng dụng để làm test xanh.

## Chuẩn hóa minh chứng khi tạo PR

XML minh chứng được bỏ khoảng trắng cuối dòng và thêm newline cuối file theo
Spotless. Checksum trong summary được cập nhật trên file đã chuẩn hóa; số test,
assertion và kết quả gốc giữ nguyên. Formatter cũng chuẩn hóa trình bày
Java/Markdown, không thay đổi logic kiểm thử.
