# Dòng điều khiển và độ phủ nhánh

## Cách đo C2

Mỗi Unit chạy riêng suite của Uyên bằng JUnit 4 và agent JaCoCo 0.8.12.
`jacoco.append=false` với file `.exec` riêng ngăn cộng dồn từ các test gốc hay
Unit khác. XML/HTML được xuất bằng project report-only sau lượt chạy tương ứng.
Đọc counter `BRANCH` của đúng method có descriptor
`(Lorg/openelisglobal/result/valueholder/Result;)Ljava/lang/String;`. C2 =
covered / (covered + missed), không lấy coverage toàn class.

Helper `getDictEntry`, `Result.getValue`, `StringUtil.isScientificNotation`,
`StringUtil.padMantissa` và bộ phân loại loại kết quả đều chạy thật. Ca test bao
gồm những hành vi helper quan trọng, nhưng phần trăm method ngoài không được
dùng để tuyên bố tất cả nhánh của helper đều được phủ. Report chọn một class để
giữ minh chứng gọn; không áp dụng yêu cầu 100% cho toàn class.

## U03

```mermaid
flowchart TD
    S([Bắt đầu]) --> B1{B1 value trống?}
    B1 -- Có --> E1[Trả chuỗi rỗng]
    B1 -- Không --> B2{B2 D/M/C?}
    B2 -- Có --> D[Tra danh mục và trả entry hoặc rỗng]
    B2 -- Không --> B3{B3 số N?}
    B3 -- Có --> B4{B4 ký pháp khoa học?}
    B4 -- Có --> P[padMantissa rồi trả về]
    B4 -- Không --> B5{B5 precision bằng 0?}
    B5 -- Có --> I[Trả phần trước dấu chấm]
    B5 -- Không --> B6{B6 chưa có dấu chấm?}
    B6 -- Có --> DOT[Thêm dấu chấm, startFill = 0]
    B6 -- Không --> LEN[startFill = số chữ số sau dấu chấm]
    DOT --> B7{B7 i nhỏ hơn precision?}
    LEN --> B7
    B7 -- Có --> PAD[Thêm 0 và tăng i]
    PAD --> B7
    B7 -- Không --> OUT[Trả chuỗi số]
    B3 -- Không --> B8{B8 loại A?}
    B8 -- Không --> F[Trả value nguyên trạng]
    B8 -- Có --> B9{B9 value không trống?}
    B9 -- Có --> A[Cắt từ dấu ngoặc rồi trim]
    B9 -- Không, không khả thi --> F
```

| Điều kiện                  | Ca cho hướng đúng | Ca cho hướng sai                      |
| -------------------------- | ----------------- | ------------------------------------- |
| B1 value trống             | 01–03             | 04–33                                 |
| B2 dictionary variant      | 04–07             | 08–33                                 |
| B3 numeric                 | 08–26             | 27–33                                 |
| B4 scientific notation     | 19–26             | 08–18                                 |
| B5 precision = 0           | 10–12             | 08–09, 13–18                          |
| B6 không chứa dấu chấm     | 09, 13–14         | 08, 15–18                             |
| B7 vòng đệm i < precision  | 13–15, 18         | 08–09, 16–17; thoát vòng ở 13–15, 18  |
| B8 alpha                   | 27–28             | 29–33                                 |
| B9 alpha value không trống | 27–28             | Không khả thi với Result thật ổn định |

Các mã số trong bảng là hậu tố `TC_U03_`. Với B9, B1 đã trả về nếu
`GenericValidator.isBlankOrNull(result.getValue())` đúng. Sau đó không có bước
nào thay đổi value trong đường alpha. Vì vậy không thể vừa vượt B1 vừa có
`!isBlankOrNull(value)` sai ở B9 với đối tượng thật, không bị thay đổi đồng
thời. Không dùng mock trả value khác nhau theo số lần gọi để ép phủ nhánh đó:
điều đó không đại diện dữ liệu nghiệp vụ hợp lệ của Unit.

Các ca precision -1/0/1 và độ dài thập phân p-1/p/p+1 kiểm tra BVA độc lập với
coverage. Kiểm tra số thường và khoa học cho thấy không làm tròn; kiểm tra
khoảng trắng, loại D/M/C/A/R/T, loại lạ và loại thiếu là các lớp EC khác nhau.
Helper danh mục có cả trường hợp tìm thấy entry và không tìm thấy entry.

## U04

```mermaid
flowchart TD
    S([Bắt đầu]) --> C1{C1 value trống?}
    C1 -- Có --> E[Trả chuỗi rỗng]
    C1 -- Không --> C2{C2 input loại M?}
    C2 -- Không --> E
    C2 -- Có --> Q[DAO lấy list theo đúng Analysis, firstPass = true]
    Q --> C3{C3 còn phần tử?}
    C3 -- Không --> R[Trả buffer]
    C3 -- Có --> C4{C4 value phần tử không trống?}
    C4 -- Không --> C3
    C4 -- Có --> C5{C5 loại M hoặc C?}
    C5 -- Không --> C3
    C5 -- Có --> C6{C6 firstPass?}
    C6 -- Có --> F[firstPass = false]
    C6 -- Không --> COMMA[Thêm dấu phẩy]
    F --> APPEND[Thêm value]
    COMMA --> APPEND
    APPEND --> C3
```

| Điều kiện                    | Ca cho hướng đúng | Ca cho hướng sai         |
| ---------------------------- | ----------------- | ------------------------ |
| C1 input value trống         | 01–03             | 04–13                    |
| C2 input loại M              | 07–13             | 04–06                    |
| C3 còn phần tử               | 08–13             | 07 và thoát vòng ở 08–13 |
| C4 value phần tử không trống | 08–13             | 11–12                    |
| C5 multiselect variant       | 08–10, 12–13      | 11–12                    |
| C6 firstPass                 | 08–10, 12–13      | 09, 12–13                |

Các mã số là hậu tố `TC_U04_`. EC gồm list rỗng, một/nhiều phần tử, toàn phần tử
bị lọc và list trộn. Dữ liệu không được sắp xếp sẵn giúp phát hiện sort sai;
phần tử bị lọc ở đầu/giữa/cuối giúp phát hiện cập nhật firstPass sai và dấu phẩy
dư. TC_U04_13 xác nhận không tự khử trùng ID.

## Kết quả thực nghiệm

Mã ứng dụng và test đã chạy tại commit
`878cfdac762671eafc1d2f6e66b5901c6c1af5d1`. Lượt ghi minh chứng ngày 05/12/2026
dùng Java 21.0.8, Maven 3.9.11, JUnit 4.13.1, Mockito 2.21.0 và JaCoCo 0.8.12.
Cả 46 ca đều pass; không có failure, error hoặc skipped.

| Unit | Test pass | Nhánh phủ/tổng | C2     | Dòng phủ/tổng | Nhánh thiếu                                        |
| ---- | --------- | -------------- | ------ | ------------- | -------------------------------------------------- |
| U03  | 33/33     | 17/18          | 94,44% | 23/23         | B9 sai, dòng 169, không khả thi như phân tích trên |
| U04  | 13/13     | 12/12          | 100%   | 16/16         | Không có                                           |

JaCoCo HTML làm tròn C2 U03 thành 94%; tỷ lệ chính xác 17/18 là 94,44%. Không
sửa mẫu số JaCoCo thành 17 để tuyên bố C2 100%. Cả 17 nhánh khả thi của U03 đều
được thực thi. Helper `getDictEntry` có 2/2 nhánh được phủ trong lượt U03. Bộ
đếm dòng khác với nhánh: phủ hết dòng không có nghĩa phủ hết nhánh.

Minh chứng độc lập:

- U03: [JUnit XML](evidence/U03/surefire.xml), [log](evidence/U03/test.log),
  [JaCoCo HTML](evidence/U03/jacoco/org.openelisglobal.result.service/ResultServiceImpl.html),
  [JaCoCo XML](evidence/U03/jacoco/jacoco.xml).
- U04: [JUnit XML](evidence/U04/surefire.xml), [log](evidence/U04/test.log),
  [JaCoCo HTML](evidence/U04/jacoco/org.openelisglobal.result.service/ResultServiceImpl.html),
  [JaCoCo XML](evidence/U04/jacoco/jacoco.xml).
- [summary.json](evidence/summary.json) chứa commit đã chạy, thời điểm, tên
  suite/method, bộ đếm coverage và SHA-256 của mỗi XML.

Spotless apply và check trên hai file test đã thành công trước commit mã test.
Maven đã biên dịch source test của backend rồi chạy đúng hai suite được chỉ
định. Đây không phải kết quả toàn bộ test nhóm, CI, integration hoặc E2E.
