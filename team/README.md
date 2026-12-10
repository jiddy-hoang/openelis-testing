# OpenELIS — Repo kiểm thử của nhóm

Repo chung:
**[jiddy-hoang/openelis-testing](https://github.com/jiddy-hoang/openelis-testing)**.

Nhóm sử dụng cùng một dự án cho **Unit Test → Integration Test → System Test**.
Nghiệp vụ dự kiến: **tiếp nhận mẫu → nhập kết quả → duyệt kết quả**.

## Những phần đã chốt

| Nội dung                                    | Quyết định                                                         |
| ------------------------------------------- | ------------------------------------------------------------------ |
| Mã nguồn gốc                                | OpenELIS Global **3.3.0**                                          |
| Commit gốc                                  | `bcead488e7c6a633113a5981bb2131690c1dbab3`                         |
| Nhánh làm việc chung                        | `team-main`                                                        |
| Môi trường xem ứng dụng/System Test ban đầu | Bộ image release 3.3.0 khóa bằng digest; cấu hình local light      |
| Backend                                     | Java 21, Spring MVC/Security, Hibernate, Maven, WAR/Tomcat         |
| Frontend và DB                              | React 17, PostgreSQL                                               |
| Unit / coverage                             | JUnit 4, Mockito, JaCoCo                                           |
| Integration                                 | Spring Test, PostgreSQL Testcontainers                             |
| Dependency                                  | jdeps + Graphviz; bổ sung đối chiếu DI trong mã nguồn              |
| System Test                                 | Playwright, runner riêng trong `team/system`; report và screenshot |

Đọc [khóa phiên bản](BASELINE.json), [hướng dẫn local](SETUP.md),
[phạm vi dự kiến](SCOPE.md) và [kết quả xác minh](VERIFICATION.md).

## Bắt đầu nhanh

Cài Git, Python 3.10+ và Docker Desktop ở chế độ Linux containers, sau đó:

```text
git clone --branch team-main https://github.com/jiddy-hoang/openelis-testing.git
cd openelis-testing
python team/local.py up
python team/local.py check
```

Lần đầu cần tải các image lớn. Sau khi lệnh `check` thành công, xem cách tin cậy
chứng chỉ local trong [SETUP.md](SETUP.md), rồi mở **https://localhost:18443/**.
Tài khoản thử mặc định của bản phát hành: `admin` / `adminADMIN!`. Chỉ dùng dữ
liệu giả lập trên môi trường local này.

## Cách làm việc chung

- Thành viên tạo nhánh riêng từ `team-main`, ví dụ `test/unit-sample` hoặc
  `docs/integration-map`.
- Gửi pull request vào `team-main`; mô tả thay đổi và kết quả kiểm tra thực tế.
- Ghi rõ test gốc của dự án và test nhóm viết; báo cáo coverage riêng cho bộ
  test nhóm.
- Không tự cập nhật upstream hoặc đổi image khi đang so sánh kết quả.
- Giữ mật khẩu, khóa và dữ liệu phát sinh trong vùng đã gitignore.

Phần mã ứng dụng được giữ nguyên tại baseline. Hướng dẫn và cấu hình của nhóm
nằm trong `team/`. [README gốc](../README.upstream.md) và giấy phép upstream vẫn
được giữ lại.

Phần System đã có [nền chung và US03 mẫu](system/README.md): tài khoản đúng
Role, helper, lệnh chạy và report. Mỗi thành viên tự viết script cho User Story
đã nhận trong Docs nhóm. Chạy ví dụ bằng
`python team/system/run.py --story US03` sau bước setup trong hướng dẫn; việc có
thiết kế không đồng nghĩa toàn bộ test đã chạy đạt.
