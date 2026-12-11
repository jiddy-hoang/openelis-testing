# US11 CAPA Register — lượt chạy 11/12/2026

Lượt chạy `--member trung` trên OpenELIS 3.3.0 (image đã khóa), commit script
`12fba06a5242e1070e4af40d90c398aa06cad7f4`, working tree sạch, 1 worker,
retry=0. Kết quả: **3/3 Pass**.

| Ca        | Role                                  | Fixture                                                                                                       | Kết quả |
| --------- | ------------------------------------- | ------------------------------------------------------------------------------------------------------------- | ------- |
| TC_S11_01 | st_qa (QA Officer)                    | đích NCE-2026-00018 (…-QA, hạn 2027-06-30, Open); đối chứng NCE-2026-00019 (…-OTHER, hạn 2026-01-15, Overdue) | Pass    |
| TC_S11_02 | st_qa                                 | NCE-2026-00020; lọc trạng thái Completed và người phụ trách …-ABSENT                                          | Pass    |
| TC_S11_03 | st_users (User Account Administrator) | NCE-2026-00021                                                                                                | Pass    |

- Fixture: mỗi NCE gắn với một ca Pathology đầy đủ; st_admin báo cáo sự cố,
  st_reception thêm hành động khắc phục (admin và st_qa nhận 401 ở bước này).
  Người phụ trách mang mã lượt chạy riêng để không phụ thuộc dữ liệu khác.
- Lọc diễn ra trên UI (`#capa-assignee-filter`, `#capa-status-filter`); script
  kiểm tra nhãn trạng thái đã chọn trước khi đọc bảng.
- TC_S11_03: API sổ CAPA 403; đọc/ghi `/rest/NCECorrectiveAction` 401; st_qa
  xác nhận bản ghi gốc còn và không có bản ghi giả mạo
  (`TC_S11_03-authorization-check.json`).
