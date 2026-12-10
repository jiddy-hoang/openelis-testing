# Ranh giới thật và test double

Áp dụng cho điểm vào đã chốt tại baseline `ab77c88bb`. Phần setup dùng
TeamIntegrationAppTestConfig kế thừa AppTestConfig của repo; từng suite phải gọi
`requireRealBeans` với đúng interface của chuỗi và ghi rõ phần phụ thêm trong
PR. Không thay các tín hiệu modified/critical/Clear, kết quả query hoặc kết quả
lưu bằng mock.

| Cụm   | Điểm vào                                               | Thành phần phải thật                                                                                                                                                      | Test double ngoài mục tiêu                                                     |
| ----- | ------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------ |
| I01-a | SampleService.sampleContainsTest                       | SampleServiceImpl; AnalysisServiceImpl; AnalysisDAOImpl; PostgreSQL                                                                                                       | Các adapter gửi FHIR/thông báo không được gọi trong assertion này              |
| I01-b | SampleService.saveSampleAdditionalField                | SampleServiceImpl; SampleAdditionalFieldDAOImpl; PostgreSQL và transaction gọi bao quanh                                                                                  | Không mock DAO lưu/đọc lại                                                     |
| I02-a | ResultService.getSimpleResultValue                     | ResultServiceImpl; DictionaryServiceImpl; DictionaryDAOImpl; Result được nạp DB                                                                                           | Không mock DictionaryService                                                   |
| I02-b | ResultService.getMultiSelectSelectedIdValues           | ResultServiceImpl; ResultDAOImpl.getResultsByAnalysis; PostgreSQL                                                                                                         | Không mock ResultDAO hoặc list lựa chọn                                        |
| I03   | ResultsValidationUtility.getValidationAnalysisBySample | Utility; Analysis/Result/Sample/Patient/Test/ResultLimit services và DAO; bộ chọn limit; ValidationSignals; helper                                                        | Chỉ adapter bên ngoài không tham gia revision/limit                            |
| I04   | GET /rest/AccessionValidation                          | AccessionValidationRestController; Utility; các service/DAO I03; User/Role; AlertService/DAO; NCEventService/DAO; NceSpecimenService/DAO; Result.qcEvaluation và DAO thật | Không mock QC/NCE/Alert nếu chúng là tín hiệu cần kiểm tra                     |
| I05-a | POST /rest/AccessionValidation/release-clear           | Controller; load hàng chờ; allClear; createUpdateList; ResultValidationServiceImpl; Analysis/Result/Sample/Note services/DAO; QC acknowledgment/audit thật                | Transport FHIR/HTTP/SMTP/SMS bên ngoài dùng test double; thông báo nội bộ thật |
| I05-b | POST /rest/AccessionValidation/analysis/{id}/release   | Controller; rejectIfStale; isStale; persistSingleAnalysis; persistdata; các service/DAO lưu chính; audit thật                                                             | Không mock thao tác cập nhật hoặc response                                     |

I05-a tự so chuỗi token server và kiểm allClear. I05-b dùng isStale và không có
điều kiện allClear giống bulk. Giữ hai đường này trong bảng ca riêng.

## Cấu hình thực tế sau rà mock ngày 11/12/2026

AppTestConfig gốc giữ nguyên cho các test khác. Cấu hình nhóm thay các mock
DisplayListService, TestNotificationService, TestNotificationConfigService,
AnalysisNotificationConfigService và NotificationDAO bằng thành phần thật. Ba
tên bean config/DAO cũ là alias của implementation đã scan, tránh hai bản
service/DAO cùng kiểu.

Các test double còn giữ:

- JavaMailSender và OzekiMessageOutService: cô lập transport gửi email/SMS.
  Không kết luận đã kiểm tra gửi/nhận thật bên ngoài từ các double này.
- FhirUtil, FhirConfig, FhirReferralService, CloseableHttpClient,
  DataExportService, DataExportTaskService/DAO: cô lập hệ thống tích hợp ngoài.
  FhirContext parse dữ liệu chạy thật nhưng HTTP transport được thay.
- TruststoreService, TextEncryptor, OdooClient/OdooConnection,
  TestProductMapping, WHONetReportService, Versioning: hạ tầng/phần ngoài cụm.
- SampleOrderService, RequesterService, AccessionNumberValidatorFactory: **đang
  là mock**. Không gọi bất kỳ luồng nghiệp vụ nào cần các bean này rồi kết luận
  đã tích hợp thật. I01 bắt đầu ở SampleService, không phải luồng đăng ký
  SampleOrder. Nếu một ca I03–I05 thực sự chạm vào một bean trong nhóm này, cần
  bổ sung bean thật bằng cấu hình test riêng đã review, rồi chạy lại contract và
  smoke; không chỉ stub kết quả cho qua.
- BridgeProfileCatalogService dùng catalog trong bộ nhớ riêng của test. Nó nằm
  ngoài phạm vi I01–I05.

Danh sách chính xác lấy từ AppTestConfig và TeamIntegrationAppTestConfig của
commit chạy. Smoke in `TEAM_REAL_BEAN` cùng class đích sau proxy để minh chứng
DI. Việc bean thật được nạp không chứng minh mọi nhánh nghiệp vụ của I01–I05 đã
được chạy.

## Quyền và feature flag I04/I05

Dùng UserService/SystemUserService/RoleService thật. Tạo hoặc nạp user thử của
ca, role Validation và lab-unit mapping tương ứng; cấp quyền chỉ cho section mà
fixture sở hữu. Đặt UserSessionData với sysUserId đúng và Spring Security
principal cùng user đó. Lớp nền mặc định dùng admin; không coi mặc định này là
minh chứng kiểm tra RBAC.

Bulk cần ALLOW_BULK_RELEASE_CLEAR=true. Lưu giá trị trước khi thay và khôi phục
trong @After, kể cả khi assertion lỗi. Không đổi file cấu hình production. Dùng
TestContext cùng MockMvc cho HTTP binding/controller; security filter chain
không tự được gắn bởi MockMvcBuilders.webAppContextSetup của baseline. Nếu tuyên
bố kiểm quyền ở filter, phải thêm springSecurity vào MockMvc và kiểm tra deny
trước business logic. Quyền lab unit trong controller vẫn cần dữ liệu thật.

## Bàn giao I04/I05

I04 dùng DisplayListService thật; I05 dùng cả bốn thành phần thông báo nội bộ
thật nêu trên. Smoke chỉ xác nhận wiring, mapping và query cấu hình, không thay
kiểm tra hợp đồng nghiệp vụ hoặc trạng thái DB của các cụm. Chủ suite tự chạy
lại I04/I05 sau khi cập nhật cấu hình và nộp minh chứng mới. Không gọi endpoint
SMTP/SMS/FHIR thật. Khi sửa fixture danh sách phải quản lý cache tĩnh của
DisplayListService bên cạnh rollback DB.
