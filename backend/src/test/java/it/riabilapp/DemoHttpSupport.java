package it.riabilapp;

import java.net.CookieManager;
import java.net.URI;
import java.net.URLEncoder;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.nio.charset.StandardCharsets;
import java.time.Duration;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.concurrent.Callable;
import java.util.concurrent.CyclicBarrier;
import java.util.concurrent.Executors;
import java.util.concurrent.TimeUnit;
import org.flywaydb.core.Flyway;
import org.junit.jupiter.api.*;
import org.springframework.boot.builder.SpringApplicationBuilder;
import org.springframework.context.ConfigurableApplicationContext;
import org.testcontainers.postgresql.PostgreSQLContainer;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.ObjectMapper;
import static org.junit.jupiter.api.Assertions.*;

abstract class DemoHttpSupport {
    static final PostgreSQLContainer db = TestDatabase.create();
    static final ObjectMapper json = new ObjectMapper();
    private static ConfigurableApplicationContext app;
    static String origin;
    static Client center, solo;

    static java.sql.Connection runtimeConnection() throws java.sql.SQLException {
        return app.getBean(javax.sql.DataSource.class).getConnection();
    }

    @BeforeAll
    static void start() throws Exception {
        db.start();
        var migrations = RiabilApp.demoMigrations(db.getJdbcUrl(), "riabil_migrator", "migrator-demo");
        // Upgrade a populated V2 database, matching the previous release's volume.
        assertEquals(2, Flyway.configure().configuration(migrations.getConfiguration()).target("2").load().migrate().migrationsExecuted);
        assertEquals(12, Flyway.configure().configuration(migrations.getConfiguration()).target("14").load().migrate().migrationsExecuted);
        assertEquals(1, migrations.migrate().migrationsExecuted);
        app = new SpringApplicationBuilder(RiabilApp.class).profiles("demo").run("--server.port=0",
                "--spring.datasource.url=" + db.getJdbcUrl(), "--spring.datasource.username=riabil_runtime",
                "--spring.datasource.password=runtime-demo");
        origin = "http://127.0.0.1:" + app.getEnvironment().getProperty("local.server.port");
        center = new Client("centro.demo");
        solo = new Client("domicilio.demo");
    }

    @AfterAll
    static void stop() {
        if (app != null) app.close();
        db.stop();
    }

    record Result(int code, JsonNode body) {
        JsonNode expect(int status) {
            assertEquals(status, code, () -> String.valueOf(body));
            return body;
        }
    }

    static class Client {
        final HttpClient http = HttpClient.newBuilder().cookieHandler(new CookieManager()).build();
        final JsonNode options;
        String csrf;
        Client(String user) throws Exception {
            var token = get("/session").get("csrf").asString();
            var login = HttpRequest.newBuilder(URI.create(origin + "/login")).header("Content-Type","application/x-www-form-urlencoded")
                    .POST(HttpRequest.BodyPublishers.ofString("username=" + user + "&password=demo&_csrf=" +
                            URLEncoder.encode(token, StandardCharsets.UTF_8))).build();
            assertEquals(302, http.send(login,HttpResponse.BodyHandlers.discarding()).statusCode());
            var session = get("/session");
            assertEquals(user,session.get("subject").asString());
            csrf = session.get("csrf").asString();
            options = get("/agenda");
        }
        JsonNode get(String path) throws Exception {
            return send(HttpRequest.newBuilder(URI.create(origin + "/api/v1" + path)).GET()).expect(200);
        }
        Result post(String path, UUID key, Integer version, Object body) throws Exception {
            return command("/appointments" + path, key, version, body);
        }
        Result command(String path, UUID key, Integer version, Object body) throws Exception {
            var request = HttpRequest.newBuilder(URI.create(origin + "/api/v1" + path))
                    .header("Content-Type","application/json").header("X-CSRF-TOKEN",csrf)
                    .header("Idempotency-Key",key.toString());
            if (version != null) request.header("If-Match","\"" + version + "\"");
            return send(request.POST(HttpRequest.BodyPublishers.ofString(json.writeValueAsString(body))));
        }
        Result send(HttpRequest.Builder builder) throws Exception {
            var response = http.send(builder.timeout(Duration.ofSeconds(15)).build(),HttpResponse.BodyHandlers.ofString());
            return new Result(response.statusCode(),json.readTree(response.body()));
        }
        Map<String,Object> booking(String start, int patient, int therapist, int room, int machine) {
            var fields = new HashMap<String,Object>();
            fields.put("patientId",options.get("patients").get(patient).get("id").asString());
            fields.put("serviceId",options.get("services").get(0).get("id").asString());
            fields.put("therapistId",resource("THERAPIST",therapist));
            if (room >= 0) fields.put("roomId",resource("ROOM",room));
            if (machine >= 0) fields.put("machineId",resource("MACHINE",machine));
            fields.put("start",start);
            return fields;
        }
        String resource(String kind, int index) {
            return options.get("resources").valueStream().filter(r -> r.get("kind").asString().equals(kind))
                    .skip(index).findFirst().orElseThrow().get("id").asString();
        }
        JsonNode day(String date) throws Exception { return get("/agenda?date=" + date).get("appointments"); }
        Result book(Map<String,Object> booking) throws Exception { return post("",UUID.randomUUID(),null,booking); }
    }

    static List<Result> compete(Callable<Result> first, Callable<Result> second) throws Exception {
        var start = new CyclicBarrier(2);
        try (var threads = Executors.newFixedThreadPool(2)) {
            var a = threads.submit(() -> { start.await(10,TimeUnit.SECONDS); return first.call(); });
            var b = threads.submit(() -> { start.await(10,TimeUnit.SECONDS); return second.call(); });
            return List.of(a.get(30,TimeUnit.SECONDS),b.get(30,TimeUnit.SECONDS));
        }
    }

}
