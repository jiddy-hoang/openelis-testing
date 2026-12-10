# Thiết lập Integration cho I01 đến I05

Giữ nguyên năm cụm và điểm vào trong
[TASK Integration](https://docs.google.com/document/d/1PnHVZrswHrbtAWAQBAWQrrEz2HyZjSwmBw8ezule4L4/edit?tab=t.aud5mxensyxs).
Baseline nguồn là `ab77c88bb4dc8d7004a9eaf14847dda3e0ad3bdb`. G03 cung cấp DB,
Spring context, ranh giới transaction, smoke và cách lưu minh chứng;
[flow-matrix.csv](flow-matrix.csv), [kịch bản](scenarios.md) và
[quy ước dữ liệu](fixtures.md) chuẩn bị G04 cho từng người.

## Chuẩn bị máy

Setup đã merge vào `team-main` qua
[PR #4](https://github.com/jiddy-hoang/openelis-testing/pull/4). Smoke trên
commit merge `2798d4f60` đã pass và xác minh rollback.

1. Java **21**, Maven **3.9.11** đã dùng để xác minh, Git và Docker đang chạy
   Linux containers. Bật Docker Desktop trước khi chạy. Lượt đầu cần mạng và
   dung lượng tải PostgreSQL, Ryuk và Maven dependency.
2. Cập nhật `team-main` (`git fetch origin`, `git switch team-main`,
   `git pull --ff-only origin team-main`), khởi tạo submodule đúng pin:
   `git submodule update --init --recursive`. Dựng dependency dataexport nếu
   cache máy chưa có:
   `mvn -f dataexport/pom.xml install -DskipTests -Dmaven.test.skip=true`. Kiểm
   tra POM root của submodule tồn tại trước khi chạy.
3. Dùng [settings.xml](settings.xml) để ưu tiên Central khi tải dependency.
   Không sao chép cache, đường dẫn tuyệt đối hoặc mật khẩu từ máy khác.
4. Chạy smoke hai lần. Chỉ bắt đầu các suite nghiệp vụ khi smoke pass, rollback
   đã được xác nhận trên máy mình.

DB test do Testcontainers tạo, dùng port ngẫu nhiên, không kết nối DB của ứng
dụng/System Test. Không cần bật stack web. Docker context được chọn trên máy
được giữ nguyên; runner chuyển endpoint của context sang DOCKER_HOST cho Java,
rồi khôi phục biến môi trường sau lượt chạy. Nếu đã đặt DOCKER_HOST, runner tôn
trọng giá trị đó.

## Chạy trên Windows hoặc PowerShell 7

Đứng tại root repo, ví dụ Maven có trên PATH:

```powershell
./team/integration/run.ps1 -Suite Smoke -Repeat 2
./team/integration/run.ps1 -Suite I02
./team/integration/run.ps1 -Suite All
```

Nếu chưa có Maven trên PATH, truyền `-Maven 'đường-dẫn/mvn.cmd'`.
`-LocalRepository` chọn cache riêng khi cần; `-Offline` chỉ dùng sau khi đã tải
đủ dependency. Runner kiểm tra lớp được chọn có tồn tại, lưu report của lượt mới
vào `.runs/<suite>-<UTC>-<iteration>`, kiểm tra số test thực chạy và không chấp
nhận failure, error hay skipped. `All` chỉ thành công khi đủ cả năm suite nghiệp
vụ. Không tạo file test rỗng để làm selector thành công.

## Chạy Maven trực tiếp trên macOS hoặc Linux

```bash
export DOCKER_HOST="$(docker context inspect "$(docker context show)" --format '{{.Endpoints.docker.Host}}')"
mvn -B -s team/integration/settings.xml -Dtest=TeamIntegrationEnvironmentSmokeTest -DfailIfNoTests=true -DskipTests=false -Dmaven.test.skip=false test
mvn -B -s team/integration/settings.xml -Dtest=I02ResultValueIntegrationTest -DfailIfNoTests=true -DskipTests=false -Dmaven.test.skip=false test
```

Dùng `-Dteam.integration.evidence=<thư-mục-riêng>` để lưu log PostgreSQL của
smoke. Surefire XML nằm ở `target/surefire-reports`. Runner sao chép XML mới của
đúng suite sau lượt chạy, kiểm tra thời điểm file để tránh dùng report cũ. Để
chạy đủ bộ, liệt kê đúng năm tên lớp trong [environment.json](environment.json),
phân cách bằng dấu phẩy trong một `-Dtest=...`. Không dùng
`-Dtest=*IntegrationTest`: repo có nhiều test gốc ngoài phạm vi và chữ
Integration trong tên không tự chuyển test sang Failsafe. Lượt này dùng
**Surefire**, lifecycle **test**.

## Viết suite trên nền chung

Đặt lớp trong package `org.openelisglobal.team.integration`, kế thừa
[TeamIntegrationTestBase](../../src/test/java/org/openelisglobal/team/integration/TeamIntegrationTestBase.java).
Giữ tên suite đã chốt để runner chọn đúng. Từng `@Before` tạo hoặc nạp fixture
của chính ca đó; dùng `flushAndClear()` trước lượt đọc lại. Kiểm tra bean của
chuỗi bằng `requireRealBeans(...)`. Kế thừa lớp chung sẽ bật transaction test và
rollback; riêng những ca cần chứng minh commit ngoài transaction phải thiết kế
cleanup theo ID và đọc từ transaction khác rõ ràng.

Ví dụ cấu trúc, nội dung assertion cần lấy từ bảng ca:

```java
public class I02ResultValueIntegrationTest extends TeamIntegrationTestBase {
    // @Autowired ResultService, DictionaryService, DAO thuộc chuỗi.
    // @Before nạp fixture riêng hoặc tạo dữ liệu qua Service/JPA.
    // @Test gọi điểm vào thật, flush/clear và assert đúng ID của ca.
}
```

Ví dụ này là khung tổ chức, chưa phải test có thể nộp. Bộ setup không thay phần
viết assertion và chạy I01–I05 của từng thành viên.

## Schema và transaction

[TeamIntegrationDatabaseConfig](../../src/test/java/org/openelisglobal/team/integration/TeamIntegrationDatabaseConfig.java)
khóa PostgreSQL **14.4 bằng digest đa kiến trúc**, dùng lại seed và Liquibase
của BaseTestConfig; URL/user/password lấy từ container trước khi tạo
EntityManager. Không dùng SQL tùy biến sửa schema để vượt lỗi. Hệ thống dùng
test persistence unit của repo, schema `clinlims`, migration context `test`.

Base gốc có NOT_SUPPORTED; lớp chung của nhóm thay bằng transaction test cùng
JpaTransactionManager. Smoke ghi category, dictionary và localization qua
service thật, flush/clear, đọc lại qua DAO, gọi ResultService, rồi xác minh sau
rollback cả ba ID đã biến mất. Đây là kiểm tra đọc DB mới sau transaction; chỉ
clear session không được coi là cleanup.

## Bean và quyền

Xem [ma trận thật/mock](real-mock.md). Cấu hình riêng
TeamIntegrationAppTestConfig kế thừa AppTestConfig nhưng dùng DisplayListService
và bốn thành phần thông báo nội bộ thật. AppTestConfig của Unit Test giữ nguyên.
SMTP/SMS/FHIR/HTTP ngoài hệ thống vẫn được cô lập và phải ghi rõ giới hạn trong
kết quả. MockMvc từ lớp nền gọi Spring MVC thật nhưng không tự đại diện toàn bộ
filter chain bảo mật production. I04/I05 cần tạo principal, UserSessionData,
role Validation và quyền lab unit bằng service thật theo từng ca. Nếu kiểm tra
authentication/filter thì phải thêm Security filter chain phù hợp và assertion
riêng.

## Minh chứng và bàn giao

[verification.md](verification.md) ghi kết quả smoke thực tế; phần nghiệp vụ mỗi
người lưu ở `team/evidence/integration/I01` đến `I05`. Giữ log Maven, Surefire
XML, fixture, commit, cấu hình thật/mock và hậu điều kiện DB. Coverage là bổ
sung, không có yêu cầu C2 100% cho Integration.

Tạo nhánh `integration/ten-ban` từ `team-main` mới nhất sau khi Smoke trên máy
mình pass. PR chỉ vào `team-main`. Smoke pass trên một máy không có nghĩa toàn
bộ 5 suite hoặc tất cả máy thành viên đã pass.

Khi lưu XML minh chứng vào Git, chuẩn hóa LF, bỏ khoảng trắng cuối dòng và thêm
newline cuối file theo Spotless; cập nhật checksum sau bước này. Giữ nguyên số
liệu test và nội dung assertion trong report.

## Cập nhật cấu hình chung ngày 11/12/2026

Kế thừa TeamIntegrationTestBase sẽ dùng TeamIntegrationAppTestConfig; không cần
chép cấu hình probe hoặc sửa AppTestConfig gốc. Guard kiểm tra 29 loại bean
không phải mock/spy. Các tên bean thông báo cũ trỏ đến đúng implementation đã
được Spring scan, không tạo thêm bản sao service/DAO.

Test persistence bổ sung mapping SampleAdditionalField, TestNotificationConfig
và AnalysisNotificationConfig. Smoke kiểm tra metamodel, nạp danh sách section,
query cấu hình thông báo và NotificationDAO thật, rồi xác minh ghi–đọc–rollback
như trước. Smoke không gọi gửi thông báo, không thay kết quả I04/I05.

Trung (I04) và Vân (I05) cập nhật cấu hình chung từ team-main vào nhánh riêng,
chạy Smoke rồi tự chạy suite của mình và lưu XML/log mới cùng commit. Nếu nhánh
đã có mapping SampleAdditionalField thì chỉ giữ một khai báo. Nếu có cấu hình
riêng còn override DisplayListService hoặc thông báo nội bộ bằng mock, bỏ phần
override đó để dùng cấu hình chung.

DisplayListService có cache tĩnh; nếu fixture sửa dữ liệu danh sách, suite phải
làm mới/khôi phục cache phù hợp. Rollback DB không tự xóa cache. Giới hạn
security filter và transport bên ngoài ở ma trận thật/mock vẫn giữ nguyên.
