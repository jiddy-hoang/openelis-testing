package org.openelisglobal.team.integration;

import static org.junit.Assert.assertEquals;
import static org.junit.Assert.assertFalse;
import static org.junit.Assert.assertNotNull;
import static org.junit.Assert.assertNull;
import static org.junit.Assert.assertTrue;
import static org.junit.Assert.fail;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;
import org.junit.After;
import org.junit.Before;
import org.junit.Test;
import org.openelisglobal.analysis.service.AnalysisService;
import org.openelisglobal.analysis.service.AnalysisServiceImpl;
import org.openelisglobal.analysis.valueholder.Analysis;
import org.openelisglobal.common.action.IActionConstants;
import org.openelisglobal.common.services.IStatusService;
import org.openelisglobal.common.services.StatusService.AnalysisStatus;
import org.openelisglobal.common.util.ConfigurationProperties;
import org.openelisglobal.common.util.ConfigurationProperties.Property;
import org.openelisglobal.login.valueholder.UserSessionData;
import org.openelisglobal.systemuser.service.SystemUserService;
import org.openelisglobal.systemuser.service.UserService;
import org.openelisglobal.typeoftestresult.service.TypeOfTestResultService;
import org.openelisglobal.typeoftestresult.valueholder.TypeOfTestResult;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.MediaType;
import org.springframework.mock.web.MockHttpSession;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.context.SecurityContext;
import org.springframework.security.core.context.SecurityContextImpl;
import org.springframework.security.core.userdetails.User;
import org.springframework.security.core.userdetails.UserDetails;
import org.springframework.security.web.context.HttpSessionSecurityContextRepository;
import org.openelisglobal.common.services.DisplayListService;
import org.openelisglobal.common.services.DisplayListService.ListType;
import org.springframework.test.context.transaction.AfterTransaction;

/**
 * I05 - Release and stale-data guard (links U09 allClear, U10 isStale).
 *
 * <p>
 * I05-a: POST /rest/AccessionValidation/release-clear (bulk; compares the token
 * itself, does NOT call isStale). I05-b: POST
 * /rest/AccessionValidation/analysis/{id}/release (single; rejectIfStale ->
 * isStale, does NOT apply allClear).
 *
 * <p>
 *  Fixture: testdata/integration/I05/i05-release.xml (copied from the baseline
 *  validation-bulk-release.xml). IT-I05-001: analysis 100 (10.5, Clear) and 102
 *  (25.0, abnormal). IT-I05-002: analysis 104 (QC FAIL). All awaiting validation.
 *
 *  <p>
 *  Real: controller, utility, ResultValidationServiceImpl, Analysis/Result/Note/
 *  Sample services and DAOs, PostgreSQL. Test double (AppTestConfig, outside the
 *  target): FHIR transform / notification adapters.
 */
public class I05ReleaseIntegrationTest extends TeamIntegrationTestBase {

    private static final String FIXTURE = "testdata/integration/I05/i05-release.xml";
    private static final String ACCESSION = "IT-I05-001";
    private static final String CLEAR_ID = "100";
    private static final String ABNORMAL_ID = "102";
    private static final ObjectMapper MAPPER = new ObjectMapper();

    @Autowired
    private AnalysisService analysisService;
    @Autowired
    private IStatusService statusService;
    @Autowired
    private TypeOfTestResultService typeOfTestResultService;
    @Autowired
    private UserService userService;
    @Autowired
    private SystemUserService systemUserService;

    private MockHttpSession session;
    private String bulkFlagBefore;

    @Before
    public void setUpI05() throws Exception {
        executeDataSetWithStateManagement(FIXTURE);
        // DbUnit cannot write the 'Infinity' age sentinel; same fix as the baseline test.
        TypeOfTestResult numeric = typeOfTestResultService.getTypeOfTestResultByType("N");
        assertNotNull("Numeric result type must come from the migrations", numeric);
        jdbcTemplate.update("UPDATE clinlims.result_limits SET max_age = 'Infinity', test_result_type_id = ? WHERE id = 1",
                Integer.valueOf(numeric.getId()));
        authenticateAs("testUser");
        userService.saveUserLabUnitRoles(systemUserService.get("1"), Map.of("AllLabUnits", Set.of("9400")), "1");
        flushAndClear();
        // DisplayListService is real since team-main 7fcd6d3e6 (PR #10). Its test-section lists
        // were cached at context start-up, before this fixture added test_section 1, so the
        // lab-unit filter of the queue GET would drop analyses 100/102. Reload them here;
        // reloadTestSectionListsAfterRollback() restores the cache once the transaction is rolled back.
        refreshTestSectionLists();
        session = validatorSession();
        // Save the old flag and restore it in @After, even when an assertion fails.
        bulkFlagBefore = ConfigurationProperties.getInstance().getPropertyValue(Property.ALLOW_BULK_RELEASE_CLEAR);
        ConfigurationProperties.getInstance().setPropertyValue(Property.ALLOW_BULK_RELEASE_CLEAR, "true");
    }

    @After
    public void restoreFlag() {
        ConfigurationProperties.getInstance().setPropertyValue(Property.ALLOW_BULK_RELEASE_CLEAR,
                bulkFlagBefore == null ? "true" : bulkFlagBefore);
    }

    /** Runs after the test transaction is rolled back, so the cache no longer lists fixture sections. */
    @AfterTransaction
    public void reloadTestSectionListsAfterRollback() {
        refreshTestSectionLists();
    }

    private static void refreshTestSectionLists() {
        DisplayListService lists = DisplayListService.getInstance();
        lists.refreshList(ListType.TEST_SECTION_ACTIVE);
        lists.refreshList(ListType.TEST_SECTION_INACTIVE);
    }

    // ------------------------------------------------------------------ I05-a

    @Test
    public void TC_I05_A01_bulk_allClearGroup_matchingToken_isReleased() throws Exception {
        String token = servedToken(ACCESSION, CLEAR_ID);
        Map<String, Object> other = analysisSnapshot(ABNORMAL_ID);

        mockMvc.perform(post("/rest/AccessionValidation/release-clear").session(session)
                .contentType(MediaType.APPLICATION_JSON)
                .content(bulkBody(bulkRow(CLEAR_ID, "Batch reviewed", "E", token))))
                .andExpect(status().isOk()).andExpect(jsonPath("$.released.length()").value(1))
                .andExpect(jsonPath("$.released[0]").value(CLEAR_ID))
                .andExpect(jsonPath("$.skipped.length()").value(0));
        flushAndClear();

        Analysis released = analysisService.get(CLEAR_ID);
        assertEquals(statusService.getStatusID(AnalysisStatus.Finalized), released.getStatusId());
        assertNotNull("release stamps released_date", released.getReleasedDate());
        assertEquals(List.of("10.5"), resultValues(CLEAR_ID));
        List<Map<String, Object>> notes = jdbcTemplate.queryForList(
                "SELECT note_type, text FROM clinlims.note WHERE reference_id = ? AND subject = ?",
                Integer.valueOf(CLEAR_ID), "Result Note (Validation)");
        assertEquals(1, notes.size());
        assertEquals("E", notes.get(0).get("note_type"));
        assertEquals("Batch reviewed", notes.get(0).get("text"));
        assertEquals("another analysis is untouched", other, analysisSnapshot(ABNORMAL_ID));
    }

    @Test
    public void TC_I05_A02_bulk_nonClearRow_isSkippedNotClear_andDataUnchanged() throws Exception {
        String token = servedToken(ACCESSION, ABNORMAL_ID);
        Map<String, Object> before = analysisSnapshot(ABNORMAL_ID);

        mockMvc.perform(post("/rest/AccessionValidation/release-clear").session(session)
                .contentType(MediaType.APPLICATION_JSON)
                .content(bulkBody(bulkRow(ABNORMAL_ID, "", "", token))))
                .andExpect(status().isOk()).andExpect(jsonPath("$.released.length()").value(0))
                .andExpect(jsonPath("$.skipped[0].analysisId").value(ABNORMAL_ID))
                .andExpect(jsonPath("$.skipped[0].reason").value("notClear"));

        assertEquals("business snapshot unchanged", before, analysisSnapshot(ABNORMAL_ID));
        assertEquals(statusService.getStatusID(AnalysisStatus.TechnicalAcceptance),
                analysisService.get(ABNORMAL_ID).getStatusId());
        assertEquals(List.of("25.0"), resultValues(ABNORMAL_ID));
    }

    @Test
    public void TC_I05_A03_bulk_clearGroup_differentToken_isSkippedStale_andDataUnchanged() throws Exception {
        String serverToken = servedToken(ACCESSION, CLEAR_ID);
        String clientToken = String.valueOf(Long.parseLong(serverToken) - 1);
        Map<String, Object> before = analysisSnapshot(CLEAR_ID);
        int auditBefore = auditCount(CLEAR_ID);

        mockMvc.perform(post("/rest/AccessionValidation/release-clear").session(session)
                .contentType(MediaType.APPLICATION_JSON)
                .content(bulkBody(bulkRow(CLEAR_ID, "", "", clientToken))))
                .andExpect(status().isOk()).andExpect(jsonPath("$.released.length()").value(0))
                .andExpect(jsonPath("$.skipped[0].analysisId").value(CLEAR_ID))
                .andExpect(jsonPath("$.skipped[0].reason").value("stale"));

        assertEquals("business snapshot unchanged", before, analysisSnapshot(CLEAR_ID));
        assertEquals(statusService.getStatusID(AnalysisStatus.TechnicalAcceptance),
                analysisService.get(CLEAR_ID).getStatusId());
        // audit is evaluated separately: the conflict is written to history (not a business change)
        assertTrue("stale conflict leaves an audit row", auditCount(CLEAR_ID) > auditBefore);
    }

    @Test
    public void TC_I05_A04_bulk_mixedClearAndBlocked_releasesOnlyTheClearOne() throws Exception {
        String clearToken = servedToken(ACCESSION, CLEAR_ID);
        String abnormalToken = servedToken(ACCESSION, ABNORMAL_ID);
        Map<String, Object> abnormalBefore = analysisSnapshot(ABNORMAL_ID);

        mockMvc.perform(post("/rest/AccessionValidation/release-clear").session(session)
                .contentType(MediaType.APPLICATION_JSON)
                .content(bulkBody(bulkRow(CLEAR_ID, "", "", clearToken),
                        bulkRow(ABNORMAL_ID, "", "", abnormalToken))))
                .andExpect(status().isOk()).andExpect(jsonPath("$.released.length()").value(1))
                .andExpect(jsonPath("$.released[0]").value(CLEAR_ID))
                .andExpect(jsonPath("$.skipped.length()").value(1))
                .andExpect(jsonPath("$.skipped[0].analysisId").value(ABNORMAL_ID))
                .andExpect(jsonPath("$.skipped[0].reason").value("notClear"));
        flushAndClear();

        assertEquals(statusService.getStatusID(AnalysisStatus.Finalized), analysisService.get(CLEAR_ID).getStatusId());
        assertEquals("blocked analysis is not changed", abnormalBefore, analysisSnapshot(ABNORMAL_ID));
        assertNull(analysisService.get(ABNORMAL_ID).getReleasedDate());
    }

    @Test
    public void TC_I05_A05_bulk_storedValueMorePreciseThanDisplay_valueUnchanged() throws Exception {
        // Finding probe: the stored value has more decimals than the result's significant digits
        // (e.g. an analyzer import, or the digits were lowered after entry). Requirement: releasing
        // does not change the stored result. releaseAllClear passes the served rows, whose value is
        // formatted by ResultsValidationUtility:1154, to createUpdateList:622 -> persistdata, so the
        // formatted value may be written back.
        jdbcTemplate.update("UPDATE clinlims.result SET significant_digits = 0 WHERE id = 100");
        flushAndClear();
        String token = servedToken(ACCESSION, CLEAR_ID);

        mockMvc.perform(post("/rest/AccessionValidation/release-clear").session(session)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(bulkBody(bulkRow(CLEAR_ID, "", "", token))))
                .andExpect(status().isOk()).andExpect(jsonPath("$.released[0]").value(CLEAR_ID));
        flushAndClear();

        assertEquals(statusService.getStatusID(AnalysisStatus.Finalized), analysisService.get(CLEAR_ID).getStatusId());
        assertEquals("release must not rewrite the stored result value", List.of("10.5"), resultValues(CLEAR_ID));
    }

    // ------------------------------------------------------------------ I05-b

    @Test
    public void TC_I05_B01_single_currentToken_isReleased() throws Exception {
        long token = analysisService.get(CLEAR_ID).getLastupdated().getTime();

        // Expected 'released' (not 'accepted'): per the controller the outcome is 'accepted' only
        // when the analysis itself is not updated (component-only validation).
        mockMvc.perform(post("/rest/AccessionValidation/analysis/" + CLEAR_ID + "/release").session(session)
                .contentType(MediaType.APPLICATION_JSON).content(singleBody(CLEAR_ID, "10.5", String.valueOf(token))))
                .andExpect(status().isOk()).andExpect(jsonPath("$.analysisId").value(CLEAR_ID))
                .andExpect(jsonPath("$.outcome").value("released"));
        flushAndClear();

        Analysis released = analysisService.get(CLEAR_ID);
        assertEquals(statusService.getStatusID(AnalysisStatus.Finalized), released.getStatusId());
        assertNotNull(released.getReleasedDate());
        assertEquals(List.of("10.5"), resultValues(CLEAR_ID));
    }

    @Test
    public void TC_I05_B02_single_tokenOneMsOlder_returns409Stale_andDataUnchanged() throws Exception {
        long serverMillis = analysisService.get(CLEAR_ID).getLastupdated().getTime();
        Map<String, Object> before = analysisSnapshot(CLEAR_ID);
        int auditBefore = auditCount(CLEAR_ID);

        mockMvc.perform(post("/rest/AccessionValidation/analysis/" + CLEAR_ID + "/release").session(session)
                .contentType(MediaType.APPLICATION_JSON)
                .content(singleBody(CLEAR_ID, "10.5", String.valueOf(serverMillis - 1))))
                .andExpect(status().isConflict()).andExpect(jsonPath("$.error").value("stale"))
                .andExpect(jsonPath("$.analysisId").value(CLEAR_ID))
                .andExpect(jsonPath("$.analysisLastupdated").value(String.valueOf(serverMillis)));

        assertEquals("business snapshot unchanged", before, analysisSnapshot(CLEAR_ID));
        assertEquals(statusService.getStatusID(AnalysisStatus.TechnicalAcceptance),
                analysisService.get(CLEAR_ID).getStatusId());
        assertTrue("stale conflict leaves an audit row", auditCount(CLEAR_ID) > auditBefore);
    }

    @Test
    public void TC_I05_B03_single_doesNotApplyAllClear_abnormalRowIsReleasedWithCurrentToken() throws Exception {
        // Bulk skips 102 as notClear (A02); the single endpoint has no allClear condition.
        long token = analysisService.get(ABNORMAL_ID).getLastupdated().getTime();

        mockMvc.perform(post("/rest/AccessionValidation/analysis/" + ABNORMAL_ID + "/release").session(session)
                .contentType(MediaType.APPLICATION_JSON)
                .content(singleBody(ABNORMAL_ID, "25.0", String.valueOf(token))))
                .andExpect(status().isOk()).andExpect(jsonPath("$.outcome").value("released"));
        flushAndClear();

        assertEquals(statusService.getStatusID(AnalysisStatus.Finalized),
                analysisService.get(ABNORMAL_ID).getStatusId());
        assertEquals(List.of("25.0"), resultValues(ABNORMAL_ID));
    }

    @Test
    public void TC_I05_B04_single_alreadyReleased_returns409NotAwaitingValidation() throws Exception {
        long token = analysisService.get(CLEAR_ID).getLastupdated().getTime();
        mockMvc.perform(post("/rest/AccessionValidation/analysis/" + CLEAR_ID + "/release").session(session)
                .contentType(MediaType.APPLICATION_JSON).content(singleBody(CLEAR_ID, "10.5", String.valueOf(token))))
                .andExpect(status().isOk());
        flushAndClear();
        Map<String, Object> afterFirst = analysisSnapshot(CLEAR_ID);

        // The state guard runs BEFORE rejectIfStale, so even an old token yields notAwaitingValidation.
        mockMvc.perform(post("/rest/AccessionValidation/analysis/" + CLEAR_ID + "/release").session(session)
                .contentType(MediaType.APPLICATION_JSON).content(singleBody(CLEAR_ID, "10.5", String.valueOf(token))))
                .andExpect(status().isConflict()).andExpect(jsonPath("$.error").value("notAwaitingValidation"));

        assertEquals("second request changes nothing", afterFirst, analysisSnapshot(CLEAR_ID));
    }

    // --------------------------------------------------------------- helpers

    /** The token the server serves in the queue GET for one analysis (what the page would echo). */
    private String servedToken(String accession, String analysisId) throws Exception {
        String body = mockMvc
                .perform(get("/rest/AccessionValidation").param("accessionNumber", accession).param("doRange", "false")
                        .session(session))
                .andExpect(status().isOk()).andReturn().getResponse().getContentAsString();
        for (JsonNode row : MAPPER.readTree(body).path("resultList")) {
            if (analysisId.equals(row.path("analysisId").asText())) {
                String token = row.path("analysisLastupdated").asText();
                assertFalse("served token must not be blank for " + analysisId, token.isBlank());
                return token;
            }
        }
        fail("analysis " + analysisId + " is not in the served queue for " + accession);
        return null;
    }

    private String bulkBody(String... rowsJson) {
        return "{\"accessionNumber\":\"" + ACCESSION + "\",\"doRange\":false,\"rows\":[" + String.join(",", rowsJson)
                + "]}";
    }

    private String bulkRow(String analysisId, String note, String visibility, String token) {
        return "{\"analysisId\":\"" + analysisId + "\",\"accessionNumber\":\"" + ACCESSION + "\",\"note\":\"" + note
                + "\",\"noteVisibility\":\"" + visibility + "\",\"noteContext\":\"VALIDATION\","
                + "\"analysisLastupdated\":\"" + token + "\"}";
    }

    private String singleBody(String analysisId, String value, String token) {
        return "{\"analysisId\":\"" + analysisId + "\",\"accessionNumber\":\"" + ACCESSION + "\",\"resultId\":\""
                + analysisId + "\",\"testId\":\"1\",\"resultType\":\"N\",\"result\":\"" + value + "\",\"note\":\"\","
                + "\"noteVisibility\":\"I\",\"noteContext\":\"VALIDATION\",\"analysisLastupdated\":\"" + token + "\"}";
    }

    /** Business snapshot read straight from the DB (after flush/clear), not from the Hibernate cache. */
    private Map<String, Object> analysisSnapshot(String analysisId) {
        flushAndClear();
        Map<String, Object> snapshot = new LinkedHashMap<>(jdbcTemplate.queryForMap(
                "SELECT status_id, released_date, lastupdated, revision FROM clinlims.analysis WHERE id = ?",
                Integer.valueOf(analysisId)));
        snapshot.put("resultValues", resultValues(analysisId));
        return snapshot;
    }

    private List<String> resultValues(String analysisId) {
        return jdbcTemplate.queryForList("SELECT value FROM clinlims.result WHERE analysis_id = ? ORDER BY id",
                String.class, Integer.valueOf(analysisId));
    }

    /** Audit rows of the analysis; column names follow the History valueholder (verify on first run). */
    private int auditCount(String analysisId) {
        flushAndClear();
        Integer count = jdbcTemplate.queryForObject(
                "SELECT COUNT(*) FROM clinlims.history WHERE reference_id = ? AND reference_table = ?", Integer.class,
                Integer.valueOf(analysisId), Integer.valueOf(AnalysisServiceImpl.getTableReferenceId()));
        return count == null ? 0 : count;
    }



    private MockHttpSession validatorSession() {
        UserDetails userDetails = User.withUsername("testUser").password("N/A")
                .authorities("ROLE_ADMIN", "ROLE_VALIDATION").build();
        SecurityContext securityContext = new SecurityContextImpl();
        securityContext.setAuthentication(
                new UsernamePasswordAuthenticationToken(userDetails, "N/A", userDetails.getAuthorities()));
        UserSessionData userSessionData = new UserSessionData();
        userSessionData.setSytemUserId(1);
        MockHttpSession httpSession = new MockHttpSession();
        httpSession.setAttribute(HttpSessionSecurityContextRepository.SPRING_SECURITY_CONTEXT_KEY, securityContext);
        httpSession.setAttribute(IActionConstants.USER_SESSION_DATA, userSessionData);
        return httpSession;
    }
}
