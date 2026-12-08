package org.openelisglobal.team.integration;

import java.io.IOException;
import java.nio.file.Files;
import java.nio.file.Path;
import org.openelisglobal.BaseTestConfig;
import org.springframework.context.annotation.Configuration;
import org.testcontainers.containers.PostgreSQLContainer;
import org.testcontainers.utility.DockerImageName;

/** Reuses baseline schema, seed, DataSource and transaction wiring. */
@Configuration
public class TeamIntegrationDatabaseConfig extends BaseTestConfig {
    public static final String POSTGRES_IMAGE = "postgres:14.4@sha256:9ceb24f8c5f15c053d973a3610866f473690875dc13eb3282b45302189321040";
    private static final PostgreSQLContainer<?> DATABASE = new PostgreSQLContainer<>(
            DockerImageName.parse(POSTGRES_IMAGE).asCompatibleSubstituteFor("postgres"));

    @Override
    protected PostgreSQLContainer<?> databaseContainer() {
        return DATABASE;
    }

    public static void saveDatabaseLog() throws IOException {
        String directory = System.getProperty("team.integration.evidence");
        if (directory != null && DATABASE.isRunning()) {
            Path output = Path.of(directory);
            Files.createDirectories(output);
            Files.writeString(output.resolve("postgres.log"), DATABASE.getLogs());
        }
    }
}
