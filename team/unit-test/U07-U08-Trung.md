# Unit Test U07 và U08 — Trung

- Class mục tiêu: `org.openelisglobal.resultvalidation.util.ValidationSignals`.
- Công cụ: JUnit 4, JaCoCo 0.8.12, Java 21; không dùng mock.
- Code test: `U07ResultFlagTest.java`, `U08IsClearTest.java` (cùng package với
  class mục tiêu). Đây là test do nhóm viết, tách khỏi test gốc
  `ValidationSignalsTest.java`.
- Commit đã chạy:
  [source-commit.txt](../evidence/unit-U07-U08/source-commit.txt).
- Chạy lại: `./team/unit-test/run-U07-U08.sh` (cần `mvn install` module
  `dataexport` trước).

EC: phân hoạch tương đương; BVA: phân tích giá trị biên; DT: bảng quyết định;
CFT: kiểm thử dòng điều khiển.

## Kết quả tổng hợp

Mỗi Unit chạy riêng với dữ liệu coverage mới. Số liệu là của riêng method mục
tiêu, không phải của cả class.

| Unit | Method                | Số ca | Pass | Fail | Nhánh (C2)   | Dòng  | Minh chứng                                                                                          |
| ---- | --------------------- | ----- | ---- | ---- | ------------ | ----- | --------------------------------------------------------------------------------------------------- |
| U07  | `resultFlag`          | 32    | 32   | 0    | 20/20 (100%) | 15/15 | [XML](../evidence/unit-U07-U08/U07/jacoco/jacoco.xml), [log](../evidence/unit-U07-U08/U07/test.log) |
| U08  | `isClear` (8 tham số) | 14    | 14   | 0    | 16/16 (100%) | 1/1   | [XML](../evidence/unit-U07-U08/U08/jacoco/jacoco.xml), [log](../evidence/unit-U07-U08/U08/test.log) |

Báo cáo HTML: `team/evidence/unit-U07-U08/<Unit>/jacoco/index.html`.

## U07: resultFlag(ResultLimit, String, String)

Quy tắc: không có gì để đánh giá thì trả `null`; nếu có, gán nhãn theo thứ tự ưu
tiên INVALID → CRITICAL → ABNORMAL → NORMAL. Giá trị đúng bằng biên được tính là
nằm trong khoảng.

### Dòng điều khiển

| Nhánh | Điều kiện                       | Khi đúng trả về |
| ----- | ------------------------------- | --------------- |
| B1    | `limit == null`                 | `null`          |
| B2    | `limit.getId()` trống           | `null`          |
| B3    | `resultType` khác `"N"`         | `null`          |
| B4    | `value` trống                   | `null`          |
| E     | không đọc được thành số (catch) | `null`          |
| B5    | số không hữu hạn                | `null`          |
| B6    | `numeric < lowValid`            | INVALID         |
| B7    | `numeric > highValid`           | INVALID         |
| B8    | `isCritical(limit, numeric)`    | CRITICAL        |
| B9    | `numeric < lowNormal`           | ABNORMAL        |
| B10   | `numeric > highNormal`          | ABNORMAL        |

Khi mọi điều kiện đều sai, kết quả là NORMAL. 10 điều kiện cho 20 nhánh; JaCoCo
ghi độ phức tạp V(G) = 11. Cạnh ngoại lệ E không được JaCoCo đếm là nhánh, nên
được kiểm tra riêng bằng TC_U07_08, 09 và 31.

### Bảng quyết định

Đ: đúng; S: sai; `-`: không xét vì quy tắc đã dừng trước đó.

| Điều kiện                | R1   | R2   | R3   | R4   | R5   | R6    | R7      | R8       | R9       | R10    |
| ------------------------ | ---- | ---- | ---- | ---- | ---- | ----- | ------- | -------- | -------- | ------ |
| Có limit                 | S    | Đ    | Đ    | Đ    | Đ    | Đ     | Đ       | Đ        | Đ        | Đ      |
| Limit có ID              | -    | S    | Đ    | Đ    | Đ    | Đ     | Đ       | Đ        | Đ        | Đ      |
| Loại là số (`N`)         | -    | -    | S    | Đ    | Đ    | Đ     | Đ       | Đ        | Đ        | Đ      |
| Có giá trị               | -    | -    | -    | S    | Đ    | Đ     | Đ       | Đ        | Đ        | Đ      |
| Đọc được thành số        | -    | -    | -    | -    | S    | Đ     | Đ       | Đ        | Đ        | Đ      |
| Số hữu hạn               | -    | -    | -    | -    | -    | S     | Đ       | Đ        | Đ        | Đ      |
| Ngoài khoảng hợp lệ      | -    | -    | -    | -    | -    | -     | Đ       | S        | S        | S      |
| Ngoài ngưỡng nguy cấp    | -    | -    | -    | -    | -    | -     | -       | Đ        | S        | S      |
| Ngoài khoảng bình thường | -    | -    | -    | -    | -    | -     | -       | -        | Đ        | S      |
| **Kết quả**              | null | null | null | null | null | null  | INVALID | CRITICAL | ABNORMAL | NORMAL |
| Ca (`TC_U07_`)           | 01   | 02   | 04   | 06   | 08   | 10–12 | 13, 16  | 17, 20   | 18, 25   | 22–24  |

### Bảng test case

Dữ liệu chuẩn L (EC và BVA): ID `"1"`, hợp lệ [0; 1000], nguy cấp [10; 200],
bình thường [20; 100], loại `"N"`. Bước biên là 0.001.

| Mã test   | Đầu vào                                  | Mong đợi | Kỹ thuật và căn cứ                       | Nhánh mục tiêu   | Thực tế |
| --------- | ---------------------------------------- | -------- | ---------------------------------------- | ---------------- | ------- |
| TC_U07_01 | limit `null`; `"50"`                     | null     | DT R1                                    | B1 đúng          | PASS    |
| TC_U07_02 | L, ID `null`; `"50"`                     | null     | DT R2                                    | B2 đúng          | PASS    |
| TC_U07_03 | L, ID `" "`; `"50"`                      | null     | DT R2, EC ID toàn khoảng trắng           | B2 đúng          | PASS    |
| TC_U07_04 | L; loại `"D"`; `"50"`                    | null     | DT R3, EC loại danh mục                  | B3 đúng          | PASS    |
| TC_U07_05 | L; loại `null`; `"50"`                   | null     | DT R3, EC loại thiếu                     | B3 đúng          | PASS    |
| TC_U07_06 | L; value `null`                          | null     | DT R4                                    | B4 đúng          | PASS    |
| TC_U07_07 | L; `" "`                                 | null     | DT R4, EC khoảng trắng                   | B4 đúng          | PASS    |
| TC_U07_08 | L; `"abc"`                               | null     | DT R5, EC chữ                            | E                | PASS    |
| TC_U07_09 | L; `"50,5"`                              | null     | DT R5, EC dấu phẩy thập phân             | E                | PASS    |
| TC_U07_10 | L; `"NaN"`                               | null     | DT R6                                    | B5 đúng          | PASS    |
| TC_U07_11 | L; `"Infinity"`                          | null     | DT R6                                    | B5 đúng          | PASS    |
| TC_U07_12 | L; `"-1e400"`                            | null     | DT R6, EC tràn số mũ                     | B5 đúng          | PASS    |
| TC_U07_13 | L; `"-0.001"`                            | INVALID  | BVA dưới lowValid                        | B6 đúng          | PASS    |
| TC_U07_14 | L; `"0"`                                 | CRITICAL | BVA tại lowValid                         | B6 sai, B8 đúng  | PASS    |
| TC_U07_15 | L; `"1000"`                              | CRITICAL | BVA tại highValid                        | B7 sai, B8 đúng  | PASS    |
| TC_U07_16 | L; `"1000.001"`                          | INVALID  | BVA trên highValid; ưu tiên hơn CRITICAL | B7 đúng          | PASS    |
| TC_U07_17 | L; `"9.999"`                             | CRITICAL | BVA dưới lowCritical                     | B8 đúng          | PASS    |
| TC_U07_18 | L; `"10"`                                | ABNORMAL | BVA tại lowCritical                      | B8 sai, B9 đúng  | PASS    |
| TC_U07_19 | L; `"200"`                               | ABNORMAL | BVA tại highCritical                     | B8 sai, B10 đúng | PASS    |
| TC_U07_20 | L; `"200.001"`                           | CRITICAL | BVA trên highCritical                    | B8 đúng          | PASS    |
| TC_U07_21 | L; `"19.999"`                            | ABNORMAL | BVA dưới lowNormal                       | B9 đúng          | PASS    |
| TC_U07_22 | L; `"20"`                                | NORMAL   | BVA tại lowNormal                        | B9, B10 sai      | PASS    |
| TC_U07_23 | L; `"50"`                                | NORMAL   | EC giữa khoảng                           | B9, B10 sai      | PASS    |
| TC_U07_24 | L; `"100"`                               | NORMAL   | BVA tại highNormal                       | B9, B10 sai      | PASS    |
| TC_U07_25 | L; `"100.001"`                           | ABNORMAL | BVA trên highNormal                      | B10 đúng         | PASS    |
| TC_U07_26 | Limit chỉ có ID, không biên; `"-999999"` | NORMAL   | EC biên chưa cấu hình                    | B6–B10 sai       | PASS    |
| TC_U07_27 | Limit chỉ có khoảng bình thường; `"500"` | ABNORMAL | EC không có ngưỡng nguy cấp              | B8 sai, B10 đúng | PASS    |
| TC_U07_28 | L; `" 50 "`                              | NORMAL   | EC khoảng trắng hai đầu                  | B4 sai           | PASS    |
| TC_U07_29 | L; `"5×10¹"`                             | NORMAL   | EC ký pháp khoa học viết tay             | B5 sai           | PASS    |
| TC_U07_30 | L; `"5 x 10^2"`                          | CRITICAL | EC ký pháp khoa học dạng `^`             | B8 đúng          | PASS    |
| TC_U07_31 | L; `">1000"`                             | null     | EC có dấu so sánh (hành vi hiện tại)     | E                | PASS    |
| TC_U07_32 | L; `"50d"`                               | NORMAL   | EC hậu tố kiểu Java (hành vi hiện tại)   | B5 sai           | PASS    |

## U08: isClear (8 tham số)

Quy tắc: kết quả vào nhóm Clear khi biết khoảng tham chiếu, giá trị nằm trong
khoảng, QC không phải `FAIL` và không có tín hiệu chặn nào.

### Dòng điều khiển

Một biểu thức `&&` gồm 8 toán hạng C1–C8 theo đúng thứ tự tham số. Toán hạng đầu
tiên không đạt sẽ trả `false` ngay. 8 điều kiện cho 16 nhánh, V(G) = 9.

### Bảng quyết định rút gọn

| Điều kiện          | R1  | R2  | R3  | R4  | R5  | R6  | R7  | R8  | R9  |
| ------------------ | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| C1 `rangeKnown`    | S   | Đ   | Đ   | Đ   | Đ   | Đ   | Đ   | Đ   | Đ   |
| C2 `inRange`       | -   | S   | Đ   | Đ   | Đ   | Đ   | Đ   | Đ   | Đ   |
| C3 QC là `FAIL`    | -   | -   | Đ   | S   | S   | S   | S   | S   | S   |
| C4 `nceOpen`       | -   | -   | -   | Đ   | S   | S   | S   | S   | S   |
| C5 `modified`      | -   | -   | -   | -   | Đ   | S   | S   | S   | S   |
| C6 `critical`      | -   | -   | -   | -   | -   | Đ   | S   | S   | S   |
| C7 `nonconforming` | -   | -   | -   | -   | -   | -   | Đ   | S   | S   |
| C8 `ackPending`    | -   | -   | -   | -   | -   | -   | -   | Đ   | S   |
| **Clear**          | S   | S   | S   | S   | S   | S   | S   | S   | Đ   |
| Ca (`TC_U08_`)     | 02  | 03  | 04  | 05  | 06  | 07  | 08  | 09  | 01  |

### Phân hoạch tương đương của qcStatus

Lớp chặn: đúng chuỗi `"FAIL"`. Lớp không chặn: `"PASS"`, `"UNKNOWN"`, `null`,
chuỗi khác. Thiếu QC không được coi là FAIL.

### Bảng test case

Giá trị chuẩn A: `rangeKnown`, `inRange` đúng; QC `PASS`; năm tín hiệu còn lại
sai. Các ca 02–13 chỉ đổi một yếu tố so với A.

| Mã test   | Đầu vào                   | Mong đợi          | Kỹ thuật và căn cứ     | Nhánh mục tiêu | Thực tế |
| --------- | ------------------------- | ----------------- | ---------------------- | -------------- | ------- |
| TC_U08_01 | A                         | true              | DT R9                  | C1–C8 đều đạt  | PASS    |
| TC_U08_02 | `rangeKnown = false`      | false             | DT R1                  | C1 chặn        | PASS    |
| TC_U08_03 | `inRange = false`         | false             | DT R2                  | C2 chặn        | PASS    |
| TC_U08_04 | QC `"FAIL"`               | false             | DT R3, EC lớp chặn     | C3 chặn        | PASS    |
| TC_U08_05 | `nceOpen = true`          | false             | DT R4                  | C4 chặn        | PASS    |
| TC_U08_06 | `modified = true`         | false             | DT R5                  | C5 chặn        | PASS    |
| TC_U08_07 | `critical = true`         | false             | DT R6                  | C6 chặn        | PASS    |
| TC_U08_08 | `nonconforming = true`    | false             | DT R7                  | C7 chặn        | PASS    |
| TC_U08_09 | `ackPending = true`       | false             | DT R8                  | C8 chặn        | PASS    |
| TC_U08_10 | QC `"UNKNOWN"`            | true              | EC không chặn          | C3 đạt         | PASS    |
| TC_U08_11 | QC `null`                 | true              | EC thiếu QC            | C3 đạt         | PASS    |
| TC_U08_12 | QC `""`                   | true              | EC chuỗi rỗng          | C3 đạt         | PASS    |
| TC_U08_13 | QC `"fail"`               | true              | EC khác chữ hoa/thường | C3 đạt         | PASS    |
| TC_U08_14 | Đủ 256 tổ hợp 8 điều kiện | chỉ A trả về true | DT đầy đủ              | Mọi nhánh      | PASS    |

## Nhánh còn thiếu

Không còn nhánh nào chưa phủ trong hai method mục tiêu.

## Quan sát để nhóm xem xét

Các ca dưới đây ghi lại hành vi hiện tại của mã nguồn. Chúng pass không có nghĩa
hành vi đó đúng nghiệp vụ; chưa đối chiếu với đặc tả và chưa kiểm tra nơi gọi có
lọc dữ liệu trước hay không. Mã ứng dụng được giữ nguyên.

- TC_U07_31: giá trị có dấu so sánh như `">1000"` không được gắn nhãn, dù vượt
  khoảng hợp lệ.
- TC_U07_32: `"50d"` được đọc là số 50 vì `Double.parseDouble` chấp nhận hậu tố
  `d`, `f`.
- TC_U08_13: so sánh QC phân biệt hoa/thường, nên `"fail"` không chặn.
