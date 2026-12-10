# I04 — Phân loại và nhóm Clear (Trung)

Tiếp nối U07 (`resultFlag`) và U08 (`isClear` 8 tham số). Người review đề xuất:
Vân.

- Lớp test:
  `src/test/java/org/openelisglobal/team/integration/I04ValidationQueueIntegrationTest.java`
- Fixture:
  `src/test/resources/testdata/integration/I04/i04-validation-queue.xml`
- Chạy lại: `./team/trung/integration/run-I04.sh I04 2` (macOS/Linux; trên
  Windows dùng `run.ps1 -Suite I04`).
- Minh chứng: `team/evidence/integration/I04/run-1`, `run-2`; Smoke trên máy
  này: `team/evidence/integration/I04/smoke`.
- Commit đã chạy: `526d773a99a2ab406d10ca21f88629d6a2536d5c` (ghi trong từng
  `summary.json`, source sạch).
- Môi trường: macOS, Temurin 21.0.12.1, Maven 3.9.16, Docker 29.8.2, PostgreSQL
  14.4 theo digest đã khóa của nhóm.

## Kết quả

| Lượt        | Tests | Failures | Errors | Skipped | Trạng thái |
| ----------- | ----- | -------- | ------ | ------- | ---------- |
| Smoke run-1 | 1     | 0        | 0      | 0       | PASS       |
| Smoke run-2 | 1     | 0        | 0      | 0       | PASS       |
| I04 run-1   | 8     | 0        | 0      | 0       | PASS       |
| I04 run-2   | 8     | 0        | 0      | 0       | PASS       |

Mỗi lượt là một lệnh Maven riêng với container PostgreSQL mới.

**Cleanup:** sau khi transaction của mỗi ca rollback, `@AfterTransaction` đếm
lại trên kết nối mới và không còn mẫu `IT-I04-%` nào. Dòng
`TEAM_I04_CLEANUP samples_left=0` xuất hiện 16/16 lần trong `maven.log` của hai
lượt.

**Kiểm tra đảo:** đổi tạm giá trị của result 401 trong fixture từ 15 thành 19
thì TC_I04_01 fail đúng chỗ (`expected NORMAL but was ABNORMAL`). Fixture đã
được khôi phục; lượt đảo không thuộc minh chứng nộp.

## Luồng và ranh giới thật/mock

Điểm vào: `GET /rest/AccessionValidation?accessionNumber=<mã>&doRange=false`
(`showAccessionValidationRange`), gọi qua MockMvc với Spring context thật.

Chuỗi chạy thật:

1. `AccessionValidationRestController` →
   `ResultsValidationUtility.getValidationAnalysisBySample`.
2. `createTestResultItem`: chọn ngưỡng bằng
   `ResultLimitService.selectResultLimitForResult`, gắn nhãn bằng
   `ValidationSignals.resultFlag`.
3. `qcStatusFor` đọc `Result.qcEvaluation` từ DB.
4. `markClearLane` → `allClear` → `isClear(AnalysisItem)` →
   `isClear(8 tham số)`.
5. `UserService.filterAnalysisResultsByLabUnitRoles` lọc theo quyền lab unit.

| Thành phần                                                                                 | Thật/mock | Ghi chú                                                                        |
| ------------------------------------------------------------------------------------------ | --------- | ------------------------------------------------------------------------------ |
| Controller, Utility, Analysis/Result/Sample/ResultLimit/TestResultComponent service và DAO | Thật      | `requireRealBeans` in `TEAM_REAL_BEAN` trong `maven.log`                       |
| Alert, NCEvent, NceSpecimen, QC profile, User/Role/SystemUser service và DAO               | Thật      | Như trên                                                                       |
| PostgreSQL 14.4 (Testcontainers), Liquibase context `test`                                 | Thật      | Theo `TeamIntegrationDatabaseConfig`                                           |
| `DisplayListService`                                                                       | Mock      | Có sẵn trong `AppTestConfig`; chỉ điền danh sách dropdown, không được assert   |
| Spring Security filter chain                                                               | Không gắn | MockMvc của baseline không gắn filter; I04 không tuyên bố kiểm RBAC tại filter |

Quyền: user `testUser` (id 1) có role Validation 9400 cho mọi lab unit, ghi bằng
`UserService.saveUserLabUnitRoles` thật. Session mang `UserSessionData` và
principal của cùng user.

## Dữ liệu

- Mỗi ca một accession riêng (`IT-I04-01` đến `IT-I04-07`).
- Mọi Analysis đang chờ duyệt (Technical Acceptance), revision 1 nên không bị
  coi là đã sửa; không có NCE, alert hay cờ chặn.
- Ngưỡng là cấu hình của test, không phải ngưỡng y khoa: hợp lệ 0–100, nguy cấp
  5 / 20, bình thường 12–18.
- Limit không giới tính, mọi lứa tuổi (`max_age` đặt `Infinity` bằng SQL trong
  `setUp`), nên áp dụng được khi mẫu không có bệnh nhân.
- QC được ghi bằng `ResultService.update` thật (result 405 = FAIL, 407 = PASS),
  không viết sẵn trong XML.

## Bảng test case

Trên mỗi dòng, hai kết quả được kiểm riêng: **nhãn** (`resultFlag`) và **Clear**
(`clear`). Thao tác của mọi ca là GET hàng chờ theo đúng accession của ca.

| Mã test   | Mục tiêu / căn cứ                            | Dữ liệu / tiền điều kiện                              | Mong đợi                                                                             | Thực tế |
| --------- | -------------------------------------------- | ----------------------------------------------------- | ------------------------------------------------------------------------------------ | ------- |
| TC_I04_01 | NORMAL và Clear khi mọi tín hiệu sạch; EC    | `IT-I04-01`, analysis 401, value 15, không có QC      | 1 dòng; flag NORMAL; qcStatus UNKNOWN; normal; không critical/modified; clear = true | PASS    |
| TC_I04_02 | ABNORMAL; BVA dưới ngưỡng nguy cấp cao       | `IT-I04-02`, analysis 402, value 19                   | flag ABNORMAL; critical = false; normal = false; clear = false                       | PASS    |
| TC_I04_03 | CRITICAL; trên ngưỡng nguy cấp, trong hợp lệ | `IT-I04-03`, analysis 403, value 21                   | flag CRITICAL; critical = true; clear = false                                        | PASS    |
| TC_I04_04 | INVALID; thứ tự ưu tiên, tách khỏi ca QC     | `IT-I04-04`, analysis 404, value 101                  | flag INVALID; critical = true; qcStatus UNKNOWN; clear = false                       | PASS    |
| TC_I04_05 | QC FAIL chặn Clear nhưng không đổi nhãn      | `IT-I04-05`, analysis 405, value 15, QC FAIL trong DB | QC đọc lại = FAIL; flag NORMAL; normal = true; qcStatus FAIL; clear = false          | PASS    |
| TC_I04_06 | Nhiều thành phần: allClear trên mọi dòng     | `IT-I04-06`, analysis 406: result 406 = 15, 416 = 19  | 2 dòng cùng analysis; dòng 406 NORMAL, dòng 416 ABNORMAL; cả hai clear = false       | PASS    |
| TC_I04_07 | QC PASS không chặn                           | `IT-I04-07`, analysis 407, value 15, QC PASS trong DB | QC đọc lại = PASS; flag NORMAL; qcStatus PASS; clear = true                          | PASS    |
| TC_I04_08 | Accession không tồn tại                      | Không có mẫu `IT-I04-99`                              | DB không có mẫu; hàng chờ trả 0 dòng                                                 | PASS    |

TC_I04_01–06 là 6 kịch bản khởi đầu trong `team/integration/scenarios.md`;
TC_I04_07 và 08 là ca bổ sung.

## Quan sát

- TC_I04_04: dòng INVALID cũng mang `critical = true`, vì tín hiệu nguy cấp được
  tính độc lập với nhãn. Nhãn hiển thị INVALID nhờ thứ tự ưu tiên; dòng bị chặn
  khỏi Clear vì vừa ngoài khoảng bình thường vừa nguy cấp.
- TC_I04_06: dòng của thành phần nằm trong khoảng vẫn bị giữ ngoài Clear, đúng
  quy tắc cả Analysis chỉ Clear khi mọi dòng Clear.

## Sơ đồ và cạnh source

Sơ đồ I04 nằm trong `openelis-graph-review-output.zip` do nhóm bàn giao (không
có trong checkout này, nên không tạo lại). Các cạnh của luồng đã đối chiếu
source tại commit chạy:

- `ResultsValidationUtility.java:721`: gắn `resultFlag` cho dòng.
- `ResultsValidationUtility.java:872`: gọi `markClearLane`.
- `ValidationSignals.java:266`: `isClear(AnalysisItem)` gọi bản 8 tham số.
