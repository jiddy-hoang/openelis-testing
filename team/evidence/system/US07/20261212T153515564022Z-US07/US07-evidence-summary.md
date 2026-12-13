# US07 Audit Trail - Tóm tắt kết quả System Test

- Người thực hiện: Tùng
- Script: `team/system/tests/S07-audit-trail.spec.ts` (3 ca)
- Lượt chạy: `20261212T153515564022Z-US07`
- Commit script: `cee4f8888b619ef8dbb14ad87c11213bacf658d2` —
  `sourceDirty = true` theo summary.json (giải thích ở mục "Giới hạn của lượt
  chạy")
- Image: OpenELIS 3.3.0 phát hành sẵn (không phải bản triển khai Java của nhóm);
  `imageLockSha256`
  `81fc3b5fd1763b08ddd9e27ea2fb5c22194649482b2c17c00a0b5c7b618eb1bf`, digest
  từng container trong summary.json
- Tài khoản: `st_reception` (tạo fixture), `st_audit` (Role Audit Trail),
  `st_results` (Role Results), `st_admin` (chỉ để đối chứng chẩn đoán)

## Kết quả

| Mã ca                              | Kết quả  | Tóm tắt                                                                        |
| ---------------------------------- | -------- | ------------------------------------------------------------------------------ |
| TC_S07_01 Lịch sử đúng mẫu         | **Fail** | `st_audit` không mở được Audit Trail (UI Access Denied) và API trả 403         |
| TC_S07_02 Không có lịch sử phù hợp | **Fail** | Cùng nguyên nhân: không mở được trang tìm kiếm                                 |
| TC_S07_03 Sai quyền lịch sử        | **Pass** | Results bị Access Denied ở UI; API xem 401, xuất CSV/PDF 403; không lộ dữ liệu |

Tổng: 1 Pass, 2 Fail trên 3 ca. Không có Skipped, retry = 0.

## Expected / Actual

**Căn cứ Expected (yêu cầu nhóm xác lập, thiếu SRS):** Role Audit Trail (ID 11,
"Tra cứu lịch sử", US07) xem được lịch sử thay đổi của một mẫu. Expected được
chốt trước khi chạy và không đổi theo kết quả.

**TC_S07_01 / 02**

- Fixture (tạo qua UI Reception, national ID bắt đầu `ST`): TC_S07_01 mẫu A
  `DEV01260000000000019` và mẫu đối chứng B `DEV01260000000000020`; TC_S07_02
  mẫu có lịch sử `DEV01260000000000021` và mã đúng định dạng nhưng chưa lưu
  `DEV01260000000000022`; TC_S07_03 mẫu `DEV01260000000000023`.
- Actual: `st_audit` mở `/qa/qms/audit-trail?type=order` → Access Denied (ảnh
  `TC_S07_01-st_audit-access-denied.png`);
  `GET /rest/AuditTrailReport?accessionNumber=...` → 403.
- Các bước kiểm tra nội dung lịch sử (đúng thay đổi, người sửa, thứ tự, không
  lẫn mẫu B) **chưa thực hiện được** vì không vào được chức năng.

**TC_S07_03**

- Actual: `st_results` mở URL → Access Denied; `/rest/AuditTrailReport` → 401,
  `/exportCsv` → 403, `/exportPdf` → 403; phản hồi không chứa mã mẫu hay
  national ID.

## Nguyên nhân (từ mã nguồn và DB local, chỉ đọc)

Quyền truy cập Audit Trail bị kiểm tra ở ba nơi có điều kiện không đồng nhất:

1. **Frontend** — `frontend/src/App.jsx` (route `/qa/qms/audit-trail`, khoảng
   dòng 1242-1246 và 1326-1330): `role={Roles.GLOBAL_ADMIN}`, không có
   `permission`.
2. **Interceptor module** — `ModuleAuthenticationInterceptor.java` (trả 401
   `Not Authorized`): cho qua nếu người dùng có module của URL **hoặc**
   `isUserAdmin(request)`. `isUserAdmin` chỉ đúng khi
   `login_user.is_admin = 'Y'` (`UserModuleServiceImpl.isUserAdmin`), không xét
   Role Global Administrator.
3. **Controller** — `AuditTrailReportRestController.java` dòng 231:
   `@PreAuthorize("hasRole('ADMIN')")` ở cấp class, bao trùm
   `/rest/AuditTrailReport`, `/exportCsv`, `/exportPdf`.

Quan sát DB local:

- `login_user.is_admin`: chỉ `admin` gốc là `Y`; tất cả 13 tài khoản `st_*`, kể
  cả `st_admin`, là `N`.
- `system_module_url` chỉ có `/AuditTrailReport` → module `AuditTrailView`.

Diễn giải phù hợp với quan sát (chưa kiểm chứng trực tiếp phần module của
`st_audit`):

- `st_audit`: qua interceptor nhờ module, bị `@PreAuthorize` chặn → 403.
- `st_admin`: `is_admin = N` và không có module → interceptor chặn → 401 (cả khi
  dùng giao diện thật, xem ảnh DevTools).
- Các endpoint xuất không có bản ghi module nên qua interceptor và bị
  `@PreAuthorize` chặn → 403.

Kết luận: với các tài khoản đã cấp cho nhóm, không tài khoản nào đọc được lịch
sử mẫu qua Audit Trail. Chưa rõ đây là thiết kế gốc của OpenELIS hay chênh lệch
cấu hình; nhóm cần quyết định hướng xử lý.

## Giới hạn của lượt chạy

- Chưa có đối chứng dương: `st_admin` đọc lại lịch sử qua API cũng nhận 401, nên
  chưa chứng minh được dữ liệu audit của fixture có thể đọc ra bằng một tài
  khoản bình thường.
- TC_S07_03 Pass đúng Expected, nhưng vì `st_admin` cũng bị chặn nên ca này chưa
  chứng minh việc chặn có chọn lọc theo Role.
- Chưa xác minh nguồn của authority `ROLE_ADMIN` trong `@PreAuthorize` và việc
  Role Audit Trail có module `AuditTrailView` trong danh sách quyền (suy ra từ
  mã 403).
- Thứ tự thời gian và người sửa trên UI chưa được kiểm tra vì không vào được
  chức năng.
- `sourceDirty = true` theo summary.json. Ngay trước lượt chạy,
  `git status --short` chỉ liệt kê thư mục minh chứng chưa theo dõi
  (`team/evidence/system/US07/`); script S07 đã commit ở `cee4f8888`. Không có
  thay đổi mã nguồn nào chưa commit.

## Điều không làm

- Không thêm Global Administrator, không đổi `is_admin`, không gán module hay
  Role cho tài khoản hạn chế để làm ca Pass.
- Không đổi Expected cho khớp kết quả.

## Đề xuất để nhóm quyết định

1. Nếu yêu cầu nhóm là Role Audit Trail xem được lịch sử: ghi nhận là lỗi/chênh
   lệch cấu hình của ứng dụng (hai lớp phân quyền đòi điều kiện khác nhau).
2. Nếu chấp nhận thiết kế "chỉ admin": sửa Expected và US07 trong Docs, và cần
   thống nhất tài khoản admin có `is_admin = Y` cho bài kiểm tra (ảnh hưởng
   `setup.py` dùng chung, cần nhóm đồng ý trước).
3. Dù chọn hướng nào, TC_S07_01 và 02 chưa chạy được phần nội dung lịch sử cho
   tới khi có một tài khoản đọc được Audit Trail.

## Minh chứng đính kèm (đã rà bí mật)

- `TC_S07_01-st_audit-access-denied.png`: `st_audit` bị Access Denied tại Audit
  Trail.
- `TC_S07_03-st_results-access-denied.png`: `st_results` bị Access Denied tại
  Audit Trail.
- `TC_S07_01-st_admin-devtools-401.png`: `st_admin` nhận 401 tại
  `/rest/AuditTrailReport` (chụp ở lượt chạy trước với mã mẫu
  `DEV01260000000000014`, cùng kết quả 401 như `CONTROL_READBACK` của lượt này).
- `console-excerpt.txt`: các dòng `OWNED_ORDER`, `CONTROL_READBACK`,
  `AUDIT_ROLE_API_STATUS`, `RESULTS_ROLE_CHECKS` của lượt chạy; verdict nằm
  trong `summary.json`.
- `summary.json`: tóm tắt lượt chạy của runner.
- Không đính kèm `.local/`, cookie, trace hay mật khẩu.

## Kết quả truy vấn DB (chỉ đọc)

- `clinlims.login_user.is_admin`: `admin` = `Y`; `st_admin`, `st_users`,
  `st_reception`, `st_results`, `st_reports`, `st_validation`, `st_audit`,
  `st_import`, `st_pathology`, `st_cytology`, `st_qa`, `st_validation_other`,
  `st_no_business` = `N`.
- `clinlims.system_module_url`: một dòng `id=57`, `url_path=/AuditTrailReport`,
  `system_module_id=1378`, module `AuditTrailView`.
