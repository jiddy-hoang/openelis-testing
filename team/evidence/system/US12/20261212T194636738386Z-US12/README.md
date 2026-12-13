# US12: kết quả chạy (Vân)

Ngày 12/12/2026, chạy bằng runner của nhóm trên bộ image OpenELIS 3.3.0. Lượt
chạy `20261212T194636738386Z-US12`. Commit script:
`25276eececd9a6787ca5f5944a39a4293524943d`. Working tree sạch ở đầu lượt chạy;
một worker, retry=0.

| Phạm vi    |          Kết quả | Thời lượng Playwright |
| ---------- | ---------------: | --------------------: |
| US12: 2 ca | 1/2 Pass, 1 Fail |             41.2 giây |

Thư mục có `summary.json`, `junit.xml`, `cases.json` và ảnh kết quả cuối đại
diện. `cases.json` ánh xạ mã ca, file/dòng script, kết quả, ID fixture và ảnh.
Script: `team/system/tests/S12-journey.spec.ts`; helper riêng:
`team/system/support/van.ts`.

Report: `junit.xml` và `summary.json` (commit, image, trạng thái source) trong
cùng thư mục; ảnh kết quả cuối theo mã ca.

## Bảng liên hệ

| TC        | Tên test                                                                | Script:dòng            | Kết quả | Tài khoản/quyền (không mật khẩu)                                                                                                                                                                                                  | Fixture/ID                                                  | Minh chứng                                           | Cleanup                                                                                                                               | Lỗi/giới hạn                                                                                                                                                                                                                                                                                                  |
| --------- | ----------------------------------------------------------------------- | ---------------------- | ------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------- | ---------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| TC_S12_01 | TC_S12_01 một mẫu đi hết Reception, Results, Validation, Reports        | S12-journey.spec.ts:21 | passed  | reception, reports, results, validation (+ profile trong helper: enterResultThroughUI, generatePatientReport, openValidation, prepareSamplesThroughUI, queueRows, releaseOneThroughUI)                                            | labNumber=DEV01260000000000058; patientId=51                | TC_S12_01.png, TC_S12_01-journey-ReportPrint_pdf.pdf | Không dọn: ca tự tạo bệnh nhân và mẫu riêng (ID ở cột Fixture/ID), giữ trên DB local để đối chiếu; không reset DB hay xóa hồ sơ khác. | Không phát hiện lỗi trong phạm vi ca.                                                                                                                                                                                                                                                                         |
| TC_S12_02 | TC_S12_02 chuyển giao sai quyền bị chặn, hành trình đúng quyền vẫn xong | S12-journey.spec.ts:83 | failed  | reception, reports, results, validation (+ profile trong helper: attachJson, describeResponse, enterResultThroughUI, generatePatientReport, openValidation, postRelease, prepareSamplesThroughUI, queueRows, releaseOneThroughUI) | labNumber=DEV01260000000000059; patientId=52; analysisId=40 | TC_S12_02.png, TC_S12_02-authorization-check.json    | Không dọn: ca tự tạo bệnh nhân và mẫu riêng (ID ở cột Fixture/ID), giữ trên DB local để đối chiếu; không reset DB hay xóa hồ sơ khác. | FAIL (phát hiện): yêu cầu duyệt analysis 40 (mẫu DEV01260000000000059) từ tài khoản Results trả HTTP 200, outcome=released, mẫu rời hàng chờ; mong đợi 401/403. Xem mục Phát hiện. Ca dừng sớm sau khi ghi chứng cứ nên phần hành trình đúng quyền vẫn xong không chạy ở ca này; phần đó được TC_S12_01 kiểm. |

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
- Biểu hiện trong bộ này (cùng một nguyên nhân gốc): TC_S12_02 (mẫu
  DEV01260000000000059, analysis 40).
- Xử lý: giữ Fail theo yêu cầu của đề; không đổi Expected, không thêm quyền
  admin cho tài khoản hạn chế. Chứng cứ: `*-authorization-check.json` và ảnh
  trong thư mục này.
- Liên hệ Integration: I05 gọi qua MockMvc, không qua lớp phân quyền HTTP thật,
  nên chưa phát hiện điều này; mục đó đã ghi trong phần chưa kiểm của I05.
