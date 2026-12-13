# US05: kết quả chạy (Vân)

Ngày 12/12/2026, chạy bằng runner của nhóm trên bộ image OpenELIS 3.3.0. Lượt
chạy `20261212T194253016466Z-US05`. Commit script:
`25276eececd9a6787ca5f5944a39a4293524943d`. Working tree sạch ở đầu lượt chạy;
một worker, retry=0.

| Phạm vi    |          Kết quả | Thời lượng Playwright |
| ---------- | ---------------: | --------------------: |
| US05: 5 ca | 3/5 Pass, 2 Fail |            106.0 giây |

Thư mục có `summary.json`, `junit.xml`, `cases.json` và ảnh kết quả cuối đại
diện. `cases.json` ánh xạ mã ca, file/dòng script, kết quả, ID fixture và ảnh.
Script: `team/system/tests/S05-validation.spec.ts`; helper riêng:
`team/system/support/van.ts`.

Report: `junit.xml` và `summary.json` (commit, image, trạng thái source) trong
cùng thư mục; ảnh kết quả cuối theo mã ca.

## Bảng liên hệ

| TC        | Tên test                                                              | Script:dòng                | Kết quả | Tài khoản/quyền (không mật khẩu)                                                                                                                                      | Fixture/ID                                                  | Minh chứng                                        | Cleanup                                                                                                                               | Lỗi/giới hạn                                                                                                                                                                                      |
| --------- | --------------------------------------------------------------------- | -------------------------- | ------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------- | ------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| TC_S05_01 | TC_S05_01 duyệt riêng một kết quả hợp lệ                              | S05-validation.spec.ts:21  | passed  | validation (+ profile trong helper: attachJson, openValidation, prepareAwaitingValidation, queueRows, releaseOneThroughUI)                                            | labNumber=DEV01260000000000048; patientId=42; analysisId=29 | TC_S05_01.png, TC_S05_01-before.png               | Không dọn: ca tự tạo bệnh nhân và mẫu riêng (ID ở cột Fixture/ID), giữ trên DB local để đối chiếu; không reset DB hay xóa hồ sơ khác. | Không phát hiện lỗi trong phạm vi ca.                                                                                                                                                             |
| TC_S05_02 | TC_S05_02 duyệt hàng loạt chỉ nhóm Clear, nhóm bị chặn vẫn chờ        | S05-validation.spec.ts:60  | passed  | validation (+ profile trong helper: attachJson, openValidation, prepareAwaitingValidation, queueRows)                                                                 | labNumber=DEV01260000000000050; patientId=44                | TC_S05_02.png, TC_S05_02-before.png               | Không dọn: ca tự tạo bệnh nhân và mẫu riêng (ID ở cột Fixture/ID), giữ trên DB local để đối chiếu; không reset DB hay xóa hồ sơ khác. | Không phát hiện lỗi trong phạm vi ca.                                                                                                                                                             |
| TC_S05_03 | TC_S05_03 dữ liệu đã đổi sau khi tải trang bị từ chối (stale)         | S05-validation.spec.ts:126 | passed  | results, validation (+ profile trong helper: attachJson, openValidation, prepareAwaitingValidation, queueRows)                                                        | labNumber=DEV01260000000000051; patientId=45                | TC_S05_03.png                                     | Không dọn: ca tự tạo bệnh nhân và mẫu riêng (ID ở cột Fixture/ID), giữ trên DB local để đối chiếu; không reset DB hay xóa hồ sơ khác. | Không phát hiện lỗi trong phạm vi ca.                                                                                                                                                             |
| TC_S05_04 | TC_S05_04 Results không được duyệt kết quả                            | S05-validation.spec.ts:204 | failed  | results, validation (+ profile trong helper: attachJson, describeResponse, postRelease, prepareAwaitingValidation, queueRows)                                         | labNumber=DEV01260000000000052; patientId=46; analysisId=34 | TC_S05_04.png, TC_S05_04-authorization-check.json | Không dọn: ca tự tạo bệnh nhân và mẫu riêng (ID ở cột Fixture/ID), giữ trên DB local để đối chiếu; không reset DB hay xóa hồ sơ khác. | FAIL (phát hiện): yêu cầu duyệt analysis 34 (mẫu DEV01260000000000052) từ tài khoản Results trả HTTP 200, outcome=released, mẫu rời hàng chờ; mong đợi 401/403. Xem mục Phát hiện.                |
| TC_S05_05 | TC_S05_05 Validation của lab unit khác không thấy và không duyệt được | S05-validation.spec.ts:268 | failed  | validation, validation_other (+ profile trong helper: attachJson, describeResponse, openValidation, postRelease, prepareAwaitingValidation, queueResponse, queueRows) | labNumber=DEV01260000000000053; patientId=47; analysisId=35 | TC_S05_05.png, TC_S05_05-authorization-check.json | Không dọn: ca tự tạo bệnh nhân và mẫu riêng (ID ở cột Fixture/ID), giữ trên DB local để đối chiếu; không reset DB hay xóa hồ sơ khác. | FAIL (phát hiện): yêu cầu duyệt analysis 35 (mẫu DEV01260000000000053) từ Validation của lab unit khác trả HTTP 200, outcome=released, mẫu rời hàng chờ; mong đợi 401/403/404. Xem mục Phát hiện. |

## Phát hiện và giới hạn

### Endpoint duyệt đơn không kiểm Role Validation và lab unit

- Hành vi thực tế:
  `POST /api/OpenELIS-Global/rest/AccessionValidation/analysis/{id}/release` từ
  tài khoản Results, hoặc từ tài khoản Validation thuộc lab unit khác, trả HTTP
  200 `{"outcome":"released"}`. Sau yêu cầu mẫu rời hàng chờ duyệt
  (`awaitingValidationAfterAttempt = 0`).
- Yêu cầu mong đợi: bị từ chối (401/403; thêm 404 cho lab unit khác) và mẫu vẫn
  chờ duyệt.
- Đối chứng: yêu cầu cùng dạng từ đúng Role Validation cũng được chấp nhận, nên
  khác biệt nằm ở kiểm quyền của endpoint, không nằm ở dữ liệu gửi.
- Biểu hiện trong bộ này (cùng một nguyên nhân gốc): TC_S05_04 (mẫu
  DEV01260000000000052, analysis 34); TC_S05_05 (mẫu DEV01260000000000053,
  analysis 35).
- Xử lý: giữ Fail theo yêu cầu của đề; không đổi Expected, không thêm quyền
  admin cho tài khoản hạn chế. Chứng cứ: `*-authorization-check.json` và ảnh
  trong thư mục này.
- Liên hệ Integration: I05 gọi qua MockMvc, không qua lớp phân quyền HTTP thật,
  nên chưa phát hiện điều này; mục đó đã ghi trong phần chưa kiểm của I05.
