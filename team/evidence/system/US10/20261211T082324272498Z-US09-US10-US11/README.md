# US10 Cytology — lượt chạy 11/12/2026

Lượt chạy `--member trung` trên OpenELIS 3.3.0 (image đã khóa), commit script
`12fba06a5242e1070e4af40d90c398aa06cad7f4`, working tree sạch, 1 worker,
retry=0. Kết quả: **3/3 Pass**.

| Ca        | Role                             | Fixture (lab / case ID)                          | Kết quả |
| --------- | -------------------------------- | ------------------------------------------------ | ------- |
| TC_S10_01 | st_cytology (Cytology)           | đích DEV…103 / 48, đối chứng DEV…105 / 49        | Pass    |
| TC_S10_02 | st_cytology                      | đã tìm DEV…107 / 50; mã ST…NOMATCH, ID 987654321 | Pass    |
| TC_S10_03 | st_pathology (không có Cytology) | DEV…109 / 51                                     | Pass    |

- Fixture: ca Cytology (program 5, test fixture "ST Cytology smear" trong
  section Cytology, mẫu Fluid) do st_reception tạo đầy đủ sample item và
  analysis qua API order. Hành động được kiểm thử (lọc, mở chi tiết, tải lại) đi
  qua UI.
- TC_S10_02: caseView của ID không tồn tại trả HTTP 500 (không phải 404); UI
  không hiện ca khác và không báo thành công.
- TC_S10_03: caseView 404, dashboard 200 nhưng không có ca; UI không hiện mã ca
  hay tên bệnh nhân.

`cases.json` ánh xạ mã ca, dòng script, fixture và ảnh; `summary.json` là của cả
lượt chạy (9 test) kèm `caseIds` riêng của US này.

Catalog baseline không có test nào thuộc section Cytology, nên fixture tạo một
test riêng "ST Cytology smear" (idempotent, st_admin qua `/rest/TestAdd`, chỉ
tạo nếu chưa có). Đây là dữ liệu kiểm thử, không phải thay đổi code.
