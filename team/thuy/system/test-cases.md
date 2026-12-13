# System Test — US01 và US03 (Thúy, reviewer Uyên)

- Ứng dụng: OpenELIS **3.3.0** bản phát hành, image khóa trong
  `team/runtime/images.lock.json`, chạy local tại `https://localhost:18443/`.
- Công cụ: Playwright 1.58.2, Chromium headless, runner `team/system` (một
  worker, retry=0, trace/video tắt).
- Commit script: US01 `2b7a18e47`, chỉnh ảnh minh chứng TC_S03_04 `e99d78468`;
  nền `team-main` `fa4e3e3ff`.
- Lượt chạy chính thức: `python team/system/run.py --member thuy`, lượt
  `20261212T122352265104Z-US01-US03`, **7/7 Pass**, source sạch. Minh chứng:
  `team/evidence/system/US01-US03/20261212T122352265104Z-US01-US03/`.
- Traceability: Role → US → TC → script → report như bảng dưới. Kỹ thuật: EC (dữ
  liệu hợp lệ / thiếu trường bắt buộc), bảng quyết định cho quyền (đúng Role /
  sai Role), kiểm tra trước–sau cho thay đổi trạng thái.

## US01 — Global Administrator quản trị một mục danh mục thử

Mục danh mục được chọn: **Panel trong Test Catalog** (Admin → Test Catalog →
Panels). Docs ghi chung "mục danh mục thử" nên chọn Panel vì có tên bắt buộc (≤
20 ký tự) và mô tả (≤ 60), màn hình `/MasterListsPage/...` chỉ cho Global
Administrator và API `/rest/test-catalog` yêu cầu ADMIN. Panel mới luôn ở trạng
thái không hoạt động khi chưa có test thành viên nên không ảnh hưởng màn hình
nghiệp vụ hay danh mục dùng chung.

Script: `team/system/tests/S01-test-catalog.spec.ts`.

| Trường                   | TC_S01_01 Thêm và sửa hợp lệ                                                                                                                               | TC_S01_02 Thiếu trường bắt buộc                                                                                                            | TC_S01_03 Sai quyền                                                                                                                                                            |
| ------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Role / tài khoản         | `st_admin` (Global Administrator)                                                                                                                          | `st_admin`                                                                                                                                 | `st_reception` (Reception, Hematology); `st_admin` chỉ để tạo fixture và đọc lại                                                                                               |
| Dữ liệu / tiền điều kiện | Run ID riêng; panel đối chứng `ST-<run>-CT` tạo qua API admin (201 = mới, do ca sở hữu)                                                                    | Run ID riêng; mô tả `ST <run> khong ten`                                                                                                   | Panel đối chứng `ST-<run>-CT` tạo qua API admin; tên thử `ST-<run>-03` chưa tồn tại                                                                                            |
| Thao tác (UI thật)       | Panels → Add Panel → nhập `ST-<run>-01` + mô tả → Save; mở lại danh sách tìm theo tên → mở panel → sửa mô tả → Save → tải lại                              | Panels → Add Panel → để trống tên, nhập mô tả → Save; gọi thêm backend tạo panel tên rỗng                                                  | Reception mở thẳng URL editor của panel đối chứng; gọi backend đọc / sửa / tạo panel bằng phiên + CSRF của Reception                                                           |
| Mong đợi                 | Danh sách tìm thấy đúng 1 dòng; tên và mô tả mới còn sau tải lại; API đọc lại đúng tên/mô tả, vẫn không hoạt động, chỉ 1 panel tên đó; đối chứng không đổi | Báo "A panel name is required."; vẫn ở trang tạo mới; không có request ghi; backend trả 422; không có panel tên rỗng hay mang mô tả của ca | UI hiện hộp thoại "Access Denied", không có form panel, không hiện tên đối chứng; đọc/sửa/tạo trả 401/403, không lộ dữ liệu; đối chứng không đổi; không có panel `ST-<run>-03` |
| Kết quả thực tế          | **Pass**                                                                                                                                                   | **Pass** (backend 422)                                                                                                                     | **Pass** — read/edit/create đều **403**                                                                                                                                        |
| Minh chứng               | `US01/cases.json`, `TC_S01_01-panel-found-in-list.png`, `TC_S01_01-panel-edited-after-reload.png`                                                          | `TC_S01_02-missing-panel-name.png`, `checks.blank-name-check.json`                                                                         | `TC_S01_03-reception-admin-url-denied.png`, `checks.authorization-check.json`, `checks.ui-observation.json`                                                                    |

## US03 — Reception tiếp nhận và tìm lại mẫu

Script mẫu `team/system/tests/S03-reception.spec.ts` (nền chung); phần của Thúy:
chạy lại, giải thích và sửa ảnh minh chứng TC_S03_04 (chỉ cách chụp, không đổi
assertion nghiệp vụ).

| Trường           | TC_S03_01 Tiếp nhận hợp lệ                                                 | TC_S03_02 Thiếu bệnh nhân                                       | TC_S03_03 Không có kết quả                           | TC_S03_04 Sai quyền                                                            |
| ---------------- | -------------------------------------------------------------------------- | --------------------------------------------------------------- | ---------------------------------------------------- | ------------------------------------------------------------------------------ |
| Role / tài khoản | `st_reception`                                                             | `st_reception`                                                  | `st_reception`                                       | `st_reports` (Reports); `st_reception` tạo đối chứng                           |
| Dữ liệu          | Bệnh nhân giả lập national ID `ST…`, Whole Blood + Hemoglobin (Hematology) | Mã accession do ứng dụng sinh, không lưu                        | Mã đúng định dạng đã sinh nhưng chưa lưu             | Đơn đối chứng tạo qua UI Reception; mã mới để thử ghi                          |
| Thao tác         | Tạo bệnh nhân + chọn mẫu/xét nghiệm → Save and exit → mở lại đúng mã       | Chọn mẫu/xét nghiệm, bỏ bệnh nhân                               | Tìm mã ở ô barcode                                   | Reports mở URL tiếp nhận; gửi yêu cầu ghi hợp lệ bằng phiên + CSRF của Reports |
| Mong đợi         | 1 đơn `ENTERED` đúng bệnh nhân và xét nghiệm, còn sau tải lại              | Chỉ dẫn thiếu bệnh nhân; hai nút lưu bị khóa; API 404 cho mã đó | "Order not found"; không chọn bệnh nhân nào; API 404 | UI "Access Denied"; backend 401/403; mã thử không được tạo                     |
| Kết quả thực tế  | **Pass**                                                                   | **Pass**                                                        | **Pass**                                             | **Pass** — backend **401**                                                     |
| Minh chứng       | `US03/cases.json`, `TC_S03_01-persisted-order-reopened.png`                | `TC_S03_02-missing-required-patient.png`                        | `TC_S03_03-unknown-order.png`                        | `TC_S03_04-reports-intake-denied.png`, `checks.authorization-check.json`       |

## Quan sát / giới hạn

1. **Menu quản trị hiện với Reception.** Khi Reception mở URL quản trị, menu bên
   trái vẫn liệt kê mục Admin (Test Catalogue Management, Panel Editor, User
   Management…) dù nội dung bị chặn bằng hộp thoại và backend trả 403
   (`ui-observation.json`: `adminMenuVisible: true`). Không làm TC_S01_03 Fail
   vì Expected là không đọc/sửa được dữ liệu quản trị; ghi nhận như điểm lộ cấu
   trúc menu.
2. **Mã từ chối không thống nhất.** API quản trị trả **403** cho Reception, còn
   API tiếp nhận `/rest/SamplePatientEntry` trả **401** cho Reports đang đăng
   nhập hợp lệ (403 đúng nghĩa hơn). Expected chấp nhận 401/403 và không có dữ
   liệu được ghi.
3. **Ảnh hộp thoại Access Denied.** Overlay `react-confirm-alert` hiện dần từ
   opacity 0, nên ảnh chụp toàn trang lúc đầu trống dù assertion đã thấy chữ
   "Access Denied". Đã chụp lại khung nhìn với `animations: "disabled"` và kiểm
   tra thêm nút OK; áp dụng cho TC_S01_03 và TC_S03_04 (pilot US03 cũ có ảnh
   trống).
4. Dữ liệu giả (panel `ST-…`, bệnh nhân national ID `ST…`) được giữ trên DB
   local để đối chiếu; không xóa hồ sơ, reset DB hay volume. Panel do US01 tạo
   đều không hoạt động.
5. Kết quả trên image phát hành 3.3.0, không phải bản build từ sửa đổi Java của
   nhóm.
