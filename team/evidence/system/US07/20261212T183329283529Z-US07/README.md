## TC_S07_03 — Fail do lỗi phân quyền giao diện

Đối chiếu ngày 13/12/2026 trên OpenELIS 3.3.0. Giữ nguyên EO và kết quả
[lượt chạy gốc](cases.json).

Theo [sổ tay quản trị](../../../../../docs/OEGlobal_AdminManual_2024.md#L2530),
Audit Trail được xem lịch sử. Tài khoản `st_audit` thấy Order Events nhưng
[bị từ chối](TC_S07_03.png) trước khi nhập mã mẫu.

| Đối chiếu                             | Kết quả                                                                                                                                                                                       |
| ------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Tài khoản và vai trò trong CSDL       | st_audit, Audit Trail (ID 11), cả hai đang hoạt động                                                                                                                                          |
| Quyền module trong system_role_module | AuditTrailView có quyền xem (has_select = Y)                                                                                                                                                  |
| Giao diện đang chạy                   | [Order Events chuyển tới trang Audit Trail](../../../../../frontend/src/App.jsx#L1703-L1714). [Trang này](../../../../../frontend/src/App.jsx#L1241-L1246) chỉ chấp nhận Global Administrator |

Đã đối chiếu mã giao diện trong Docker (`index-BGHBYuWc.js`) với mã nguồn.
[SecureRoute](../../../../../frontend/src/components/security/SecureRoute.jsx#L80-L107)
chặn ngay khi mở trang. Đây là điểm không nhất quán giữa quyền đã cấp và điều
kiện mở trang. Chưa kiểm tra được các bước tiếp theo bằng vai trò này.

Đề xuất cho phép đúng vai trò mở riêng chức năng được cấp, giữ giới hạn đối với
các chức năng khác. Sau khi sửa, chạy lại cả TC_S07_03 và TC_S07_04 để kiểm tra
cả người có quyền và người không có quyền. Không cấp thêm quyền quản trị để làm
ca kiểm thử Pass.
