# US09 Pathology — lượt chạy 11/12/2026

Lượt chạy `--member trung` trên OpenELIS 3.3.0 (image đã khóa), commit script
`12fba06a5242e1070e4af40d90c398aa06cad7f4`, working tree sạch, 1 worker,
retry=0. Kết quả: **3/3 Pass**.

| Ca        | Role                             | Fixture (lab / case ID)                          | Kết quả |
| --------- | -------------------------------- | ------------------------------------------------ | ------- |
| TC_S09_01 | st_pathology (Pathology)         | đích DEV…095 / 44, đối chứng DEV…097 / 45        | Pass    |
| TC_S09_02 | st_pathology                     | đã tìm DEV…099 / 46; mã ST…NOMATCH, ID 987654321 | Pass    |
| TC_S09_03 | st_cytology (không có Pathology) | DEV…101 / 47                                     | Pass    |

- Fixture: ca Histopathology (program 8, test 322, mẫu Histopathology
  specimen) do st_reception tạo đầy đủ sample item và analysis qua API order.
  Hành động được kiểm thử (lọc, mở chi tiết, tải lại) đi qua UI.
- TC_S09_02: caseView của ID không tồn tại trả HTTP 500 (không phải 404); UI
  không hiện ca khác và không báo thành công.
- TC_S09_03: caseView 404, dashboard 200 nhưng không có ca; UI không hiện mã ca
  hay tên bệnh nhân.

`cases.json` ánh xạ mã ca, dòng script, fixture và ảnh; `summary.json` là của
cả lượt chạy (9 test) kèm `caseIds` riêng của US này.
