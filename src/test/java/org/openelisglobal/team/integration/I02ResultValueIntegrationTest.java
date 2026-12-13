package org.openelisglobal.team.integration;

import static org.junit.Assert.assertEquals;
import static org.junit.Assert.assertFalse;
import static org.junit.Assert.assertNotNull;
import static org.junit.Assert.assertNull;
import static org.junit.Assert.assertTrue;

import java.sql.Date;
import java.sql.Timestamp;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.List;
import java.util.UUID;
import java.util.stream.Collectors;
import org.junit.Before;
import org.junit.Test;
import org.openelisglobal.analysis.valueholder.Analysis;
import org.openelisglobal.common.services.IStatusService;
import org.openelisglobal.common.services.StatusService.AnalysisStatus;
import org.openelisglobal.common.services.StatusService.OrderStatus;
import org.openelisglobal.common.valueholder.BaseObject;
import org.openelisglobal.dictionary.service.DictionaryService;
import org.openelisglobal.dictionary.valueholder.Dictionary;
import org.openelisglobal.dictionarycategory.service.DictionaryCategoryService;
import org.openelisglobal.dictionarycategory.valueholder.DictionaryCategory;
import org.openelisglobal.result.dao.ResultDAO;
import org.openelisglobal.result.service.ResultService;
import org.openelisglobal.result.service.ResultServiceImpl;
import org.openelisglobal.result.valueholder.Result;
import org.openelisglobal.sample.valueholder.Sample;
import org.openelisglobal.sampleitem.valueholder.SampleItem;
import org.openelisglobal.testresult.valueholder.TestResult;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.test.context.transaction.AfterTransaction;
import org.springframework.test.util.AopTestUtils;

/** I02-a/b: real database reads, not the U03/U04 mock-based unit suites. */
public class I02ResultValueIntegrationTest extends TeamIntegrationTestBase {
    @Autowired
    private ResultService resultService;
    private ResultServiceImpl multiselectService;
    @Autowired
    private ResultDAO resultDAO;
    @Autowired
    private DictionaryService dictionaryService;
    @Autowired
    private DictionaryCategoryService categoryService;
    @Autowired
    private IStatusService statusService;

    private final List<BaseObject<String>> owned = new ArrayList<>();
    private Dictionary first;
    private Dictionary second;
    private Analysis analysisA;
    private Analysis analysisB;
    private org.openelisglobal.test.valueholder.Test labTest;

    @Before
    public void createOwnedFixture() {
        requireRealBeans(IStatusService.class);
        // This baseline exposes multiselect only on the implementation, not on
        // ResultService. Use Spring's actual singleton inside the test transaction;
        // never construct a second service or replace its injected dependencies.
        multiselectService = AopTestUtils.getUltimateTargetObject(resultService);
        String suffix = UUID.randomUUID().toString();
        DictionaryCategory category = new DictionaryCategory();
        category.setCategoryName("I02-" + suffix);
        category.setDescription("I02 owned fixture");
        category.setLocalAbbreviation("I02");
        category.setSysUserId(TEST_SYS_USER_ID);
        categoryService.insert(category);
        owned.add(category);
        first = dictionary(category, "I02 first " + suffix);
        second = dictionary(category, "I02 second " + suffix);

        labTest = new org.openelisglobal.test.valueholder.Test();
        labTest.setDescription("I02-" + suffix);
        labTest.setGuid(suffix);
        labTest.setIsActive("Y");
        persist(labTest);

        Sample sample = new Sample();
        sample.setAccessionNumber("I02-" + suffix.substring(0, 16));
        sample.setDomain("H");
        sample.setStatusId(statusService.getStatusID(OrderStatus.Entered));
        sample.setEnteredDate(Date.valueOf("2026-01-15"));
        sample.setReceivedTimestamp(Timestamp.valueOf("2026-01-15 10:00:00"));
        sample.setSysUserId(TEST_SYS_USER_ID);
        persist(sample);
        SampleItem item = new SampleItem();
        item.setSample(sample);
        item.setSortOrder("1");
        item.setStatusId(statusService.getStatusID(AnalysisStatus.NotStarted));
        persist(item);
        analysisA = analysis(item);
        analysisB = analysis(item);
    }

    @Test
    public void TC_I02_01_dictionaryEntryIsReadFromDatabase() {
        Result input = result(analysisA, "D", first.getId(), "1");
        String expected = first.getDictEntry();
        Result loaded = reload(input);
        assertEquals(first.getId(), loaded.getValue());
        assertEquals(expected, dictionaryService.getDataForId(loaded.getValue()).getDictEntry());
        assertEquals(expected, resultService.getSimpleResultValue(loaded));
        // The result stores an ID, not a cached label: a real DB change must be read.
        Dictionary entry = dictionaryService.getDataForId(first.getId());
        entry.setDictEntry("I02 changed entry");
        dictionaryService.update(entry);
        loaded = reload(input);
        assertEquals("I02 changed entry", resultService.getSimpleResultValue(loaded));
        System.out.println("TEAM_I02_01 dictionary lookup and updated DB label verified");
    }

    @Test
    public void TC_I02_02_missingDictionaryEntryReturnsEmptyString() {
        Result input = result(analysisA, "D", second.getId(), "1");
        flushAndClear();
        // RESULT.VALUE is text, not a dictionary FK. Delete only our own entry.
        teamEntityManager.remove(teamEntityManager.find(Dictionary.class, second.getId()));
        Result loaded = reload(input);
        assertEquals(second.getId(), loaded.getValue());
        assertNull(dictionaryService.getDataForId(second.getId()));
        assertEquals("", resultService.getSimpleResultValue(loaded));
        System.out.println("TEAM_I02_02 persisted result with missing dictionary verified");
    }

    @Test
    public void TC_I02_03_multiSelectUsesResultIdOrderNotValueOrSortOrder() {
        Result one = result(analysisA, "M", second.getId(), "30");
        Result two = result(analysisA, "C", first.getId(), "20");
        Result three = result(analysisA, "M", second.getId(), "10");
        Result loaded = reload(one);
        assertTrue(Long.parseLong(one.getId()) < Long.parseLong(two.getId()));
        assertTrue(Long.parseLong(two.getId()) < Long.parseLong(three.getId()));
        assertTrue(Long.parseLong(first.getId()) < Long.parseLong(second.getId()));
        assertEquals(Arrays.asList(one.getId(), two.getId(), three.getId()),
                ids(resultDAO.getResultsByAnalysis(loaded.getAnalysis())));
        assertEquals(second.getId() + "," + first.getId() + "," + second.getId(),
                multiselectService.getMultiSelectSelectedIdValues(loaded));
        System.out.println("TEAM_I02_03 order by result ID, M/C variants and duplicate retention verified");
    }

    @Test
    public void TC_I02_04_filtersBlankWrongTypeAndOtherAnalysisWithoutExtraCommas() {
        Result wrong = result(analysisA, "A", "not a selection", "1");
        Result blank = result(analysisA, "M", "", "2");
        Result root = result(analysisA, "M", second.getId(), "3");
        Result spaces = result(analysisA, "C", "   ", "4");
        Result dictionaryOnly = result(analysisA, "D", second.getId(), "5");
        Result selected = result(analysisA, "C", first.getId(), "6");
        Result trailing = result(analysisA, "M", null, "7");
        Result foreign = result(analysisB, "M", first.getId(), "1");
        Result loaded = reload(root);
        assertEquals(Arrays.asList(wrong.getId(), blank.getId(), root.getId(), spaces.getId(), dictionaryOnly.getId(),
                selected.getId(), trailing.getId()), ids(resultDAO.getResultsByAnalysis(loaded.getAnalysis())));
        assertEquals(Arrays.asList(foreign.getId()),
                ids(resultDAO.getResultsByAnalysis(resultService.get(foreign.getId()).getAnalysis())));
        assertEquals(second.getId() + "," + first.getId(), multiselectService.getMultiSelectSelectedIdValues(loaded));
        System.out.println("TEAM_I02_04 filtered siblings, Analysis isolation and separators verified");
    }

    @Test
    public void TC_I02_05_blankInputDoesNotIncludeValidSibling() {
        Result input = result(analysisA, "M", "   ", "1");
        result(analysisA, "M", first.getId(), "2");
        Result loaded = reload(input);
        assertEquals(2, resultDAO.getResultsByAnalysis(loaded.getAnalysis()).size());
        assertEquals("", multiselectService.getMultiSelectSelectedIdValues(loaded));
        System.out.println("TEAM_I02_05 blank persisted input returns empty despite eligible sibling");
    }

    @Test
    public void TC_I02_06_nonMultiselectInputDoesNotIncludeValidSibling() {
        Result input = result(analysisA, "D", first.getId(), "1");
        result(analysisA, "M", second.getId(), "2");
        Result loaded = reload(input);
        assertEquals(2, resultDAO.getResultsByAnalysis(loaded.getAnalysis()).size());
        assertEquals("D", loaded.getResultType());
        assertEquals("", multiselectService.getMultiSelectSelectedIdValues(loaded));
        System.out.println("TEAM_I02_06 non-M input returns empty despite eligible sibling");
    }

    private Dictionary dictionary(DictionaryCategory category, String label) {
        Dictionary entry = new Dictionary();
        entry.setDictionaryCategory(category);
        entry.setDictEntry(label);
        entry.setIsActive("Y");
        // Optional abbreviation stays null: duplicate abbreviations within a
        // category are correctly rejected by the real DictionaryService.
        entry.setSysUserId(TEST_SYS_USER_ID);
        dictionaryService.insert(entry);
        owned.add(entry);
        owned.add(entry.getLocalizedDictionaryName());
        return entry;
    }

    private Analysis analysis(SampleItem item) {
        Analysis analysis = new Analysis();
        analysis.setSampleItem(item);
        analysis.setTest(labTest);
        analysis.setAnalysisType("ROUTINE");
        analysis.setStatusId(statusService.getStatusID(AnalysisStatus.NotStarted));
        analysis.setRevision("1");
        analysis.setEnteredDate(Timestamp.valueOf("2026-01-15 10:00:00"));
        return persist(analysis);
    }

    private Result result(Analysis analysis, String type, String value, String sortOrder) {
        TestResult option = new TestResult();
        option.setTest(labTest);
        // Catalog stores the type ID; Result stores its one-character code.
        option.setTestResultType(org.openelisglobal.typeoftestresult.service.TypeOfTestResultServiceImpl.ResultType
                .valueOf(typeName(type)).getId());
        option.setValue(value);
        option.setSortOrder(sortOrder);
        persist(option);
        Result result = new Result();
        result.setAnalysis(analysis);
        result.setTestResult(option);
        result.setResultType(type);
        result.setValue(value);
        result.setSortOrder(sortOrder);
        result.setIsReportable("Y");
        return persist(result);
    }

    private String typeName(String type) {
        switch (type) {
        case "M":
            return "MULTISELECT";
        case "C":
            return "CASCADING_MULTISELECT";
        case "D":
            return "DICTIONARY";
        case "A":
            return "ALPHA";
        default:
            throw new IllegalArgumentException(type);
        }
    }

    private <T extends BaseObject<String>> T persist(T entity) {
        entity.setSysUserId(TEST_SYS_USER_ID);
        teamEntityManager.persist(entity);
        owned.add(entity);
        return entity;
    }

    private Result reload(Result result) {
        flushAndClear();
        Result loaded = resultService.get(result.getId());
        assertNotNull("Read own Result from database", loaded);
        assertFalse("Must not reuse the fixture instance", loaded == result);
        assertNotNull(loaded.getAnalysis());
        assertNotNull(loaded.getTestResult());
        return loaded;
    }

    private List<String> ids(List<Result> results) {
        return results.stream().map(Result::getId).collect(Collectors.toList());
    }

    @AfterTransaction
    public void verifyAllOwnedRowsWereRolledBack() throws Exception {
        // New reads after the test transaction, not assertions on the old session.
        for (BaseObject<String> entity : owned) {
            assertNull("Rollback must remove " + entity.getClass().getSimpleName() + " " + entity.getId(),
                    teamEntityManager.find(entity.getClass(), entity.getId()));
        }
        System.out.println("TEAM_I02_ROLLBACK_VERIFIED owned_rows=" + owned.size());
        TeamIntegrationDatabaseConfig.saveDatabaseLog();
    }
}
