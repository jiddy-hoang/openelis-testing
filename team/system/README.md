# System Test của nhóm

Phần này cung cấp nền chung và US03 mẫu. Mỗi thành viên tự viết script cho User
Story đã nhận ở tab SYSTEM TEST/TASK SYSTEM của Docs nhóm.

Chạy trên ứng dụng OpenELIS **3.3.0** qua giao diện thật tại
`https://localhost:18443/`. Đây là bộ image phát hành được khóa trong
`team/runtime/images.lock.json`; các sửa đổi Java của nhóm chưa tự xuất hiện
trong image. System Test không gọi hoặc chạy lại các suite Unit/Integration.

## 1. Chuẩn bị một lần trên máy của mình

Cần Git, Python 3.10+, Docker Desktop chạy Linux containers và Node.js >=20 kèm
npm. Chạy từ thư mục gốc repo, trên nhánh cá nhân tạo từ `team-main`:

```text
python team/local.py up
python team/local.py check
python team/system/setup.py
```

Lần đầu có thể mất thời gian tải image và Chromium. Runner cài riêng ở
`team/system`, không cần cài toàn bộ dependency của frontend hay chạy Maven.
`setup.py` dùng `npm ci` với phiên bản đã khóa và chỉ tải Chromium headless.
Trên Linux, cài thêm các thư viện hệ thống mà Playwright báo thiếu nếu có.

Nếu ổ mặc định ít chỗ, chọn ổ khác ngay lúc setup, ví dụ trên Windows:

```text
python team/system/setup.py --cache-root D:\SystemTestCache
```

Trường hợp dùng worktree còn stack được khởi động từ checkout khác:

```text
python team/system/setup.py --runtime-root "C:\duong-dan\checkout-dang-chay" --cache-root D:\SystemTestCache
```

`setup.py` tạo 13 tài khoản thử bằng API thật: 11 Role nghiệp vụ, một Validation
ở lab khác và một tài khoản không có quyền nghiệp vụ. Sau đó đăng nhập từng tài
khoản để kiểm tra Role và lab unit đúng cấu hình. Chỉ `st_admin` có Global
Administrator. Không dùng tài khoản admin để thay vai trò bị chặn.

Mật khẩu ngẫu nhiên và thông tin máy nằm trong `team/system/.local/`, đã được
Git bỏ qua. Không gửi thư mục này lên PR, Docs hoặc ảnh chụp. Giữ nó để chạy lại
trên cùng DB; nếu mất file sở hữu tài khoản, setup sẽ dừng thay vì tự đổi mật
khẩu một tài khoản đã có. Khi dùng lại bộ cài, có thể thêm `--skip-install` để
chỉ chuẩn bị/kiểm tra lại tài khoản. Chỉ chạy bootstrap khi không có test nào
đang dùng chung tài khoản.

## 2. Chạy nền chung và US03 mẫu

```text
python team/system/run.py --shared
python team/system/run.py --story US03
```

- `--shared`: 11 ca đăng nhập đúng Role, một ca sai mật khẩu và một ca logout.
  Tổng 13 test thực thi, ứng với 3 dòng TC_S00 trong thiết kế.
- `--story US03`: đủ 4 tình huống tiếp nhận mẫu. Xem bảng bên dưới.
- `--list`: kiểm tra file đã được runner nhận và có đủ mã ca, chưa thực thi.

Runner kiểm tra image thực đang chạy có đúng digest đã khóa, chạy một worker,
retry bằng 0, và tạo thư mục kết quả riêng cho mỗi lượt. Lỗi thật, timeout,
skipped hoặc thiếu test đều không được báo PASS. Không chạy đồng thời hai lượt
trên cùng stack. Mỗi thành viên dùng stack/DB local của mình.

### US03 làm mẫu như thế nào?

| Mã ca     | Thao tác chính                                                                              | Expected cần chứng minh                                         |
| --------- | ------------------------------------------------------------------------------------------- | --------------------------------------------------------------- |
| TC_S03_01 | Reception tạo bệnh nhân giả lập, chọn Whole Blood và Hemoglobin, lưu rồi mở lại đúng mã mẫu | Đúng bệnh nhân và xét nghiệm còn được giữ sau tải lại           |
| TC_S03_02 | Chọn mẫu/xét nghiệm nhưng bỏ bệnh nhân bắt buộc                                             | Có chỉ dẫn thiếu bệnh nhân, nút lưu bị chặn, không tạo mẫu      |
| TC_S03_03 | Tìm một mã đúng định dạng đã sinh nhưng chưa lưu                                            | Báo Order not found, không có bệnh nhân/mẫu được chọn cho mã đó |
| TC_S03_04 | Reports mở URL tiếp nhận và gửi yêu cầu ghi hợp lệ bằng phiên của Reports                   | UI bị chặn, backend từ chối quyền, không tạo mẫu                |

Ca 04 tự tạo dữ liệu đối chứng qua UI Reception để chứng minh đầu vào hợp lệ,
rồi thử quyền Reports trên một mã mới. Nó không lấy kết quả ca 01 làm tiền điều
kiện. Cả bốn ca có browser context riêng và không cần test khác chạy trước.
Không mock API nghiệp vụ. API readback chỉ bổ trợ kiểm tra dữ liệu đã lưu hoặc
xác nhận thao tác bị chặn không ghi dữ liệu.

Mã accession phải theo định dạng ứng dụng tự sinh. Nhận diện dữ liệu của test
bằng national ID bắt đầu `ST`, tên bệnh nhân giả ngẫu nhiên và danh sách ID
trong attachment `owned-fixture.json`. Các bản ghi giả lập được giữ trên DB
local để đối chiếu report; không tự xóa hồ sơ, reset DB hoặc xóa volume dùng
chung. Test không đếm toàn DB hay dùng lại các hồ sơ từ lượt trước. Nếu cần dọn,
xác định đúng ID do chính lượt đó tạo và thống nhất cách hủy/dọn theo nghiệp vụ
trước.

## 3. Phân công System Test

| Thành viên | User Story                           | Số tình huống nghiệp vụ |
| ---------- | ------------------------------------ | ----------------------: |
| Thuý       | US01, US03                           |                       7 |
| Uyên       | US02, US04; phụ trách S00 dùng chung |              9 (+3 S00) |
| Tùng       | US07, US08                           |                       7 |
| Trung      | US09, US10, US11                     |                       9 |
| Vân        | US05, US06, US12                     |                      11 |

Có 43 tình huống nghiệp vụ và 3 tình huống chung S00, tổng cộng 46. S00 chạy 13
lượt do kiểm tra đăng nhập với 11 vai trò. Toàn bộ gồm 56 lượt.

1. Đọc US và Expected trong Docs; xác định dữ liệu đầu vào, kết quả cuối, tài
   khoản đúng quyền và tài khoản đối chứng. Chốt căn cứ Expected trước khi xem
   kết quả chạy.
2. Mở ứng dụng, đi thử nghiệp vụ; đối chiếu source để biết nhãn/nút thực tế. Tạo
   fixture riêng cho ca; có thể dùng API chuẩn bị tiền điều kiện nhưng thao tác
   đang kiểm tra phải qua UI. Giữ UI và backend thật.
3. Copy `templates/user-story.spec.ts.example` sang
   `tests/S01-ten-nghiep-vu.spec.ts` (thay số theo US của mình). Viết đủ ca
   `TC_S01_01`, `TC_S01_02`... theo Docs. Mỗi US chỉ có một file
   `Sxx-*.spec.ts`. Tham khảo `tests/S03-reception.spec.ts` và helper trong
   `support/`; thay hết các TODO trong template.
4. Chạy riêng, ví dụ `python team/system/run.py --story US01`. Đọc report, chụp
   kết quả cuối và ghi lỗi nếu có. Tránh `.skip`, chỉ kiểm tra HTTP 200, đợi
   bằng thời gian cố định hoặc đổi Expected cho khớp kết quả lỗi.
5. Khi đủ script của mình, chạy theo thành viên. Ví dụ
   `python team/system/run.py --member thuy`. Tên khác: `uyen`, `tung`, `trung`,
   `van`. Nếu còn thiếu file, lệnh dừng và chỉ rõ phần chưa viết; nó không tự
   sinh hay bỏ qua test. S00 chạy riêng bằng `--shared`.
6. Format bằng `npm --prefix team/system run format`; gửi PR vào `team-main`
   cùng mã US/TC, commit, Role, fixture/ID, Expected/Actual, số Pass/Fail và
   minh chứng đã loại bí mật. Thay helper chung phải nêu phần bị ảnh hưởng. Sau
   review/merge, các bạn cập nhật `team-main`.

`assignments.json` giữ phân công và số ca để runner đối chiếu đăng ký. Không tự
hạ số ca khi test khó viết. Thay đổi phạm vi phải cập nhật thiết kế và được nhóm
thống nhất trước.

Các module chuyên khoa, audit và quản trị tài khoản có thể bộc lộ lỗi quyền hoặc
thiếu tiền điều kiện khi thành viên triển khai. Nền chung sẵn sàng không có
nghĩa các US đó đã được xác nhận chạy đạt. Giữ bằng chứng lỗi, không thêm admin
cho tài khoản hạn chế để làm test xanh.

## 4. Đọc và nộp kết quả

Cuối lượt chạy có đường dẫn artifact. Mỗi lượt gồm:

- `summary.json`: verdict, commit script, trạng thái source dirty, image thực
  chạy, mã ca và số test. Phân biệt Pass/Fail với lỗi môi trường.
- `results.json`, `junit.xml`, `console.txt`: kết quả từng test và lỗi.
- `html/`: report mở bằng lệnh `pw:report` mà runner in ra.
- `test-results/`: screenshot và dữ liệu giả lập do từng ca tạo.

Trace và video mặc định tắt để không ghi mật khẩu đăng nhập/cookie vào report.
Ảnh chụp kết quả cuối vẫn được lưu. Nếu bật trace phục vụ chẩn đoán riêng, không
chia sẻ file gốc chứa phiên đăng nhập.

Chỉ đưa bản tóm tắt đã rà bí mật và minh chứng cần thiết vào
`team/evidence/system/<US>/<runId>/`. Không commit browser, dependency,
`.local/`, cache, session hoặc toàn bộ report chưa rà. Sau khi đủ script mới
chạy suite nhóm trên cùng commit/môi trường; không cộng các log khác phiên bản
thành một lượt chạy chung.

### US02 – Quản lý tài khoản

Chạy `python team/system/run.py --story US02` sau khi khai báo ST_ADMIN_USER và
ST_ADMIN_PASSWORD của quản trị viên mặc định trên bản thử local. Không lưu mật
khẩu vào Git. Ba ca nghiệp vụ dùng quản trị viên, hai ca phân quyền dùng phiên
riêng của Results và User Account Administrator. API chỉ chuẩn bị dữ liệu thử
hoặc đối chiếu kết quả. Không cấp quyền bổ sung cho tài khoản hạn chế.

### US07 – Audit Trail

Khai báo ST_ADMIN_USER và ST_ADMIN_PASSWORD trong môi trường chạy bằng tài khoản
quản trị của bản thử local trước khi chạy US07 hoặc toàn bộ phần Tùng. Không đưa
mật khẩu hoặc trace vào Git. Chạy `python team/system/run.py --story US07`. Hai
ca đầu kiểm tra tra cứu bằng quản trị viên, hai ca sau dùng riêng audit và
results qua menu. Không cấp thêm quyền cho tài khoản hạn chế.
