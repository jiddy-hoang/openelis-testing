# Dữ liệu và cleanup của từng cụm

Mỗi ca tự tạo dữ liệu của nó trong PostgreSQL do Testcontainers cấp. Không cần
I02 chạy trước I03, hoặc I04 chạy trước I05. Không dùng record từ DB web/System
Test. Seed migration chỉ được dùng như dữ liệu tham chiếu chỉ đọc.

## Quy ước chung

- Package test: `org.openelisglobal.team.integration`, kế thừa
  `TeamIntegrationTestBase`. Fixture riêng đặt ở
  `src/test/resources/testdata/integration/I01` đến `I05`.
- Ưu tiên factory qua service/JPA thật cho record đơn giản, sinh ID theo
  sequence, accession/prefix `IT-Ixx-<ca>-<suffix>`. Cố định ngày nghiệp vụ, ví
  dụ 2026-01-15T10:00:00, không dùng today để chọn mẫu.
- Nếu dùng XML DbUnit, mỗi ca nạp bản fixture của nó trong transaction test.
  `executeDataSetWithStateManagement` của baseline có thao tác truncate cascade,
  nên chỉ chạy trong DB test riêng và transaction rollback đang hoạt động. Nó
  không phải cleanup theo ID để dùng trên DB chung. Không tự gọi helper này từ
  một transaction đã end/commit. Suite nhóm không chạy song song trong cùng
  DB/JVM; mỗi lệnh Maven có container riêng.
- Dùng `flushAndClear()` sau ghi và trước đọc lại; assert qua service/DAO theo
  ID chính ca đó tạo. Có thể dùng query HQL scoped để đếm đúng khóa mẫu–trường.
  Không dùng số lượng toàn bảng để suy ra test pass.
- Lớp nền nhóm có @Transactional và @Rollback. Không thêm
  Propagation.NOT_SUPPORTED hoặc @Rollback(false) cho cả suite. Nếu một ca cần
  commit thật, hãy dùng TransactionTemplate/REQUIRES_NEW có mục đích, `finally`
  dọn đúng ID theo thứ tự FK và xác minh đọc mới rằng đã hết; review riêng ca
  này trước khi chạy chung.
- Rollback dọn dữ liệu DB trong transaction, không hoàn tác singleton/cache,
  SecurityContext hay ConfigurationProperties. Khôi phục feature flag và cache
  đã thay trong @After; baseline có helper làm mới cache sau transaction
  fixture. Không giữ đối tượng mutable static giữa các ca.

## Fixture tối thiểu và điểm đọc lại

| Cụm | Dữ liệu của ca                                                                                                                                                 | Nguồn tham khảo baseline                                                                        | Điểm kiểm tra                                                                                       |
| --- | -------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------- |
| I01 | Sample A/B, SampleItem A/B, Test X/Y, Analysis liên kết rõ; SampleAdditionalField đúng enum và khóa sampleId–fieldName                                         | testdata/analysis.xml; SampleAdditionalField mapping                                            | AnalysisService theo sample ID; SampleAdditionalFieldDAO.get(compositeId); count HQL theo cùng khóa |
| I02 | DictionaryCategory, Dictionary D1/D2; Test/TestResult; Analysis A/B và Result M/C/A/rỗng thuộc A, distractor thuộc B                                           | testdata/result.xml; DictionaryServiceTest; Result mapping                                      | DictionaryService.getDataForId; ResultDAO.getResultsByAnalysis; assert ID đúng thứ tự r.id          |
| I03 | Sample–SampleItem–Analysis, Test/TestResult, Result N, patient/person/sample_human khi giới tính/tuổi tham gia chọn limit; ResultLimit mục tiêu và limit nhiễu | testdata/validation-bulk-release.xml; testdata/validation-review-panel.xml nếu có trên checkout | Utility trả AnalysisItem đúng analysisId; kiểm revision và limit được chọn qua service thật         |
| I04 | Bộ I03 riêng; thêm user/role/lab unit; Result.qcEvaluation=FAIL cho ca QC; nhiều dòng cùng Analysis                                                            | testdata/validation-bulk-release.xml; testdata/component-units.xml                              | HTTP response đúng accession/analysisId; resultFlag và Clear kiểm độc lập                           |
| I05 | Bộ I04 riêng; Analysis chờ duyệt; status Finalized/Testing finished, user ký, ResultSignature/note phụ thuộc; token cố định                                    | AccessionValidationBulkReleaseTest; AccessionValidationComponentReleaseTest                     | Response released/skipped/error; Analysis, Result, Sample và signature đọc lại theo ID              |

Các file tham khảo là **test gốc**, chưa phải fixture nhóm được chứng nhận cho
cả 5 cụm. Sao chép phần cần vào fixture của mình, ghi provenance và bỏ record
không dùng; không nạp nhiều XML có bảng trùng nhau liên tiếp mà không hiểu
truncate cascade có thể xóa dữ liệu vừa tạo.

## Điểm dễ gây sai

I01-b: tạo SampleAdditionalField bằng setFieldName trước khi lấy getId, gán
Sample thật bằng setSample và khóa sampleId tương ứng. lastupdated=null chọn
insert; sau flush/clear lấy lại bản lưu rồi sửa để update cùng khóa. Method
không tự khai báo transaction; transaction test cung cấp ranh giới caller.

I02: value của kết quả danh mục là ID dạng chuỗi; chỉ nạp Dictionary thật rồi
gọi service. Dữ liệu M/C theo đúng mapping, chọn ID lưu thật để suy ra thứ tự
DAO; không đoán thứ tự theo list tạo trong code nếu ID sinh khác. Ca ID danh mục
không tồn tại chỉ dùng khi schema thực cho phép. Không tạo FK hỏng.

I03/I04: khi fixture XML không biểu diễn Infinity, cấu hình ResultLimit bằng
setter/JPA trong transaction sau khi nạp. Chọn type N từ service tham chiếu,
không đoán test_result_type_id. Nếu dùng patient, ngày sinh và ngày so tuổi phải
xác định. Cần limit nhiễu khác test/gender/age để kiểm bộ chọn; chỉ một limit
duy nhất không chứng minh đã chọn đúng.

I04 QC: Utility đọc `Result.qcEvaluation` để tổng hợp PASS/FAIL/UNKNOWN; dùng
setter enum QcEvaluation.FAIL và persist dữ liệu. Alert/NCE nếu thuộc ca phải có
row thật qua service tương ứng. UNKNOWN/null không tự đồng nghĩa FAIL.

I05: đọc lastupdated server sau flush/reload. Token cho single là epoch millis
chuỗi. Bulk so với analysisLastupdated do response server cung cấp; không áp cơ
chế isStale single sang bulk. Ca stale lấy snapshot trường nghiệp vụ trước
request, đọc lại sau request; audit thêm row được đánh giá riêng. Timestamp
nghiệp vụ cố định không có nghĩa @Version DB sẽ không đổi khi flush.

## Minh chứng cleanup

Smoke xác minh dictionary/category/localization không tồn tại sau rollback qua
query ở ngoài transaction đã kết thúc. Mỗi suite bổ sung kiểm tra tương tự cho
root record nó tạo hoặc kiểm tra container mới khi chạy lại. Chạy lại suite độc
lập ít nhất một lượt sau khi sửa fixture; không chỉ chạy theo thứ tự I01 rồi I02
rồi I03 để che phụ thuộc dữ liệu.
