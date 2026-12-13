# US02 Quản lý tài khoản thử — lượt chạy 11/12/2026

Lượt chạy `--member uyen` (US02 + US04) trên OpenELIS 3.3.0 (image đã khóa), 1
worker, retry=0. Commit script `19e4fda1c8503a0e18c8729dbf08ba6a92a31cfc`
(script tại `10e59fbf8`), **working tree sạch** (`sourceDirty: false`). Kết quả
US02: **1 Pass, 3 Fail** (4 ca). Tài khoản dùng: `st_users` (User Account
Administrator); ca sai quyền dùng thêm `st_results`. Không dùng `st_admin` trong
bất kỳ ca nào.

| Ca        | Role                 | Fixture (tài khoản thử, tiền tố `stuyen`)                     | Kết quả  |
| --------- | -------------------- | ------------------------------------------------------------- | -------- |
| TC_S02_01 | st_users             | `stuyennaeapsfv` (Hematology: Results)                        | **Fail** |
| TC_S02_02 | st_users             | `stuyennofcfbxf`, combinedId 142-34                           | **Fail** |
| TC_S02_03 | st_users             | thử trùng loginName `stuyenepzmgdzn` (đã tạo ở bước chuẩn bị) | **Fail** |
| TC_S02_04 | st_results, st_users | đối chứng `stuyenobrlrjot`, combinedId 144-36                 | Pass     |

## Lỗi tìm thấy (D1) — User Account Administrator bị chặn ở giao diện quản lý tài khoản

- `st_users` mở `/MasterListsPage/userEdit?...` và `/admin` đều nhận **Access
  Denied** (ảnh `TC_S02_01-add-user-page.png`, `TC_S02_02-edit-user-page.png`,
  `TC_S02_03-add-user-page-duplicate.png`).
- Nguyên nhân trong mã nguồn: `frontend/src/App.jsx` bọc `/admin` và
  `/MasterListsPage` bằng `role={Roles.GLOBAL_ADMIN}`;
  `Roles.USER_ACCOUNT_ADMIN` được khai báo nhưng không dùng ở đâu. Trong khi
  trang Add User tự mô tả Role này "has access to all the user account
  administration features".
- Backend lại cho phép: `GET/POST /rest/UnifiedSystemUser` trả 200 cho
  `st_users`, còn danh sách `/rest/UnifiedSystemUserMenu` trả 403 (nên cũng
  không "tìm lại" qua danh sách người dùng được).
- Expected không đổi. Khi UI bị chặn, ca ghi lỗi (assertion mềm) rồi chạy cùng
  nghiệp vụ bằng phiên API của chính `st_users` để kiểm quy tắc nghiệp vụ;
  verdict vẫn là Fail.

## Kết quả quy tắc nghiệp vụ qua backend của `st_users` (sau khi UI bị chặn)

- TC_S02_01: tạo thành công (`TC_S02_01-backend-save-after-ui-denied.json`); đọc
  lại đúng loginName, Hematology→Results, không có Role toàn cục; đăng nhập thật
  bằng tài khoản mới ra phiên đúng Role `Results`, phạm vi
  `{Hematology:[Results]}`, không có Global Administrator.
- TC_S02_02: đối chứng đăng nhập trước khi tắt thành công; sau khi
  `accountDisabled=Y` đăng nhập mới bị từ chối (`session.authenticated=false`,
  ảnh `TC_S02_02-disabled-account-sign-in-refused.png`).
- TC_S02_03: tạo trùng loginName không được lưu (`saved:false`); số người dùng
  không đổi, không có tài khoản thứ hai, tài khoản cũ giữ Role và vẫn đăng nhập
  được.
- TC_S02_04 (Pass): `st_results` mở trang Add User bị Access Denied (ảnh
  `TC_S02_04-results-add-user-denied.png`); yêu cầu tạo và yêu cầu cấp thêm Role
  (payload hợp lệ lấy từ form của `st_users`) cùng trả 401
  (`TC_S02_04-authorization-check.json`); không có tài khoản mới, Role tài khoản
  đối chứng không đổi.

## Giả định và giới hạn

- "Tắt hoạt động" được hiểu là **Account Disabled = Y** (cờ duy nhất
  `CustomUserDetailsService` dùng khi đăng nhập); "Is Active" không ảnh hưởng
  đăng nhập.
- Giao diện báo trùng loginName chỉ hiện thông báo lỗi chung "Oops, Server
  error…" (không nêu "trùng").
- Tên đăng nhập chỉ nhận chữ cái và `._@-` (không số) theo cấu hình
  `userNameCharset`.
- Chạy thử riêng (không phải minh chứng) bằng tài khoản admin cho thấy luồng UI
  tạo/tắt/trùng/sai quyền chạy hết 4/4; không dùng kết quả đó để đánh dấu Pass
  cho Role `users`.
- Tài khoản thử `stuyen*` giữ lại trên DB local, không xóa.
