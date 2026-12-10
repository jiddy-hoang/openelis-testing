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

Cấu hình đã merge vào `team-main` qua
[PR #4](https://github.com/jiddy-hoang/openelis-testing/pull/4). Smoke trên
commit merge `2798d4f601606645423a26b73b1622dea98be6df`, source sạch, đã pass: 1
test, 0 failure, 0 error, 0 skipped; PostgreSQL 14.4, 24 loại bean thật, ghi–đọc
và rollback dictionary/category/localization thành công. Minh chứng đầy đủ ở
[common/post-merge](../evidence/integration/common/post-merge/summary.json). Mỗi
máy thành viên vẫn phải chạy Smoke để kiểm tra Docker, quyền và dependency
riêng.

Trước merge, `gh pr checks 4` trên head `416fa73ea` trả exit 0: các check được
đăng đều pass hoặc được workflow bỏ qua, gồm Formatting, Build + Test và hai
checkpoint Backend/Frontend. Workflow E2E không chọn nhánh đích `team-main`;
validator Submodule pins giới hạn repo upstream. Hai check này không có kết quả
trên PR và không được coi là đã pass. Không suy ra nghiệp vụ I01–I05 hoặc cả năm
máy đã pass từ kết quả môi trường.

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

## Cấu hình chung sau rà mock ngày 11/12/2026

Smoke chạy trên source sạch tại `04fb044a654e8a53aa4433d077605070e3044e7c`, chỉ
chọn TeamIntegrationEnvironmentSmokeTest: **1 test, 0 failure, 0 error, 0
skipped**, Maven exit 0. Spring context dùng TeamIntegrationDatabaseConfig và
TeamIntegrationAppTestConfig; PostgreSQL 14.4 tạo mới bởi Testcontainers.

- Guard xác nhận 29 loại bean không phải mock/spy, gồm DisplayListService,
  TestNotificationService, hai service cấu hình thông báo và NotificationDAO.
- Metamodel có SampleAdditionalField, TestNotificationConfig và
  AnalysisNotificationConfig; query cấu hình và NotificationDAO chạy thật.
- Các alias bean thông báo trỏ đúng singleton thật; DisplayListService khớp
  singleton của ứng dụng và nạp được danh sách section.
- Ghi–đọc Dictionary/Category/Localization và kiểm tra sau rollback đều đạt.
- Không gọi gửi thông báo; không chạy I01–I05 hoặc sửa Unit/System. Trung và Vân
  tự cập nhật nhánh, chạy Smoke rồi I04/I05, lưu kết quả riêng theo commit.

[Minh chứng Smoke cấu hình mới](../evidence/integration/common/real-services-20261211/summary.json)
gồm Maven log, PostgreSQL log và Surefire XML mới. `manifest.json` ghi checksum
các file bàn giao sau khi chuẩn hóa XML; số liệu test giữ nguyên. Các lượt probe
thử nghiệm trước đó được giữ riêng trong gói audit, không đưa vào suite chung và
không dùng thay kết quả nghiệp vụ.
