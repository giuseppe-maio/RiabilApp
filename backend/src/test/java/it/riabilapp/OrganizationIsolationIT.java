package it.riabilapp;

import java.sql.Connection;
import java.sql.DriverManager;
import java.sql.SQLException;
import java.util.UUID;
import java.util.concurrent.CyclicBarrier;
import java.util.concurrent.Executors;
import java.util.concurrent.TimeUnit;
import org.junit.jupiter.api.AfterAll;
import org.junit.jupiter.api.BeforeAll;
import org.junit.jupiter.api.Test;
import org.testcontainers.postgresql.PostgreSQLContainer;
import static org.junit.jupiter.api.Assertions.*;

class OrganizationIsolationIT {
    private static final String SOLO = "00000000-0000-4000-8000-000000000001";
    private static final String CENTER = "00000000-0000-4000-8000-000000000002";
    private static final PostgreSQLContainer db = TestDatabase.create();

    @BeforeAll
    static void migrate() {
        db.start();
        var flyway = RiabilApp.demoMigrations(db.getJdbcUrl(), "riabil_migrator", "migrator-demo");
        assertEquals(13, flyway.migrate().migrationsExecuted);
        flyway.validate();
        assertEquals(0, flyway.migrate().migrationsExecuted);
    }

    @AfterAll
    static void stop() {
        db.stop();
    }

    private Connection runtime() throws SQLException {
        return DriverManager.getConnection(db.getJdbcUrl(), "riabil_runtime", "runtime-demo");
    }

    private static void scope(Connection connection, String org) throws SQLException {
        try (var query = connection.prepareStatement("SELECT set_config('riabil.org_id', ?, true)")) {
            query.setString(1, org);
            query.execute();
        }
    }

    private static int count(Connection connection, String sql) throws SQLException {
        try (var query = connection.createStatement(); var rows = query.executeQuery(sql)) {
            assertTrue(rows.next());
            return rows.getInt(1);
        }
    }

    @Test
    void reusedConnectionIsClosedWithoutScopeAfterCommitOrRollback() throws Exception {
        try (var c = runtime()) {
            c.setAutoCommit(false);
            assertEquals(0, count(c, "SELECT count(*) FROM organization"));
            scope(c, SOLO);
            assertEquals(1, count(c, "SELECT count(*) FROM service_definition"));
            assertEquals(0, count(c, "SELECT count(*) FROM service_definition WHERE org_id = '" + CENTER + "'"));
            c.commit();
            assertEquals(0, count(c, "SELECT count(*) FROM service_definition"));
            scope(c, CENTER);
            assertEquals(5, count(c, "SELECT count(*) FROM operator_account"));
            c.rollback();
            assertEquals(0, count(c, "SELECT count(*) FROM operator_account"));
        }
    }

    @Test
    void runtimeCannotChangeCatalogOrBypassPolicies() throws Exception {
        try (var c = runtime()) {
            assertEquals(0, count(c, """
                    SELECT count(*) FROM pg_roles WHERE rolname = current_user
                    AND (rolsuper OR rolbypassrls OR rolcreaterole OR rolcreatedb)
                    """));
            assertEquals(33, count(c, """
                    SELECT count(*) FROM pg_class WHERE relnamespace = 'riabil'::regnamespace
                    AND relrowsecurity AND relforcerowsecurity AND pg_get_userbyid(relowner) <> current_user
                    """));
            assertEquals(0, count(c, """
                    SELECT count(*) FROM pg_class WHERE relnamespace = 'riabil'::regnamespace AND relkind = 'r'
                    AND relname IN ('organization','operator_account','service_definition','individual_service_plan','schedule_resource','patient')
                    AND has_table_privilege(current_user, oid, 'INSERT, UPDATE, DELETE, TRUNCATE')
                    """));
            assertEquals("42501", assertThrows(SQLException.class, () -> {
                try (var s = c.createStatement()) { s.execute("CREATE TABLE riabil.unexpected (id int)"); }
            }).getSQLState());
        }
    }

    @Test
    void ownerCannotWriteAnotherOrganizationsRow() throws Exception {
        try (var c = DriverManager.getConnection(db.getJdbcUrl(), "riabil_migrator", "migrator-demo")) {
            c.setAutoCommit(false);
            scope(c, SOLO);
            try (var q = c.prepareStatement("INSERT INTO service_definition VALUES (?, ?, 'Fixture', 'INDIVIDUAL', 'HOME')")) {
                q.setObject(1, UUID.fromString(CENTER));
                q.setObject(2, UUID.randomUUID());
                assertEquals("42501", assertThrows(SQLException.class, q::executeUpdate).getSQLState());
            } finally {
                c.rollback();
            }
        }
    }

    @Test
    void appointmentForeignKeyRejectsAnotherOrganizationsPatient() throws Exception {
        try (var c = runtime()) {
            c.setAutoCommit(false);
            scope(c, SOLO);
            try (var q = c.prepareStatement("""
                    INSERT INTO appointment(org_id,id,patient_id,service_id,starts_at,ends_at,place,status,version)
                    VALUES (current_org(), ?, '30000000-0000-4000-8000-000000000003',
                            '20000000-0000-4000-8000-000000000001', '2027-02-01 09:00+01',
                            '2027-02-01 09:45+01', 'Luogo demo', 'BOOKED', 1)
                    """)) {
                q.setObject(1, UUID.randomUUID());
                assertEquals("23503", assertThrows(SQLException.class, q::executeUpdate).getSQLState());
            } finally {
                c.rollback();
            }
        }
    }

    @Test
    void concurrentProfilesReadOnlyTheirOwnCatalog() throws Exception {
        var barrier = new CyclicBarrier(2);
        try (var threads = Executors.newFixedThreadPool(2)) {
            var solo = threads.submit(() -> readAtBarrier(SOLO, barrier));
            var center = threads.submit(() -> readAtBarrier(CENTER, barrier));
            assertEquals(1, solo.get(20, TimeUnit.SECONDS));
            assertEquals(2, center.get(20, TimeUnit.SECONDS));
        }
    }

    private int readAtBarrier(String org, CyclicBarrier barrier) throws Exception {
        try (var c = runtime()) {
            c.setAutoCommit(false);
            scope(c, org);
            barrier.await(10, TimeUnit.SECONDS);
            int size = count(c, "SELECT count(*) FROM service_definition");
            assertEquals(0, count(c, "SELECT count(*) FROM service_definition WHERE org_id <> '" + org + "'"));
            c.commit();
            return size;
        }
    }
}
