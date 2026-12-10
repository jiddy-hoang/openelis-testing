# Pilot nền System và US03

Ngày 11/12/2026, chạy bằng runner của nhóm trên bộ image OpenELIS 3.3.0 đã khóa.
Commit script: `5394315301410d8f357f70fe4c2bd43fb47f0efe`. Working tree sạch ở
đầu cả hai lượt; một worker, retry=0, không skipped.

| Phạm vi                              |    Kết quả | Thời lượng Playwright |
| ------------------------------------ | ---------: | --------------------: |
| S00: 11 Role, sai mật khẩu và logout | 13/13 Pass |             38,8 giây |
| US03: bốn ca tiếp nhận mẫu           |   4/4 Pass |             22,8 giây |

Đây là 17 test thực thi ứng với 7 tình huống thiết kế; 37 tình huống còn lại
chưa có kết quả pilot. Không dùng kết quả này thay kiểm thử các US khác.

Mỗi thư mục có `summary.json`, `junit.xml`, `cases.json` và ảnh kết quả cuối đại
diện. `cases.json` ánh xạ mã ca, file/dòng script, kết quả, ID fixture và ảnh.
`accounts-verification.json` chỉ chứa kiểm tra Role/lab unit qua API, không có
mật khẩu. Phần login UI đã được kiểm riêng trong S00.

US03 dùng Whole Blood/Hemoglobin ở Hematology. Sau lưu, kiểm tra `ENTERED`, đúng
bệnh nhân và xét nghiệm khi mở lại. Ca sai quyền Reports bị chặn cả UI và
backend; yêu cầu ghi trả 401, accession thử không được tạo. Ca này tự tạo dữ
liệu đối chứng riêng bằng Reception, không chờ ca khác chạy trước.

Các hồ sơ giả còn trên DB local để đối chiếu với ID trong report. Mỗi lượt sinh
dữ liệu riêng; không reset DB/xóa volume hoặc hồ sơ của người khác.

Các lượt phát triển trước pilot có lỗi helper đọc 404, thao tác logout chưa mở
menu và timeout khi tải lại trang. Đã sửa helper theo hợp đồng API, mở menu User
trước logout, dùng menu UI cho tiếp nhận và xác minh bằng assertion. Artifact
các lượt đó được giữ riêng tại máy chạy; không gộp vào pilot cuối. Đây không
phải bằng chứng kiểm thử toàn bộ hệ thống hoặc độ ổn định dài hạn.

Chạy lại theo [hướng dẫn System](../../../../system/README.md). Mỗi thành viên
tự viết script User Story đã nhận, giữ Expected đã chốt rồi nộp kết quả thực.
