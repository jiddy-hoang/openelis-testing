# Unit test phần Uyên

Uyên phụ trách U03 và U04 trong `ResultServiceImpl`, theo tab UNIT TEST và TASK
của
[tài liệu nhóm](https://docs.google.com/document/d/1PnHVZrswHrbtAWAQBAWQrrEz2HyZjSwmBw8ezule4L4/edit?tab=t.t2b721dzkiv1).
Phạm vi là kiểm thử đơn vị trên baseline
`4ea76b240e64063138be6f545ef543315c80c33a`, không sửa mã ứng dụng hoặc cấu hình
build chung, không khởi động Spring, database, Docker hay toàn bộ ứng dụng.

## Bài nộp

- [Bảng test case U03 và U04](test-cases.md).
- [Test U03](../../src/test/java/org/openelisglobal/result/service/U03GetSimpleResultValueTest.java)
  và
  [test U04](../../src/test/java/org/openelisglobal/result/service/U04GetMultiSelectSelectedIdValuesTest.java).
- [Phân tích dòng điều khiển và kết quả coverage](coverage.md).
- [Tổng hợp kết quả thực tế](evidence/summary.json), trong đó `source_commit` là
  commit chứa mã test và mã ứng dụng được chạy. Commit lưu minh chứng được tạo
  sau lượt chạy, nên không dùng hash commit minh chứng làm hash mã đã chạy.
- Mỗi thư mục `evidence/U03` và `evidence/U04` chứa `test.log`, `surefire.xml`,
  `report.log` và báo cáo `jacoco/index.html`, `jacoco/jacoco.xml`.

## Cách chạy lại

Yêu cầu Java 21, Maven và dependency backend/dataexport tại đúng pin của repo đã
được dựng theo hướng dẫn nhóm. Lượt đầu có thể cần mạng tải thư viện. Đứng ở
root repo, commit mã nguồn/test trước khi ghi minh chứng:

```powershell
./team/uyen/run-tests.ps1 -Maven 'đường-dẫn-tới/mvn.cmd'
```

Có thể truyền `-LocalRepository 'đường-dẫn-cache-Maven'` khi môi trường không
dùng cache mặc định. Script chỉ chạy suite được giao, mỗi suite trong một lượt
Maven riêng, `jacoco.append=false` và file `.exec` riêng. Nó kiểm tra số test,
lỗi, bỏ qua, sự tồn tại của method trong XML trước khi lưu tổng hợp. Kết quả mới
ghi đè minh chứng cùng Unit; hãy commit minh chứng cần giữ trước khi chạy lại.

[report-pom.xml](report-pom.xml) là project chỉ xuất báo cáo, chọn đúng class
`ResultServiceImpl` từ bytecode của build backend; không thay dependency hay cấu
hình ứng dụng. Báo cáo HTML vẫn hiện các method khác của class ở trạng thái chưa
phủ: đánh giá Unit theo method mục tiêu, không theo tổng class.
[settings.xml](settings.xml) ưu tiên Maven Central như môi trường nhóm đã xác
minh; không chứa tài khoản hoặc mật khẩu.

## Quy tắc và lưu ý

U03 dùng đối tượng `Result` thật và helper định dạng thật; chỉ mock
`DictionaryService`. U04 dùng `Result`, `Analysis` thật, chỉ mock `ResultDAO`.
Mỗi ca có service, mock và dữ liệu riêng. Assert kiểm tra chuỗi chính xác và
verify ID tra danh mục hoặc đối tượng analysis, cũng như không gọi phụ thuộc
trong nhánh dừng sớm. Không mock chính logic đang kiểm thử.

TC_U03_09 ghi nhận **hành vi baseline**: chưa cấu hình precision (`-1`), số
nguyên `12` trở thành `12.`. Đây không phải khẳng định về định dạng nghiệp vụ
mong muốn. Với số thập phân `12.345`, cùng precision đó giữ nguyên chuỗi. Nhóm
cần quyết định riêng có sửa sự không nhất quán này hay không; bài này giữ nguyên
mã ứng dụng. Hàm không làm tròn khi số chữ số đã có vượt precision, còn
precision 0 cắt phần thập phân đối với số thường. Ký pháp khoa học được xử lý
trước nhánh precision 0 nên giữ nguyên ký pháp trong trường hợp đó.

Không mở rộng phạm vi sang `Result` null, phần tử null trong list hoặc DAO trả
null: không có quy tắc xử lý các đầu vào đó trong phân công. Giá trị null trong
một `Result` hợp lệ vẫn được kiểm tra. Các tình huống dữ liệu sai dạng được ghi
rõ trong bảng, không suy diễn rằng API cam kết hỗ trợ mọi dữ liệu hỏng.

## Trạng thái bàn giao

Giới hạn theo yêu cầu Uyên: hoàn thành test, tài liệu, minh chứng và push lên
`unit/uyen`; không tạo PR, không merge và không push vào `team-main`/`main`.
Review, merge và kiểm tra chung sau merge vẫn là bước của nhóm, không được tính
là đã hoàn thành chỉ vì bộ test riêng chạy thành công.
