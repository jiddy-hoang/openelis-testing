# Test Cases – OpenELIS Testing

**Branch:** `unit/tung`  
**Test framework:** JUnit 4  
**Coverage tool:** JaCoCo  
**Testing level:** Unit Testing

> Ghi chú: Kết quả Pass dưới đây được ghi theo bảng tổng hợp test case đã cung cấp. Cần đối chiếu với log chạy Maven thực tế trước khi chốt báo cáo.

---

## U05 – `isModified(String)`

**Testing techniques:** Equivalence Class Partitioning (EC), Boundary Value Analysis (BVA), Control Flow Testing (CFT).

| Mã | Đầu vào `revision` | Mong đợi | Kết quả | Kỹ thuật | Nhánh mục tiêu |
|---|---|---|---|---|---|
| TC_U05_01 | `null` | `false` | Pass | EC | Đầu vào null |
| TC_U05_02 | `""` | `false` | Pass | EC | Chuỗi rỗng |
| TC_U05_03 | `"   "` | `false` | Pass | EC | Chuỗi chỉ chứa khoảng trắng |
| TC_U05_04 | `"0"` | `false` | Pass | BVA | Giá trị 0 |
| TC_U05_05 | `"1"` | `false` | Pass | BVA | Giá trị 1 |
| TC_U05_06 | `"2"` | `true` | Pass | BVA | Giá trị ngay trên ngưỡng 1 |
| TC_U05_07 | `"5"` | `true` | Pass | EC | Giá trị hợp lệ lớn hơn 1 |
| TC_U05_08 | `" 2 "` | `true` | Pass | EC | Chuỗi số có khoảng trắng |
| TC_U05_09 | `"abc"` | `false` | Pass | EC | Dữ liệu không phải số |
| TC_U05_10 | `"2147483648"` | `false` | Pass | BVA | Giá trị vượt giới hạn Integer.MAX_VALUE |

---

## U06 – `isCritical(ResultLimit, double)`

**Testing techniques:** Equivalence Class Partitioning (EC), Boundary Value Analysis (BVA), Control Flow Testing (CFT).

| Mã | Dữ liệu đầu vào | Mong đợi | Kết quả | Kỹ thuật | Nhánh mục tiêu |
|---|---|---|---|---|---|
| TC_U06_01 | `limit = null` | `false` | Pass | EC | ResultLimit null |
| TC_U06_02 | Không có ngưỡng hữu hạn | `false` | Pass | EC | Không có ngưỡng hợp lệ |
| TC_U06_03 | Ngưỡng dưới = 10, giá trị = 5 | `true` | Pass | BVA | Giá trị thấp hơn ngưỡng dưới |
| TC_U06_04 | Ngưỡng dưới = 10, giá trị = 10 | `false` | Pass | BVA | Giá trị bằng ngưỡng dưới |
| TC_U06_05 | Ngưỡng dưới = 10, giá trị = 15 | `false` | Pass | EC | Giá trị trong vùng bình thường |
| TC_U06_06 | Ngưỡng trên = 20, giá trị = 25 | `true` | Pass | BVA | Giá trị cao hơn ngưỡng trên |
| TC_U06_07 | Ngưỡng trên = 20, giá trị = 20 | `false` | Pass | BVA | Giá trị bằng ngưỡng trên |
| TC_U06_08 | Ngưỡng trên = 20, giá trị = 15 | `false` | Pass | EC | Giá trị dưới ngưỡng trên |
| TC_U06_09 | Ngưỡng dưới = 10, trên = 20, giá trị = 15 | `false` | Pass | EC | Giá trị nằm giữa hai ngưỡng |
| TC_U06_10 | Ngưỡng dưới = 10, trên = 20, giá trị = 5 | `true` | Pass | BVA | Giá trị thấp hơn ngưỡng dưới |
| TC_U06_11 | Ngưỡng dưới = 10, trên = 20, giá trị = 25 | `true` | Pass | BVA | Giá trị cao hơn ngưỡng trên |

---

## Tổng kết

| Hạng mục | Số lượng |
|---|---:|
| Tổng số test case U05 | 10 |
| Tổng số test case U06 | 11 |
| **Tổng số test case** | **21** |

### Testing techniques

- **EC (Equivalence Class Partitioning):** Phân vùng tương đương.
- **BVA (Boundary Value Analysis):** Phân tích giá trị biên.
- **CFT (Control Flow Testing):** Kiểm thử luồng điều khiển.

### Ghi chú

- Cột **Kết quả** thể hiện trạng thái Pass theo bảng tổng hợp test case được cung cấp.
- Cột **Nhánh mục tiêu** mô tả điều kiện đầu vào mà test case hướng đến; cần đối chiếu mã nguồn để xác nhận chính xác các nhánh điều khiển.
- JaCoCo được sử dụng để đo độ bao phủ mã nguồn. Kết quả Pass của JUnit không đồng nghĩa với việc đã đạt 100% code coverage.
