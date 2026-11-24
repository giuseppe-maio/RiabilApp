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

class AgendaHttpIT {
    private static final PostgreSQLContainer db = TestDatabase.create();
    private static final ObjectMapper json = new ObjectMapper();
    private static ConfigurableApplicationContext app;
    private static String origin;
    private static Client center, solo;

    @BeforeAll
    static void start() throws Exception {
        db.start();
        var migrations = RiabilApp.demoMigrations(db.getJdbcUrl(), "riabil_migrator", "migrator-demo");
        // Aggiornamento su una v2 già popolata, come il volume dell'incremento precedente.
        assertEquals(2, Flyway.configure().configuration(migrations.getConfiguration()).target("2").load().migrate().migrationsExecuted);
        assertEquals(2, migrations.migrate().migrationsExecuted);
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
            var request = HttpRequest.newBuilder(URI.create(origin + "/api/v1/appointments" + path))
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

    private static List<Result> compete(Callable<Result> first, Callable<Result> second) throws Exception {
        var start = new CyclicBarrier(2);
        try (var threads = Executors.newFixedThreadPool(2)) {
            var a = threads.submit(() -> { start.await(10,TimeUnit.SECONDS); return first.call(); });
            var b = threads.submit(() -> { start.await(10,TimeUnit.SECONDS); return second.call(); });
            return List.of(a.get(30,TimeUnit.SECONDS),b.get(30,TimeUnit.SECONDS));
        }
    }

    @Test
    void lastMachineHasOneWinnerAndLoserKeepsNoResource() throws Exception {
        var a = center.booking("2027-02-01T09:00",0,0,0,0);
        var b = center.booking("2027-02-01T09:00",1,1,1,0);
        var results = compete(() -> center.book(a), () -> center.book(b));
        assertEquals(List.of(201,409),results.stream().map(Result::code).sorted().toList());
        var loser = results.getFirst().code() == 409 ? a : b;
        loser.put("machineId",center.resource("MACHINE",1));
        center.book(loser).expect(201);
        assertEquals(2,center.day("2027-02-01").size());
        assertEquals(1,center.get("/agenda?date=2027-02-01&therapistId=" + a.get("therapistId")).get("appointments").size());
    }

    @Test
    void sameKeyIsAtomicAndDifferentPayloadIsRejected() throws Exception {
        var a = center.booking("2027-02-02T09:00",0,0,0,0);
        var key = UUID.randomUUID();
        var results = compete(() -> center.post("",key,null,a),() -> center.post("",key,null,a));
        assertEquals(results.getFirst().expect(201), results.getLast().expect(201));
        a.put("start","2027-02-02T11:00");
        center.post("",key,null,a).expect(409);
        assertEquals(1,center.day("2027-02-02").size());
    }

    @Test
    void rescheduleRollsBackThenMovesAndCancelReleasesEverything() throws Exception {
        var oldSlot = center.booking("2027-02-03T09:00",0,0,0,0);
        var id = center.book(oldSlot).expect(201).get("id").asString();
        var other = center.booking("2027-02-03T10:00",1,1,1,1);
        center.book(other).expect(201);
        var move = new HashMap<>(oldSlot);
        move.put("start","2027-02-03T10:00"); move.put("machineId",other.get("machineId")); move.put("reason","Cambio demo");
        center.post("/"+id+"/reschedule",UUID.randomUUID(),1,move).expect(409);
        center.book(oldSlot).expect(409);
        assertEquals(1,center.day("2027-02-03").get(0).get("version").asInt());
        move.put("start","2027-02-03T11:00");
        center.post("/"+id+"/reschedule",UUID.randomUUID(),1,move).expect(200);
        center.book(oldSlot).expect(201);
        var cancel = Map.of("reason","Annullamento demo");
        center.post("/"+id+"/cancel",UUID.randomUUID(),1,cancel).expect(412);
        var key = UUID.randomUUID();
        var result = center.post("/"+id+"/cancel",key,2,cancel).expect(200);
        assertEquals("CANCELLED",result.get("status").asString());
        assertEquals(result,center.post("/"+id+"/cancel",key,2,cancel).expect(200));
        center.book(move).expect(201);
        assertTrue(center.day("2027-02-03").valueStream().anyMatch(e -> "CANCELLED".equals(e.get("status").asString())));
    }

    @Test
    void patientConflictsAcrossDifferentResourcesAndOtherOrganizationCannotAccess() throws Exception {
        var booking = center.booking("2027-02-04T09:00",0,0,0,0);
        var id = center.book(booking).expect(201).get("id").asString();
        center.book(center.booking("2027-02-04T09:15",0,1,1,1)).expect(409);
        assertEquals(0,solo.day("2027-02-04").size());
        solo.post("/"+id+"/cancel",UUID.randomUUID(),1,Map.of("reason","Demo")).expect(404);
        booking.put("patientId",solo.options.get("patients").get(0).get("id").asString());
        center.book(booking).expect(404);
        center.book(center.booking("2027-02-04T10:00",0,0,0,0)).expect(201);
    }

    @Test
    void commandsRequireSessionCsrfIdempotencyAndVersion() throws Exception {
        var booking = solo.booking("2027-02-06T09:00",0,0,-1,-1);
        var anonymous = HttpClient.newHttpClient().send(
                HttpRequest.newBuilder(URI.create(origin + "/api/v1/agenda")).GET().build(),
                HttpResponse.BodyHandlers.discarding());
        assertEquals(401, anonymous.statusCode());
        var create = HttpRequest.newBuilder(URI.create(origin + "/api/v1/appointments"))
                .header("Content-Type", "application/json")
                .POST(HttpRequest.BodyPublishers.ofString(json.writeValueAsString(booking)));
        assertEquals(403, solo.http.send(create.build(), HttpResponse.BodyHandlers.discarding()).statusCode());
        create.header("X-CSRF-TOKEN", solo.csrf);
        assertEquals(400, solo.http.send(create.build(), HttpResponse.BodyHandlers.discarding()).statusCode());
        var id = solo.book(booking).expect(201).get("id").asString();
        solo.post("/"+id+"/cancel",UUID.randomUUID(),null,Map.of("reason","Prova")).expect(428);
        assertEquals("BOOKED",solo.day("2027-02-06").get(0).get("status").asString());
    }

    @Test
    void bookingRejectsMissingRequiredResourcesAndGroupService() throws Exception {
        var booking = center.booking("2027-02-07T09:00",0,0,0,-1);
        center.book(booking).expect(400);
        booking.put("machineId",center.resource("ROOM",0));
        center.book(booking).expect(404);
        booking.put("machineId",center.resource("MACHINE",0));
        var group = center.get("/catalog").get("services").valueStream()
                .filter(s -> s.get("mode").asString().equals("GROUP")).findFirst().orElseThrow();
        booking.put("serviceId",group.get("id").asString());
        center.book(booking).expect(404);
        assertEquals(0,center.day("2027-02-07").size());
    }

    @Test
    void homeVisitsCheckBothTransfersAndResourceHours() throws Exception {
        solo.book(solo.booking("2027-02-05T09:15",0,0,-1,-1)).expect(201);
        solo.book(solo.booking("2027-02-05T10:20",1,0,-1,-1)).expect(409);
        solo.book(solo.booking("2027-02-05T08:15",1,0,-1,-1)).expect(409);
        solo.book(solo.booking("2027-02-05T10:30",1,0,-1,-1)).expect(201);
        solo.book(solo.booking("2027-02-05T18:30",0,0,-1,-1)).expect(409);
        var visit = solo.day("2027-02-05").get(0);
        assertTrue(visit.get("roomId").isNull());
        assertEquals(solo.options.get("patients").get(0).get("homeLocation"),visit.get("place"));
    }
}
