# Xác minh Pha 0

## Đã kiểm tra tĩnh

- Mã nguồn dựa trên release 3.3.0, commit được ghi trong BASELINE.json.
- Cấu hình runtime phát triển từ bộ triển khai chính thức cùng release.
- Các image được khóa bằng digest trong runtime/images.lock.json.
- Backend Java 21/Spring, frontend React và các công cụ test đối chiếu từ mã
  nguồn.

## Xác minh runtime

Đã chạy thành công ngày **03/12/2026**, Windows + Docker Desktop Linux
containers, Docker Engine **29.9.2**, Python **3.13**. Docker được cấp khoảng
7,4 GiB RAM tại lần đo.

| Kiểm tra                                                            | Kết quả                                                             |
| ------------------------------------------------------------------- | ------------------------------------------------------------------- |
| `python team/local.py config`                                       | Cấu hình Compose hợp lệ                                             |
| `python team/check_baseline.py`                                     | Khóa release/digest và liên kết Markdown hợp lệ                     |
| `python -m py_compile team/local.py team/check_baseline.py`         | Thành công                                                          |
| Đối chiếu `src`, `frontend`, `pom.xml`, `.gitmodules` với tag 3.3.0 | Không thay đổi mã ứng dụng                                          |
| Khởi động container                                                 | DB healthy; backend, frontend, proxy running; bước certs exit 0     |
| HTTPS tới localhost:18443                                           | Xác minh chứng chỉ và hostname thành công, không tắt TLS validation |
| GET `/`                                                             | HTTP 200, có HTML frontend                                          |
| GET `/api/OpenELIS-Global/session`                                  | HTTP 200, phản hồi JSON session                                     |
| POST `/api/OpenELIS-Global/ValidateLogin?apiCall=true`              | HTTP 200                                                            |
| GET session sau đăng nhập                                           | `authenticated=true`                                                |

Lệnh xác minh: `python team/local.py check`. Kết quả đã bỏ thông tin phiên đăng
nhập được lưu tại [evidence/startup.json](evidence/startup.json). Timestamp
trong tệp dùng UTC.

Lần khởi tạo đầu có thời gian chờ backend chạy migration/khởi động;
timeout/readiness retry ban đầu không được tính là pass. Lượt kiểm tra chỉ thành
công khi có đủ phản hồi và phiên xác thực nêu trên.

## Giới hạn

Lượt Pha 0 chỉ kiểm tra khởi động và đăng nhập image release. Chưa xác minh full
business flow, source build, ba cấp độ test hoặc khả năng chạy trên cả năm máy.
