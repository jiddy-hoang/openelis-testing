# I04 — Phân loại và nhóm Clear (Trung)

Tiếp nối U07 (`resultFlag`) và U08 (`isClear` 8 tham số). Người review đề xuất:
Vân.

Chiến lược: Path-based (kiểm thử theo luồng tương tác) trong phạm vi cụm I04,
theo tài liệu nhóm cập nhật ngày 11/12/2026. Mỗi ca chuẩn bị dữ liệu, gọi điểm
vào thật và đối chiếu kết quả trả về; mục "Đường tương tác → mã test →
assertion" bên dưới liên hệ từng đoạn đường với method test và assertion.

Trạng thái: PR #9 vào `team-main` đang mở, chưa merge. Ngày 11/12/2026 nhánh
đã cập nhật `team-main` sau PR #10 (cấu hình chung có `DisplayListService` thật,
commit `7fcd6d3e6`), bỏ phụ thuộc vào mock và chạy lại theo mục I04-04. Kết quả
mới (commit `81654eff5`) ghi riêng; kết quả cũ (commit `526d773a9`, còn mock)
giữ nguyên ở mục "Kết quả cũ".

- Lớp test:
  `src/test/java/org/openelisglobal/team/integration/I04ValidationQueueIntegrationTest.java`
- Fixture:
  `src/test/resources/testdata/integration/I04/i04-validation-queue.xml`
- Chạy lại: `./team/trung/integration/run-I04.sh I04 2` (macOS/Linux; trên
  Windows dùng `run.ps1 -Suite I04`).
- Môi trường: macOS, Temurin 21.0.12.1, Maven 3.9.16, Docker 29.8.2, PostgreSQL
  14.4 theo digest đã khóa của nhóm.

## Kết quả mới — `DisplayListService` thật (11/12/2026)

Minh chứng: `team/evidence/integration/I04/real-displaylist-20261211`. Mỗi lượt
là một lệnh Maven riêng với container PostgreSQL mới; `summary.json` ghi commit
và `source_dirty = false`.

| Lượt                                    | Commit      | Tests | Failures | Errors | Skipped | Trạng thái |
| --------------------------------------- | ----------- | ----- | -------- | ------ | ------- | ---------- |
| Smoke run-1                             | `cde952b3f` | 1     | 0        | 0      | 0       | PASS       |
| Smoke run-2                             | `cde952b3f` | 1     | 0        | 0      | 0       | PASS       |
| I04 `failed-before-cache-refresh`       | `cde952b3f` | 9     | 7        | 0      | 0       | FAIL       |
| I04 `failed-tc09-by-name-not-refreshed` | `4c13b202e` | 9     | 1        | 0      | 0       | FAIL       |
| I04 run-1                               | `81654eff5` | 9     | 0        | 0      | 0       | PASS       |
| I04 run-2                               | `81654eff5` | 9     | 0        | 0      | 0       | PASS       |

Smoke chạy trên `cde952b3f`; từ đó đến `81654eff5` chỉ đổi lớp test I04, không
đổi cấu hình chung. Hai lượt FAIL được giữ làm minh chứng cho phát hiện ở mục
"Quan sát", không tính là kết quả nộp.

## Kết quả cũ — `DisplayListService` mock (10/12/2026)

Commit `526d773a99a2ab406d10ca21f88629d6a2536d5c`, minh chứng
`team/evidence/integration/I04/run-1`, `run-2`, Smoke ở
`team/evidence/integration/I04/smoke`.

| Lượt        | Tests | Failures | Errors | Skipped | Trạng thái |
| ----------- | ----- | -------- | ------ | ------- | ---------- |
| Smoke run-1 | 1     | 0        | 0      | 0       | PASS       |
| Smoke run-2 | 1     | 0        | 0      | 0       | PASS       |
| I04 run-1   | 8     | 0        | 0      | 0       | PASS       |
| I04 run-2   | 8     | 0        | 0      | 0       | PASS       |

Kết quả này phụ thuộc vào mock: xem phát hiện về cache ở mục "Quan sát".

**Cleanup:** sau khi transaction của mỗi ca rollback, `@AfterTransaction` đếm
lại trên kết nối mới và không còn mẫu `IT-I04-%` nào, rồi refresh danh mục
test section và kiểm tra section của fixture không còn trong cache
`TEST_SECTION_ACTIVE`. Dòng
`TEAM_I04_CLEANUP samples_left=0 cached_fixture_section=false` xuất hiện 18/18
lần trong `maven.log` của hai lượt mới (16/16 với dòng cũ ở hai lượt cũ).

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
5. `UserService.filterAnalysisResultsByLabUnitRoles` lọc theo quyền lab unit;
   danh sách lab unit đang hoạt động lấy từ cache `TEST_SECTION_ACTIVE` của
   `DisplayListService` (`UserServiceImpl.java:331`).
6. Controller điền dropdown `testSectionsByName` từ
   `DisplayListService.getList(TEST_SECTION_BY_NAME)`
   (`AccessionValidationRestController.java:231`).

| Thành phần                                                                                 | Thật/mock | Ghi chú                                                                        |
| ------------------------------------------------------------------------------------------ | --------- | ------------------------------------------------------------------------------ |
| Controller, Utility, Analysis/Result/Sample/ResultLimit/TestResultComponent service và DAO | Thật      | `requireRealBeans` in `TEAM_REAL_BEAN` trong `maven.log`                       |
| Alert, NCEvent, NceSpecimen, QC profile, User/Role/SystemUser service và DAO               | Thật      | Như trên                                                                       |
| PostgreSQL 14.4 (Testcontainers), Liquibase context `test`                                 | Thật      | Theo `TeamIntegrationDatabaseConfig`                                           |
| `DisplayListService`                                                                       | Thật      | Từ `TeamIntegrationAppTestConfig` (PR #10); TC_I04_09 kiểm không phải mock     |
| Spring Security filter chain                                                               | Không gắn | MockMvc của baseline không gắn filter; I04 không tuyên bố kiểm RBAC tại filter |

Quyền: user `testUser` (id 1) có role Validation 9400 cho mọi lab unit, ghi bằng
`UserService.saveUserLabUnitRoles` thật. Session mang `UserSessionData` và
principal của cùng user.

**`DisplayListService` thật.** Từ commit `cde952b3f`, I04 kế thừa
`TeamIntegrationTestBase` với `TeamIntegrationAppTestConfig`, nên bean này là
bean thật; I04 không ghi đè mock nào. Trước đó (kết quả cũ) bean là mock của
`AppTestConfig` dòng 291. Danh mục của bean là cache tĩnh dựng lúc khởi động
context, trước khi fixture được nạp. Vì vậy `setUp` gọi
`refreshList(TEST_SECTION_ACTIVE)` và `refreshList(TEST_SECTION_INACTIVE)` sau
khi nạp fixture, giống cách ứng dụng refresh khi lab unit thay đổi
(`TestModifyEntryRestController.java:564`). Sau rollback, `@AfterTransaction`
refresh lại để cache không giữ section của fixture.

Log `TEAM_REAL_BEAN` chỉ xác nhận loại bean được inject là bean thật, không tự
chứng minh mọi đường gọi đã chạy; việc đường gọi đã chạy được chứng minh bằng
assertion trong mục dưới.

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

| Mã test   | Mục tiêu / căn cứ                                  | Dữ liệu / tiền điều kiện                              | Mong đợi                                                                                                                            | Thực tế |
| --------- | -------------------------------------------------- | ----------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------- | ------- |
| TC_I04_01 | NORMAL và Clear khi mọi tín hiệu sạch; EC          | `IT-I04-01`, analysis 401, value 15, không có QC      | 1 dòng; flag NORMAL; qcStatus UNKNOWN; normal; không critical/modified; clear = true                                                | PASS    |
| TC_I04_02 | ABNORMAL; BVA dưới ngưỡng nguy cấp cao             | `IT-I04-02`, analysis 402, value 19                   | flag ABNORMAL; critical = false; normal = false; clear = false                                                                      | PASS    |
| TC_I04_03 | CRITICAL; trên ngưỡng nguy cấp, trong hợp lệ       | `IT-I04-03`, analysis 403, value 21                   | flag CRITICAL; critical = true; clear = false                                                                                       | PASS    |
| TC_I04_04 | INVALID; thứ tự ưu tiên, tách khỏi ca QC           | `IT-I04-04`, analysis 404, value 101                  | flag INVALID; critical = true; qcStatus UNKNOWN; clear = false                                                                      | PASS    |
| TC_I04_05 | QC FAIL chặn Clear nhưng không đổi nhãn            | `IT-I04-05`, analysis 405, value 15, QC FAIL trong DB | QC đọc lại = FAIL; flag NORMAL; normal = true; qcStatus FAIL; clear = false                                                         | PASS    |
| TC_I04_06 | Nhiều thành phần: allClear trên mọi dòng           | `IT-I04-06`, analysis 406: result 406 = 15, 416 = 19  | 2 dòng cùng analysis; dòng 406 NORMAL, dòng 416 ABNORMAL; cả hai clear = false                                                      | PASS    |
| TC_I04_07 | QC PASS không chặn                                 | `IT-I04-07`, analysis 407, value 15, QC PASS trong DB | QC đọc lại = PASS; flag NORMAL; qcStatus PASS; clear = true                                                                         | PASS    |
| TC_I04_08 | Accession không tồn tại                            | Không có mẫu `IT-I04-99`                              | DB không có mẫu; hàng chờ trả 0 dòng                                                                                                | PASS    |
| TC_I04_09 | Dropdown test section từ `DisplayListService` thật | `IT-I04-01`; bean thật của context                    | bean không phải mock, là `getInstance()`; danh sách khác rỗng; `testSectionsByName` trả về trùng từng id/tên với danh sách của bean | PASS    |

TC_I04_01–06 là 6 kịch bản khởi đầu trong `team/integration/scenarios.md`;
TC_I04_07 và 08 là ca bổ sung; TC_I04_09 thêm ngày 11/12/2026 khi
`DisplayListService` chuyển sang bean thật. Cột Thực tế là kết quả mới tại
`81654eff5`.

## Quan sát

- TC_I04_04: dòng INVALID cũng mang `critical = true`, vì tín hiệu nguy cấp được
  tính độc lập với nhãn. Nhãn hiển thị INVALID nhờ thứ tự ưu tiên; dòng bị chặn
  khỏi Clear vì vừa ngoài khoảng bình thường vừa nguy cấp.
- TC_I04_06: dòng của thành phần nằm trong khoảng vẫn bị giữ ngoài Clear, đúng
  quy tắc cả Analysis chỉ Clear khi mọi dòng Clear.

- **Cache danh mục lab unit (phát hiện khi bỏ mock).** Lượt đầu với bean thật
  (`failed-before-cache-refresh`): TC_I04_01–07 đều nhận 0 dòng, không có
  exception. Bộ lọc quyền đọc `TEST_SECTION_ACTIVE` từ cache dựng trước khi có
  section của fixture, nên loại mọi dòng. Với mock, danh sách rỗng đẩy
  `UserServiceImpl.activeTestSections()` sang nhánh đọc DB, nên kết quả cũ 8/8
  không chạm tới tương tác cache này. Đã sửa ở phía test bằng refresh danh mục,
  không sửa source.
- **`TEST_SECTION_BY_NAME` không refresh được từng danh mục.** `refreshList`
  chỉ có nhánh cho `TEST_SECTION_ACTIVE`/`INACTIVE`, nên dropdown
  `testSectionsByName` giữ danh sách lúc khởi động (10 section từ migration)
  cho tới khi gọi `refreshLists()` hoặc đổi locale. Lượt
  `failed-tc09-by-name-not-refreshed` cho thấy điều này; TC_I04_09 kiểm theo
  đúng hành vi đó.

## Đường tương tác → mã test → assertion

Đường I04 (điểm vào `GET /rest/AccessionValidation`, `doRange=false`). Method
test nằm trong `I04ValidationQueueIntegrationTest`; mọi ca đi qua helper
`queueRows`, vốn assert HTTP 200 và mỗi dòng trả về đúng accession của ca.

| Đoạn đường                                                                   | Source                                                                                            | Method test                       | Assertion chứng minh đoạn đã chạy                                                              |
| ---------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------- | --------------------------------- | ---------------------------------------------------------------------------------------------- |
| Controller tìm mẫu theo accession → `getValidationAnalysisBySample`          | `AccessionValidationRestController.java:265`; `ResultsValidationUtility.java:1243`                | TC_I04_01–07                      | `onlyRow`/`queueRows`: đúng số dòng, đúng `analysisId`, `resultId`                             |
| Không có mẫu → hàng chờ rỗng                                                 | `AccessionValidationRestController.java:261`                                                      | TC_I04_08                         | mẫu `IT-I04-99` không có trong DB; `queueRows` rỗng                                            |
| Chọn ngưỡng thật → `resultFlag`                                              | `ResultsValidationUtility.java:696`, `:721`                                                       | TC_I04_01, 02, 03, 04, 06         | `resultFlag` lần lượt NORMAL, ABNORMAL, CRITICAL, INVALID; hai dòng 406/416 khác nhãn          |
| Tín hiệu nguy cấp tính độc lập với nhãn                                      | `ResultsValidationUtility.java:708`, `:913`                                                       | TC_I04_02, 03, 04                 | `critical` false ở 19, true ở 21 và 101                                                        |
| `Result.qcEvaluation` trong DB → `qcStatusFor`                               | `ResultsValidationUtility.java:922`, `:973`                                                       | TC_I04_01, 04, 05, 07             | đọc lại QC qua `ResultService`; `qcStatus` UNKNOWN / FAIL / PASS                               |
| `markClearLane` → `allClear` → `isClear(AnalysisItem)` → `isClear` 8 tham số | `ResultsValidationUtility.java:872`, `:881`; `ValidationSignals.java:302`, `:261`, `:266`, `:250` | TC_I04_01, 02, 03, 04, 05, 06, 07 | `clear` true ở 01, 07; false ở 02–06; nhãn NORMAL nhưng `clear` false ở 05                     |
| `allClear` trên Analysis nhiều dòng                                          | `ResultsValidationUtility.java:881–890`                                                           | TC_I04_06                         | dòng 406 NORMAL vẫn `clear` false cùng dòng 416                                                |
| Lọc theo quyền lab unit qua cache `TEST_SECTION_ACTIVE` thật                 | `AccessionValidationRestController.java:270`; `UserServiceImpl.java:331`, `:486`                  | TC_I04_01–07 (gián tiếp)          | dòng vẫn trả về với user có role Validation sau khi refresh cache; chưa có ca user thiếu quyền |
| Controller → `DisplayListService.getList(TEST_SECTION_BY_NAME)`              | `AccessionValidationRestController.java:231`                                                      | TC_I04_09                         | `testSectionsByName` trùng danh sách của bean thật, khác rỗng                                  |
| Dọn cache sau rollback                                                       | `DisplayListService.refreshList`                                                                  | `@AfterTransaction` của mọi ca    | section id 1 của fixture không còn trong `TEST_SECTION_ACTIVE`                                 |

## Đường và tình huống chưa kiểm tra

- Nguồn NCE mở và alert nguy cấp chờ xác nhận: service/DAO chạy thật nhưng chưa
  có ca tạo NCE hay alert để chặn Clear qua đường đó.
- Revision > 1 (`modified = true`) chặn Clear: chưa có ca; I03 kiểm tín hiệu này.
- `rangeNotApplied` và limit không có ID (`rangeKnown = false`): chưa có ca.
- User không có role Validation cho lab unit: chưa có ca kiểm lọc quyền loại bỏ
  dòng.
- `markQcHolds` (`AccessionValidationRestController.java:272`) chạy trên mọi ca
  nhưng chưa có assertion riêng.
- `doRange=true` (`getResultValidationList`): ngoài điểm vào đã chốt của I04.
- Dropdown `testSectionsByName` hiển thị section mới thêm khi chưa khởi động
  lại hoặc đổi locale: chưa có ca; hiện chỉ ghi nhận ở mục "Quan sát".
- Spring Security filter chain: không gắn trong MockMvc của baseline.

## Sơ đồ và cạnh source

Sơ đồ I04 nằm trong `openelis-graph-review-output.zip` do nhóm bàn giao (không
có trong checkout này, nên không tạo lại). Các cạnh của luồng đã đối chiếu
source tại commit chạy:

- `ResultsValidationUtility.java:721`: gắn `resultFlag` cho dòng.
- `ResultsValidationUtility.java:872`: gọi `markClearLane`.
- `ValidationSignals.java:266`: `isClear(AnalysisItem)` gọi bản 8 tham số.
