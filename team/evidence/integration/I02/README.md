# I02 — Kết quả Integration của Uyên

## Kết quả thực chạy

Hai lượt độc lập đều **6 tests, 0 failures, 0 errors, 0 skipped, BUILD
SUCCESS**. Đây là 6 ca được chạy hai lần, không phải 12 ca khác nhau. Mỗi lệnh
Maven tạo PostgreSQL Testcontainers mới. Cả hai summary ghi `source_dirty=false`
và source commit `c3b829387ab59feff17ffb55cc0471b220ce553b` trên
`integration/uyen`. Các commit bàn giao phía sau chỉ bổ sung tài liệu/minh
chứng, không thay code test đã chạy.

| Lượt | Thư mục chạy gốc (UTC)    | Tests | Failures | Errors | Skipped | Kết quả |
| ---- | ------------------------- | ----- | -------- | ------ | ------- | ------- |
| 1    | I02-20261210T192901619Z-1 | 6     | 0        | 0      | 0       | PASS    |
| 2    | I02-20261210T193217699Z-2 | 6     | 0        | 0      | 0       | PASS    |

Mỗi thư mục [run-1](run-1/) và [run-2](run-2/) giữ `summary.json`, Maven log đầy
đủ, Surefire XML, `postgres.log` và `jacoco.exec`. XML được chuẩn hóa theo
formatter repository, không thay kết quả test. Log văn bản chuẩn hóa LF để Git
không làm sai checksum khi checkout. `checksums.json` kiểm tra các file đã bàn
giao. JaCoCo exec là dữ liệu thực thi bổ sung, chưa phải báo cáo phần trăm độ
phủ; không dùng nó để tuyên bố C2 100%.

## Phạm vi đã kiểm chứng

| Mã        | Kết quả assertion ở cả hai lượt                                                                                                                      |
| --------- | ---------------------------------------------------------------------------------------------------------------------------------------------------- |
| TC_I02_01 | Dictionary ID trong Result nạp từ DB được đổi đúng label; sửa label qua service thật rồi nạp lại cho giá trị mới.                                    |
| TC_I02_02 | Xóa dictionary do ca sở hữu vẫn lưu được Result với value là chuỗi ID; lookup null và giá trị đơn giản trả chuỗi rỗng. Không sửa schema hoặc tắt FK. |
| TC_I02_03 | DAO trả đúng Result ID tăng dần; M/C ghép thành D2,D1,D2 dù sortOrder ngược, không sort theo dictionary ID và không khử trùng.                       |
| TC_I02_04 | DAO giới hạn đúng Analysis A/B; kết quả chỉ gồm hai lựa chọn hợp lệ, loại A/D và value null/rỗng/khoảng trắng không bị ghép; không dư dấu phẩy.      |
| TC_I02_05 | Input M trống trả chuỗi rỗng dù DB có sibling M hợp lệ.                                                                                              |
| TC_I02_06 | Input D trả chuỗi rỗng ở hàm multiselect dù DB có sibling M hợp lệ.                                                                                  |

D1/D2 là ID dictionary sinh riêng từ DB của từng ca; r1/r2/r3 là ID Result. Các
chuỗi trong bảng là ký hiệu dữ liệu, không phải ID dùng chung giữa suite. Xem
[bảng ca và EO](../../../uyen/integration/test-cases.md),
[ranh giới thật/mock và fixture](../../../uyen/integration/real-mock-fixtures.md),
[sơ đồ SVG](../../../uyen/integration/flow.svg),
[code](../../../../src/test/java/org/openelisglobal/team/integration/I02ResultValueIntegrationTest.java).

Guard chung xác nhận 29 loại bean thật; I02 kiểm thêm IStatusService thật. Không
mock DictionaryService, DictionaryDAO, ResultDAO, kết quả query hay phương thức
đang kiểm tra. Riêng method multiselect chỉ nằm trên implementation ở baseline
nên test lấy đúng singleton Spring bằng AopTestUtils và dùng transaction test;
không tạo service mới hoặc thay dependency.

## Cleanup

Sau từng ca, `@AfterTransaction` đọc lại từng entity đã theo dõi theo ID ở ngoài
transaction cũ. Mỗi lượt có sáu dòng `TEAM_I02_ROLLBACK_VERIFIED`, tương ứng
26/14/14/12/16/12 entity cho thứ tự ca 04/06/05/01/03/02. Các root
Sample/SampleItem/Test/Analysis/TestResult/Result, dictionary/category và
localization được theo dõi đều không còn tồn tại. Không truncate, không SQL
fixture loader và không phụ thuộc ca/thành viên khác.

## Cách chạy lại

Java 21, Maven 3.9.11, Docker context `desktop-linux`, PostgreSQL 14.4 khóa
digest theo cấu hình chung. Không cần khởi động ứng dụng web.

```powershell
./team/integration/run.ps1 -Suite I02 -Repeat 2 -Maven 'đường-dẫn/mvn.cmd'
```

Máy này đã có hai lượt Smoke PASS trước khi chốt I02; summary của chúng ở
[preflight](preflight/). Một lượt Smoke trung gian bị lỗi biên dịch khi method
multiselect được gọi nhầm qua interface; đã sửa cách lấy bean, không sửa
interface production.

## Lịch sử lỗi fixture, không phải kết quả cuối

[diagnostics](diagnostics/) giữ summary gốc của hai lần phát triển:

- Commit `4c1d6d1a9`: 6 Error do hai dictionary dùng cùng abbreviation trong
  category; sửa thành null vì đây là trường tùy chọn.
- Commit `b0f70724d`: 6 Error do thiếu SampleItem.status_id bắt buộc; sửa bằng
  IStatusService thật, đồng thời đặt trạng thái Sample/Analysis phù hợp.

Log/XML đầy đủ của các lượt lỗi còn ở `team/integration/.runs/` trong worktree;
không gắn số liệu của chúng cho commit cuối và không đổi Error thành Pass.

## Trạng thái bàn giao

Đã triển khai hai đường I02-a/b, có fixture độc lập, bảng EO, sơ đồ, ma trận
thật/mock và hai kết quả chạy sạch. Quy ước fixture cho Tùng/Trung/Vân nằm trong
tài liệu để từng người tự tạo record, không dùng dữ liệu I02.

Review chéo dự kiến: Tùng. Review/merge vào `team-main` và kiểm tra lại sau
merge là bước phối hợp tiếp theo; các log trên nhánh này không được đổi nhãn
thành kết quả sau merge. Chưa chạy bộ All I01–I05 hay toàn bộ CI; không tuyên bố
PR green hoặc toàn nhóm đã pass từ kết quả riêng I02.
