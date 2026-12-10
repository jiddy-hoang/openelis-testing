package org.openelisglobal.team.integration;

import static org.junit.Assert.assertEquals;
import static org.junit.Assert.assertNotNull;
import static org.junit.Assert.assertNull;
import static org.junit.Assert.assertSame;

import java.sql.Connection;
import java.util.List;
import java.util.UUID;
import javax.sql.DataSource;
import org.junit.Test;
import org.openelisglobal.analysis.dao.AnalysisDAO;
import org.openelisglobal.analysis.service.AnalysisService;
import org.openelisglobal.common.services.DisplayListService;
import org.openelisglobal.dictionary.dao.DictionaryDAO;
import org.openelisglobal.dictionary.service.DictionaryService;
import org.openelisglobal.dictionary.valueholder.Dictionary;
import org.openelisglobal.dictionarycategory.dao.DictionaryCategoryDAO;
import org.openelisglobal.dictionarycategory.service.DictionaryCategoryService;
import org.openelisglobal.dictionarycategory.valueholder.DictionaryCategory;
import org.openelisglobal.notification.service.AnalysisNotificationConfigService;
import org.openelisglobal.notification.service.TestNotificationConfigService;
import org.openelisglobal.notification.valueholder.AnalysisNotificationConfig;
import org.openelisglobal.notification.valueholder.TestNotificationConfig;
import org.openelisglobal.notifications.dao.NotificationDAO;
import org.openelisglobal.patient.service.PatientService;
import org.openelisglobal.result.dao.ResultDAO;
import org.openelisglobal.result.service.ResultService;
import org.openelisglobal.result.valueholder.Result;
import org.openelisglobal.resultlimit.service.ResultLimitService;
import org.openelisglobal.resultvalidation.controller.rest.AccessionValidationRestController;
import org.openelisglobal.resultvalidation.service.ResultValidationService;
import org.openelisglobal.resultvalidation.util.ResultsValidationUtility;
import org.openelisglobal.sample.dao.SampleAdditionalFieldDAO;
import org.openelisglobal.sample.service.SampleService;
import org.openelisglobal.sample.valueholder.SampleAdditionalField;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.test.context.transaction.AfterTransaction;

/** G03 environment proof; this is not the I01-I05 business acceptance suite. */
public class TeamIntegrationEnvironmentSmokeTest extends TeamIntegrationTestBase {
    @Autowired
    private DictionaryService dictionaryService;
    @Autowired
    private DictionaryCategoryService categoryService;
    @Autowired
    private DictionaryCategoryDAO categoryDAO;
    @Autowired
    private ResultService resultService;
    @Autowired
    private DataSource dataSource;

    private String dictionaryId;
    private String categoryId;
    private String localizationId;

    @Test
    public void G03_realServicesWriteReadAndRollbackOwnedData() throws Exception {
        requireRealBeans(SampleService.class, AnalysisService.class, AnalysisDAO.class, SampleAdditionalFieldDAO.class,
                DictionaryService.class, DictionaryDAO.class, ResultService.class, ResultDAO.class,
                PatientService.class, ResultLimitService.class, ResultsValidationUtility.class,
                AccessionValidationRestController.class, ResultValidationService.class);
        for (Class<?> type : List.of(SampleAdditionalField.class, TestNotificationConfig.class,
                AnalysisNotificationConfig.class)) {
            assertNotNull(teamEntityManager.getMetamodel().entity(type));
            System.out.println("TEAM_ENTITY_MAPPING_OK " + type.getSimpleName());
        }
        DisplayListService display = webApplicationContext.getBean(DisplayListService.class);
        assertSame(display, DisplayListService.getInstance());
        assertNotNull(display.getList(DisplayListService.ListType.TEST_SECTION_BY_NAME));
        assertSame(webApplicationContext.getBean(TestNotificationConfigService.class),
                webApplicationContext.getBean("testNotificationConfigService"));
        assertSame(webApplicationContext.getBean(AnalysisNotificationConfigService.class),
                webApplicationContext.getBean("analysisNotificationConfigService"));
        assertSame(webApplicationContext.getBean(NotificationDAO.class),
                webApplicationContext.getBean("notificationDAO"));
        assertNotNull(webApplicationContext.getBean(TestNotificationConfigService.class)
                .getTestNotificationConfigForTestId("1"));
        assertNotNull(webApplicationContext.getBean(AnalysisNotificationConfigService.class)
                .getAnalysisNotificationConfigForAnalysisId("1"));
        assertNotNull(webApplicationContext.getBean(NotificationDAO.class).getNotificationsByUserId(1L));
        System.out.println("TEAM_REAL_CONFIGURATION_OK display/configuration/notificationDAO; no send invoked");
        try (Connection connection = dataSource.getConnection()) {
            assertEquals("PostgreSQL", connection.getMetaData().getDatabaseProductName());
            String version = connection.getMetaData().getDatabaseProductVersion();
            org.junit.Assert.assertTrue("Expected PostgreSQL 14.4, got " + version, version.startsWith("14.4"));
            System.out.println("TEAM_DATABASE_VERSION " + version);
        }
        String suffix = UUID.randomUUID().toString();
        DictionaryCategory category = new DictionaryCategory();
        category.setCategoryName("G03-" + suffix);
        category.setDescription("Team integration smoke");
        category.setLocalAbbreviation("G03");
        category.setSysUserId(TEST_SYS_USER_ID);
        categoryId = categoryService.insert(category);

        Dictionary entry = new Dictionary();
        entry.setDictionaryCategory(categoryService.get(categoryId));
        entry.setDictEntry("G03 entry " + suffix);
        entry.setIsActive("Y");
        entry.setLocalAbbreviation("G03");
        entry.setSysUserId(TEST_SYS_USER_ID);
        dictionaryId = dictionaryService.insert(entry);
        flushAndClear();

        Dictionary loaded = dictionaryService.getDataForId(dictionaryId);
        assertNotNull(loaded);
        assertEquals(entry.getDictEntry(), loaded.getDictEntry());
        assertEquals(categoryId, loaded.getDictionaryCategory().getId());
        localizationId = loaded.getLocalizedDictionaryName().getId();
        Result dictionaryResult = new Result();
        dictionaryResult.setResultType("D");
        dictionaryResult.setValue(dictionaryId);
        assertEquals(entry.getDictEntry(), resultService.getSimpleResultValue(dictionaryResult));
        System.out.println("TEAM_WRITE_READ_OK dictionary=" + dictionaryId + " category=" + categoryId);
        TeamIntegrationDatabaseConfig.saveDatabaseLog();
    }

    @AfterTransaction
    public void verifyRollbackFromNewDatabaseReads() throws Exception {
        if (dictionaryId != null) {
            assertNull("Dictionary must not survive rollback", dictionaryService.getDataForId(dictionaryId));
        }
        if (categoryId != null) {
            org.junit.Assert.assertFalse("Category must not survive rollback", categoryDAO.get(categoryId).isPresent());
        }
        if (localizationId != null) {
            org.junit.Assert.assertFalse("Localization must not survive rollback",
                    webApplicationContext.getBean(org.openelisglobal.localization.dao.LocalizationDAO.class)
                            .get(localizationId).isPresent());
        }
        System.out.println("TEAM_ROLLBACK_VERIFIED dictionary/category/localization");
        TeamIntegrationDatabaseConfig.saveDatabaseLog();
    }
}
