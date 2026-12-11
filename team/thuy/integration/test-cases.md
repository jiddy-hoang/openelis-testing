# I01 — Bảng test case Integration (Thúy, reviewer Uyên)

- Cụm: **I01** — `SampleServiceImpl` ↔ `AnalysisService`/`AnalysisDAO` và `SampleAdditionalFieldDAO` ↔ PostgreSQL.
- Lớp test: `src/test/java/org/openelisglobal/team/integration/I01SampleIntegrationTest.java` (kế thừa `TeamIntegrationTestBase`).
- Commit: test `f1863a06e`, sửa cấu hình test `7f1bdd97b` (đã được gộp vào cấu hình chung qua PR #10); nền ban đầu `team-main` `4ed576721`, sau đó merge `team-main` mới (gồm PR #10 `7fcd6d3e6`) và thêm nhãn I01-a/b vào chú thích từng ca.
- Kết quả ban đầu: `team/evidence/integration/I01/run-3-pass` — 4/4 Pass tại `f1863a06e`, source sạch, 2026-12-10 14:08 UTC.
- Kiểm tra lại sau khi merge cấu hình chung mới: `run-4-after-team-main` — 4/4 Pass, source sạch, 2026-12-11 15:31 UTC; Smoke `smoke-after-team-main` 1/1 Pass (có `TEAM_ENTITY_MAPPING_OK SampleAdditionalField`).
- Môi trường: Java 21 (Temurin 21.0.13), Maven 3.10.0, Docker Desktop (Linux containers), PostgreSQL 14.4 Testcontainers; lệnh `./team/integration/run.ps1 -Suite I01` (Surefire, lifecycle `test`).
- Liên hệ Unit: TC_I01_01/02 tương ứng U01 `sampleContainsTest`; TC_I01_03/04 tương ứng U02 `saveSampleAdditionalField`. Unit dùng mock DAO, Integration chạy thật đến DB.

## Thành phần thật / mock

| Thành phần | Thật/mock | Ghi chú |
|---|---|---|
| `SampleServiceImpl` | Thật | Điểm vào của cả bốn ca |
| `AnalysisServiceImpl`, `AnalysisDAOImpl` | Thật | HQL `getAnalysesBySampleId` chạy trên PostgreSQL |
| `SampleAdditionalFieldDAOImpl` | Thật | `insert` = persist + flush; `update` = merge + flush |
| `SampleItemService`, `TestService`, `IStatusService` | Thật | Chỉ dùng tạo fixture và lấy trạng thái seed |
| PostgreSQL 14.4 | Thật | Testcontainers, seed `postgre-db-init` + Liquibase context test |
| Transaction | Spring Test `@Transactional` + `@Rollback` | `@AfterTransaction` xác nhận Sample của ca không còn |

Không có mock/spy trong chuỗi (`requireRealBeans` kiểm tra trước mỗi ca).

## Fixture chung

- Tiền tố `IT-I01-<ca>-<6 ký tự ngẫu nhiên>` cho accession number; Test có name/description `IT-I01 Test <X|Y> <suffix>`.
- Thời điểm nghiệp vụ cố định `2026-01-15 10:00:00` (entered/received/started date).
- Trạng thái lấy từ seed, không tạo mới: Sample/SampleItem = `SampleEntered`, Analysis = `Not Tested` (`AnalysisStatus.NotStarted`); `@Before` khẳng định ID khác `-1`.
- Mọi fixture tạo qua service thật trong transaction của ca, rollback sau ca.

## TC_I01_01

| Trường | Nội dung |
|---|---|
| Mã test / luồng | TC_I01_01 — I01-a; liên hệ U01 `sampleContainsTest` (nhánh tìm thấy). |
| Mục tiêu / căn cứ | Kiểm tra `SampleServiceImpl.sampleContainsTest` lấy đúng Analysis của mẫu qua `AnalysisService` → `AnalysisDAO` → DB và trả `true` khi mẫu có test được hỏi. EC: lớp "mẫu có test". |
| Điểm vào / thật và mock | `SampleService.sampleContainsTest(sampleId, testId)`; Service, AnalysisService, AnalysisDAO, PostgreSQL chạy thật; không mock. |
| Dữ liệu / tiền điều kiện | Test X, Test Y; Sample A (`IT-I01-01A-*`) có 1 SampleItem + 1 Analysis của X; Sample B (`IT-I01-01B-*`) có 1 Analysis của Y; `flushAndClear` trước khi gọi. |
| Thao tác | Nạp lại A bằng `getSampleByAccessionNumber`; gọi `sampleContainsTest(A, X)`; đọc lại `analysisDAO.getAnalysesBySampleId(A)`. |
| Mong đợi | Trả `true`; DAO trả đúng 1 Analysis của A, đúng ID Analysis A–X, test = X, sample = A. |
| Kết quả thực tế | **Pass** (run-3-pass; kiểm tra lại sau merge: run-4-after-team-main Pass). Đã Pass ở cả run-1 và run-2. |
| Minh chứng | `I01SampleIntegrationTest.java` @ `f1863a06e`; `team/evidence/integration/I01/run-3-pass/` (maven.log, Surefire XML, summary.json); rollback `TEAM_I01_ROLLBACK_VERIFIED`. |

## TC_I01_02

| Trường | Nội dung |
|---|---|
| Mã test / luồng | TC_I01_02 — I01-a; liên hệ U01 `sampleContainsTest` (nhánh không tìm thấy). |
| Mục tiêu / căn cứ | Kiểm tra truy vấn theo mẫu không lẫn Analysis của mẫu khác: test chỉ thuộc A thì hỏi trên B phải `false`. EC: lớp "mẫu không có test, test tồn tại ở mẫu khác". |
| Điểm vào / thật và mock | `SampleService.sampleContainsTest(sampleId, testId)`; chuỗi thật như TC_I01_01. |
| Dữ liệu / tiền điều kiện | Test X chỉ gắn Sample A (`IT-I01-02A-*`); Sample B (`IT-I01-02B-*`) chỉ có Test Y; `flushAndClear`. |
| Thao tác | Nạp lại B; gọi `sampleContainsTest(B, X)`; đối chứng `sampleContainsTest(B, Y)`; đọc `analysisService.getAnalysesBySampleId(B)`; gọi lại `sampleContainsTest(A, X)`. |
| Mong đợi | `(B, X)` = `false`; đối chứng `(B, Y)` = `true`; B có đúng 1 Analysis với test Y; `(A, X)` vẫn `true` (dữ liệu A không bị ảnh hưởng). |
| Kết quả thực tế | **Pass** (run-3-pass; kiểm tra lại sau merge: run-4-after-team-main Pass). Đã Pass ở cả run-1 và run-2. |
| Minh chứng | Như TC_I01_01. |

## TC_I01_03

| Trường | Nội dung |
|---|---|
| Mã test / luồng | TC_I01_03 — I01-b; liên hệ U02 `saveSampleAdditionalField` (nhánh insert, `lastupdated == null`). |
| Mục tiêu / căn cứ | Kiểm tra bản ghi bổ sung mới được persist qua `SampleAdditionalFieldDAO.insert` với khóa ghép (sample_id, field_name), đọc lại được và không tạo trùng. EC: lớp "chưa có bản ghi của khóa". |
| Điểm vào / thật và mock | `SampleService.saveSampleAdditionalField(field)`; Service, `SampleAdditionalFieldDAOImpl`, Hibernate, PostgreSQL thật. |
| Dữ liệu / tiền điều kiện | Sample A (`IT-I01-03A-*`); khóa (A, `CONTACT_TRACING_INDEX_NAME`) chưa có bản ghi (count = 0, kiểm tra trong ca); A được nạp lại vào persistence context hiện tại trước khi gắn field (giống `SamplePatientEntryServiceImpl`). |
| Thao tác | Tạo field giá trị `"old"`, `lastupdated` null; gọi `saveSampleAdditionalField`; `flushAndClear`; đọc lại `sampleAdditionalFieldDAO.get(khóa)`; đếm HQL theo đúng khóa. |
| Mong đợi | Giá trị trả về khác null, `fieldValue = "old"`; DAO đọc lại có bản ghi `"old"`, đúng sampleId và fieldName, `lastupdated` khác null; count theo khóa = 1. |
| Kết quả thực tế | **Pass** (run-3-pass; sau merge: run-4-after-team-main Pass). Lịch sử: run-1 **Error** — `QuerySyntaxException: SampleAdditionalField is not mapped` do entity chưa được khai báo trong `test-persistence.xml` (`exclude-unlisted-classes=true`); run-2 **Error** — `PersistentObjectException: detached entity passed to persist: Sample` do fixture gắn Sample đã bị `clear`. Sửa: thêm `<class>` vào cấu hình test (`7f1bdd97b`) và nạp lại Sample trong fixture; assertion giữ nguyên. |
| Minh chứng | `run-3-pass/`; lỗi gốc ở `run-1-error-not-mapped/` và `run-2-error-detached/`; `summary.json` tổng có checksum. |

## TC_I01_04

| Trường | Nội dung |
|---|---|
| Mã test / luồng | TC_I01_04 — I01-b; liên hệ U02 `saveSampleAdditionalField` (nhánh update, `lastupdated != null`). |
| Mục tiêu / căn cứ | Kiểm tra bản ghi đã có được cập nhật qua `SampleAdditionalFieldDAO.update` (merge) mà không sinh dòng mới, khóa giữ nguyên. EC: lớp "đã có bản ghi của khóa". |
| Điểm vào / thật và mock | `SampleService.saveSampleAdditionalField(field)`; chuỗi thật như TC_I01_03. |
| Dữ liệu / tiền điều kiện | Sample A (`IT-I01-04A-*`); chính ca tạo trước bản ghi (A, `CONTACT_TRACING_INDEX_NAME`) = `"old"`; sau `flushAndClear` count theo khóa = 1. |
| Thao tác | Đọc bản ghi qua DAO (`lastupdated` khác null), đổi thành `"new"`, gọi `saveSampleAdditionalField`; `flushAndClear`; đọc lại theo khóa và đếm. |
| Mong đợi | Giá trị trả về `"new"`; đọc lại `"new"`; ID bằng đúng khóa (A, `CONTACT_TRACING_INDEX_NAME`); count theo khóa vẫn = 1. |
| Kết quả thực tế | **Pass** (run-3-pass; sau merge: run-4-after-team-main Pass). Lịch sử: run-1 **Error** — `IllegalArgumentException: Unknown entity SampleAdditionalField` (cùng nguyên nhân cấu hình như TC_I01_03); run-2 Pass sau khi sửa cấu hình. |
| Minh chứng | `run-3-pass/`; `run-1-error-not-mapped/`; `smoke-after-config/` xác nhận Smoke vẫn 1/1 sau khi sửa cấu hình. |

## Phát hiện

1. **Cấu hình test thiếu entity.** `src/test/resources/persistence/test-persistence.xml` bật `exclude-unlisted-classes="true"` nhưng không liệt kê `org.openelisglobal.sample.valueholder.SampleAdditionalField`, nên mọi luồng test đi qua `SampleAdditionalFieldDAO` đều lỗi "not mapped / Unknown entity". Production (`persistence.xml`) không bị vì không bật cờ này. Đã thêm một dòng `<class>` ở commit `7f1bdd97b` (đã báo lead); Smoke vẫn pass sau khi sửa. Lead đã gộp mapping này vào cấu hình chung qua PR #10; sau khi merge, nhánh I01 chỉ còn một khai báo.
2. **Smoke chưa bắt được lỗi trên.** Smoke chỉ kiểm tra bean `SampleAdditionalFieldDAO` có tồn tại và là bean thật, không thao tác entity, nên pass dù entity chưa được map. Smoke sau PR #10 đã bổ sung kiểm tra mapping (`TEAM_ENTITY_MAPPING_OK SampleAdditionalField`).
3. **Lỗi fixture (không phải lỗi sản phẩm).** Gắn `SampleAdditionalField` vào Sample đã detached làm `persist` thất bại. Luồng thật luôn gắn với Sample đang managed trong cùng transaction, nên fixture được sửa để nạp lại Sample; không đổi assertion.
