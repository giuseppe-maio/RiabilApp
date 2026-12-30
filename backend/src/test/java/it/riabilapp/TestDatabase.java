package it.riabilapp;

import java.nio.file.Path;
import org.testcontainers.postgresql.PostgreSQLContainer;
import org.testcontainers.utility.DockerImageName;
import org.testcontainers.utility.MountableFile;

class TestDatabase {
    static PostgreSQLContainer create() {
        // PostgreSQL 18.7-bookworm with the same digest as the Compose service.
        var image = DockerImageName.parse("postgres@sha256:194e55feb2597b1465dbee81cc9fd8d204566cd2eb42c8d22fd6c931a38781b1");
        return new PostgreSQLContainer(image).withDatabaseName("riabil_demo").withUsername("postgres").withPassword("test-admin")
                .withCopyFileToContainer(MountableFile.forHostPath(Path.of("../infra/compose/init-demo.sql").toAbsolutePath()),
                        "/docker-entrypoint-initdb.d/01-demo.sql");
    }
}
