package org.openelisglobal.team.integration;

import static org.junit.Assert.assertFalse;
import static org.junit.Assert.assertTrue;

import jakarta.persistence.EntityManager;
import jakarta.persistence.PersistenceContext;
import java.util.Map;
import org.junit.Before;
import org.mockito.Mockito;
import org.openelisglobal.BaseWebContextSensitiveTest;
import org.springframework.aop.framework.AopProxyUtils;
import org.springframework.test.annotation.Rollback;
import org.springframework.test.context.ContextConfiguration;
import org.springframework.test.context.transaction.TestTransaction;
import org.springframework.transaction.annotation.Transactional;

/**
 * Team fixtures run inside a test transaction, unlike the baseline's
 * NOT_SUPPORTED default. Each concrete suite owns its fixture and assertions.
 */
@Transactional
@Rollback
@ContextConfiguration(classes = { TeamIntegrationDatabaseConfig.class,
        TeamIntegrationAppTestConfig.class }, inheritLocations = false)
public abstract class TeamIntegrationTestBase extends BaseWebContextSensitiveTest {
    @PersistenceContext
    protected EntityManager teamEntityManager;

    @Before
    public void requireTeamTransaction() {
        assertTrue("Team integration tests must start a rollback-managed transaction", TestTransaction.isActive());
        assertTrue("Team integration transactions must roll back", TestTransaction.isFlaggedForRollback());
        requireRealBeans(org.openelisglobal.sample.service.SampleService.class,
                org.openelisglobal.analysis.service.AnalysisService.class,
                org.openelisglobal.analysis.dao.AnalysisDAO.class,
                org.openelisglobal.sample.dao.SampleAdditionalFieldDAO.class,
                org.openelisglobal.dictionary.service.DictionaryService.class,
                org.openelisglobal.dictionary.dao.DictionaryDAO.class,
                org.openelisglobal.result.service.ResultService.class, org.openelisglobal.result.dao.ResultDAO.class,
                org.openelisglobal.patient.service.PatientService.class,
                org.openelisglobal.resultlimit.service.ResultLimitService.class,
                org.openelisglobal.resultlimits.dao.ResultLimitDAO.class,
                org.openelisglobal.resultvalidation.util.ResultsValidationUtility.class,
                org.openelisglobal.resultvalidation.controller.rest.AccessionValidationRestController.class,
                org.openelisglobal.resultvalidation.service.ResultValidationService.class,
                org.openelisglobal.alert.service.AlertService.class, org.openelisglobal.alert.dao.AlertDAO.class,
                org.openelisglobal.qaevent.service.NCEventService.class,
                org.openelisglobal.qaevent.dao.NCEventDAO.class,
                org.openelisglobal.qaevent.service.NceSpecimenService.class,
                org.openelisglobal.qaevent.dao.NceSpecimenDAO.class,
                org.openelisglobal.qc.dao.SampleItemQcProfileDAO.class,
                org.openelisglobal.resultvalidation.dao.ValidationQcAcknowledgmentDAO.class,
                org.openelisglobal.systemuser.service.UserService.class,
                org.openelisglobal.role.service.RoleService.class,
                org.openelisglobal.common.services.DisplayListService.class,
                org.openelisglobal.notification.service.TestNotificationService.class,
                org.openelisglobal.notification.service.TestNotificationConfigService.class,
                org.openelisglobal.notification.service.AnalysisNotificationConfigService.class,
                org.openelisglobal.notifications.dao.NotificationDAO.class);
    }

    protected void flushAndClear() {
        teamEntityManager.flush();
        teamEntityManager.clear();
    }

    /**
     * Fail early if a boundary under test was accidentally replaced with a mock.
     */
    protected void requireRealBeans(Class<?>... types) {
        for (Class<?> type : types) {
            Map<String, ?> beans = webApplicationContext.getBeansOfType(type);
            assertFalse("Missing real bean for " + type.getName(), beans.isEmpty());
            for (Map.Entry<String, ?> entry : beans.entrySet()) {
                Object bean = entry.getValue();
                Object target = AopProxyUtils.getSingletonTarget(bean);
                Object checked = target == null ? bean : target;
                assertFalse(entry.getKey() + " must not be a mock", Mockito.mockingDetails(checked).isMock());
                assertFalse(entry.getKey() + " must not be a spy", Mockito.mockingDetails(checked).isSpy());
                System.out.println("TEAM_REAL_BEAN " + type.getName() + " -> " + checked.getClass().getName());
            }
        }
    }
}
