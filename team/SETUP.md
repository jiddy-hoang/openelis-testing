# Hướng dẫn chạy local

## 1. Điều kiện

- Git, Python 3.10 trở lên (Windows dùng `python`; macOS/Linux có thể dùng
  `python3`).
- Docker và Docker Compose v2; Docker Desktop phải chạy với Linux containers.
- Có kết nối mạng ở lần tải image đầu và đủ dung lượng cho image/volume.
- Cổng local 18080 và 18443 chưa được ứng dụng khác sử dụng.

Đây là hướng dẫn chạy **bản phát hành để khảo sát/System Test**. Chưa cần cài
Java, Maven hay Node trên host cho bước này. Khi viết/chạy test source, cần Java
21 và Maven; công cụ frontend theo `frontend/package.json` và lockfile của
baseline.

## 2. Tải đúng repo

```text
git clone --branch team-main https://github.com/jiddy-hoang/openelis-testing.git
cd openelis-testing
git show 3.3.0 --no-patch --format=%H
```

Commit gốc phải là `bcead488e7c6a633113a5981bb2131690c1dbab3`. Nhánh `team-main`
có thêm tài liệu/cấu hình của nhóm phía trên commit gốc.

## 3. Khởi động

```text
python team/local.py up
python team/local.py check
python team/local.py status
```

`up` tạo cấu hình và mật khẩu DB riêng trong `team/runtime/.local/`, tải image
theo digest, khởi chạy DB, backend, frontend, proxy và bước tạo chứng chỉ. Mật
khẩu DB không phải mật khẩu tài khoản admin của ứng dụng.

`check` đợi ứng dụng sẵn sàng (mặc định tối đa 15 phút), xác minh HTTPS bằng
đúng chứng chỉ local, kiểm tra HTML frontend và đăng nhập admin qua backend.
Thành công được lưu ở `.local/verification.json`; không lưu cookie/mật khẩu vào
báo cáo này.

Nếu lỗi, kiểm tra Docker Desktop và chạy:

```text
python team/local.py status
python team/local.py logs
```

Không chạy đồng thời thêm một clone của cấu hình này: project Docker của nhóm
dùng tên `openelis-team-330` và hai cổng cố định. Các container khác trên máy
không bị reset.

## 4. Truy cập giao diện và chứng chỉ local

URL: **https://localhost:18443/**. Tài khoản thử ban đầu: `admin` /
`adminADMIN!`.

Mỗi máy tự sinh chứng chỉ và khóa riêng, không đưa lên GitHub. Lệnh `check` tin
cậy riêng file `.local/tls/localhost.crt`, không tắt kiểm tra HTTPS và không tự
thay đổi kho chứng chỉ của hệ điều hành.

Để dùng trình duyệt, người chạy tự cài chứng chỉ công khai vừa sinh vào kho tin
cậy của tài khoản trên máy mình. Ví dụ Windows, thực hiện từ repo bằng tài khoản
của bạn:

```text
certutil -user -addstore Root team/runtime/.local/tls/localhost.crt
```

Chỉ tin cậy chứng chỉ do chính stack local của bạn sinh. macOS/Linux dùng cơ chế
nhập chứng chỉ của hệ điều hành/trình duyệt tương ứng. Khởi động lại trình duyệt
nếu cần; không dùng nút bỏ qua cảnh báo chứng chỉ. Không chia sẻ file khóa riêng
và không dùng môi trường này cho dữ liệu bệnh nhân thật.

Khi xóa môi trường sau môn học, gỡ đúng chứng chỉ local đã nhập khỏi kho tin
cậy.

## 5. Dừng và chạy lại

```text
python team/local.py down
python team/local.py up
python team/local.py check
```

`down` dừng và gỡ container/network của stack; dữ liệu DB trong named volume
được giữ lại. Không xóa volume để xử lý lỗi khi chưa xác định nguyên nhân. Việc
reset dữ liệu test sẽ được nhóm chốt riêng trước thực nghiệm.

## 6. Khi chuyển sang viết test source

- Unit: JUnit 4 + Mockito; đo JaCoCo riêng cho các hàm/class nhóm chọn.
- Integration: dùng Spring Test và PostgreSQL Testcontainers theo mẫu test của
  baseline.
- System: dùng Playwright theo `frontend/playwright/README.md`.
- Muốn thử thay đổi Java/React: làm theo
  [hướng dẫn source của upstream](../docs/dev_setup.md), dựng lại từ đúng
  checkout và ghi commit chạy. Bộ image ở đây không tự cập nhật theo source bạn
  sửa.

Không lấy kết quả từ image release để chứng minh một sửa đổi source chưa được
build/deploy.
