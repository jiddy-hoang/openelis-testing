# I05 — Duyệt và chống dữ liệu cũ (Vân)

Tiếp nối U09 (`ValidationSignals.allClear`) và U10 (`ValidationSignals.isStale`). Chiến lược: Path-based trong cụm I05, hai đường I05-a và I05-b tách riêng.

| Mục | Giá trị |
|---|---|
| Nhánh / commit chạy | `integration/van` · `b71ffd888` |
| Cấu hình chung | team-main `7fcd6d3e6` (PR #10) đã merge vào nhánh; Smoke trên máy Vân 2/2 pass, 29 loại bean thật (`Smoke-20261211T012455302Z-1`, `Smoke-20261211T012749236Z-2`) |
| Baseline nghiệp vụ | `ab77c88bb`; số dòng source trong file này đọc tại `b71ffd888` (xem ghi chú cuối) |
| Môi trường | Temurin 21.0.13.1, Maven <bản thực tế>, Docker 29.10.1 (desktop-linux), PostgreSQL 14.4 khóa digest theo `team/integration/environment.json` |
| Lớp test | `src/test/java/org/openelisglobal/team/integration/I05ReleaseIntegrationTest.java` (kế thừa `TeamIntegrationTestBase`) |
| Fixture | `src/test/resources/testdata/integration/I05/i05-release.xml` |
| Minh chứng | `team/evidence/integration/I05/run-1/`, `run-2/` (summary.json, maven.log, Surefire XML, source-run.txt) |
| Kết quả | run-1: 9 test / 1 failure / 0 error / 0 skipped · run-2: 9 / 1 / 0 / 0 · failure duy nhất là TC_I05_A05 (ca phát hiện, giữ Fail có chủ đích) |

## 1. Đường tương tác

**I05-a — duyệt hàng loạt.** `POST /rest/AccessionValidation/release-clear` → `AccessionValidationRestController.releaseAllClear` (1058) → `loadValidationRows` (1070) → `ValidationSignals.allClear(group)` (1090) → so token tại Controller (1095–1101, ghi audit khi lệch tại 1098; **không gọi `isStale`**) → `createUpdateList(serverRows, …)` (1128 → 573; đặt Finalized và released_date tại 603–605; dựng Result tại 622) → `ResultValidationService.persistdata` (1135; `analysisService.update` :83, `resultService.update` :88, `sampleService.update` :110 theo docx) → PostgreSQL → `fhirTransformService.transformPersistResultValidationFhirObjects` (1144).

**I05-b — duyệt từng Analysis.** `POST /rest/AccessionValidation/analysis/{analysisId}/release` → `releaseAnalysis` (<dòng>) → kiểm trạng thái chờ duyệt → `rejectIfStale` (<dòng>) → `ValidationSignals.isStale` → `persistSingleAnalysis` (<dòng>) → `persistdata` → PostgreSQL. **Không kiểm `allClear`.**

**Hàng chờ dùng để lấy token phục vụ I05-a.** `GET /rest/AccessionValidation?accessionNumber=…&doRange=false` → `showAccessionValidationRange` (163) → `getValidationAnalysisBySample` (265) → `UserService.filterAnalysisResultsByLabUnitRoles` (270–271) → `getUserViewerTestSections` (UserServiceImpl 190), dựa trên danh sách test section của `DisplayListService`.

## 2. Dữ liệu và tiền điều kiện chung

- Fixture riêng của I05, nạp bằng `executeDataSetWithStateManagement` trong transaction của từng ca, rollback sau ca. Chép từ `testdata/validation-bulk-release.xml` (test gốc `AccessionValidationBulkReleaseTest`), đổi accession sang `IT-I05-001/002`.
- `system_role` 9400 "Validation"; `system_user` 1 `testUser`, được gán `AllLabUnits → 9400` trong `@Before`. Session MockMvc: authority `ROLE_ADMIN`, `ROLE_VALIDATION`, `sysUserId = 1`.
- `test_section` 1 (active), `test` 1 "Lead (Pb)", `test_result` 1 (N, `significant_digits = 1`), `result_limits` 1: bình thường 5.0–20.0 (`max_age` đặt `Infinity` bằng SQL trong `@Before` vì DbUnit không ghi được).
- `IT-I05-001`: Analysis 100 (Result 10.5, Clear) và 102 (Result 25.0, vượt ngưỡng → không Clear), cả hai ở trạng thái Technical Acceptance (chờ duyệt), `lastupdated = 2025-06-01 12:00:00`. Result liên kết `test_result_id = 1`, `significant_digits = 1`.
- `IT-I05-002`: Analysis 104 (12.0, QC FAIL) có trong fixture nhưng chưa được ca nào sử dụng (xem mục 6).
- Feature flag `ALLOW_BULK_RELEASE_CLEAR = true` trong `@Before`, khôi phục giá trị cũ trong `@After`.
- Cache `DisplayListService` (`TEST_SECTION_ACTIVE`, `TEST_SECTION_INACTIVE`) được làm mới sau khi nạp fixture và làm mới lại trong `@AfterTransaction` (sau rollback). Xem mục 5.
- Token: epoch millis của `analysis.lastupdated`. I05-a lấy token server từ trường `analysisLastupdated` của hàng chờ; I05-b đọc trực tiếp `getLastupdated().getTime()`.
- Mọi lần đọc lại đều qua `flushAndClear()` rồi `jdbcTemplate`, không đọc từ cache Hibernate. "Snapshot nghiệp vụ" = `status_id, released_date, lastupdated, revision` của `analysis` + danh sách `result.value`.

## 3. Bảng test case

### TC_I05_A01 — Bulk: Analysis đủ Clear, token khớp → được duyệt
| Trường | Nội dung |
|---|---|
| Mã test / luồng | TC_I05_A01 · I05-a · liên hệ U09 (`allClear` = true) |
| Mục tiêu / đường | Đường I05-a đầy đủ tới DB. DT: allClear = T, token khớp = T → duyệt |
| Điểm vào / thật–mock | MockMvc → Controller thật; Utility, ValidationSignals, Service, DAO, PostgreSQL thật |
| Dữ liệu / tiền điều kiện | Analysis 100 (Clear) chờ duyệt; token = token server của 100 |
| Thao tác | GET hàng chờ lấy token → POST release-clear một dòng 100, ghi chú "Batch reviewed", hiển thị "E" → `flushAndClear()` → đọc lại Analysis 100, Result 100, Note, snapshot Analysis 102 |
| Mong đợi | HTTP 200, `released = [100]`, `skipped = []`; status 100 = Finalized, có `released_date`; giá trị Result vẫn `10.5`; đúng 1 note "Result Note (Validation)", loại E, nội dung đúng; snapshot 102 không đổi |
| Kết quả thực tế | Pass (run-1, run-2) |
| Minh chứng | `I05ReleaseIntegrationTest#TC_I05_A01_bulk_allClearGroup_matchingToken_isReleased`; Surefire XML run-1/run-2 |

### TC_I05_A02 — Bulk: dòng không Clear → bỏ qua `notClear`, dữ liệu không đổi
| Trường | Nội dung |
|---|---|
| Mã test / luồng | TC_I05_A02 · I05-a · liên hệ U09 (`allClear` = false) |
| Mục tiêu / đường | releaseAllClear → allClear (1090) trả false → `skipped notClear` (1091), không tới createUpdateList. DT: allClear = F |
| Điểm vào / thật–mock | Như A01 |
| Dữ liệu / tiền điều kiện | Analysis 102 (25.0 > 20.0) chờ duyệt; token server của 102 |
| Thao tác | POST release-clear một dòng 102 → đọc lại snapshot 102 |
| Mong đợi | HTTP 200, `released = []`, `skipped[0] = {analysisId: 102, reason: notClear}`; snapshot 102 không đổi; status vẫn Technical Acceptance; giá trị `25.0` |
| Kết quả thực tế | Pass (run-1, run-2) |
| Minh chứng | `#TC_I05_A02_bulk_nonClearRow_isSkippedNotClear_andDataUnchanged` |

### TC_I05_A03 — Bulk: token khác token server → bỏ qua `stale`, dữ liệu không đổi
| Trường | Nội dung |
|---|---|
| Mã test / luồng | TC_I05_A03 · I05-a · liên hệ U10 về khái niệm token (bulk **không** gọi `isStale`) |
| Mục tiêu / đường | allClear = T, so token tại Controller (1096–1097) lệch → `auditStaleConflict` (1098) → `skipped stale` (1099). BVA: token server − 1 ms |
| Điểm vào / thật–mock | Như A01 |
| Dữ liệu / tiền điều kiện | Analysis 100 Clear; token client = token server − 1 |
| Thao tác | POST release-clear một dòng 100 với token cũ → đọc lại snapshot 100, đếm `history` của 100 |
| Mong đợi | HTTP 200, `released = []`, `skipped[0] = {100, stale}`; snapshot 100 không đổi; status vẫn Technical Acceptance; số dòng `history` tăng (audit, đánh giá riêng, không tính là đổi dữ liệu nghiệp vụ) |
| Kết quả thực tế | Pass (run-1, run-2) |
| Minh chứng | `#TC_I05_A03_bulk_clearGroup_differentToken_isSkippedStale_andDataUnchanged` |

### TC_I05_A04 — Bulk trộn: một dòng được phép, một dòng bị chặn → chỉ dòng được phép thay đổi
| Trường | Nội dung |
|---|---|
| Mã test / luồng | TC_I05_A04 · I05-a · U09 |
| Mục tiêu / đường | Hai nhóm trong một request: 100 (allClear = T, token khớp) đi tiếp tới persistdata; 102 (allClear = F) bị loại tại 1090 |
| Điểm vào / thật–mock | Như A01 |
| Dữ liệu / tiền điều kiện | Analysis 100 và 102 chờ duyệt; token server tương ứng |
| Thao tác | POST release-clear hai dòng 100, 102 → đọc lại 100 và snapshot 102 |
| Mong đợi | HTTP 200, `released = [100]`, `skipped = [{102, notClear}]`; 100 Finalized; snapshot 102 không đổi, `released_date` của 102 vẫn null |
| Kết quả thực tế | Pass (run-1, run-2) |
| Minh chứng | `#TC_I05_A04_bulk_mixedClearAndBlocked_releasesOnlyTheClearOne` |

### TC_I05_A05 — Bulk: giá trị lưu chính xác hơn số chữ số hiển thị → giá trị không được đổi (ca phát hiện)
| Trường | Nội dung |
|---|---|
| Mã test / luồng | TC_I05_A05 · I05-a · U09 |
| Mục tiêu / đường | Như A01, quan sát riêng giá trị Result sau duyệt: `loadValidationRows` (1070, giá trị định dạng tại ResultsValidationUtility:1154 theo `significantDigits` :1160) → `createUpdateList(serverRows)` (1128 → 622) → `persistdata` (`resultService.update` :88) |
| Điểm vào / thật–mock | Như A01 |
| Dữ liệu / tiền điều kiện | Như A01, nhưng `result.significant_digits` của Result 100 đặt `0` bằng SQL trước khi gọi (giá trị lưu vẫn `10.5`). Hợp lệ theo schema; mô phỏng giá trị nhập từ máy phân tích hoặc số chữ số bị giảm sau khi nhập |
| Thao tác | GET hàng chờ lấy token → POST release-clear dòng 100 → `flushAndClear()` → đọc lại status và giá trị Result 100 |
| Mong đợi | HTTP 200, `released[0] = 100`; status Finalized; giá trị Result **vẫn `10.5`** |
| Kết quả thực tế | **Fail** (run-1, run-2): `release must not rewrite the stored result value expected:<[10.5]> but was:<[10]>`. Xem mục 4 |
| Minh chứng | `#TC_I05_A05_bulk_storedValueMorePreciseThanDisplay_valueUnchanged`; Surefire XML run-1/run-2 |

### TC_I05_B01 — Duyệt đơn: token hiện hành → được duyệt
| Trường | Nội dung |
|---|---|
| Mã test / luồng | TC_I05_B01 · I05-b · liên hệ U10 (`isStale` = false) |
| Mục tiêu / đường | releaseAnalysis → kiểm trạng thái → rejectIfStale → isStale = false → persistSingleAnalysis → persistdata |
| Điểm vào / thật–mock | MockMvc → Controller thật; Service, DAO, PostgreSQL thật |
| Dữ liệu / tiền điều kiện | Analysis 100 chờ duyệt; token = `lastupdated` hiện tại (epoch millis) |
| Thao tác | POST `analysis/100/release` với giá trị `10.5` và token hiện hành → đọc lại Analysis 100, Result 100 |
| Mong đợi | HTTP 200, `analysisId = 100`, `outcome = released`; status Finalized, có `released_date`; giá trị `10.5` |
| Kết quả thực tế | Pass (run-1, run-2) |
| Minh chứng | `#TC_I05_B01_single_currentToken_isReleased` |

### TC_I05_B02 — Duyệt đơn: token cũ 1 ms → HTTP 409 `stale`, dữ liệu không đổi
| Trường | Nội dung |
|---|---|
| Mã test / luồng | TC_I05_B02 · I05-b · U10 (`isStale` = true) |
| Mục tiêu / đường | rejectIfStale → isStale = true → 409, không tới persistdata. BVA: token server − 1 ms |
| Điểm vào / thật–mock | Như B01 |
| Dữ liệu / tiền điều kiện | Analysis 100 chờ duyệt; token = `lastupdated` − 1 |
| Thao tác | POST `analysis/100/release` với token cũ → đọc lại snapshot 100, đếm `history` |
| Mong đợi | HTTP 409, `error = stale`, `analysisId = 100`, `analysisLastupdated` = token server; snapshot không đổi; status vẫn Technical Acceptance; số dòng `history` tăng (audit, đánh giá riêng) |
| Kết quả thực tế | Pass (run-1, run-2) |
| Minh chứng | `#TC_I05_B02_single_tokenOneMsOlder_returns409Stale_andDataUnchanged` |

### TC_I05_B03 — Duyệt đơn không áp điều kiện Clear của bulk
| Trường | Nội dung |
|---|---|
| Mã test / luồng | TC_I05_B03 · I05-b · đối chứng với A02 |
| Mục tiêu / đường | Analysis 102 bị bulk bỏ qua (A02), nhưng endpoint đơn không có allClear nên được duyệt khi token hiện hành |
| Điểm vào / thật–mock | Như B01 |
| Dữ liệu / tiền điều kiện | Analysis 102 (25.0, không Clear) chờ duyệt; token hiện hành |
| Thao tác | POST `analysis/102/release` với giá trị `25.0` → đọc lại 102 |
| Mong đợi | HTTP 200, `outcome = released`; status Finalized; giá trị `25.0` |
| Kết quả thực tế | Pass (run-1, run-2) |
| Minh chứng | `#TC_I05_B03_single_doesNotApplyAllClear_abnormalRowIsReleasedWithCurrentToken` |

### TC_I05_B04 — Duyệt đơn: Analysis đã duyệt → HTTP 409 `notAwaitingValidation`
| Trường | Nội dung |
|---|---|
| Mã test / luồng | TC_I05_B04 · I05-b · ca sai trạng thái (docx cho phép bổ sung) |
| Mục tiêu / đường | Kiểm trạng thái chạy trước rejectIfStale: Analysis không còn chờ duyệt → 409, kể cả khi token đã cũ |
| Điểm vào / thật–mock | Như B01 |
| Dữ liệu / tiền điều kiện | Analysis 100 được duyệt bằng một request đầu (token hiện hành) |
| Thao tác | POST lần 2 với cùng token → đọc lại snapshot 100 |
| Mong đợi | Lần 1: 200. Lần 2: HTTP 409, `error = notAwaitingValidation`; snapshot sau lần 2 bằng snapshot sau lần 1 |
| Kết quả thực tế | Pass (run-1, run-2) |
| Minh chứng | `#TC_I05_B04_single_alreadyReleased_returns409NotAwaitingValidation` |

### Đối chiếu 6 kịch bản bắt buộc (`team/integration/scenarios.md`)
| Kịch bản | Ca |
|---|---|
| I05-a: nhóm đủ Clear, token khớp → duyệt | A01 |
| I05-a: có dòng không Clear → notClear | A02 |
| I05-a: token khác server → stale | A03 |
| I05-a: bulk trộn được phép/bị chặn | A04 |
| I05-b: token hiện hành → duyệt, đọc lại trạng thái | B01 |
| I05-b: token cũ → 409/stale, dữ liệu không đổi | B02 |
| Bổ sung | A05 (phát hiện), B03 (đối chứng allClear), B04 (sai trạng thái) |

## 4. Phát hiện — TC_I05_A05

- **Hành vi thực tế:** khi giá trị Result đang lưu có nhiều chữ số thập phân hơn `result.significant_digits`, `POST /rest/AccessionValidation/release-clear` ghi đè giá trị đã làm tròn để hiển thị xuống DB (`10.5` → `10`).
- **Yêu cầu mong đợi:** duyệt chỉ đổi trạng thái (Finalized, `released_date`) và ghi chú; không được làm đổi giá trị kết quả mà người dùng chưa sửa.
- **Nguyên nhân (đọc source):** `releaseAllClear` nạp lại `serverRows` (1070). Giá trị trong dòng đã được định dạng theo số chữ số (ResultsValidationUtility:1154, :1160). Dòng 1128 truyền chính `serverRows` vào `createUpdateList`, dòng 622 dựng Result từ giá trị đó, rồi `persistdata` lưu (`resultService.update` :88).
- **Điều kiện xảy ra:** chỉ khi giá trị lưu chính xác hơn số chữ số của Result (ví dụ giá trị nhập từ máy phân tích, hoặc số chữ số bị giảm sau khi đã nhập). Với dữ liệu nhập nhất quán (A01), giá trị được giữ nguyên.
- **Phạm vi test sẵn có:** test gốc `AccessionValidationBulkReleaseTest` không kiểm giá trị Result sau khi duyệt bulk; các test khác kiểm `10.5` đều gửi giá trị trong body của endpoint đơn.
- **Xử lý:** giữ Fail theo yêu cầu "giữ Fail/Error thay vì điền Pass"; không dùng `@Ignore`. Đã báo Lead. <Ghi quyết định của nhóm về cách ghi lượt All, nếu có.>

## 5. Bảng thật/mock

| Thành phần | Thật/Mock | Căn cứ | Ghi chú |
|---|---|---|---|
| `AccessionValidationRestController` | Thật | `TEAM_REAL_BEAN` trong maven.log | Điểm vào cả hai đường |
| `ResultsValidationUtility`, `ValidationSignals` | Thật | `TEAM_REAL_BEAN`; code tĩnh | `allClear`, `isClear`, `isStale` chạy thật, không mock tín hiệu |
| `ResultValidationService(Impl).persistdata` | Thật | `TEAM_REAL_BEAN` | |
| Analysis / Result / Sample / Note Service + DAO | Thật | `TEAM_REAL_BEAN` | |
| `UserService`, `RoleService`, `SystemUserService` | Thật | `TEAM_REAL_BEAN` | Quyền lab-unit gán qua `saveUserLabUnitRoles` |
| `DisplayListService` | Thật | PR #10; cấu hình chung | Cache test section làm mới sau fixture, khôi phục bằng `@AfterTransaction` (mục 7) |
| Service/DAO thông báo nội bộ | Thật | Smoke 29 loại bean (PR #10) | Ca I05 không assert nội dung thông báo |
| `FhirTransformService` → `FhirPersistanceServiceImpl` | Thật đến bước gửi | maven.log: `createUpdateFhirResourcesInFhirStore … localFhirClient is null` | Không có FHIR server trong môi trường test; lỗi được ghi log, không chặn duyệt (1143–1148). Đã xác minh lời gọi, **chưa** xác minh gửi FHIR |
| SMTP / SMS | <theo `team/integration/real-mock.md`> | | Ngoài hệ thống |
| PostgreSQL 14.4 (Testcontainers) | Thật | `summary.json` → `postgres_image` | DB riêng, port ngẫu nhiên |
| MockMvc / MockHttpSession | Hạ tầng mô phỏng request/session | | Không phải mock Service/DAO. Không xác nhận Security filter (xem mục 6) |

## 6. Đã kiểm và còn thiếu

- **Đã kiểm:** đủ 6 kịch bản bắt buộc của I05 cùng 3 ca bổ sung; mọi ca bị từ chối đều assert cả response và DB; audit được đánh giá riêng.
- **Còn thiếu:** nhánh `qcHold` của bulk (1131, dữ liệu 104 đã có nhưng chưa dùng); flag tắt → 403 `bulkReleaseDisabled` (1062–1064); body rỗng → 400 `noRows` (1066–1067); Security filter/phân quyền HTTP thật; gửi FHIR/SMTP/SMS thật.

## 7. Điều chỉnh fixture so với bản baseline (và lý do)

1. **Cache `DisplayListService`.** Từ PR #10, `DisplayListService` là bean thật, cache danh sách test section lúc khởi động context, trước khi fixture thêm `test_section` 1. Bộ lọc lab-unit của hàng chờ (Controller 270–271 → UserServiceImpl 190) vì vậy loại hết Analysis 100/102: lượt `I05-20261211T013129686Z-1` có 4/4 ca bulk hỏng với `analysis … is not in the served queue`. Sửa: gọi `refreshList(TEST_SECTION_ACTIVE / TEST_SECTION_INACTIVE)` sau khi nạp fixture và gọi lại trong `@AfterTransaction`, vì rollback không tự khôi phục cache. Không mock lại `DisplayListService`.
2. **`significant_digits`.** Result trong fixture gốc không liên kết `test_result` và không có `significant_digits`, nên hàng chờ hiển thị `10.5` thành `10`. Dữ liệu nhập thật luôn có hai trường này, nên fixture I05 đặt `test_result_id = 1`, `significant_digits = 1` (và `test_result.significant_digits = 1`). Assertion của A01 giữ nguyên. Tình huống lệch chữ số được giữ có chủ đích trong A05.

## 8. Sơ đồ I05 và đối chiếu graph

<Chèn `I05.svg` từ `openelis-graph-review-output.zip`. Bảng đối chiếu: cạnh → nguồn (Graphify gốc / đối chiếu source, file:dòng) → ca test đi qua cạnh. Đánh dấu cạnh bổ sung từ source, ví dụ `releaseAllClear → createUpdateList` (1128), `persistdata → analysisService.update` (:83).>

## Ghi chú số dòng

Số dòng ghi trong file đọc tại commit `b71ffd888` (team-main đã gồm PR #10). Docx chốt baseline `ab77c88bb`; số dòng của `ResultValidationServiceImpl` (83/88/110) lấy theo docx. Nếu số dòng giữa hai commit khác nhau, ghi theo `ab77c88bb`.
