# Kịch bản khởi đầu của năm cụm

Các dòng dưới đây là **thiết kế**, trạng thái chưa chạy; không phải kết quả
nghiệp vụ đã pass. Thành viên cụ thể hóa ID tạo trong fixture, request và
assertion trong code trước review. Các record đều do chính ca sở hữu; rollback
theo lớp nền chung, còn feature flag/cache phải phục hồi riêng.

| Mã         | Dữ liệu ban đầu                                                                                                  | Thao tác                                                               | Expected và chỗ kiểm tra                                                                           |
| ---------- | ---------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------- |
| TC_I01_01  | Sample A có Analysis cho Test X; B có Test Y                                                                     | Nạp A từ DB; sampleContainsTest(A,X)                                   | true; AnalysisDAO xác nhận X thuộc A                                                               |
| TC_I01_02  | X chỉ thuộc A; B không có X                                                                                      | sampleContainsTest(B,X)                                                | false; không nhầm Analysis của A                                                                   |
| TC_I01_03  | Sample A hợp lệ, chưa có khóa (A,CONTACT_TRACING_INDEX_NAME)                                                     | saveSampleAdditionalField với value old, lastupdated null; flush/clear | DAO đọc khóa trả old; count HQL cùng khóa=1                                                        |
| TC_I01_04  | Bản ghi cùng khóa của ca đã lưu                                                                                  | Đọc lại, sửa old thành new; save; flush/clear                          | Giá trị new; composite ID giữ nguyên; count cùng khóa vẫn 1                                        |
| TC_I02_01  | Dictionary D có entry Positive, Result D thuộc Analysis A đã persist                                             | Nạp Result qua DAO; getSimpleResultValue                               | Positive khớp entry DB, không phải ID                                                              |
| TC_I02_02  | Result D mang ID không có Dictionary, schema đã xác nhận cho phép                                                | Nạp Result DB; getSimpleResultValue                                    | Chuỗi rỗng; query Dictionary không có entry                                                        |
| TC_I02_03  | A có Result M/C hợp lệ, lưu ID không trùng; B có distractor                                                      | Nạp input M của A; getMultiSelectSelectedIdValues                      | Đúng list ID của A theo r.id, dấu phẩy giữa các ID, không thừa dấu                                 |
| TC_I02_04  | A có M/C hợp lệ xen value trống và loại A/D; B có M                                                              | Gọi multiselect từ M của A                                             | Chỉ ID hợp lệ, không ID B, không dấu phẩy dư                                                       |
| TC_I03_01  | Analysis revision=1; kết quả thường; limit được xác định                                                         | getValidationAnalysisBySample(sample DB)                               | Row đúng analysisId có modified=false; đối chiếu revision DB                                       |
| TC_I03_02  | Như ca trước nhưng revision=2                                                                                    | Cùng điểm vào trên dữ liệu mới                                         | modified=true; không mock isModified                                                               |
| TC_I03_03  | Limit critical thấp=10/cao=20, normal=12..18, valid=0..100, tuổi/giới xác định; limit nhiễu không khớp; value=20 | Gọi Utility qua Sample DB                                              | critical=false dù ngoài normal; service chọn đúng limit mục tiêu                                   |
| TC_I03_04  | Cấu hình như 03, value=20.01                                                                                     | Gọi Utility                                                            | critical=true; kiểm đúng result/limit, không chỉ gọi hàm Unit                                      |
| TC_I04_01  | Value=15, normal=12..18; revision=1; QC PASS hoặc UNKNOWN; không NCE/alert/cờ chặn; quyền đúng                   | GET hàng chờ theo đúng accession và khoảng ngày cố định                | resultFlag=NORMAL và nhóm Clear đúng response; assert theo analysisId                              |
| TC_I04_02  | Value=19, critical high=20, valid high=100                                                                       | GET cùng điểm vào                                                      | flag=ABNORMAL; không Clear, so từng trường độc lập                                                 |
| TC_I04_03  | Value=21, valid high=100, critical high=20                                                                       | GET cùng điểm vào                                                      | flag=CRITICAL; critical=true; không Clear                                                          |
| TC_I04_04  | Value ngoài valid, ví dụ 101 với valid high=100, lưu được theo schema                                            | GET cùng điểm vào                                                      | flag=INVALID và không Clear; không gộp với ca QC                                                   |
| TC_I04_05  | Value=15, Result.qcEvaluation=FAIL đã lưu; quyền đúng                                                            | GET cùng điểm vào                                                      | flag vẫn NORMAL nếu các ngưỡng thỏa; QC=FAIL; không Clear                                          |
| TC_I04_06  | Một Analysis hai result components, một thường và một abnormal                                                   | GET cùng điểm vào                                                      | Có đủ row thuộc Analysis; toàn Analysis không Clear dù một row đạt                                 |
| TC_I05_A01 | Nhóm toàn Clear đang chờ duyệt, bulk flag=true, token server khớp, quyền và user ký hợp lệ                       | POST release-clear với accession và rows của ca; flush/clear           | released chứa Analysis mục tiêu; DB trạng thái Finalized, result/signature đúng                    |
| TC_I05_A02 | Một nhóm có row không Clear                                                                                      | POST release-clear                                                     | skipped có reason notClear; snapshot Analysis/Result nghiệp vụ không đổi                           |
| TC_I05_A03 | Nhóm Clear; token client khác analysisLastupdated server                                                         | POST release-clear                                                     | skipped/stale; dữ liệu nghiệp vụ không đổi, audit kiểm riêng                                       |
| TC_I05_A04 | Hai Analysis cùng scope: một Clear, một blocked; token hiện hành                                                 | POST release-clear trộn hai ID                                         | Chỉ ID Clear được released và đổi trạng thái; ID blocked trong skipped, DB không đổi               |
| TC_I05_B01 | Analysis đang chờ duyệt, token epoch hiện hành, payload hợp lệ                                                   | POST analysis/{id}/release                                             | HTTP 200/outcome accepted; Analysis, Result, Sample/signature đúng quy tắc; không áp allClear bulk |
| TC_I05_B02 | Analysis đang chờ duyệt, token epoch trước timestamp server 1 ms                                                 | POST analysis/{id}/release                                             | HTTP 409/error stale; business snapshot không đổi; audit riêng                                     |

I01–I03 mỗi cụm 4 ca, I04 có 6 ca gồm ca nhiều dòng, I05 có 6 ca tách a/b. Nếu
một quy tắc cấu hình thực tế của fixture làm ca không đạt tiền điều kiện, sửa
fixture hoặc ghi nhận lỗi rõ ràng; không sửa expected theo response đang nhận
được để ép pass. Các dòng có ngưỡng là cấu hình cụ thể của test, không phải
ngưỡng y khoa mặc định.

## Mẫu bảng ghi kết quả

Mỗi ca giữ: mã, mục tiêu/cạnh source, điểm vào, thật/mock,
fixture/ID/quyền/flag, request/lời gọi, expected response và DB, thực tế,
log/report/commit. Mở rộng bảng này trong thư mục Ixx; chỉ cập nhật Pass sau
chạy và đối chiếu report.

Cạnh source được giữ theo Docs; không chạy lại Graphify. Nếu ZIP graph gốc không
có trong checkout, dẫn link/tên nguồn bàn giao, không tự tạo lại graph và gắn
nhãn là bản gốc. Bảng setup chỉ là phần triển khai ranh giới đã chốt.
