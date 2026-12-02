package it.riabilapp;

import java.net.URI;
import java.net.http.HttpRequest;
import java.sql.DriverManager;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import tools.jackson.databind.JsonNode;
import static org.junit.jupiter.api.Assertions.*;

class GroupHttpIT extends DemoHttpSupport {
    private Result send(String path,Object payload) throws Exception {
        return center.command(path,UUID.randomUUID(),null,payload);
    }
    private Map<String,Object> schedule(String name,int capacity) {
        return new HashMap<>(Map.of("name",name,"capacity",capacity,"roomId",center.resource("ROOM",0),
                "therapistId",center.resource("THERAPIST",0),"durationMinutes",60,
                "slots", List.of(Map.of("weekday",2,"starts","17:00"),Map.of("weekday",4,"starts","18:00"))));
    }
    private String create(String name,int capacity) throws Exception {
        return send("/group-schedules",schedule(name,capacity)).expect(200).get("id").asString();
    }
    private Result generate(String group,String month) throws Exception {
        return send("/group-schedules/"+group+"/materializations",Map.of("month",month));
    }
    private String subscribe(String group,int patient,String date) throws Exception {
        var receipt = send("/subscriptions",Map.of("scheduleId",group,"patientId",patient(patient),"registeredOn",date)).expect(200);
        return receipt.get("id").asString();
    }
    private String patient(int index) { return center.options.get("patients").get(index).get("id").asString(); }
    private Result enroll(String id) throws Exception { return send("/enrollments",Map.of("subscriptionId",id)); }
    private JsonNode month(String value) throws Exception { return center.get("/groups?month="+value); }

    @Test
    void monthlyScheduleAndLastSeatAreAtomicAndAttendanceIsPerParticipant() throws Exception {
        var group = create("Posturale settembre",20);
        var period = "2025-09";
        var subs = new ArrayList<String>();
        for (int i=0; i<21; i++) subs.add(subscribe(group,i,"2025-08-20"));
        enroll(subs.getFirst()).expect(409);
        assertEquals(9,generate(group,period).expect(200).get("affected").asInt());
        assertEquals(0,generate(group,period).expect(200).get("affected").asInt());
        var before = month(period);
        assertEquals(9,before.get("sessions").size());
        assertEquals("17:00:00",before.get("sessions").get(0).get("starts").asString());
        assertEquals("18:00:00",before.get("sessions").get(1).get("starts").asString());
        assertEquals("2025-09-30",before.get("subscriptions").get(0).get("monthEnd").asString());
        assertEquals(0,before.get("participants").size());
        for (int i=0;i<19;i++) assertEquals(9,enroll(subs.get(i)).expect(200).get("affected").asInt());
        var last = compete(() -> enroll(subs.get(19)),() -> enroll(subs.get(20)));
        assertEquals(List.of(200,409),last.stream().map(Result::code).sorted().toList());
        var full = month(period);
        assertEquals(180,full.get("participants").size());
        assertEquals(20,full.get("subscriptions").valueStream().filter(s -> s.get("enrolled").asBoolean()).count());
        assertTrue(full.get("sessions").valueStream().allMatch(s -> s.get("occupied").asInt()==20));
        assertEquals(0,enroll(subs.getFirst()).expect(200).get("affected").asInt());
        var firstId = full.get("sessions").get(0).get("id").asString();
        var roster = full.get("participants").valueStream().filter(p->firstId.equals(p.get("sessionId").asString())).toList();
        String markPath = "/participations/"+roster.getFirst().get("id").asString()+"/attendance";
        var key = UUID.randomUUID();
        var absent = Map.of("status","ABSENT");
        var saved = center.command(markPath,key,null,absent).expect(200);
        assertEquals(saved,center.command(markPath,key,null,absent).expect(200));
        assertEquals(0,send(markPath,absent).expect(200).get("affected").asInt());
        send(markPath,Map.of("status","PRESENT")).expect(409);
        send("/participations/"+roster.get(1).get("id").asString()+"/attendance",Map.of("status","PRESENT")).expect(200);
        var after = month(period);
        var session = after.get("sessions").get(0);
        assertEquals(19,session.get("occupied").asInt());
        assertEquals(1,session.get("present").asInt());
        assertEquals(1,session.get("absent").asInt());
        var loser = last.getFirst().code()==409 ? subs.get(19) : subs.get(20);
        enroll(loser).expect(409); // Un posto libero solo nella prima seduta.
        assertEquals(180,month(period).get("participants").size());
        generate(group,"2025-10").expect(200);
        assertEquals(0,month("2025-10").get("participants").size());
        assertEquals(9,center.get("/groups?month=2025-09").get("sessions").size());
        center.book(center.booking("2025-09-02T17:00",20,0,1,0)).expect(409);
        center.book(center.booking("2025-09-02T17:00",20,1,0,0)).expect(409);
        assertEquals(1,center.get("/agenda?date=2025-09-02").get("groupSessions").size());
        var week = "/agenda?period=week&date=2025-09-04";
        assertEquals(2,center.get(week+"&therapistId="+center.resource("THERAPIST",0)).get("groupSessions").size());
        assertEquals(0,center.get(week+"&therapistId="+center.resource("THERAPIST",1)).get("groupSessions").size());
        var room = center.resource("ROOM",0);
        var inRoom = center.get(week+"&roomId="+room+"&therapistId="+center.resource("THERAPIST",0)).get("groupSessions");
        assertEquals(2,inRoom.size());
        assertTrue(inRoom.valueStream().allMatch(s -> room.equals(s.get("roomId").asString())));
        assertEquals(0,center.get(week+"&roomId="+center.resource("ROOM",1)).get("groupSessions").size());
        assertEquals(0,solo.get(week).get("groupSessions").size());

        var soloOrg = solo.get("/catalog").get("organization").get("id").asString();
        try (var c=DriverManager.getConnection(db.getJdbcUrl(),"riabil_runtime","runtime-demo");
             var scope=c.prepareStatement("SELECT set_config('riabil.org_id',?,true)");
             var q=c.createStatement()) {
            c.setAutoCommit(false);
            scope.setString(1,soloOrg); scope.execute();
            try (var rows=q.executeQuery("SELECT (SELECT count(*) FROM group_session)+(SELECT count(*) FROM group_participation)+(SELECT count(*) FROM monthly_subscription)")) {
                assertTrue(rows.next()); assertEquals(0,rows.getInt(1));
            }
        }
    }

    @Test
    void groupConflictsWithIndividualResourcesAndPatientsInBothDirections() throws Exception {
        var group = create("Posturale marzo",2);
        var booking = center.booking("2025-03-25T17:15",1,0,1,0);
        var appt = center.book(booking).expect(201).get("id").asString();
        generate(group,"2025-03").expect(409);
        assertEquals(0,month("2025-03").get("sessions").size());
        center.post("/"+appt+"/cancel",UUID.randomUUID(),1,Map.of("reason","Verifica demo")).expect(200);
        generate(group,"2025-03").expect(200);
        var independent = center.booking("2025-03-06T18:00",0,1,1,0);
        var visit = center.book(independent).expect(201).get("id").asString();
        var sub = subscribe(group,0,"2025-02-10");
        enroll(sub).expect(409);
        assertEquals(0,month("2025-03").get("participants").size());
        center.post("/"+visit+"/cancel",UUID.randomUUID(),1,Map.of("reason","Verifica demo")).expect(200);
        enroll(sub).expect(200);
        center.book(independent).expect(409);
        var other = center.booking("2025-03-06T16:00",0,1,1,0);
        var move = center.book(other).expect(201).get("id").asString();
        independent.put("reason","Verifica conflitto");
        center.post("/"+move+"/reschedule",UUID.randomUUID(),1,independent).expect(409);
        assertEquals(1,center.day("2025-03-06").valueStream().filter(a -> a.get("id").asString().equals(move) && a.get("version").asInt()==1).count());
    }

    @Test
    void individualBookingAndGroupEnrollmentCompeteForTheSamePatient() throws Exception {
        var group = create("Posturale ottobre gara",2);
        generate(group,"2024-10").expect(200);
        var sub = subscribe(group,0,"2024-09-23");
        var booking = center.booking("2024-10-01T17:00",0,1,1,0);
        var race = compete(() -> enroll(sub),() -> center.book(booking));
        assertEquals(1,race.stream().filter(r -> r.code()==409).count());
        assertEquals(1,race.stream().filter(r -> r.code()==200 || r.code()==201).count());
        var calendar = month("2024-10");
        assertEquals(race.getFirst().code()==200 ? calendar.get("sessions").size() : 0,calendar.get("participants").size());
        assertEquals(race.getLast().code()==201 ? 1 : 0,center.day("2024-10-01").size());
    }

    @Test
    void subscriptionRetriesKeepTheirOriginAndFutureAttendanceIsRejected() throws Exception {
        var today = java.time.LocalDate.now(java.time.ZoneId.of("Europe/Rome"));
        var period = java.time.YearMonth.from(today).plusMonths(1).toString();
        var group = create("Posturale mese successivo",2);
        generate(group,period).expect(200);
        var key = UUID.randomUUID();
        var request = new HashMap<>(Map.of("patientId",patient(0),"scheduleId",group,"registeredOn",today.toString()));
        var receipt = center.command("/subscriptions",key,null,request).expect(200);
        assertEquals(receipt,center.command("/subscriptions",key,null,request).expect(200));
        request.put("patientId",patient(1));
        center.command("/subscriptions",key,null,request).expect(409);
        enroll(receipt.get("id").asString()).expect(200);
        var calendar = month(period);
        var entry = calendar.get("participants").valueStream()
                .filter(p -> p.get("subscriptionId").equals(receipt.get("id"))).findFirst().orElseThrow();
        send("/participations/"+entry.get("id").asString()+"/attendance",Map.of("status","PRESENT")).expect(409);
        assertEquals("EXPECTED",entry.get("status").asString());
    }

    @Test
    void occupiedSeatCorrectionCanBeReexaminedWithoutReplacingAnotherPatient() throws Exception {
        var group=create("Posturale rettifiche",1);
        var period="2025-02";
        generate(group,period).expect(200);
        enroll(subscribe(group,0,"2025-01-10")).expect(200);
        var calendar=month(period);
        var sessions=calendar.get("sessions").valueStream().filter(s->s.get("scheduleId").asString().equals(group)).map(s->s.get("id")).toList();
        var original=calendar.get("participants").valueStream().filter(p->sessions.contains(p.get("sessionId"))).toList();
        for(var p:original) send("/participations/"+p.get("id").asString()+"/attendance",Map.of("status","ABSENT")).expect(200);
        enroll(subscribe(group,1,"2025-01-10")).expect(200);
        var row=original.getFirst();
        var guest=month(period).get("participants").valueStream().filter(p->p.get("sessionId").equals(row.get("sessionId")) &&
                !p.get("id").equals(row.get("id"))).findFirst().orElseThrow();
        var path="/participations/"+row.get("id").asString()+"/correction";
        var preview=center.get(path+"?status=PRESENT");
        assertEquals("REVIEW",preview.get("action").asString());
        assertEquals(guest.get("id"),preview.get("conflicts").get(0).get("eventId"));
        var opened=send(path,Map.of("status","PRESENT","reason","Verificare il posto","preview",preview.get("token"))).expect(200);
        send("/participations/"+guest.get("id").asString()+"/attendance",Map.of("status","ABSENT")).expect(200);
        var fresh=center.get(path+"?status=PRESENT");assertEquals("APPLY",fresh.get("action").asString());
        assertEquals(opened.get("id"),fresh.get("caseId"));
        var applied=send(path,Map.of("status","PRESENT","reason","Posto verificato","preview",fresh.get("token"))).expect(200);
        assertEquals(opened.get("id"),applied.get("id"));
        var history=center.get("/attendance-corrections").valueStream().filter(h->h.get("id").equals(applied.get("id"))).findFirst().orElseThrow();
        assertEquals("APPLIED",history.get("state").asString());assertEquals("Verificare il posto",history.get("reason").asString());
        assertEquals("Posto verificato",history.get("resolution").asString());
        assertEquals("PRESENT",month(period).get("participants").valueStream().filter(p->p.get("id").equals(row.get("id")))
                .findFirst().orElseThrow().get("status").asString());
    }

    @Test
    void onlyCenterCanManageGroupsAndRoomsLimitCapacity() throws Exception {
        var body = schedule("Prova permessi",21);
        send("/group-schedules",body).expect(400);
        solo.command("/group-schedules",UUID.randomUUID(),null,body).expect(403);
        var get = HttpRequest.newBuilder(URI.create(origin+"/api/v1/groups")).GET();
        solo.send(get).expect(403);
        var group = create("Permessi",2);
        send("/subscriptions",Map.of("scheduleId",group,"registeredOn","2025-03-20","patientId",
                solo.options.get("patients").get(0).get("id").asString())).expect(404);
        body.put("capacity",2);
        body.put("therapistId",solo.resource("THERAPIST",0));
        send("/group-schedules",body).expect(404);
        solo.command("/group-schedules/"+group+"/materializations",UUID.randomUUID(),null,Map.of("month","2025-04")).expect(403);
        assertEquals(0,solo.get("/agenda?date=2025-04-01").get("groupSessions").size());
    }
}
