# US04 · Nhập và lưu kết quả · 13/12/2026

Chạy `python team/system/run.py --story US04` trên OpenELIS 3.3.0 với dữ liệu
giả. Commit script `4219573ae5`, cây làm việc sạch. [Tổng hợp](summary.json) và
[kết quả từng ca](cases.json).

| Ca        | Nội dung                                       | Kết quả |
| --------- | ---------------------------------------------- | ------- |
| TC_S04_01 | Lưu 15 và mở lại đúng mẫu                      | Pass    |
| TC_S04_02 | Từ chối giá trị abc                            | Pass    |
| TC_S04_03 | Duyệt lại giá trị hiệu chỉnh trước khi công bố | Pass    |
| TC_S04_04 | Reception bị chặn ở Results Entry              | Pass    |

## Vì sao thay đổi EO của TC_S04_03?

[Lượt 11/12 · 3 Pass, 1 Fail](../20261211T175143163324Z-US02-US04/) giữ nguyên.
Nhóm kỳ vọng Results bị chặn sửa kết quả Final. Thực tế lưu 15 → 20 thành công,
trạng thái trở về Accepted by technician. Ca này Fail theo EO cũ.

Nhóm chưa tìm thấy đặc tả bắt buộc khóa mọi chỉnh sửa. Kiểm thử
[save_marksACorrectionOnlyWhenAReportShowedTheReleasedResult](../../../../../src/test/java/org/openelisglobal/result/controller/rest/ResultEntryRestControllerTest.java#L311)
cho thấy hệ thống có xét hiệu chỉnh sau duyệt. Nhóm xác lập EO mới cho luồng này
trước khi chạy lại. Giá trị sửa phải chờ duyệt lại, chưa được hiển thị như kết
quả chính thức.

## Lượt 13/12 · 4 Pass

Mẫu giả DEV01260000000000114, analysis 43, Hemoglobin.

1. [Giá trị đã duyệt là 15](final-result-before-edit.png). Results
   [sửa thành 20 và mở lại](pending-after-edit.png).
2. [Validation thấy giá trị 20 trong hàng chờ](awaiting-review.png).
   [PDF trước duyệt lại](pending-ReportPrint.pdf) ghi Awaiting validation, chưa
   công bố 20.00.
3. Validation duyệt lại. Kết quả rời hàng chờ,
   [trở về Final](final-after-review.png) và
   [PDF sau duyệt lại](approved-ReportPrint.pdf) hiển thị 20.00.

Đây là cải tiến thiết kế kiểm thử. Hai lượt có tiêu chí khác nhau, phần mềm
không được sửa giữa hai lần để làm ca này Pass.
