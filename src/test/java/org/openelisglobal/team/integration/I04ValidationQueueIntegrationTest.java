package org.openelisglobal.team.integration;

import static org.junit.Assert.assertEquals;
import static org.junit.Assert.assertFalse;
import static org.junit.Assert.assertNotNull;
import static org.junit.Assert.assertNull;
import static org.junit.Assert.assertTrue;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.Set;
import org.junit.Before;
import org.junit.Test;
import org.mockito.Mockito;
import org.openelisglobal.common.action.IActionConstants;
import org.openelisglobal.common.services.DisplayListService;
import org.openelisglobal.common.services.DisplayListService.ListType;
import org.openelisglobal.common.util.IdValuePair;
import org.openelisglobal.login.valueholder.UserSessionData;
import org.openelisglobal.result.service.ResultService;
import org.openelisglobal.result.valueholder.QcEvaluation;
import org.openelisglobal.result.valueholder.Result;
import org.openelisglobal.resultvalidation.util.ValidationSignals;
import org.openelisglobal.sample.service.SampleService;
import org.openelisglobal.systemuser.service.SystemUserService;
import org.openelisglobal.systemuser.service.UserService;
import org.openelisglobal.testresultcomponent.service.TestResultComponentService;
import org.openelisglobal.typeoftestresult.service.TypeOfTestResultService;
import org.openelisglobal.typeoftestresult.valueholder.TypeOfTestResult;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.mock.web.MockHttpSession;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.context.SecurityContext;
import org.springframework.security.core.context.SecurityContextImpl;
import org.springframework.security.core.userdetails.User;
import org.springframework.security.core.userdetails.UserDetails;
import org.springframework.security.web.context.HttpSessionSecurityContextRepository;
import org.springframework.test.context.transaction.AfterTransaction;

/**
 * I04 — classification and the Clear lane of the validation queue (Trung;
 * continues U07 + U08).
 *
 * <p>
 * Entry point: GET /rest/AccessionValidation (showAccessionValidationRange)
 * with one accession and doRange=false. Runs for real:
 * AccessionValidationRestController →
 * ResultsValidationUtility.getValidationAnalysisBySample → Analysis/Result/
 * ResultLimit/TestResultComponent services and DAOs → PostgreSQL; the label
 * comes from ValidationSignals.resultFlag, the lane from markClearLane →
 * allClear → isClear(AnalysisItem) → isClear(8 parameters). Label and lane are
 * asserted separately: isClear(row) does not read resultFlag.
 *
 * <p>
 * Fixture: testdata/integration/I04/i04-validation-queue.xml (one accession per
 * case). Test case table: team/trung/integration/test-cases.md
 */
public class I04ValidationQueueIntegrationTest extends TeamIntegrationTestBase {

    private static final String FIXTURE = "testdata/integration/I04/i04-validation-queue.xml";
    private static final String VALIDATION_ROLE_ID = "9400";
    private static final String USER_ID = "1";

    @Autowired
    private TypeOfTestResultService typeOfTestResultService;

    @Autowired
    private ResultService resultService;

    @Autowired
    private SampleService sampleService;

    @Autowired
    private UserService userService;

    @Autowired
    private SystemUserService systemUserService;

    @Autowired
    private DisplayListService displayListService;

    private final ObjectMapper json = new ObjectMapper();
    private MockHttpSession session;

    @Before
    @Override
    public void setUp() throws Exception {
        super.setUp();
        requireRealBeans(SystemUserService.class, TypeOfTestResultService.class, TestResultComponentService.class);
        executeDataSetWithStateManagement(FIXTURE);

        // DbUnit cannot write Infinity (the "all ages" sentinel); point the limits at
        // the migration-owned Numeric type instead of guessing its id.
        TypeOfTestResult numeric = typeOfTestResultService.getTypeOfTestResultByType("N");
        assertNotNull("Numeric result type must come from the database migrations", numeric);
        jdbcTemplate.update("UPDATE clinlims.result_limits SET max_age = 'Infinity', test_result_type_id = ?"
                + " WHERE id IN (1, 2, 3)", Integer.valueOf(numeric.getId()));

        // The QC verdicts are written through the real ResultService, not the XML.
        setQcEvaluation("405", QcEvaluation.FAIL);
        setQcEvaluation("407", QcEvaluation.PASS);

        // DisplayListService keeps test sections in a static cache built when the
        // context starts, before this fixture exists; the lab-unit filter reads
        // that cache. Refresh it the way the app does after a lab unit changes.
        refreshTestSectionLists();

        authenticateAs("testUser");
        userService.saveUserLabUnitRoles(systemUserService.get(USER_ID),
                Map.of("AllLabUnits", Set.of(VALIDATION_ROLE_ID)), USER_ID);
        flushAndClear();
        session = validatorSession();
    }

    /**
     * Cleanup proof: runs after the test transaction rolled back, on a fresh
     * connection, and finds none of the samples this suite loaded.
     */
    @AfterTransaction
    public void fixtureIsGoneAfterRollback() {
        Integer left = jdbcTemplate.queryForObject(
                "SELECT COUNT(*) FROM clinlims.sample WHERE accession_number LIKE 'IT-I04-%'", Integer.class);
        assertEquals("I04 samples must not survive the rollback", Integer.valueOf(0), left);
        // Drop the fixture's section from the static cache now the rows are gone.
        refreshTestSectionLists();
        boolean cached = displayListService.getList(ListType.TEST_SECTION_BY_NAME).stream()
                .anyMatch(section -> "I04 Chemistry".equals(section.getValue()));
        assertFalse("the fixture section must not stay in the display-list cache", cached);
        System.out.println("TEAM_I04_CLEANUP samples_left=" + left + " cached_fixture_section=" + cached);
    }

    private void refreshTestSectionLists() {
        displayListService.refreshList(ListType.TEST_SECTION_ACTIVE);
        displayListService.refreshList(ListType.TEST_SECTION_INACTIVE);
        displayListService.refreshList(ListType.TEST_SECTION_BY_NAME);
    }

    private void setQcEvaluation(String resultId, QcEvaluation evaluation) {
        Result result = resultService.get(resultId);
        result.setQcEvaluation(evaluation);
        result.setSysUserId(USER_ID);
        resultService.update(result);
    }

    private MockHttpSession validatorSession() {
        UserDetails userDetails = User.withUsername("testUser").password("N/A").authorities("ROLE_VALIDATION").build();
        SecurityContext securityContext = new SecurityContextImpl();
        securityContext.setAuthentication(
                new UsernamePasswordAuthenticationToken(userDetails, "N/A", userDetails.getAuthorities()));
        UserSessionData userSessionData = new UserSessionData();
        userSessionData.setSytemUserId(Integer.parseInt(USER_ID));
        MockHttpSession httpSession = new MockHttpSession();
        httpSession.setAttribute(HttpSessionSecurityContextRepository.SPRING_SECURITY_CONTEXT_KEY, securityContext);
        httpSession.setAttribute(IActionConstants.USER_SESSION_DATA, userSessionData);
        return httpSession;
    }

    /** The whole form the queue serves for one accession. */
    private JsonNode queueForm(String accession) throws Exception {
        String body = mockMvc.perform(get("/rest/AccessionValidation").param("accessionNumber", accession)
                .param("doRange", "false").session(session)).andExpect(status().isOk()).andReturn().getResponse()
                .getContentAsString();
        return json.readTree(body);
    }

    /** The rows the queue serves for one accession, read from the HTTP response. */
    private List<JsonNode> queueRows(String accession) throws Exception {
        List<JsonNode> rows = new ArrayList<>();
        for (JsonNode row : queueForm(accession).path("resultList")) {
            assertEquals("the queue serves only the requested accession", accession,
                    row.path("accessionNumber").asText());
            rows.add(row);
        }
        return rows;
    }

    private JsonNode onlyRow(String accession, String analysisId) throws Exception {
        List<JsonNode> rows = queueRows(accession);
        assertEquals("one row for " + accession, 1, rows.size());
        JsonNode row = rows.get(0);
        assertEquals(analysisId, row.path("analysisId").asText());
        return row;
    }

    private static String flag(JsonNode row) {
        JsonNode value = row.path("resultFlag");
        return value.isNull() || value.isMissingNode() ? null : value.asText();
    }

    @Test
    public void TC_I04_01_normalValueWithNoQcEvaluation_isNormalAndClear() throws Exception {
        JsonNode row = onlyRow("IT-I04-01", "401");

        assertEquals(ValidationSignals.FLAG_NORMAL, flag(row));
        assertEquals("a patient result has no QC evaluation: UNKNOWN, not FAIL", ValidationSignals.QC_UNKNOWN,
                row.path("qcStatus").asText());
        assertTrue(row.path("normal").asBoolean());
        assertFalse(row.path("critical").asBoolean());
        assertFalse(row.path("modified").asBoolean());
        assertFalse(row.path("rangeNotApplied").asBoolean());
        assertTrue("every clearance input is clean", row.path("clear").asBoolean());
    }

    @Test
    public void TC_I04_02_aboveNormalBelowCritical_isAbnormalAndNotClear() throws Exception {
        JsonNode row = onlyRow("IT-I04-02", "402");

        assertEquals(ValidationSignals.FLAG_ABNORMAL, flag(row));
        assertFalse("19 is below critical high 20", row.path("critical").asBoolean());
        assertFalse(row.path("normal").asBoolean());
        assertFalse(row.path("clear").asBoolean());
    }

    @Test
    public void TC_I04_03_aboveCriticalInsideValid_isCriticalAndNotClear() throws Exception {
        JsonNode row = onlyRow("IT-I04-03", "403");

        assertEquals(ValidationSignals.FLAG_CRITICAL, flag(row));
        assertTrue(row.path("critical").asBoolean());
        assertFalse(row.path("clear").asBoolean());
    }

    @Test
    public void TC_I04_04_aboveValidRange_isInvalidAndNotClear() throws Exception {
        JsonNode row = onlyRow("IT-I04-04", "404");

        assertEquals("INVALID takes precedence over CRITICAL", ValidationSignals.FLAG_INVALID, flag(row));
        // The critical signal is computed separately and still fires for 101 > 20.
        assertTrue(row.path("critical").asBoolean());
        assertFalse(row.path("normal").asBoolean());
        assertEquals("no QC is involved in this case", ValidationSignals.QC_UNKNOWN, row.path("qcStatus").asText());
        assertFalse(row.path("clear").asBoolean());
    }

    @Test
    public void TC_I04_05_normalValueWithRecordedQcFailure_staysNormalButIsNotClear() throws Exception {
        assertEquals("precondition: the QC failure is stored", QcEvaluation.FAIL,
                resultService.get("405").getQcEvaluation());

        JsonNode row = onlyRow("IT-I04-05", "405");

        assertEquals("the label ignores QC", ValidationSignals.FLAG_NORMAL, flag(row));
        assertTrue(row.path("normal").asBoolean());
        assertFalse(row.path("critical").asBoolean());
        assertEquals(ValidationSignals.QC_FAIL, row.path("qcStatus").asText());
        assertFalse("a recorded QC failure blocks the lane", row.path("clear").asBoolean());
    }

    @Test
    public void TC_I04_06_oneAbnormalComponentKeepsTheWholeAnalysisOutOfClear() throws Exception {
        List<JsonNode> rows = queueRows("IT-I04-06");

        assertEquals("one row per component", 2, rows.size());
        JsonNode first = null;
        JsonNode second = null;
        for (JsonNode row : rows) {
            assertEquals("406", row.path("analysisId").asText());
            if ("406".equals(row.path("resultId").asText())) {
                first = row;
            } else if ("416".equals(row.path("resultId").asText())) {
                second = row;
            }
        }
        assertNotNull("row of component one", first);
        assertNotNull("row of component two", second);

        assertEquals(ValidationSignals.FLAG_NORMAL, flag(first));
        assertTrue(first.path("normal").asBoolean());
        assertFalse(first.path("critical").asBoolean());
        assertEquals(ValidationSignals.FLAG_ABNORMAL, flag(second));
        assertFalse(second.path("normal").asBoolean());

        assertFalse("the in-range component is held with its analysis", first.path("clear").asBoolean());
        assertFalse(second.path("clear").asBoolean());
    }

    @Test
    public void TC_I04_07_normalValueWithQcPass_isClear() throws Exception {
        assertEquals("precondition: the QC pass is stored", QcEvaluation.PASS,
                resultService.get("407").getQcEvaluation());

        JsonNode row = onlyRow("IT-I04-07", "407");

        assertEquals(ValidationSignals.FLAG_NORMAL, flag(row));
        assertEquals(ValidationSignals.QC_PASS, row.path("qcStatus").asText());
        assertTrue(row.path("clear").asBoolean());
    }

    @Test
    public void TC_I04_08_unknownAccession_servesNoRows() throws Exception {
        assertNull("precondition: no sample with this accession",
                sampleService.getSampleByAccessionNumber("IT-I04-99"));
        assertTrue(queueRows("IT-I04-99").isEmpty());
    }

    /**
     * The controller fills the test-section filter through the real
     * DisplayListService (AccessionValidationRestController:231). The served list
     * is the bean's cached list, refreshed in setUp, so it carries the fixture
     * section read from the database.
     */
    @Test
    public void TC_I04_09_testSectionFilterComesFromTheRealDisplayList() throws Exception {
        assertFalse("DisplayListService must be the real bean", Mockito.mockingDetails(displayListService).isMock());
        assertTrue("the controller reads the context bean", DisplayListService.getInstance() == displayListService);
        List<IdValuePair> expected = displayListService.getList(ListType.TEST_SECTION_BY_NAME);
        assertNotNull(expected);

        JsonNode served = queueForm("IT-I04-01").path("testSectionsByName");

        assertEquals(expected.size(), served.size());
        boolean fixtureSection = false;
        for (int i = 0; i < expected.size(); i++) {
            assertEquals(expected.get(i).getId(), served.get(i).path("id").asText());
            assertEquals(expected.get(i).getValue(), served.get(i).path("value").asText());
            fixtureSection |= "I04 Chemistry".equals(served.get(i).path("value").asText());
        }
        assertTrue("the list is read from the database, fixture section included", fixtureSection);
        System.out.println("TEAM_I04_TEST_SECTIONS served=" + served.size());
    }
}
