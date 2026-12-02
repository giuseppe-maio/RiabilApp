package it.riabilapp;

import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import tools.jackson.databind.JsonNode;
import static org.junit.jupiter.api.Assertions.*;

class AgendaHttpIT extends DemoHttpSupport {
    @Test
    void reportFormsOnlyListNamesForTheAuthenticatedOrganization() throws Exception {
        for (var client : List.of(solo,center)) {
            var patients = client.get("/reports/patients");
            assertEquals(client.options.get("patients").size(), patients.size());
            for (int i=0; i<patients.size(); i++) {
                var patient = patients.get(i);
                assertEquals(2, patient.size());
                assertEquals(client.options.get("patients").get(i).get("id"), patient.get("id"));
                assertEquals(client.options.get("patients").get(i).get("name"), patient.get("name"));
            }
        }
        var anonymous = HttpClient.newHttpClient().send(
                HttpRequest.newBuilder(URI.create(origin + "/api/v1/reports/patients")).GET().build(),
                HttpResponse.BodyHandlers.discarding());
        assertEquals(401, anonymous.statusCode());
    }

    @Test
    void workingWeekFollowsLocalMondayAcrossYearAndUsesTheDailySchedule() throws Exception {
        String week = "/agenda?period=week&date=2031-01-05"; // domenica
        var monday = center.booking("2030-12-30T09:00",0,0,0,0);
        var id = center.book(monday).expect(201).get("id").asString();
        center.book(center.booking("2031-01-03T15:00",1,1,1,1)).expect(201);
        center.book(center.booking("2031-01-04T09:00",0,0,0,0)).expect(201);
        center.book(center.booking("2031-01-06T09:00",0,0,0,0)).expect(201);
        var agenda = center.get(week);
        assertEquals("2030-12-30", agenda.get("date").asString());
        assertEquals(2, agenda.get("appointments").size());

        var move = new HashMap<>(monday);
        move.put("start","2031-01-02T11:15");
        move.put("reason","Spostamento dalla settimana");
        center.post("/"+id+"/reschedule",UUID.randomUUID(),1,move).expect(200);
        assertEquals(0, center.day("2030-12-30").size());
        assertEquals(center.day("2031-01-02"), center.get(week+"&therapistId="+monday.get("therapistId")).get("appointments"));
        assertEquals(2, center.get(week).get("appointments").size());
        var roomWeek = week + "&roomId=" + monday.get("roomId");
        assertEquals(id, center.get(roomWeek).get("appointments").get(0).get("id").asString());
        assertEquals(1, center.get(roomWeek).get("appointments").size());
        assertEquals(0, center.get(roomWeek + "&therapistId=" + center.resource("THERAPIST",1)).get("appointments").size());
        assertEquals(0, solo.get(roomWeek).get("appointments").size());
        assertEquals(0, solo.get(week).get("appointments").size());
        assertEquals(0, center.get(week+"&therapistId="+solo.resource("THERAPIST",0)).get("appointments").size());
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

    private static Map<String,Object> performance(Client client, String date) {
        return Map.of("performedAt",date + "T09:05", "actualMinutes",53, "amountDue","78.90",
                "therapistId",client.resource("THERAPIST",0));
    }

    private static Map<String,Object> payment(String id) {
        return Map.of("chargeId",id, "amount","78.90", "currency","EUR", "paidOn","2025-02-03", "method","Bonifico");
    }

    @Test
    void performedVisitAndLaterPaymentRemainSeparateInBothProfiles() throws Exception {
        var date = "2025-01-29";
        for (var client : List.of(solo,center)) {
            int resource = client == solo ? -1 : 0;
            var booking = client.booking(date + "T09:00",0,0,resource,resource);
            var id = client.book(booking).expect(201).get("id").asString();
            var path = "/" + id + "/performance";
            var visit = performance(client,date);
            var key = UUID.randomUUID();
            assertTrue(client.day(date).get(0).get("amountDue").isNull());
            client.command("/payments",UUID.randomUUID(),1,payment(id)).expect(409);
            var concurrent = compete(() -> client.post(path,key,1,visit), () -> client.post(path,key,1,visit));
            var receipt = concurrent.getFirst().expect(200);
            assertEquals(receipt,concurrent.getLast().expect(200));
            var row = client.day(date).get(0);
            assertEquals("PERFORMED", row.get("status").asString());
            assertEquals(53,row.get("actualMinutes").asInt());
            assertEquals("78.90",row.get("amountDue").asString());
            assertTrue(row.get("amountPaid").isNull());
            assertTrue(row.get("paymentId").isNull());
            client.post(path,UUID.randomUUID(),2,visit).expect(409);
            client.post("/"+id+"/cancel",UUID.randomUUID(),2,Map.of("reason","Prova")).expect(409);
            booking.put("reason","Prova");
            client.post("/"+id+"/reschedule",UUID.randomUUID(),2,booking).expect(409);
            var paymentKey = UUID.randomUUID();
            var paid = client.command("/payments",paymentKey,2,payment(id)).expect(200);
            assertEquals(paid,client.command("/payments",paymentKey,2,payment(id)).expect(200));
            assertEquals(receipt,client.post(path,key,1,visit).expect(200));
            client.command("/payments",UUID.randomUUID(),3,payment(id)).expect(409);
            var settled = client.day(date).get(0);
            assertEquals(paid.get("paymentId"),settled.get("paymentId"));
            assertEquals("78.90",settled.get("amountPaid").asString());
            assertEquals("Bonifico",settled.get("paymentMethod").asString());
            assertEquals("2025-02-03",settled.get("paidOn").asString());
            assertEquals(row.get("performedAt"),settled.get("performedAt"));
            assertEquals(row.get("startsAt"),settled.get("startsAt"));
        }
    }

    @Test
    void failuresAreAtomicAndBillingUsesTheAuthenticatedOrganization() throws Exception {
        var date = "2025-01-30";
        var id = center.book(center.booking(date+"T09:00",0,0,0,0)).expect(201).get("id").asString();
        var path = "/" + id + "/performance";
        var visit = new HashMap<>(performance(center,date));
        solo.post(path,UUID.randomUUID(),1,visit).expect(404);
        center.post(path,UUID.randomUUID(),null,visit).expect(428);
        visit.put("therapistId",solo.resource("THERAPIST",0));
        center.post(path,UUID.randomUUID(),1,visit).expect(404);
        visit.put("therapistId",center.resource("THERAPIST",1));
        for (Object minutes : List.of(0,-1,1.5,1441)) {
            visit.put("actualMinutes",minutes);
            center.post(path,UUID.randomUUID(),1,visit).expect(400);
        }
        visit.put("actualMinutes",55);
        visit.put("performedAt","2099-01-30T09:00");
        center.post(path,UUID.randomUUID(),1,visit).expect(400);
        visit.put("performedAt",date+"T09:00");
        for (var bad : List.of("-1","5.123","1000000000.00")) {
            visit.put("amountDue",bad);
            center.post(path,UUID.randomUUID(),1,visit).expect(400);
        }
        assertTrue(center.day(date).get(0).get("amountDue").isNull());
        visit.put("amountDue","78.90");
        var key = UUID.randomUUID();
        center.post(path,key,1,visit).expect(200);
        assertEquals(center.resource("THERAPIST",1),center.day(date).get(0).get("performedTherapistId").asString());
        center.book(center.booking(date+"T09:00",0,1,1,1)).expect(409);
        visit.put("actualMinutes",56);
        center.post(path,key,1,visit).expect(409);
        var pay = new HashMap<>(payment(id));
        solo.command("/payments",UUID.randomUUID(),2,pay).expect(404);
        assertEquals(0,solo.day(date).size());
        pay.put("amount","79.90");
        center.command("/payments",UUID.randomUUID(),2,pay).expect(400);
        pay.put("amount","78.90");
        pay.put("paidOn","2099-02-03");
        center.command("/payments",UUID.randomUUID(),2,pay).expect(400);
        pay.put("paidOn","2025-02-03");
        pay.put("currency","USD");
        center.command("/payments",UUID.randomUUID(),2,pay).expect(400);
        assertTrue(center.day(date).get(0).get("paidOn").isNull());
        var competing = compete(() -> center.command("/payments",UUID.randomUUID(),2,payment(id)),
                () -> center.command("/payments",UUID.randomUUID(),2,payment(id)));
        assertEquals(List.of(200,412),competing.stream().map(Result::code).sorted().toList());

        // La query omette il filtro organizzativo per verificare le policy del ruolo runtime.
        try (var connection = java.sql.DriverManager.getConnection(db.getJdbcUrl(), "riabil_runtime", "runtime-demo");
             var scope = connection.prepareStatement("SELECT set_config('riabil.org_id', ?, true)");
             var counts = connection.prepareStatement("""
                     SELECT (SELECT count(*) FROM performed_service WHERE appointment_id=?) AS visits,
                            (SELECT count(*) FROM individual_charge WHERE appointment_id=?) AS charges,
                            (SELECT count(*) FROM individual_payment WHERE appointment_id=?) AS payments
                     """)) {
            connection.setAutoCommit(false);
            for (int index = 1; index <= 3; index++) counts.setObject(index, UUID.fromString(id));
            for (var client : List.of(center,solo)) {
                scope.setString(1,client.get("/catalog").get("organization").get("id").asString());
                scope.execute();
                try (var rows = counts.executeQuery()) {
                    assertTrue(rows.next());
                    for (var name : List.of("visits","charges","payments"))
                        assertEquals(client == center ? 1 : 0, rows.getInt(name),name);
                }
                connection.commit();
            }
        }
    }

    @Test
    void cancelledAppointmentsCannotGeneratePerformanceOrMoney() throws Exception {
        var date = "2025-01-31";
        var id = solo.book(solo.booking(date+"T09:00",0,0,-1,-1)).expect(201).get("id").asString();
        solo.post("/"+id+"/cancel",UUID.randomUUID(),1,Map.of("reason","Prova")).expect(200);
        solo.post("/"+id+"/performance",UUID.randomUUID(),2,performance(solo,date)).expect(409);
        solo.command("/payments",UUID.randomUUID(),2,payment(id)).expect(409);
        var row = solo.day(date).get(0);
        for (var field : List.of("performedAt","actualMinutes","amountDue","paymentId","amountPaid")) {
            assertTrue(row.get(field).isNull(),field);
        }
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
