package org.openelisglobal.team.integration;

import static org.junit.Assert.assertEquals;
import static org.junit.Assert.assertNotNull;

import java.sql.Timestamp;
import java.time.LocalDate;
import java.util.List;
import java.util.UUID;

import org.junit.Test;
import org.junit.Before;
import org.openelisglobal.analysis.service.AnalysisService;
import org.openelisglobal.analysis.valueholder.Analysis;
import org.openelisglobal.common.services.IStatusService;
import org.openelisglobal.common.services.StatusService.AnalysisStatus;
import org.openelisglobal.patient.valueholder.Patient;
import org.openelisglobal.result.service.ResultService;
import org.openelisglobal.result.valueholder.Result;
import org.openelisglobal.resultlimit.service.ResultLimitService;
import org.openelisglobal.resultlimit.valueholder.ResultLimitSelection;
import org.openelisglobal.resultlimits.valueholder.ResultLimit;
import org.openelisglobal.resultvalidation.bean.AnalysisItem;
import org.openelisglobal.resultvalidation.util.ResultsValidationUtility;
import org.openelisglobal.sample.service.SampleService;
import org.openelisglobal.sample.valueholder.Sample;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.jdbc.core.JdbcTemplate;
import org.openelisglobal.common.services.StatusService.OrderStatus;
import javax.sql.DataSource;

public class I03ValidationSignalIntegrationTest extends TeamIntegrationTestBase {

    @Autowired
    private DataSource dataSource;

    private JdbcTemplate jdbcTemplate;

    @Before
    public void initializeJdbcTemplate() {
        jdbcTemplate = new JdbcTemplate(dataSource);
    }

    @Autowired
    private AnalysisService analysisService;

    @Autowired
    private ResultService resultService;

    @Autowired
    private SampleService sampleService;

    @Autowired
    private ResultLimitService resultLimitService;

    @Autowired
    private ResultsValidationUtility validationUtility;

    @Autowired
    private IStatusService statusService;

    private static class Fixture {
        String accession;
        String analysisId;
        String resultId;
        String limitId;
    }

    @Test
    public void TC_I03_01_revisionOne_isNotModified() {
        Fixture fixture = createFixture(1, 15.0);

        AnalysisItem row = loadAnalysisItem(fixture);

        assertEquals(fixture.analysisId, row.getAnalysisId());
        assertEquals(false, row.isModified());
    }

    @Test
    public void TC_I03_02_revisionTwo_isModified() {
        Fixture fixture = createFixture(2, 15.0);

        AnalysisItem row = loadAnalysisItem(fixture);

        assertEquals(fixture.analysisId, row.getAnalysisId());
        assertEquals(true, row.isModified());
    }

    @Test
    public void TC_I03_03_valueAtCriticalBoundary_isNotCritical() {
        Fixture fixture = createFixture(1, 20.0);

        assertSelectedLimit(fixture);

        AnalysisItem row = loadAnalysisItem(fixture);

        assertEquals(fixture.analysisId, row.getAnalysisId());
        assertEquals(false, row.isCritical());
    }

    @Test
    public void TC_I03_04_valueAboveCriticalBoundary_isCritical() {
        Fixture fixture = createFixture(1, 20.01);

        assertSelectedLimit(fixture);

        AnalysisItem row = loadAnalysisItem(fixture);

        assertEquals(fixture.analysisId, row.getAnalysisId());
        assertEquals(true, row.isCritical());
    }

    private Fixture createFixture(int revision, double resultValue) {
        Fixture fixture = new Fixture();

        long testId = next("test_seq");
        long personId = next("person_seq");
        long patientId = next("patient_seq");
        long sampleId = next("sample_seq");
        long sampleHumanId = next("sample_human_seq");
        long sampleItemId = next("sample_item_seq");
        long analysisId = next("analysis_seq");
        long testResultId = next("test_result_seq");
        long resultId = next("result_seq");
        long limitId = next("result_limits_seq");

        fixture.accession = "I03-" + UUID.randomUUID().toString().substring(0, 16);
        fixture.analysisId = String.valueOf(analysisId);
        fixture.resultId = String.valueOf(resultId);
        fixture.limitId = String.valueOf(limitId);

        LocalDate birthDate = LocalDate.now().minusYears(30);
        Timestamp birthTimestamp = Timestamp.valueOf(birthDate.atStartOfDay());

        String notStarted = statusService.getStatusID(AnalysisStatus.NotStarted);
        String technicalAcceptance = statusService.getStatusID(AnalysisStatus.TechnicalAcceptance);
        String entered = statusService.getStatusID(OrderStatus.Entered);

        Long sampleTypeId = jdbcTemplate.queryForObject(
                "SELECT min(id) FROM clinlims.type_of_sample", Long.class);

        Long analyteId = jdbcTemplate.queryForObject(
                "SELECT min(id) FROM clinlims.analyte", Long.class);

        assertNotNull("Database must contain a sample type seed", sampleTypeId);

        // Patient and person
        jdbcTemplate.update(
                "INSERT INTO clinlims.person (id, last_name, first_name, lastupdated) "
                        + "VALUES (?, 'I03_TEST', 'Integration', NOW())",
                personId);

        jdbcTemplate.update(
                "INSERT INTO clinlims.patient "
                        + "(id, person_id, gender, birth_date, entered_birth_date, is_merged, lastupdated) "
                        + "VALUES (?, ?, 'F', ?, ?, false, NOW())",
                patientId, personId, birthTimestamp,
                org.openelisglobal.common.util.DateUtil.formatDateAsText(
                        java.sql.Date.valueOf(birthDate)));

        // Test and numeric TestResult
        jdbcTemplate.update(
                "INSERT INTO clinlims.test "
                        + "(id, name, description, is_active, guid, lastupdated) "
                        + "VALUES (?, ?, 'I03 integration test', 'Y', ?, NOW())",
                testId, "I03_TEST_" + testId, UUID.randomUUID().toString());

        jdbcTemplate.update(
                "INSERT INTO clinlims.test_result "
                        + "(id, test_id, tst_rslt_type, value, sort_order, is_active, component_id, lastupdated) "
                        + "VALUES (?, ?, "
                        + "(SELECT id FROM clinlims.type_of_test_result WHERE test_result_type = 'N'), "
                        + "'Numeric result', 1, true, NULL, NOW())",
                testResultId, testId);

        // Sample and its patient relationship
        jdbcTemplate.update(
        "INSERT INTO clinlims.sample "
                + "(id, accession_number, entered_date, received_date, "
                + "is_confirmation, domain, status_id) "
                + "VALUES (?, ?, NOW(), NOW(), false, 'H', ?::numeric)",
        sampleId, fixture.accession, entered);

        jdbcTemplate.update(
                "INSERT INTO clinlims.sample_human (id, samp_id, patient_id) "
                        + "VALUES (?, ?, ?)",
                sampleHumanId, sampleId, patientId);

        jdbcTemplate.update(
                "INSERT INTO clinlims.sample_item "
                        + "(id, sort_order, status_id, samp_id, typeosamp_id) "
                        + "VALUES (?, 1, ?::numeric, ?, ?::numeric)",
                sampleItemId, notStarted, sampleId, sampleTypeId);

        // Analysis with the revision under test
        jdbcTemplate.update(
                "INSERT INTO clinlims.analysis "
                        + "(id, sampitem_id, test_id, status_id, revision, analysis_type, "
                        + "started_date, is_reportable, lastupdated) "
                        + "VALUES (?, ?, ?, ?::numeric, ?, 'ROUTINE', NOW(), 'Y', NOW())",
                analysisId, sampleItemId, testId, technicalAcceptance, revision);

        // Numeric result linked to the Analysis and TestResult
        jdbcTemplate.update(
                "INSERT INTO clinlims.result "
                        + "(id, analysis_id, test_result_id, result_type, value, analyte_id, sort_order, lastupdated) "
                        + "VALUES (?, ?, ?, 'N', ?, ?, 0, NOW())",
                resultId, analysisId, testResultId, String.valueOf(resultValue), analyteId);

        // Patient-specific numeric limit:
        // normal range 12..18, valid range 0..100, critical upper boundary 20.
        jdbcTemplate.update(
                "INSERT INTO clinlims.result_limits "
                        + "(id, test_id, test_result_type_id, min_age, max_age, gender, "
                        + "low_normal, high_normal, low_valid, high_valid, "
                        + "low_critical, high_critical, lastupdated) "
                        + "VALUES (?, ?, "
                        + "(SELECT id FROM clinlims.type_of_test_result WHERE test_result_type = 'N'), "
                        + "0, 'Infinity', 'F', 12, 18, 0, 100, '-Infinity', 20, NOW())",
                limitId, testId);

        flushAndClear();
        return fixture;
    }

    private AnalysisItem loadAnalysisItem(Fixture fixture) {
        Sample sample = sampleService.getSampleByAccessionNumber(fixture.accession);
        assertNotNull("Sample must be loaded again from the database", sample);

        List<AnalysisItem> rows = validationUtility.getValidationAnalysisBySample(sample);

        AnalysisItem matched = rows.stream()
                .filter(row -> fixture.analysisId.equals(row.getAnalysisId()))
                .findFirst()
                .orElse(null);

        assertNotNull("Validation utility must return the created Analysis", matched);
        return matched;
    }

    private void assertSelectedLimit(Fixture fixture) {
        Analysis analysis = analysisService.get(fixture.analysisId);
        assertNotNull("Analysis must be reloaded from database", analysis);

        List<Result> results = resultService.getResultsByAnalysis(analysis);
        assertEquals("Analysis must have exactly one numeric result", 1, results.size());

        Sample sample = sampleService.getSampleByAccessionNumber(fixture.accession);
        Patient patient = sampleService.getPatient(sample);

        ResultLimitSelection selection = resultLimitService.selectResultLimitForResult(
                analysis, results.get(0), patient, null);

        assertNotNull("A ResultLimit must be selected", selection);
        ResultLimit selectedLimit = selection.getResultLimit();

        assertNotNull("The patient-specific ResultLimit must be selected", selectedLimit);
        assertEquals("The selected limit must be the fixture limit",
                fixture.limitId, selectedLimit.getId());
        assertEquals("Critical upper boundary must be 20.0",
                20.0, selectedLimit.getHighCritical(), 0.000001);
    }

    private long next(String sequence) {
        return jdbcTemplate.queryForObject(
                "SELECT nextval('clinlims." + sequence + "')", Long.class);
    }
}
