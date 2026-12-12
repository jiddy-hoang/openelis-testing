# Test Cases – OpenELIS Testing

**Branch:** `unit/tung`  
**Test framework:** JUnit 4  
**Coverage tool:** JaCoCo  
**Testing level:** Unit Testing

> Lượt chạy ngày 13/12/2026 dùng commit 554329c75. Cả 27 ca đều Pass.
> [Xem minh chứng](team/evidence/unit/tung/verified-20261213/) gồm log trích
> dẫn, báo cáo Surefire đã bỏ thuộc tính môi trường và phần JaCoCo của
> ValidationSignals. Các file ngoài thư mục này ghi lại lượt chạy ban đầu với 21
> ca.

---

## U05 – `isModified(String)`

**Testing techniques:** Equivalence Class Partitioning (EC), Boundary Value
Analysis (BVA), Control Flow Testing (CFT).

| Mã        | Đầu vào `revision` | Mong đợi | Kết quả | Kỹ thuật | Nhánh mục tiêu                          |
| --------- | ------------------ | -------- | ------- | -------- | --------------------------------------- |
| TC_U05_01 | `null`             | `false`  | Pass    | EC       | Đầu vào null                            |
| TC_U05_02 | `""`               | `false`  | Pass    | EC       | Chuỗi rỗng                              |
| TC_U05_03 | `" "`              | `false`  | Pass    | EC       | Chuỗi chỉ chứa khoảng trắng             |
| TC_U05_04 | `"0"`              | `false`  | Pass    | BVA      | Giá trị 0                               |
| TC_U05_05 | `"1"`              | `false`  | Pass    | BVA      | Giá trị 1                               |
| TC_U05_06 | `"2"`              | `true`   | Pass    | BVA      | Giá trị ngay trên ngưỡng 1              |
| TC_U05_07 | `"5"`              | `true`   | Pass    | EC       | Giá trị hợp lệ lớn hơn 1                |
| TC_U05_08 | `" 2 "`            | `true`   | Pass    | EC       | Chuỗi số có khoảng trắng                |
| TC_U05_09 | `"abc"`            | `false`  | Pass    | EC       | Dữ liệu không phải số                   |
| TC_U05_10 | `"2147483648"`     | `false`  | Pass    | BVA      | Giá trị vượt giới hạn Integer.MAX_VALUE |
| TC_U05_11 | `"-1"`             | `false`  | Pass    | EC       | Số âm (P03)                             |
| TC_U05_12 | `"2147483647"`     | `true`   | Pass    | BVA      | Số nguyên lớn nhất (P02)                |

---

## U06 – `isCritical(ResultLimit, double)`

**Testing techniques:** Equivalence Class Partitioning (EC), Boundary Value
Analysis (BVA), Control Flow Testing (CFT).

| Mã        | Dữ liệu đầu vào                           | Mong đợi | Kết quả | Kỹ thuật | Nhánh mục tiêu                 |
| --------- | ----------------------------------------- | -------- | ------- | -------- | ------------------------------ |
| TC_U06_01 | `limit = null`                            | `false`  | Pass    | EC       | ResultLimit null               |
| TC_U06_02 | Không có ngưỡng hữu hạn                   | `false`  | Pass    | EC       | Không có ngưỡng hợp lệ         |
| TC_U06_03 | Ngưỡng dưới = 10, giá trị = 5             | `true`   | Pass    | EC       | Giá trị thấp hơn ngưỡng dưới   |
| TC_U06_04 | Ngưỡng dưới = 10, giá trị = 10            | `false`  | Pass    | BVA      | Giá trị bằng ngưỡng dưới       |
| TC_U06_05 | Ngưỡng dưới = 10, giá trị = 15            | `false`  | Pass    | EC       | Giá trị trong vùng bình thường |
| TC_U06_06 | Ngưỡng trên = 20, giá trị = 25            | `true`   | Pass    | EC       | Giá trị cao hơn ngưỡng trên    |
| TC_U06_07 | Ngưỡng trên = 20, giá trị = 20            | `false`  | Pass    | BVA      | Giá trị bằng ngưỡng trên       |
| TC_U06_08 | Ngưỡng trên = 20, giá trị = 15            | `false`  | Pass    | EC       | Giá trị dưới ngưỡng trên       |
| TC_U06_09 | Ngưỡng dưới = 10, trên = 20, giá trị = 15 | `false`  | Pass    | EC       | Giá trị nằm giữa hai ngưỡng    |
| TC_U06_10 | Ngưỡng dưới = 10, trên = 20, giá trị = 5  | `true`   | Pass    | EC       | Giá trị thấp hơn ngưỡng dưới   |
| TC_U06_11 | Ngưỡng dưới = 10, trên = 20, giá trị = 25 | `true`   | Pass    | EC       | Giá trị cao hơn ngưỡng trên    |
| TC_U06_12 | [10, 20], giá trị = 9.999                 | `true`   | Pass    | BVA      | Ngay dưới 10 (P08)             |
| TC_U06_13 | [10, 20], giá trị = 10.001                | `false`  | Pass    | BVA      | Ngay trên 10 (P07)             |
| TC_U06_14 | [10, 20], giá trị = 19.999                | `false`  | Pass    | BVA      | Ngay dưới 20 (P07)             |
| TC_U06_15 | [10, 20], giá trị = 20.001                | `true`   | Pass    | BVA      | Ngay trên 20 (P09)             |

---

## Tổng kết

| Hạng mục              | Số lượng |
| --------------------- | -------: |
| Tổng số test case U05 |       12 |
| Tổng số test case U06 |       15 |
| **Tổng số test case** |   **27** |

### Testing techniques

- **EC (Equivalence Class Partitioning):** Phân vùng tương đương.
- **BVA (Boundary Value Analysis):** Phân tích giá trị biên.
- **CFT (Control Flow Testing):** Kiểm thử luồng điều khiển.

### Độ phủ nhánh

JaCoCo ghi nhận 4/4 nhánh cho isModified(String) và 14/14 nhánh cho
isCritical(ResultLimit, double). Sáu ca bổ sung kiểm tra dữ liệu còn thiếu ở EC
và BVA. C2 của hai hàm vẫn là 100%.
