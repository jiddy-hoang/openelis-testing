# US06: kết quả chạy (Vân)

Ngày 12/12/2026, chạy bằng runner của nhóm trên bộ image OpenELIS 3.3.0. Lượt
chạy `20261212T194444280451Z-US06`. Commit script:
`25276eececd9a6787ca5f5944a39a4293524943d`. Working tree sạch ở đầu lượt chạy;
một worker, retry=0.

| Phạm vi    |          Kết quả | Thời lượng Playwright |
| ---------- | ---------------: | --------------------: |
| US06: 4 ca | 4/4 Pass, 0 Fail |             79.1 giây |

Thư mục có `summary.json`, `junit.xml`, `cases.json` và ảnh kết quả cuối đại
diện. `cases.json` ánh xạ mã ca, file/dòng script, kết quả, ID fixture và ảnh.
Script: `team/system/tests/S06-reports.spec.ts`; helper riêng:
`team/system/support/van.ts`.

Report: `junit.xml` và `summary.json` (commit, image, trạng thái source) trong
cùng thư mục; ảnh kết quả cuối theo mã ca.

## Bảng liên hệ

| TC        | Tên test                                                      | Script:dòng             | Kết quả | Tài khoản/quyền (không mật khẩu)                                                                             | Fixture/ID                                   | Minh chứng                                                                               | Cleanup                                                                                                                               | Lỗi/giới hạn                                                                                                                                                                                                         |
| --------- | ------------------------------------------------------------- | ----------------------- | ------- | ------------------------------------------------------------------------------------------------------------ | -------------------------------------------- | ---------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| TC_S06_01 | TC_S06_01 xuất báo cáo cho mẫu đã duyệt đúng nội dung         | S06-reports.spec.ts:20  | passed  | reports (+ profile trong helper: generatePatientReport, prepareAwaitingValidation, releaseThroughValidation) | labNumber=DEV01260000000000054; patientId=48 | TC_S06_01.png, TC_S06_01-validated-ReportPrint_pdf.pdf                                   | Không dọn: ca tự tạo bệnh nhân và mẫu riêng (ID ở cột Fixture/ID), giữ trên DB local để đối chiếu; không reset DB hay xóa hồ sơ khác. | Không phát hiện lỗi trong phạm vi ca.                                                                                                                                                                                |
| TC_S06_02 | TC_S06_02 mã mẫu không tồn tại không tạo báo cáo kết quả      | S06-reports.spec.ts:53  | passed  | reception, reports (+ profile trong helper: generatePatientReport)                                           | TODO                                         | TC_S06_02.png, TC_S06_02-missing-ReportPrint_pdf.pdf                                     | Không dọn: ca tự tạo bệnh nhân và mẫu riêng (ID ở cột Fixture/ID), giữ trên DB local để đối chiếu; không reset DB hay xóa hồ sơ khác. | Không phát hiện lỗi trong phạm vi ca.                                                                                                                                                                                |
| TC_S06_03 | TC_S06_03 mẫu chưa duyệt không để lộ kết quả trong báo cáo    | S06-reports.spec.ts:84  | passed  | reports (+ profile trong helper: generatePatientReport, prepareAwaitingValidation)                           | labNumber=DEV01260000000000056; patientId=49 | TC_S06_03.png, TC_S06_03-unvalidated-ReportPrint_pdf.pdf                                 | Không dọn: ca tự tạo bệnh nhân và mẫu riêng (ID ở cột Fixture/ID), giữ trên DB local để đối chiếu; không reset DB hay xóa hồ sơ khác. | Không phát hiện lỗi trong phạm vi ca.                                                                                                                                                                                |
| TC_S06_04 | TC_S06_04 tài khoản quản trị người dùng không được mở báo cáo | S06-reports.spec.ts:112 | passed  | reports, users (+ profile trong helper: attachJson, generatePatientReport, prepareAwaitingValidation)        | labNumber=DEV01260000000000057; patientId=50 | TC_S06_04.png, TC_S06_04-control-ReportPrint_pdf.pdf, TC_S06_04-authorization-check.json | Không dọn: ca tự tạo bệnh nhân và mẫu riêng (ID ở cột Fixture/ID), giữ trên DB local để đối chiếu; không reset DB hay xóa hồ sơ khác. | Đạt với giới hạn: tài khoản users gọi lại ReportPrint nhận HTTP 200 text/html, không phải PDF. Ca xác nhận không nhận được file báo cáo; nội dung trang HTML chưa được kiểm nên chưa khẳng định đó là trang từ chối. |

## Phát hiện và giới hạn

Không có lỗi chức năng trong 4 ca. Giới hạn của TC_S06_04: tài khoản users nhận
HTTP 200 text/html khi gọi lại ReportPrint (không phải PDF).
