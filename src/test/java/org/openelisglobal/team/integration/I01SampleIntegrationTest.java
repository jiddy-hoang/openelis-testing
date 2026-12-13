package org.openelisglobal.team.integration;

import static org.junit.Assert.assertEquals;
import static org.junit.Assert.assertFalse;
import static org.junit.Assert.assertNotEquals;
import static org.junit.Assert.assertNotNull;
import static org.junit.Assert.assertTrue;

import java.sql.Date;
import java.sql.Timestamp;
import java.util.ArrayList;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.junit.Before;
import org.junit.Test;
import org.openelisglobal.analysis.dao.AnalysisDAO;
import org.openelisglobal.analysis.service.AnalysisService;
import org.openelisglobal.analysis.valueholder.Analysis;
import org.openelisglobal.common.action.IActionConstants;
import org.openelisglobal.common.services.IStatusService;
import org.openelisglobal.common.services.StatusService.AnalysisStatus;
import org.openelisglobal.common.services.StatusService.SampleStatus;
import org.openelisglobal.sample.dao.SampleAdditionalFieldDAO;
import org.openelisglobal.sample.dao.SampleDAO;
import org.openelisglobal.sample.service.SampleService;
import org.openelisglobal.sample.valueholder.Sample;
import org.openelisglobal.sample.valueholder.SampleAdditionalField;
import org.openelisglobal.sample.valueholder.SampleAdditionalField.AdditionalFieldName;
import org.openelisglobal.sample.valueholder.SampleAdditionalField.SampleAdditionalFieldId;
import org.openelisglobal.sampleitem.service.SampleItemService;
import org.openelisglobal.sampleitem.valueholder.SampleItem;
import org.openelisglobal.test.service.TestService;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.test.context.transaction.AfterTransaction;

/**
 * I01 - Mau va thong tin bo sung (tiep noi U01 + U02).
 *
 * <p>
 * I01-a: SampleService.sampleContainsTest -> AnalysisServiceImpl ->
 * AnalysisDAOImpl -> PostgreSQL. I01-b: SampleService.saveSampleAdditionalField
 * -> SampleAdditionalFieldDAOImpl -> PostgreSQL. Hai duong rieng, khong noi
 * thanh chuoi. Moi ca tu tao du lieu cua no (accession IT-I01-...), chay trong
 * transaction test cua TeamIntegrationTestBase va rollback sau ca.
 */
public class I01SampleIntegrationTest extends TeamIntegrationTestBase {

    /** Ngay nghiep vu co dinh theo fixtures.md, khong dung ngay hien tai. */
    private static final Timestamp BUSINESS_TIME = Timestamp.valueOf("2026-01-15 10:00:00");

    @Autowired
    private SampleService sampleService;
    @Autowired
    private SampleItemService sampleItemService;
    @Autowired
    private TestService testService;
    @Autowired
    private AnalysisService analysisService;
    @Autowired
    private AnalysisDAO analysisDAO;
    @Autowired
    private SampleAdditionalFieldDAO sampleAdditionalFieldDAO;
    @Autowired
    private SampleDAO sampleDAO;
    @Autowired
    private IStatusService statusService;

    /** ID cac Sample do ca hien tai tao, dung de kiem tra rollback. */
    private final List<String> ownedSampleIds = new ArrayList<>();
    private String sampleEnteredStatusId;
    private String analysisNotStartedStatusId;

    @Before
    public void requireI01ChainAndReferenceStatuses() {
        requireRealBeans(SampleService.class, AnalysisService.class, AnalysisDAO.class, SampleAdditionalFieldDAO.class);
        // Trang thai lay tu seed tham chieu chi doc, khong tao moi.
        sampleEnteredStatusId = statusService.getStatusID(SampleStatus.Entered);
        analysisNotStartedStatusId = statusService.getStatusID(AnalysisStatus.NotStarted);
        assertNotEquals("Seed thieu trang thai SampleEntered", "-1", sampleEnteredStatusId);
        assertNotEquals("Seed thieu trang thai Not Tested", "-1", analysisNotStartedStatusId);
    }

    // ---------------------------------------------------------------- I01-a

    /**
     * [I01-a: sampleContainsTest -> AnalysisService/DAO -> DB] TC_I01_01: Sample A
     * co Analysis cua Test X; Sample B co Analysis cua Test Y. Nap A tu DB roi goi
     * sampleContainsTest(A, X) -> true; AnalysisDAO xac nhan X thuoc A.
     */
    @Test
    public void TC_I01_01_sampleHasRequestedTest_returnsTrue() {
        org.openelisglobal.test.valueholder.Test testX = createTest("X");
        org.openelisglobal.test.valueholder.Test testY = createTest("Y");
        Sample sampleA = createSample("01A");
        Sample sampleB = createSample("01B");
        Analysis analysisAX = createAnalysis(createSampleItem(sampleA), testX);
        createAnalysis(createSampleItem(sampleB), testY);
        flushAndClear();

        Sample loadedA = sampleService.getSampleByAccessionNumber(sampleA.getAccessionNumber());
        assertNotNull("Phai nap duoc Sample A tu DB", loadedA);

        assertTrue(sampleService.sampleContainsTest(loadedA.getId(), testX.getId()));

        List<Analysis> analysesOfA = analysisDAO.getAnalysesBySampleId(loadedA.getId());
        assertEquals(1, analysesOfA.size());
        assertEquals(analysisAX.getId(), analysesOfA.get(0).getId());
        assertEquals(testX.getId(), analysesOfA.get(0).getTest().getId());
        assertEquals(loadedA.getId(), analysesOfA.get(0).getSampleItem().getSample().getId());
    }

    /**
     * [I01-a: sampleContainsTest -> AnalysisService/DAO -> DB] TC_I01_02: Test X
     * chi thuoc Sample A; Sample B chi co Test Y. Goi sampleContainsTest(B, X) ->
     * false, khong nham Analysis cua A. Doi chung: sampleContainsTest(B, Y) -> true
     * de chung minh du lieu cua B da duoc doc.
     */
    @Test
    public void TC_I01_02_testOnlyBelongsToOtherSample_returnsFalse() {
        org.openelisglobal.test.valueholder.Test testX = createTest("X");
        org.openelisglobal.test.valueholder.Test testY = createTest("Y");
        Sample sampleA = createSample("02A");
        Sample sampleB = createSample("02B");
        createAnalysis(createSampleItem(sampleA), testX);
        createAnalysis(createSampleItem(sampleB), testY);
        flushAndClear();

        Sample loadedB = sampleService.getSampleByAccessionNumber(sampleB.getAccessionNumber());
        assertNotNull("Phai nap duoc Sample B tu DB", loadedB);

        assertFalse(sampleService.sampleContainsTest(loadedB.getId(), testX.getId()));
        assertTrue("Doi chung: B phai co Test Y", sampleService.sampleContainsTest(loadedB.getId(), testY.getId()));

        List<Analysis> analysesOfB = analysisService.getAnalysesBySampleId(loadedB.getId());
        assertEquals(1, analysesOfB.size());
        assertEquals(testY.getId(), analysesOfB.get(0).getTest().getId());
        assertTrue("Test X van thuoc A", sampleService.sampleContainsTest(sampleA.getId(), testX.getId()));
    }

    // ---------------------------------------------------------------- I01-b

    /**
     * [I01-b: saveSampleAdditionalField -> SampleAdditionalFieldDAO.insert -> DB]
     * TC_I01_03: Sample A chua co khoa (A, CONTACT_TRACING_INDEX_NAME). Luu
     * field_value "old" voi lastupdated null -> nhanh insert. Sau flush/clear, DAO
     * doc khoa tra "old" va dem theo khoa = 1.
     */
    @Test
    public void TC_I01_03_newAdditionalField_isInsertedAndReadBack() {
        Sample sampleA = createSample("03A");
        flushAndClear();
        assertEquals("Tien dieu kien: chua co ban ghi cua khoa", 0L, countFieldsForKey(sampleA.getId()));

        // Nap lai Sample vao persistence context hien tai (sau clear, sampleA da
        // detached),
        // giong luong that SamplePatientEntryServiceImpl: field gan voi Sample dang
        // managed.
        Sample managedA = sampleService.getSampleByAccessionNumber(sampleA.getAccessionNumber());
        assertNotNull("Phai nap lai duoc Sample A tu DB", managedA);

        SampleAdditionalField field = newAdditionalField(managedA, "old");
        SampleAdditionalField saved = sampleService.saveSampleAdditionalField(field);
        assertNotNull(saved);
        assertEquals("old", saved.getFieldValue());
        flushAndClear();

        Optional<SampleAdditionalField> reloaded = sampleAdditionalFieldDAO.get(keyOf(sampleA.getId()));
        assertTrue("DAO phai doc lai duoc ban ghi vua luu", reloaded.isPresent());
        assertEquals("old", reloaded.get().getFieldValue());
        assertEquals(sampleA.getId(), reloaded.get().getId().getSampleId());
        assertEquals(AdditionalFieldName.CONTACT_TRACING_INDEX_NAME, reloaded.get().getId().getFieldName());
        assertNotNull("lastupdated phai duoc ghi khi insert", reloaded.get().getLastupdated());
        assertEquals(1L, countFieldsForKey(sampleA.getId()));
    }

    /**
     * [I01-b: saveSampleAdditionalField -> SampleAdditionalFieldDAO.update -> DB]
     * TC_I01_04: Ban ghi cung khoa do chinh ca tao. Doc lai, sua "old" thanh "new"
     * roi luu (lastupdated khac null -> nhanh update). Sau flush/clear: gia tri
     * "new", khoa giu nguyen, so ban ghi cua khoa van la 1.
     */
    @Test
    public void TC_I01_04_existingAdditionalField_isUpdatedWithoutNewRow() {
        Sample sampleA = createSample("04A");
        sampleService.saveSampleAdditionalField(newAdditionalField(sampleA, "old"));
        flushAndClear();
        assertEquals("Tien dieu kien: da co 1 ban ghi cua khoa", 1L, countFieldsForKey(sampleA.getId()));

        SampleAdditionalField existing = sampleAdditionalFieldDAO.get(keyOf(sampleA.getId())).orElseThrow();
        assertNotNull("Ban ghi da luu phai co lastupdated de di nhanh update", existing.getLastupdated());
        existing.setFieldValue("new");
        SampleAdditionalField updated = sampleService.saveSampleAdditionalField(existing);
        assertEquals("new", updated.getFieldValue());
        flushAndClear();

        SampleAdditionalField reloaded = sampleAdditionalFieldDAO.get(keyOf(sampleA.getId())).orElseThrow();
        assertEquals("new", reloaded.getFieldValue());
        assertEquals(keyOf(sampleA.getId()), reloaded.getId());
        assertEquals("Cap nhat khong duoc tang so ban ghi cua khoa", 1L, countFieldsForKey(sampleA.getId()));
    }

    // ------------------------------------------------------- kiem tra rollback

    @AfterTransaction
    public void verifyOwnedSamplesRolledBack() {
        for (String sampleId : ownedSampleIds) {
            assertFalse("Sample " + sampleId + " khong duoc ton tai sau rollback", sampleDAO.get(sampleId).isPresent());
        }
        System.out.println("TEAM_I01_ROLLBACK_VERIFIED samples=" + ownedSampleIds);
    }

    // ---------------------------------------------------------------- fixture

    private org.openelisglobal.test.valueholder.Test createTest(String label) {
        String suffix = suffix();
        org.openelisglobal.test.valueholder.Test test = new org.openelisglobal.test.valueholder.Test();
        test.setName("IT-I01 Test " + label + " " + suffix);
        test.setDescription("IT-I01 Test " + label + " " + suffix);
        test.setIsActive(IActionConstants.YES);
        test.setGuid(UUID.randomUUID().toString());
        test.setOrderable(true);
        test.setSysUserId(TEST_SYS_USER_ID);
        testService.insert(test);
        assertNotNull(test.getId());
        return test;
    }

    private Sample createSample(String caseCode) {
        Sample sample = new Sample();
        sample.setAccessionNumber("IT-I01-" + caseCode + "-" + suffix());
        sample.setEnteredDate(new Date(BUSINESS_TIME.getTime()));
        sample.setReceivedTimestamp(BUSINESS_TIME);
        sample.setStatusId(sampleEnteredStatusId);
        sample.setSysUserId(TEST_SYS_USER_ID);
        sampleService.insert(sample);
        assertNotNull(sample.getId());
        ownedSampleIds.add(sample.getId());
        return sample;
    }

    private SampleItem createSampleItem(Sample sample) {
        SampleItem sampleItem = new SampleItem();
        sampleItem.setSample(sample);
        sampleItem.setSortOrder("1");
        sampleItem.setStatusId(sampleEnteredStatusId);
        sampleItem.setSysUserId(TEST_SYS_USER_ID);
        sampleItemService.insert(sampleItem);
        return sampleItem;
    }

    private Analysis createAnalysis(SampleItem sampleItem, org.openelisglobal.test.valueholder.Test test) {
        Analysis analysis = new Analysis();
        analysis.setSampleItem(sampleItem);
        analysis.setTest(test);
        analysis.setAnalysisType("MANUAL");
        analysis.setIsReportable(IActionConstants.YES);
        analysis.setRevision("0");
        analysis.setStartedDate(BUSINESS_TIME);
        analysis.setStatusId(analysisNotStartedStatusId);
        analysis.setSysUserId(TEST_SYS_USER_ID);
        analysisService.insert(analysis);
        return analysis;
    }

    /** setFieldName truoc khi lay getId, gan Sample that va khoa sampleId. */
    private SampleAdditionalField newAdditionalField(Sample sample, String value) {
        SampleAdditionalField field = new SampleAdditionalField();
        field.setFieldName(AdditionalFieldName.CONTACT_TRACING_INDEX_NAME);
        field.setSample(sample);
        field.getId().setSampleId(sample.getId());
        field.setFieldValue(value);
        field.setSysUserId(TEST_SYS_USER_ID);
        return field;
    }

    private SampleAdditionalFieldId keyOf(String sampleId) {
        SampleAdditionalFieldId id = new SampleAdditionalFieldId();
        id.setSampleId(sampleId);
        id.setFieldName(AdditionalFieldName.CONTACT_TRACING_INDEX_NAME);
        return id;
    }

    /** Dem ban ghi theo dung khoa mau-truong, khong dem toan bang. */
    private long countFieldsForKey(String sampleId) {
        return teamEntityManager
                .createQuery("select count(f) from SampleAdditionalField f where f.sample.id = :sampleId"
                        + " and f.id.fieldName = :fieldName", Long.class)
                .setParameter("sampleId", sampleId)
                .setParameter("fieldName", AdditionalFieldName.CONTACT_TRACING_INDEX_NAME).getSingleResult();
    }

    private static String suffix() {
        return UUID.randomUUID().toString().replace("-", "").substring(0, 6);
    }
}
