# Bảng test case U03 và U04

EC: phân hoạch tương đương; BVA: phân tích giá trị biên; CFT: kiểm thử dòng điều
khiển. Mã nhánh B và C được định nghĩa trong [coverage.md](coverage.md). Một ca
có thể đáp ứng đồng thời nhiều kỹ thuật. Không tách thành nhiều test trùng nhau
chỉ để đếm kỹ thuật.

Mỗi dòng tương ứng đúng một instance của JUnit Parameterized; tên trong XML có
mã `TC_U03_nn` hoặc `TC_U04_nn`. Kết quả thực tế theo từng mã nằm trong
`evidence/U03/surefire.xml` hoặc `evidence/U04/surefire.xml`; trường
`<failure>`, `<error>`, `<skipped>` xác định ca không đạt. Không điền pass theo
dự đoán. Commit mã đã chạy và tổng số thực tế nằm trong
[summary.json](evidence/summary.json).

## U03

Quy tắc: giá trị trống trả chuỗi rỗng; D/M/C tra danh mục; N định dạng theo
precision và ký pháp; A bỏ phần từ dấu `(` và trim; loại khác giữ nguyên.
`p=null` nghĩa là không gọi setter precision, accessor trả `-1`. `null` không
phải chuỗi chữ. Chuỗi trong cột đầu vào và mong đợi viết theo literal Java; `\t`
biểu diễn tab. Mock danh mục `101` trả entry `Positive`; `missing` trả null. Các
ca còn lại không được gọi DictionaryService.

| Mã test   | Loại; giá trị; p                   | Mong đợi               | Kỹ thuật và căn cứ                                    | Nhánh mục tiêu                  | Kết quả thực tế |
| --------- | ---------------------------------- | ---------------------- | ----------------------------------------------------- | ------------------------------- | --------------- |
| TC_U03_01 | N; null; null                      | `""`                   | EC giá trị null                                       | B1 đúng                         | PASS            |
| TC_U03_02 | D; `""`; null                      | `""`                   | EC chuỗi rỗng, không lookup                           | B1 đúng                         | PASS            |
| TC_U03_03 | A; `" \t "`; null                  | `""`                   | EC khoảng trắng, dừng sớm                             | B1 đúng                         | PASS            |
| TC_U03_04 | D; `"101"`; null                   | `"Positive"`           | EC danh mục                                           | B2 đúng, helper có entry        | PASS            |
| TC_U03_05 | M; `"101"`; null                   | `"Positive"`           | EC biến thể multiselect                               | B2 đúng                         | PASS            |
| TC_U03_06 | C; `"101"`; null                   | `"Positive"`           | EC biến thể cascading                                 | B2 đúng                         | PASS            |
| TC_U03_07 | D; `"missing"`; null               | `""`                   | EC danh mục không tồn tại                             | B2 đúng, helper không entry     | PASS            |
| TC_U03_08 | N; `"12.345"`; null                | `"12.345"`             | EC precision chưa cấu hình; BVA p=-1                  | B5 sai, B6 có dấu, B7 không lặp | PASS            |
| TC_U03_09 | N; `"12"`; null                    | `"12."`                | EC baseline chưa cấu hình; BVA p=-1; xem lưu ý README | B6 không dấu, B7 không lặp      | PASS            |
| TC_U03_10 | N; `"12.999"`; 0                   | `"12"`                 | BVA p=0; không làm tròn                               | B5 đúng                         | PASS            |
| TC_U03_11 | N; `"12"`; 0                       | `"12"`                 | EC số nguyên, BVA p=0                                 | B5 đúng                         | PASS            |
| TC_U03_12 | N; `"-12.999"`; 0                  | `"-12"`                | EC số âm, BVA p=0                                     | B5 đúng                         | PASS            |
| TC_U03_13 | N; `"12"`; 1                       | `"12.0"`               | BVA p=1 cạnh p=0                                      | B6 không dấu, B7 lặp một lần    | PASS            |
| TC_U03_14 | N; `"12"`; 2                       | `"12.00"`              | EC số nguyên, p dương                                 | B7 lặp nhiều lần                | PASS            |
| TC_U03_15 | N; `"12.3"`; 2                     | `"12.30"`              | BVA số chữ số=p-1                                     | B6 có dấu, B7 vào rồi thoát     | PASS            |
| TC_U03_16 | N; `"12.34"`; 2                    | `"12.34"`              | BVA số chữ số=p                                       | B7 sai ngay                     | PASS            |
| TC_U03_17 | N; `"12.345"`; 2                   | `"12.345"`             | BVA số chữ số=p+1; không làm tròn/cắt                 | B7 sai ngay                     | PASS            |
| TC_U03_18 | N; `"12."`; 2                      | `"12.00"`              | BVA không có chữ số sau dấu chấm                      | B6 có dấu, B7 lặp hai lần       | PASS            |
| TC_U03_19 | N; `"1.5e5"`; null                 | `"1.5e5"`              | EC khoa học, BVA p=-1                                 | B4 đúng, helper giữ nguyên      | PASS            |
| TC_U03_20 | N; `"1.5e5"`; 0                    | `"1.5e5"`              | BVA p=0, ưu tiên nhánh khoa học                       | B4 đúng, không tới B5           | PASS            |
| TC_U03_21 | N; `"1.5e5"`; 2                    | `"1.50e5"`             | BVA mantissa có p-1 chữ số                            | B4 đúng, helper đệm             | PASS            |
| TC_U03_22 | N; `"1.56e5"`; 2                   | `"1.56e5"`             | BVA mantissa có p chữ số                              | B4 đúng, helper không đệm       | PASS            |
| TC_U03_23 | N; `"1.567e5"`; 2                  | `"1.567e5"`            | BVA mantissa có p+1 chữ số                            | B4 đúng, không làm tròn         | PASS            |
| TC_U03_24 | N; `"<2E-3"`; 2                    | `"<2.00E-3"`           | EC so sánh, E hoa, mũ âm, mantissa nguyên             | B4 đúng, helper giữ ký pháp     | PASS            |
| TC_U03_25 | N; `"1.5 x 10^5"`; 2               | `"1.50 x 10^5"`        | EC ký pháp nhân 10, khác getValue chuẩn hóa           | B4 đúng, dùng enteredValue thật | PASS            |
| TC_U03_26 | N; `"10⁻³"`; 2                     | `"10⁻³"`               | EC lũy thừa 10 không mantissa tường minh              | B4 đúng, helper giữ nguyên      | PASS            |
| TC_U03_27 | A; `" Detected (qualified)"`; null | `"Detected"`           | EC alpha có chú thích                                 | B8 đúng, B9 đúng                | PASS            |
| TC_U03_28 | A; `" Detected "`; null            | `"Detected"`           | EC alpha không chú thích, trim                        | B8 đúng, B9 đúng                | PASS            |
| TC_U03_29 | R; `" free text (note) "`; null    | `" free text (note) "` | EC ghi chú không bị xử lý như alpha                   | B8 sai, fallback                | PASS            |
| TC_U03_30 | T; `"1:80"`; null                  | `"1:80"`               | EC titer                                              | fallback                        | PASS            |
| TC_U03_31 | X; `"unknown"`; null               | `"unknown"`            | EC loại không nhận diện                               | fallback                        | PASS            |
| TC_U03_32 | null; `"untyped"`; null            | `"untyped"`            | EC thiếu loại                                         | fallback, helper loại trống     | PASS            |
| TC_U03_33 | `""`; `"untyped"`; null            | `"untyped"`            | EC loại rỗng                                          | fallback, helper loại trống     | PASS            |

## U04

Quy tắc: input phải có value không trống và loại M. DAO nhận đúng Analysis của
input; từng phần tử được giữ nếu value không trống và loại thuộc M/C. Ghép theo
thứ tự DAO, không sort hay tự khử trùng lặp, không có dấu phẩy đầu/cuối. Ký hiệu
`(loại:value)` là một Result thật. Với input M có value `root`, DAO trả đúng
list ở bảng; trường hợp dừng sớm không được gọi DAO.

| Mã test   | Input loại:value | List mock trả về                                           | Mong đợi        | Kỹ thuật và căn cứ                                   | Nhánh mục tiêu                   | Kết quả thực tế |
| --------- | ---------------- | ---------------------------------------------------------- | --------------- | ---------------------------------------------------- | -------------------------------- | --------------- |
| TC_U04_01 | M:null           | Không gọi DAO                                              | `""`            | EC giá trị null                                      | C1 đúng                          | PASS            |
| TC_U04_02 | M:`""`           | Không gọi DAO                                              | `""`            | EC chuỗi rỗng                                        | C1 đúng                          | PASS            |
| TC_U04_03 | M:`" \t "`       | Không gọi DAO                                              | `""`            | EC khoảng trắng                                      | C1 đúng                          | PASS            |
| TC_U04_04 | D:101            | Không gọi DAO                                              | `""`            | EC không phải M                                      | C2 sai                           | PASS            |
| TC_U04_05 | C:101            | Không gọi DAO                                              | `""`            | EC C chỉ hợp lệ ở phần tử con                        | C2 sai                           | PASS            |
| TC_U04_06 | null:101         | Không gọi DAO                                              | `""`            | EC loại null                                         | C2 sai                           | PASS            |
| TC_U04_07 | M:root           | `[]`                                                       | `""`            | EC list rỗng, CFT 0 vòng                             | C3 sai ngay                      | PASS            |
| TC_U04_08 | M:root           | `(M:101)`                                                  | `"101"`         | EC một chọn, CFT 1 vòng                              | C4/C5/C6 đúng, không dấu phẩy    | PASS            |
| TC_U04_09 | M:root           | `(M:303),(M:101),(M:202)`                                  | `"303,101,202"` | EC nhiều chọn, CFT nhiều vòng, thứ tự không sort     | C6 đúng rồi sai                  | PASS            |
| TC_U04_10 | M:root           | `(C:202)`                                                  | `"202"`         | EC biến thể C hợp lệ                                 | C5 đúng qua helper               | PASS            |
| TC_U04_11 | M:root           | `(M:null),(M:""),(M:" \t "),(D:999),(null:999),("":999)`   | `""`            | EC mọi phần tử bị lọc                                | C4 sai và C5 sai                 | PASS            |
| TC_U04_12 | M:root           | `(D:999),(M:""),(M:303),(M:null),(A:text),(C:101),(M:" ")` | `"303,101"`     | EC hợp lệ xen sai ở đầu/giữa/cuối; không dư dấu phẩy | C4/C5 hai hướng, C6 đúng rồi sai | PASS            |
| TC_U04_13 | M:root           | `(M:101),(C:101)`                                          | `"101,101"`     | EC ID lặp, không tự khử trùng                        | C6 sai ở lần chọn thứ hai        | PASS            |
