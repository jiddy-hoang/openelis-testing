# I02 — Giá trị kết quả và lựa chọn (Uyên)

## Phạm vi và chiến lược

Tiếp nối U03/U04 nhưng đây là suite Integration mới, không chạy lại Unit. Dùng
path-based testing cho hai đường đã chốt trong TASK Integration, baseline nghiệp
vụ `ab77c88bb4dc8d7004a9eaf14847dda3e0ad3bdb`. Cấu hình chung lấy từ `team-main`
sau PR #10 (`7fcd6d3e6`), không sửa cấu hình production hay code nghiệp vụ. EC
dùng để chọn dữ liệu tồn tại/không tồn tại, loại M/C và loại bị loại,
trống/không trống, Analysis A/B. Không tuyên bố phủ toàn bộ đường đi hay C2 100%
cho Integration.

- I02-a: `ResultService.getSimpleResultValue` → `getDictEntry` →
  `DictionaryServiceImpl.getDataForId` → `DictionaryDAOImpl.getDataForId` → DB.
- I02-b: `ResultService.getMultiSelectSelectedIdValues` →
  `ResultDAOImpl.getResultsByAnalysis` → DB
  (`where analysis.id = :analysisId order by r.id`) → lọc M/C và giá trị không
  trống → ghép ID bằng dấu phẩy.

[Code test](../../../src/test/java/org/openelisglobal/team/integration/I02ResultValueIntegrationTest.java),
[sơ đồ cụm](flow.mmd), [thật/mock và fixture](real-mock-fixtures.md). Sơ đồ là
bản diễn giải hai đường đã chốt từ phân tích Graphify chung và đối chiếu source;
không phải một lần chạy Graphify/jdeps mới. Minh chứng graph gốc do nhóm/Lead
quản lý theo mục G02 trong TASK Integration.

## Bảng ca

Mỗi ca có category, hai dictionary D1/D2, Test, Sample/SampleItem và hai
Analysis A/B riêng. D1/D2 là ID sinh từ DB, không phải mã cố định dùng chung.
Mọi input Result đều được persist và nạp lại qua ResultService sau
`flushAndClear()`. EO không tính bằng cách sao chép thuật toán đang kiểm tra.

| Mã        | Đường / kỹ thuật                 | Dữ liệu và thao tác                                                                                            | EO và bằng chứng tích hợp                                                                                                               |
| --------- | -------------------------------- | -------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------- |
| TC_I02_01 | I02-a / EC tồn tại               | Result D lưu ID D1. Đọc lại, gọi hàm. Sau đó cập nhật label D1 qua service thật, flush/clear và gọi lại.       | Trả đúng label đã seed, sau cập nhật trả `I02 changed entry`; không trả ID hoặc label cũ. Dictionary đọc thật từ DB.                    |
| TC_I02_02 | I02-a / EC không tồn tại         | Result D lưu ID D2; flush, xóa đúng Dictionary D2 do ca tạo qua JPA; đọc lại Result.                           | DictionaryService trả null, Result vẫn tồn tại với ID D2 và hàm trả chuỗi rỗng. Schema thật phải cho phép; không tắt FK hay sửa schema. |
| TC_I02_03 | I02-b / EC M/C, nhiều lựa chọn   | Tạo lần lượt Result r1(M,D2,sort=30), r2(C,D1,sort=20), r3(M,D2,sort=10). Xác minh ID r1 < r2 < r3 và D1 < D2. | DAO trả đúng `[r1,r2,r3]`; hàm trả `D2,D1,D2`, không sort theo value/sortOrder, không bỏ ID lặp.                                        |
| TC_I02_04 | I02-b / EC loại, trống, Analysis | A có A:text, M:rỗng, M:D2, C:khoảng trắng, D:D2, C:D1, M:null. B có M:D1.                                      | DAO A trả đúng 7 ID của A; DAO B chỉ trả ID của B. Hàm cho A trả chính xác `D2,D1`, không dư dấu phẩy, không lấy B hay kiểu D/A.        |
| TC_I02_05 | I02-b / EC input trống           | Input M có khoảng trắng, cùng A vẫn có một sibling M:D1 hợp lệ.                                                | DAO xác nhận 2 dòng tồn tại, hàm trả chuỗi rỗng vì input trống.                                                                         |
| TC_I02_06 | I02-b / EC input sai loại        | Input D:D1, cùng A có sibling M:D2.                                                                            | Input đọc lại vẫn loại D, DAO xác nhận 2 dòng, hàm multiselect trả chuỗi rỗng.                                                          |

## Cleanup và giới hạn

Kế thừa transaction/rollback của `TeamIntegrationTestBase`. `@AfterTransaction`
đọc mới từng entity theo ID để xác nhận toàn bộ row thuộc ca, kể cả localization
do DictionaryService tạo, đã biến mất. Kiểm tra này độc lập với `clear()` của
session. Dữ liệu nghiệp vụ cố định ngày 2026-01-15; UUID chỉ dùng tránh trùng
accession/tên, không chọn dữ liệu theo ngày hiện tại.

Không kiểm numeric formatting, HTTP/UI, RBAC, Clear/critical hoặc gửi thông
báo/FHIR. Không dùng SQL trực tiếp, không truncate bảng, không sửa dữ liệu ca
khác. Kết quả thực chạy và commit nằm trong
[thư mục minh chứng I02](../../evidence/integration/I02/).
