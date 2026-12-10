package org.openelisglobal.team.integration;

import org.openelisglobal.AppTestConfig;
import org.openelisglobal.common.services.DisplayListService;
import org.openelisglobal.notification.service.TestNotificationService;
import org.openelisglobal.notification.service.TestNotificationServiceImpl;
import org.springframework.beans.factory.config.BeanFactoryPostProcessor;
import org.springframework.beans.factory.support.BeanDefinitionRegistry;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.context.annotation.Profile;

/**
 * Real internal boundaries for the team suites; baseline unit contexts stay
 * unchanged.
 */
@Configuration
@Profile("test")
public class TeamIntegrationAppTestConfig extends AppTestConfig {
    @Bean
    @Override
    public DisplayListService displayListService() {
        return new DisplayListService();
    }

    @Bean
    @Override
    public TestNotificationService testNotificationService() {
        return new TestNotificationServiceImpl();
    }

    /**
     * Reuse scanned implementations instead of creating duplicate service
     * instances.
     */
    @Bean
    public static BeanFactoryPostProcessor teamRealNotificationAliases() {
        return factory -> {
            BeanDefinitionRegistry registry = (BeanDefinitionRegistry) factory;
            useRealComponent(registry, "testNotificationConfigService", "testNotificationConfigServiceImpl");
            useRealComponent(registry, "analysisNotificationConfigService", "analysisNotificationConfigServiceImpl");
            useRealComponent(registry, "notificationDAO", "notificationDAOImpl");
        };
    }

    private static void useRealComponent(BeanDefinitionRegistry registry, String baselineName, String realName) {
        if (!registry.containsBeanDefinition(realName)) {
            throw new IllegalStateException("Missing real team integration component: " + realName);
        }
        if (registry.containsBeanDefinition(baselineName)) {
            registry.removeBeanDefinition(baselineName);
        }
        registry.registerAlias(realName, baselineName);
    }
}
