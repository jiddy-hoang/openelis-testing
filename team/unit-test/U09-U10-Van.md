# Unit Test — U09 & U10

---

## U09 — `allClear(Collection<AnalysisItem>)` (dòng 302–305)

```java
public static boolean allClear(Collection<AnalysisItem> rowsOfOneAnalysis) {
    return rowsOfOneAnalysis != null && !rowsOfOneAnalysis.isEmpty()
            && rowsOfOneAnalysis.stream().allMatch(ValidationSignals::isClear);
}
```

### Quy tắc nghiệp vụ
Một xét nghiệm nhiều thành phần chỉ "Clear" khi **mọi dòng** đều Clear. Xét nghiệm
không có dòng nào thì **không bao giờ** Clear (fail-safe). Một dòng không đạt, ở bất kỳ
vị trí nào, cũng chặn cả xét nghiệm.

### CFG và độ phức tạp vòng

```
 (1) vào
  |
 [d1] rows != null ? --F--> (R) return false
  | T
 [d2] !rows.isEmpty() ? --F--> (R) return false
  | T
 [d3] vòng allMatch: còn phần tử? --F (hết)--> return true
  | T
 [d4] isClear(row) ? --T--> quay lại d3
  | F
  +--> return false (dừng sớm)
```

Số điểm quyết định = 4 (d1, d2, d3, d4) → **V(G) = 4 + 1 = 5**. Các đường cơ sở:

| Đường | Mô tả | TC phủ |
|---|---|---|
| P1 | d1=F | TC_U09_01 |
| P2 | d1=T, d2=F | TC_U09_02 |
| P3 | d1=T, d2=T, d3=T, d4=T, d3=F → true | TC_U09_03 |
| P4 | d1=T, d2=T, d3=T, d4=F → false ngay phần tử đầu | TC_U09_07, TC_U09_08 |
| P5 | d4=T rồi d4=F ở phần tử sau (lặp ≥ 2 vòng) | TC_U09_09, TC_U09_10 |

**Lưu ý:** JaCoCo chỉ thấy 3 điều kiện `&&` của method ngoài (6 nhánh). Vòng lặp nằm
trong `stream().allMatch` và lambda `isClear`, nên C2 của riêng `allClear` không chứng
minh đã phủ đủ vòng lặp. Vì vậy cần thêm các TC theo vị trí (đầu/giữa/cuối) và bảng
quyết định bên dưới.

### Phân hoạch tương đương (EC)

| Lớp | Mô tả | Hợp lệ? | Mong đợi |
|---|---|---|---|
| EC1 | collection = null | Không | false |
| EC2 | collection rỗng | Không | false |
| EC3 | ≥ 1 dòng, tất cả Clear | Có | true |
| EC4 | ≥ 1 dòng, có ít nhất 1 dòng không Clear | Có | false |
| EC5 | có phần tử null bên trong | Không | false |

### Bảng quyết định (DT)

| Điều kiện / Quy tắc | R1 | R2 | R3 | R4 |
|---|---|---|---|---|
| C1: collection null | T | F | F | F |
| C2: collection rỗng | – | T | F | F |
| C3: tồn tại dòng không Clear | – | – | F | T |
| **Kết quả allClear** | false | false | **true** | false |

R4 được triển khai tiếp theo **lý do chặn** của từng dòng (gọi `isClear` thật): range
null/rỗng, range not applied, ngoài khoảng, QC FAIL, NCE mở, đã sửa, critical,
nonconforming, chờ xác nhận critical. Có 10 lý do, gom vào TC_U09_13.

### Bảng test case U09

| Mã | Kỹ thuật & căn cứ | Đầu vào | Mong đợi | Nhánh mục tiêu | Thực tế |
|---|---|---|---|---|---|
| TC_U09_01 | EC1, DT-R1, CFT P1 | `null` | false | d1=F | Pass |
| TC_U09_02 | EC2, DT-R2, CFT P2 | `emptyList()` | false | d1=T, d2=F | Pass |
| TC_U09_03 | EC3, DT-R3, CFT P3 | [clear] | true | d3: allMatch=T | Pass |
| TC_U09_04 | EC3, DT-R3 | [clear, clear, clear] | true | lặp 3 vòng, d4 luôn T | Pass |
| TC_U09_05 | EC3 | [clear, QC=PASS, QC=null] | true | QC PASS/null không chặn | Pass |
| TC_U09_06 | EC3 | `ArrayDeque` [clear, clear] | true | Collection không phải List | Pass |
| TC_U09_07 | EC4, DT-R4, CFT P4 | [blocked] | false | d4=F ở vòng 1 | Pass |
| TC_U09_08 | EC4, DT-R4, CFT P4 | [blocked, clear, clear] | false | dừng sớm ở vị trí đầu | Pass |
| TC_U09_09 | EC4, DT-R4, CFT P5 | [clear, blocked, clear] | false | d4=F ở vị trí giữa | Pass |
| TC_U09_10 | EC4, DT-R4, CFT P5 | [clear, clear, blocked] | false | d4=F ở vị trí cuối | Pass |
| TC_U09_11 | EC4 | [blocked, blocked] | false | mọi dòng chặn | Pass |
| TC_U09_12 | EC5 | [clear, null] | false | `isClear(null)` = false | Pass |
| TC_U09_13 | DT-R4 × 10 lý do | [clear, dòng có 1 lý do chặn] | false (cả 10) | mỗi điều kiện của `isClear` | Pass |

(`blocked` = dòng clear nhưng `setNormal(false)`.)

---

## U10 — `isStale(String, Timestamp)` (dòng 316–325)

```java
public static boolean isStale(String clientToken, java.sql.Timestamp currentLastupdated) {
    if (GenericValidator.isBlankOrNull(clientToken) || currentLastupdated == null) {   // d1 (A || B)
        return false;
    }
    try {
        return Long.parseLong(clientToken.trim()) != currentLastupdated.getTime();  // d2 parse, d3 !=
    } catch (NumberFormatException e) {
        return true;
    }
}
```

### Quy tắc nghiệp vụ
Chống thao tác duyệt trên trang đã cũ. Token là `lastupdated` dạng epoch millis lúc tải
trang. Có 3 trường hợp:
- token khác thời điểm hiện tại → **stale** (true);
- thiếu token hoặc thiếu timestamp → **không kiểm tra** (false);
- token không đọc được → **coi là stale** (fail-safe, true).

`GenericValidator.isBlankOrNull` (commons-validator 1.6) coi chuỗi toàn khoảng trắng là blank.

### CFG và độ phức tạp vòng

```
 (1) vào
  |
 [d1] A: token blank/null  ||  B: ts == null ? --T--> return false
  | F
 [d2] Long.parseLong(token.trim()) ném NFE? --T--> return true
  | F
 [d3] parsed != ts.getTime() ? --T--> return true
  | F
  +--> return false
```

Có 3 điểm quyết định (d1, d2, d3) → **V(G) = 4**. Nếu tách `||` thành 2 điều kiện
nguyên tử A, B thì V(G) = 5.

| Đường | Mô tả | TC phủ |
|---|---|---|
| P1 | d1=T (A=T) | TC_U10_01..03 |
| P1' | d1=T (A=F, B=T) | TC_U10_04 |
| P2 | d1=F, d2=T (NFE) | TC_U10_15..19 |
| P3 | d1=F, d2=F, d3=T | TC_U10_07, 08 |
| P4 | d1=F, d2=F, d3=F | TC_U10_06 |

**Phủ điều kiện d1 (A, B):** (T,T) TC_05 · (T,F) TC_01 · (F,T) TC_04 · (F,F) TC_06.
Phủ đủ cả 4 tổ hợp.

### EC & BVA
Gọi T = `1_700_000_000_000` (epoch millis của timestamp hiện tại).

| Lớp | Mô tả | Mong đợi |
|---|---|---|
| EC1 | token null / "" / toàn khoảng trắng | false |
| EC2 | timestamp null | false |
| EC3 | token số, bằng T | false |
| EC4 | token số, khác T (nhỏ hơn / lớn hơn) | true |
| EC5 | token không phải số nguyên long (chữ, thập phân, vượt miền, dạng `Timestamp.toString()`) | true |

**BVA quanh T:** T−1 → true · T → false · T+1 → true.
**BVA miền long:** `Long.MAX_VALUE` (parse được) → true · `Long.MAX_VALUE + 1` (NFE) → true.

### Bảng test case U10

| Mã | Kỹ thuật & căn cứ | Đầu vào (token, ts) | Mong đợi | Nhánh mục tiêu | Thực tế |
|---|---|---|---|---|---|
| TC_U10_01 | EC1, CFT | (null, T) | false | d1: A=T | Pass |
| TC_U10_02 | EC1 | ("", T) | false | d1: A=T | Pass |
| TC_U10_03 | EC1 | ("   ", T) | false | d1: A=T (blank sau trim) | Pass |
| TC_U10_04 | EC2, CC | ("T", null) | false | d1: A=F, B=T | Pass |
| TC_U10_05 | EC1+EC2, CC | (null, null) | false | d1: A=T, B (bị bỏ qua) | Pass |
| TC_U10_06 | EC3, BVA = T | ("T", T) | false | d3=F | Pass |
| TC_U10_07 | EC4, BVA T−1 | ("T−1", T) | true | d3=T | Pass |
| TC_U10_08 | EC4, BVA T+1 | ("T+1", T) | true | d3=T | Pass |
| TC_U10_09 | EC4 | ("0", T) | true | d3=T | Pass |
| TC_U10_10 | EC3 | ("0", 0) | false | d3=F tại epoch 0 | Pass |
| TC_U10_11 | EC3 | ("  T  ", T) | false | `trim()` rồi d3=F | Pass |
| TC_U10_12 | EC3 | ("+T", T) | false | `parseLong` chấp nhận dấu + | Pass |
| TC_U10_13 | EC3 | ("-1000", −1000) | false | số âm hợp lệ | Pass |
| TC_U10_14 | EC4, BVA max long | (`Long.MAX_VALUE`, T) | true | d2=F, d3=T | Pass |
| TC_U10_15 | EC5 | ("not-a-number", T) | true | d2=T (catch) | Pass |
| TC_U10_16 | EC5, BVA max+1 | ("9223372036854775808", T) | true | d2=T (tràn) | Pass |
| TC_U10_17 | EC5 | ("T.0", T) | true | d2=T | Pass |
| TC_U10_18 | EC5 | (`T.toString()`, T) | true | d2=T | Pass |
| TC_U10_19 | EC5 | ("1700000 000000", T) | true | d2=T (khoảng trắng giữa) | Pass |

**Phát hiện khi phân tích:** TC_U10_18 cho thấy `ValidationSignals.isStale` **chỉ** đọc
được epoch millis. Trong khi đó `StaleSaveGuard.isStale` (package `common.services`)
chấp nhận cả dạng `Timestamp.toString()`. Nếu client gửi token sai dạng, thao tác duyệt
luôn bị chặn. Đây là hành vi fail-safe có chủ đích theo javadoc, nhưng nên ghi vào báo cáo.

---

## Cách chạy và đo C2

Yêu cầu: Java 21, Maven, submodule `dataexport` đã dựng (xem `team/SETUP.md`).
Chạy lệnh có `clean` để coverage không cộng dồn lần trước:

```
mvn clean org.jacoco:jacoco-maven-plugin:0.8.12:prepare-agent test org.jacoco:jacoco-maven-plugin:0.8.12:report "-Dtest=U09AllClearTest,U10IsStaleTest" "-Dsurefire.failIfNoSpecifiedTests=false"
```

Sau khi chạy, mở `target/site/jacoco/org.openelisglobal.resultvalidation.util/ValidationSignals.html`
và đọc **riêng** 2 dòng `allClear` và `isStale`, không dùng coverage của cả class.
Cột "Thực tế" lấy từ `target/surefire-reports/*.txt`.

## Kết quả chạy (04/12/2026)

Môi trường: Temurin JDK 21.0.13, Maven 3.10.0, JaCoCo 0.8.12; `dataexport` dựng tại commit
`bc1c0d4`. Mã nguồn tại commit `4ea76b240` (team-main), cộng 2 file test (nay là commit
`4b11d3b5f` trên nhánh `unit/van`, nội dung test không đổi). Lượt chạy có `clean`, chỉ chạy 2 bộ test này.

| Bộ test | Tests | Pass | Fail | Error | Skipped |
|---|---|---|---|---|---|
| U09AllClearTest | 13 | 13 | 0 | 0 | 0 |
| U10IsStaleTest | 19 | 19 | 0 | 0 | 0 |
| **Tổng** | **32** | **32** | 0 | 0 | 0 |

Độ phủ theo **từng method**, đọc từ báo cáo JaCoCo của lượt chạy này:

| Unit | Method | Instructions | Branches (C2) | Lines | Cxty (JaCoCo) |
|---|---|---|---|---|---|
| U09 | `allClear(Collection)` | 100% | **100%** (6/6) | 2/2 | 4 |
| U10 | `isStale(String, Timestamp)` | 100% | **100%** (6/6) | 5/5 | 4 |
| (helper U09 gọi) | `isClear(AnalysisItem)` | 100% | 100% | 5/5 | 4 |

**Đối chiếu V(G) tự tính với Cxty của JaCoCo:**
- **`allClear`:** JaCoCo cho 4, tức 3 điều kiện `&&` + 1. Mình tính 5 vì đếm thêm vòng
  lặp ẩn trong `stream().allMatch`, phần mà JaCoCo không thấy trong method này. Vòng lặp
  được kiểm chứng bằng TC_U09_04, 08, 09, 10.
- **`isStale`:** JaCoCo cho 4, tức 3 điều kiện A, B, d3 + 1. Khối `catch` không được JaCoCo
  đếm là nhánh, nhưng có 5 test (TC_U10_15..19) đi vào đó; xem dòng 323 màu xanh trong
  `ValidationSignals.java.html`.

**Nhánh còn thiếu:** không có.

Coverage của cả class (18% instructions, 21% branches) **không** dùng làm kết quả, vì
lượt chạy này chỉ nhắm 2 method của U09 và U10.

**Minh chứng** (thư mục `team/evidence/unit-U09-U10/`):
- `*.txt`, `TEST-*.xml`: báo cáo Surefire;
- `jacoco/ValidationSignals.html`: bảng phủ theo method;
- `jacoco/ValidationSignals.java.html`: mã nguồn tô màu;
- `jacoco/ValidationSignals.csv`.
