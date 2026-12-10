# I02 — Ranh giới thật/mock và hợp đồng fixture

## Thành phần thực tế

| Vai trò             | Thành phần                                                                      | Thực thi                                                                                    |
| ------------------- | ------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------- |
| Điểm vào hai đường  | ResultServiceImpl, Spring transaction proxy                                     | Thật; autowire từ context chung                                                             |
| Tra danh mục        | DictionaryServiceImpl, DictionaryDAOImpl                                        | Thật; query HQL theo ID của Result đọc từ DB                                                |
| Đọc Result/Analysis | ResultDAOImpl, Hibernate mappings                                               | Thật; query theo Analysis và order by r.id                                                  |
| Fixture danh mục    | DictionaryCategoryService, DictionaryService, Localization                      | Service/DAO thật; lưu audit theo setup chung                                                |
| Fixture quan hệ     | Test, Sample, SampleItem, Analysis, TestResult, Result                          | Persist JPA thật, ID sequence; không stub list hoặc giá trị trả về                          |
| DB                  | PostgreSQL 14.4 Testcontainers, Liquibase context test                          | Thật, container riêng của mỗi lệnh Maven                                                    |
| Guard               | TeamIntegrationTestBase.requireRealBeans                                        | Kiểm 29 loại bean không phải mock/spy; Mockito chỉ dùng để phát hiện mock, không thay chuỗi |
| Ngoài I02           | Transport mail/SMS/FHIR/HTTP, hạ tầng và các double còn lại trong AppTestConfig | Kế thừa cấu hình chung; xem bảng real-mock chung. Không gọi và không dùng làm assertion I02 |

Không thêm `@Mock`, `@MockBean`, `@Spy`, `when`, `doReturn`, cấu hình override
hay reflection injection vào suite I02. Giữ nguyên AppTestConfig và
TeamIntegrationAppTestConfig. Danh sách double ngoài phạm vi cụ thể ở
[ma trận chung](../../integration/real-mock.md); I02 không tuyên bố tích hợp các
thành phần đó.

Lưu ý baseline: method multiselect chỉ khai báo trên `ResultServiceImpl`, không
có trong interface `ResultService`. I02-a và thao tác nạp Result gọi qua service
proxy; riêng I02-b dùng `AopTestUtils.getUltimateTargetObject` lấy đúng
singleton do Spring quản lý, với dependencies thật và transaction test đang hoạt
động. Không tạo `new ResultServiceImpl`, không thay dependency và không kiểm
chứng riêng interceptor `@Transactional(readOnly=true)` của method này.

## Quy ước bàn giao cho Tùng / Trung / Vân

Sample dùng trạng thái Entered, SampleItem và Analysis dùng NotStarted; lấy ID
qua IStatusService thật, không bỏ trống status_id bắt buộc của SampleItem.

Dictionary có label riêng và để localAbbreviation null (trường tùy chọn). Không
tái dùng cùng abbreviation trong một category vì service thật từ chối.

- Mỗi suite tự tạo record/ID; không đọc ID hoặc record do I02 tạo, không cần I02
  chạy trước. Seed tham chiếu loại kết quả chỉ đọc, không thay đổi.
- `Result.resultType` dùng ký tự D/M/C/A. `TestResult.testResultType` dùng ID
  của TypeOfTestResult thực tế từ ResultType.getId(), không đoán ID.
- `Result.value` của D/M/C lưu dictionary ID dạng chuỗi. Khi kiểm hiển thị,
  label được đọc bằng DictionaryService; không nhầm label với ID.
- Result cần quan hệ Analysis và TestResult thật. Analysis gắn Test và
  SampleItem thật; SampleItem gắn Sample. Hai Analysis A/B có ID khác nhau để
  kiểm tra giới hạn query.
- TestResult và Result được tạo qua JPA để fixture không đi qua các side effect
  ngoài phạm vi. Dictionary được tạo qua service thật để có localization đúng.
- DAO multiselect sắp theo Result ID, không theo giá trị dictionary hoặc
  sortOrder; M/C hợp lệ được ghép theo thứ tự này, giữ ID lặp.
- Có thể lưu Result với ID dictionary không còn tồn tại vì value là text;
  TC_I02_02 kiểm chứng bằng DB thật. Không dùng disable FK hoặc DDL để tạo ca.
- Ngày nghiệp vụ cố định; mỗi ca rollback và xác minh lại sau transaction. Không
  truyền object mutable hoặc record giữa các test.

Factory nằm ngay trong suite để reviewer nhìn đầy đủ dữ liệu và cleanup; không
có XML fixture hay helper SQL ẩn. Tài liệu này là hợp đồng có thể tái dùng,
không tự sửa code/fixture của các thành viên khác.
