# Ranh giới thật và test double

Áp dụng cho điểm vào đã chốt tại baseline `ab77c88bb`. Phần setup dùng
AppTestConfig của repo; từng suite phải gọi `requireRealBeans` với đúng
interface của chuỗi và ghi rõ phần phụ thêm trong PR. Không thay các tín hiệu
modified/critical/Clear, kết quả query hoặc kết quả lưu bằng mock.

| Cụm   | Điểm vào                                               | Thành phần phải thật                                                                                                                                                      | Test double ngoài mục tiêu                                        |
| ----- | ------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------- |
| I01-a | SampleService.sampleContainsTest                       | SampleServiceImpl; AnalysisServiceImpl; AnalysisDAOImpl; PostgreSQL                                                                                                       | Các adapter gửi FHIR/thông báo không được gọi trong assertion này |
| I01-b | SampleService.saveSampleAdditionalField                | SampleServiceImpl; SampleAdditionalFieldDAOImpl; PostgreSQL và transaction gọi bao quanh                                                                                  | Không mock DAO lưu/đọc lại                                        |
| I02-a | ResultService.getSimpleResultValue                     | ResultServiceImpl; DictionaryServiceImpl; DictionaryDAOImpl; Result được nạp DB                                                                                           | Không mock DictionaryService                                      |
| I02-b | ResultService.getMultiSelectSelectedIdValues           | ResultServiceImpl; ResultDAOImpl.getResultsByAnalysis; PostgreSQL                                                                                                         | Không mock ResultDAO hoặc list lựa chọn                           |
| I03   | ResultsValidationUtility.getValidationAnalysisBySample | Utility; Analysis/Result/Sample/Patient/Test/ResultLimit services và DAO; bộ chọn limit; ValidationSignals; helper                                                        | Chỉ adapter bên ngoài không tham gia revision/limit               |
| I04   | GET /rest/AccessionValidation                          | AccessionValidationRestController; Utility; các service/DAO I03; User/Role; AlertService/DAO; NCEventService/DAO; NceSpecimenService/DAO; Result.qcEvaluation và DAO thật | Không mock QC/NCE/Alert nếu chúng là tín hiệu cần kiểm tra        |
| I05-a | POST /rest/AccessionValidation/release-clear           | Controller; load hàng chờ; allClear; createUpdateList; ResultValidationServiceImpl; Analysis/Result/Sample/Note services/DAO; QC acknowledgment/audit thật                | Gửi FHIR, HTTP và notification bên ngoài dùng test double kế thừa |
| I05-b | POST /rest/AccessionValidation/analysis/{id}/release   | Controller; rejectIfStale; isStale; persistSingleAnalysis; persistdata; các service/DAO lưu chính; audit thật                                                             | Không mock thao tác cập nhật hoặc response                        |

I05-a tự so chuỗi token server và kiểm allClear. I05-b dùng isStale và không có
điều kiện allClear giống bulk. Giữ hai đường này trong bảng ca riêng.

## Các test double đã có trong AppTestConfig

Các khai báo sau là của baseline, không phải quyết định mới của nhóm:

- TestNotificationService, TestNotificationConfigService,
  AnalysisNotificationConfigService, NotificationDAO, JavaMailSender,
  OzekiMessageOutService: thay việc gửi/thành phần thông báo ngoài mục tiêu.
- FhirUtil, FhirConfig, FhirReferralService, CloseableHttpClient,
  DataExportService, DataExportTaskService/DAO: cô lập hệ thống tích hợp ngoài.
  FhirContext parse dữ liệu chạy thật nhưng HTTP transport được thay.
- TruststoreService, TextEncryptor, OdooClient/OdooConnection,
  TestProductMapping, WHONetReportService, Versioning: hạ tầng/phần ngoài cụm.
- SampleOrderService, RequesterService, AccessionNumberValidatorFactory,
  DisplayListService: **đang là mock**. Không gọi bất kỳ luồng nghiệp vụ nào cần
  các bean này rồi kết luận đã tích hợp thật. I01 bắt đầu ở SampleService, không
  phải luồng đăng ký SampleOrder. Nếu một ca I03–I05 thực sự chạm vào một bean
  trong nhóm này, cần bổ sung bean thật bằng cấu hình test riêng đã review, rồi
  chạy lại contract và smoke; không chỉ stub kết quả cho qua.
- BridgeProfileCatalogService dùng catalog trong bộ nhớ riêng của test. Nó nằm
  ngoài phạm vi I01–I05.

Danh sách chính xác vẫn lấy từ AppTestConfig của commit chạy. Smoke in
`TEAM_REAL_BEAN` cùng class đích sau proxy để minh chứng DI. Việc bean thật được
nạp không chứng minh mọi nhánh nghiệp vụ của I01–I05 đã được chạy.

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
