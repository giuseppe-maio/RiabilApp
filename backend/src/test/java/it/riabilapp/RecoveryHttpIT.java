package it.riabilapp;

import java.net.URI;
import java.net.http.HttpRequest;
import java.sql.DriverManager;
import java.time.*;
import java.util.*;
import org.junit.jupiter.api.*;
import tools.jackson.databind.JsonNode;
import static org.junit.jupiter.api.Assertions.*;

class RecoveryHttpIT extends DemoHttpSupport {
    private final ZoneId zone=ZoneId.of("Europe/Rome");
    private final LocalDate today=LocalDate.now(zone);
    private final YearMonth month=YearMonth.from(today).plusMonths(1);
    private String source,target;
    private List<JsonNode> slots;
    private final List<String> origins=new ArrayList<>();

    private Result post(String path,Object data) throws Exception { return center.command(path,UUID.randomUUID(),null,data); }
    private JsonNode ok(String path,Object data) throws Exception { return post(path,data).expect(200); }
    private JsonNode board() throws Exception { return center.get("/recoveries"); }
    private JsonNode calendar() throws Exception { return center.get("/groups?month="+month); }
    private String str(JsonNode n,String field) { return n.get(field).asString(); }
    private JsonNode row(String collection,String id) throws Exception {
        return board().get(collection).valueStream().filter(n->str(n,"id").equals(id)).findFirst().orElseThrow();
    }
    private String schedule(String name,String time,int capacity) throws Exception {
        return str(ok("/group-schedules",Map.of("name",name,"capacity",capacity,"durationMinutes",45,
                "roomId",center.resource("ROOM",0),"therapistId",center.resource("THERAPIST",0),
                "slots",List.of(Map.of("weekday",1,"starts",time),Map.of("weekday",4,"starts",time)))),"id");
    }
    @BeforeEach
    void program() throws Exception {
        source=schedule("Ordinario","09:00",3); target=schedule("Ospite","11:00",1);
        for (var id:List.of(source,target)) ok("/group-schedules/"+id+"/materializations",Map.of("month",month.toString()));
        for (int i=0;i<3;i++) {
            var p=str(center.options.get("patients").get(i),"id");
            ok("/communications/permissions",Map.of("patientId",p,"channel","SIMULATOR","version",0,"recipient","Demo "+i,
                    "allowed",true,"evidence","Permesso sintetico per lo scenario"));
            var sub=str(ok("/subscriptions",Map.of("patientId",p,"scheduleId",source,"registeredOn",today.withDayOfMonth(1).toString())),"id");
            ok("/enrollments",Map.of("subscriptionId",sub));
        }
        var c=calendar();
        slots=c.get("sessions").valueStream().filter(s->str(s,"scheduleId").equals(target)).toList();
        var first=c.get("sessions").valueStream().filter(s->str(s,"scheduleId").equals(source)).findFirst().orElseThrow();
        c.get("participants").valueStream().filter(p->p.get("sessionId").equals(first.get("id"))).forEach(p->origins.add(str(p,"id")));
    }
    @AfterEach
    void clearDisposableScenario() throws Exception {
        // Each scenario uses the same month and a fresh clock in this class's temporary PostgreSQL instance.
        try (var c=DriverManager.getConnection(db.getJdbcUrl(),db.getUsername(),db.getPassword());var sql=c.createStatement()) {
            c.setAutoCommit(false);
            sql.execute("SELECT pg_advisory_xact_lock(hashtextextended('00000000-0000-4000-8000-000000000002',0))");
            sql.execute("TRUNCATE riabil.recovery_policy,riabil.channel_permission,riabil.communication_inbox,riabil.group_schedule,riabil.group_command,riabil.recovery_simulator_clock CASCADE");
            c.commit();
        }
    }
    private String notice(int index,int secondsEarlier) throws Exception {
        return str(ok("/participations/"+origins.get(index)+"/personal-absence",
                Map.of("communicatedAt",OffsetDateTime.now().minusSeconds(secondsEarlier).toString())),"id");
    }
    private JsonNode match(int index) throws Exception { return ok("/recovery-match-runs",Map.of("sessionId",str(slots.get(index),"id"),"responseMinutes",10)); }
    private JsonNode offer(int index) throws Exception {
        var result=match(index); assertEquals(1,result.get("affected").asInt());
        return row("offers",str(result,"id"));
    }
    private void delivery(JsonNode o,String outcome) throws Exception {
        ok("/recovery-offers/"+str(o,"id")+"/delivery",Map.of("outcome",outcome));
    }
    private Map<String,Object> answer(JsonNode o,String decision,boolean defer) {
        return Map.of("token",str(o,"replyToken"),"decision",decision,"defer",defer);
    }
    private Result respond(JsonNode o,String decision,boolean defer) throws Exception {
        return post("/recovery-offers/"+str(o,"id")+"/response",answer(o,decision,defer));
    }
    private void advance(String to) throws Exception { ok("/recovery-simulator/advance",Map.of("to",to)); }
    private void attendance(JsonNode o,String status) throws Exception { ok("/recovery-offers/"+str(o,"id")+"/attendance",Map.of("status",status)); }

    private void enrollIn(String group,int patient) throws Exception {
        var sub=ok("/subscriptions",Map.of("patientId",str(center.options.get("patients").get(patient),"id"),
                "scheduleId",group,"registeredOn",today.withDayOfMonth(1).toString()));
        ok("/enrollments",Map.of("subscriptionId",str(sub,"id")));
    }

    @Test
    void centerCancellationReleasesResourcesAndFreezesOrdinaryAndGuestParticipants() throws Exception {
        String host=schedule("Posturale pomeriggio","15:00",4);
        ok("/group-schedules/"+host+"/materializations",Map.of("month",month.toString()));
        enrollIn(host,3); enrollIn(host,4);
        var calendar=calendar();
        var session=calendar.get("sessions").valueStream().filter(s->host.equals(str(s,"scheduleId"))).findFirst().orElseThrow();
        var sessionId=str(session,"id");
        var ordinary=calendar.get("participants").valueStream().filter(p->sessionId.equals(str(p,"sessionId"))).toList();
        var acceptedRight=notice(0,150);
        var offeredRight=notice(1,120);
        var absentRight=str(ok("/participations/"+str(ordinary.getLast(),"id")+"/personal-absence",
                Map.of("communicatedAt",OffsetDateTime.now().minusSeconds(5).toString())),"id");
        var match=Map.of("sessionId",sessionId,"responseMinutes",30);
        var accepted=row("offers",str(ok("/recovery-match-runs",match),"id"));
        delivery(accepted,"DELIVERED"); respond(accepted,"ACCEPT",false).expect(200);
        var open=row("offers",str(ok("/recovery-match-runs",match),"id"));
        delivery(open,"DELIVERED");
        var before=row("rights",acceptedRight);
        var start=str(session,"sessionDate")+"T15:00";
        center.book(center.booking(start,6,0,1,0)).expect(409); // only the therapist is busy
        center.book(center.booking(start,6,1,0,0)).expect(409); // only the room is busy
        var path="/group-sessions/"+sessionId+"/cancel";
        var request=Map.of("reason","Chiusura dimostrativa");
        solo.command(path,UUID.randomUUID(),null,request).expect(403);
        var key=UUID.randomUUID();
        var race=compete(()->center.command(path,key,null,request),()->post(path,request));
        var first=race.getFirst().expect(200); var second=race.getLast().expect(200);
        assertEquals(first.get("id"),second.get("id"));
        assertEquals(1,first.get("affected").asInt()+second.get("affected").asInt());
        assertEquals(first,center.command(path,key,null,request).expect(200));
        assertEquals(0,ok(path,request).get("affected").asInt());
        var after=calendar();
        assertEquals(1,after.get("additionalSessions").size());
        var extra=after.get("additionalSessions").get(0);
        assertEquals(first.get("id"),extra.get("id")); assertEquals(sessionId,str(extra,"originSessionId"));
        assertEquals("UNPLANNED",str(extra,"state")); assertEquals("centro.demo",str(extra,"cancelledBy"));
        var snapshot=after.get("cancellationParticipants");
        assertEquals(4,snapshot.size());
        assertEquals(Set.of("RECOVERY_GUEST","ORDINARY_ABSENT","ORDINARY_EXPECTED"),
                snapshot.valueStream().map(p->str(p,"category")).collect(java.util.stream.Collectors.toSet()));
        for (var o:List.of(accepted,open)) {
            var guest=snapshot.valueStream().filter(p->o.get("id").equals(p.get("offerId"))).findFirst().orElseThrow();
            assertEquals(o.get("rightId"),guest.get("rightId")); assertEquals("DELIVERED",str(guest,"delivery"));
            assertEquals(o==accepted?"ACCEPTED":"OPEN",str(guest,"offerState"));
            assertEquals(o==accepted?"EXPECTED":"HELD",str(guest,"participationStatus"));
        }
        assertEquals("TO_RECONCILE",str(row("rights",acceptedRight),"state"));
        assertEquals("TO_RECONCILE",str(row("rights",offeredRight),"state"));
        assertEquals("WAITING",str(row("rights",absentRight),"state"));
        assertEquals(3,board().get("rights").size());
        assertEquals(before.get("expiresAt"),row("rights",acceptedRight).get("expiresAt"));
        assertEquals(before.get("priorityAt"),row("rights",acceptedRight).get("priorityAt"));
        assertEquals("CENTER_CANCELLED",str(row("offers",str(open,"id")),"state"));
        respond(open,"ACCEPT",false).expect(409);
        post("/recovery-match-runs",match).expect(404);
        post("/participations/"+str(ordinary.getFirst(),"id")+"/personal-absence",
                Map.of("communicatedAt",OffsetDateTime.now().minusSeconds(2).toString())).expect(404);
        post("/participations/"+str(ordinary.getFirst(),"id")+"/attendance",Map.of("status","ABSENT")).expect(404);
        post("/recovery-offers/"+str(accepted,"id")+"/attendance",Map.of("status","ABSENT")).expect(404);
        center.book(center.booking(start,3,0,0,0)).expect(201); // same patient, therapist, room and time
        enrollIn(host,5);
        assertEquals(0,ok("/group-schedules/"+host+"/materializations",Map.of("month",month.toString())).get("affected").asInt());
        assertFalse(calendar().get("participants").valueStream().anyMatch(p->sessionId.equals(str(p,"sessionId"))));
        try (var c=DriverManager.getConnection(db.getJdbcUrl(),"riabil_runtime","runtime-demo");var sql=c.createStatement()) {
            c.setAutoCommit(false);
            sql.execute("SELECT set_config('riabil.org_id','00000000-0000-4000-8000-000000000001',true)");
            try (var rows=sql.executeQuery("SELECT (SELECT count(*) FROM additional_session)+(SELECT count(*) FROM cancellation_participant)")) {
                assertTrue(rows.next()); assertEquals(0,rows.getInt(1));
            }
        }
        advance(str(before,"expiresAt"));
        assertEquals("SUBSCRIPTION_END",str(row("rights",acceptedRight),"reason"));
        assertEquals(snapshot,calendar().get("cancellationParticipants"));
        assertEquals(extra,calendar().get("additionalSessions").get(0));
    }

    private Map<String,Object> policy(LocalDate day,int minutes,int cap) {
        return Map.of("effectiveFrom",day.toString(),"capacityLimit",cap,"responseMinutes",minutes,
                "quietFrom","19:00","quietUntil","10:00","reason","Prova della finestra del centro");
    }

    @Test
    void publishedRulesPinCapacityAndDeadlineAndSimulationIsReadOnly() throws Exception {
        var draft=policy(today,30,1);
        solo.command("/rules/drafts",UUID.randomUUID(),null,draft).expect(403);
        var invalidDraft=new HashMap<>(draft); invalidDraft.put("allowIndividualRecovery",true);
        post("/rules/drafts",invalidDraft).expect(400);
        invalidDraft=new HashMap<>(draft);invalidDraft.put("reason",42);post("/rules/drafts",invalidDraft).expect(400);
        post("/rules/drafts",policy(today,30,999)).expect(400);
        var v1=str(ok("/rules/drafts",draft),"id");
        var vOther=str(ok("/rules/drafts",draft),"id");
        var pubs=compete(()->post("/rules/"+v1+"/publish",Map.of()),()->post("/rules/"+vOther+"/publish",Map.of()));
        assertEquals(List.of(200,409),pubs.stream().map(Result::code).sorted().toList());
        var active=pubs.getFirst().code()==200?v1:vOther;
        var desk=center.get("/communications");
        int version=desk.get("policies").valueStream().filter(x->str(x,"id").equals(active)).findFirst().orElseThrow().get("version").asInt();
        var window=today.plusDays(1);
        for(var time:List.of("18:59","19:00","21:00")) {
            var at=window.atTime(LocalTime.parse(time)).atZone(zone);
            var morning=window.plusDays(1).atTime(8,30).atZone(zone);
            var example=Map.of("deliveredAt",at.toOffsetDateTime().toString(),"startsAt",morning.toOffsetDateTime().toString(),
                    "expiresAt",morning.plusDays(5).toOffsetDateTime().toString(),"groupCapacity",3);
            var path="/rules/"+active+"/simulate";
            var result=ok(path,example);
            assertEquals(result,ok(path,example));assertEquals(1,result.get("capacity").asInt());
            assertEquals(time.equals("18:59")?at.plusMinutes(30).toInstant():morning.toInstant(),
                    OffsetDateTime.parse(result.at("/timing/deadline").asString()).toInstant());
        }
        assertEquals(0,board().get("offers").size());
        var group=schedule("Nuove sedute con limite","14:00",3);
        ok("/group-schedules/"+group+"/materializations",Map.of("month",month.toString()));
        var generated=calendar().get("sessions");
        assertTrue(generated.valueStream().filter(x->group.equals(str(x,"scheduleId"))).allMatch(x->x.get("capacity").asInt()==1));
        assertTrue(generated.valueStream().filter(x->source.equals(str(x,"scheduleId"))).allMatch(x->x.get("capacity").asInt()==3));
        var right=notice(0,40);
        var newer=str(ok("/rules/drafts",policy(today.plusDays(1),5,2)),"id");
        ok("/rules/"+newer+"/publish",Map.of());
        var evening=today.plusDays(1).atTime(19,0).atZone(zone);
        advance(evening.toOffsetDateTime().toString());
        var session=str(slots.get(1),"id");
        var preview=center.get("/rules/match-preview?sessionId="+session);
        assertEquals(0,center.get("/communications").get("decisions").size());
        assertEquals("ELIGIBLE",preview.at("/0/reason").asString());assertEquals(right,preview.at("/0/rightId").asString());
        assertEquals(0,board().get("offers").size());
        var offer=row("offers",str(ok("/recovery-match-runs",Map.of("sessionId",session,"responseMinutes",99)),"id"));
        assertEquals("SELECTED",center.get("/communications").at("/decisions/0/reason").asString());
        assertEquals(version,offer.get("policyVersion").asInt());assertEquals(30,offer.get("responseMinutes").asInt());
        delivery(offer,"DELIVERED");
        assertEquals(evening.plusDays(1).withHour(10).plusMinutes(30).toInstant(),
                OffsetDateTime.parse(str(row("offers",str(offer,"id")),"deadline")).toInstant());
        assertEquals(version,row("rights",right).get("policyVersion").asInt());
    }

    private JsonNode permissionFor(String id,String channel) throws Exception {
        var m=center.get("/communications").get("messages").valueStream().filter(x->str(x,"id").equals(id)).findFirst().orElseThrow();
        return center.get("/communications").get("permissions").valueStream().filter(x->str(x,"patientId").equals(str(m,"patientId"))
                && str(x,"channel").equals(channel)).findFirst().orElseThrow();
    }
    private void permit(String patient,String channel,int version,String recipient,boolean enabled) throws Exception {
        ok("/communications/permissions",Map.of("patientId",patient,"channel",channel,"version",version,"recipient",recipient,
                "allowed",enabled,"evidence","Verifica sintetica del destinatario"));
    }
    @Test
    void sharedRecipientRequiresCorrelationAndRevocationBlocksDispatchWithAssistedFallback() throws Exception {
        notice(0,120);notice(1,60);
        var a=offer(0);var b=offer(1);
        var aId=str(a,"id");var bId=str(b,"id");
        var aPatient=str(permissionFor(aId,"SIMULATOR"),"patientId");
        var bPatient=str(permissionFor(bId,"SIMULATOR"),"patientId");
        permit(aPatient,"SIMULATOR",1,"Famiglia demo",true);
        permit(bPatient,"SIMULATOR",1,"Famiglia demo",true);
        delivery(a,"FAILED");delivery(a,"UNKNOWN");
        assertTrue(row("offers",aId).get("deadline").isNull());
        delivery(a,"DELIVERED");delivery(b,"DELIVERED");
        var event=UUID.randomUUID();
        var ambiguous=Map.of("eventId",event,"recipient","Famiglia demo","decision","ACCEPT");
        var retry=compete(()->post("/communications/inbox",ambiguous),()->post("/communications/inbox",ambiguous));
        assertEquals(1,retry.getFirst().expect(200).get("affected").asInt()+retry.getLast().expect(200).get("affected").asInt());
        assertEquals("REVIEW",center.get("/communications").at("/inbox/0/state").asString());
        assertEquals("OPEN",str(row("offers",aId),"state"));assertEquals("OPEN",str(row("offers",bId),"state"));
        ok("/communications/inbox/"+event+"/review",Map.of("offerId",bId,"reason","Riferimento verificato con il destinatario"));
        assertEquals("ACCEPTED",str(row("offers",bId),"state"));assertEquals("OPEN",str(row("offers",aId),"state"));
        var wrong=UUID.randomUUID();
        ok("/communications/inbox",Map.of("eventId",wrong,"recipient","Altro mittente","token",str(a,"replyToken"),"decision","ACCEPT"));
        post("/communications/inbox/"+wrong+"/review",Map.of("offerId",aId,"reason","Prova")).expect(409);
        ok("/communications/inbox/"+wrong+"/review",Map.of("reason","Mittente non riconosciuto"));
        ok("/communications/inbox",Map.of("eventId",UUID.randomUUID(),"recipient","Famiglia demo","token",str(a,"replyToken"),"decision","DECLINE"));
        assertEquals("DECLINED",str(row("offers",aId),"state"));
        var next=board().get("offers").valueStream().filter(x->"OPEN".equals(str(x,"state"))).findFirst().orElseThrow();
        var nextId=str(next,"id");
        permit(aPatient,"SIMULATOR",2,"Famiglia demo",false);
        post("/recovery-offers/"+nextId+"/delivery",Map.of("outcome","DELIVERED")).expect(409);
        post("/communications/"+nextId+"/phone-delivery",Map.of()).expect(409);
        assertTrue(row("offers",nextId).get("deadline").isNull());
        permit(aPatient,"PHONE",0,"Referente telefonico",true);
        ok("/communications/"+nextId+"/phone-delivery",Map.of());
        respond(next,"ACCEPT",false).expect(409);
        ok("/communications/"+nextId+"/phone-response",Map.of("decision","ACCEPT"));
        assertEquals("ACCEPTED",str(row("offers",nextId),"state"));
        var inbox=center.get("/communications").get("inbox");
        assertEquals(3,inbox.size());assertTrue(inbox.valueStream().allMatch(x->"centro.demo".equals(str(x,"handledBy"))));
        solo.send(HttpRequest.newBuilder(URI.create(origin+"/api/v1/communications")).GET()).expect(403);
        try(var c=DriverManager.getConnection(db.getJdbcUrl(),"riabil_runtime","runtime-demo");var sql=c.createStatement()) {
            c.setAutoCommit(false);sql.execute("SELECT set_config('riabil.org_id','00000000-0000-4000-8000-000000000001',true)");
            try(var rows=sql.executeQuery("SELECT (SELECT count(*) FROM channel_permission)+(SELECT count(*) FROM communication_inbox)+(SELECT count(*) FROM communication_event)")) {
                assertTrue(rows.next());assertEquals(0,rows.getInt(1));
            }
        }
    }

    private JsonNode preview(String id,String status) throws Exception {
        return center.get("/participations/"+id+"/correction?status="+status);
    }
    private Map<String,Object> correction(JsonNode preview) {
        return Map.of("status",str(preview,"requestedStatus"),"reason","Controllo del registro","preview",str(preview,"token"));
    }

    @Test
    void withdrawingUnusedRightAndReviewingAChangedPreviewPreservesOrigin() throws Exception {
        var participant=origins.getFirst();
        var path="/participations/"+participant+"/correction";
        var right=notice(0,100);
        var unused=preview(participant,"EXPECTED");assertEquals("APPLY",str(unused,"action"));
        var race=compete(()->post(path,correction(unused)),()->post(path,correction(unused)));
        assertEquals(List.of(200,409),race.stream().map(Result::code).sorted().toList());
        assertEquals("WITHDRAWN",str(row("rights",right),"state"));
        assertEquals(right,notice(0,60));
        var stale=preview(participant,"EXPECTED");
        var offered=offer(0);
        post(path,correction(stale)).expect(409);
        var updated=preview(participant,"EXPECTED");
        assertEquals("REVIEW",str(updated,"action"));assertEquals(1,updated.get("offers").size());
        var key=UUID.randomUUID();
        var receipt=center.command(path,key,null,correction(updated)).expect(200);
        assertEquals(receipt,center.command(path,key,null,correction(updated)).expect(200));
        assertEquals(2,center.get("/attendance-corrections").size());
        post("/recovery-offers/"+str(offered,"id")+"/delivery",Map.of("outcome","DELIVERED")).expect(409);
        var close="/attendance-corrections/"+str(receipt,"id")+"/keep";
        solo.command(close,UUID.randomUUID(),null,Map.of("reason","Verifica")).expect(403);
        ok(close,Map.of("reason","Assenza originaria confermata dal centro"));
        delivery(offered,"DELIVERED");respond(offered,"ACCEPT",false).expect(200);
        advance(str(offered,"endsAt"));attendance(offered,"PRESENT");
        var guest=calendar().get("participants").valueStream().filter(p->offered.get("id").equals(p.get("recoveryOfferId"))).findFirst().orElseThrow();
        var guestPath="/participations/"+str(guest,"id")+"/correction";
        var missed=preview(str(guest,"id"),"ABSENT");assertEquals("APPLY",str(missed,"action"));
        ok(guestPath,correction(missed));assertEquals("WAITING",str(row("rights",right),"state"));
        var present=preview(str(guest,"id"),"PRESENT");
        ok(guestPath,correction(present));assertEquals("SATISFIED",str(row("rights",right),"state"));
        assertEquals(1,board().get("rights").size());assertEquals(1,board().get("offers").size());
    }

    @Test
    void patientDatesAffectRecoveryAndBlockedRoomStopsNewGroupDates() throws Exception {
        notice(0,30);
        var origin=calendar().get("participants").valueStream().filter(p->origins.getFirst().equals(str(p,"id"))).findFirst().orElseThrow();
        var id=str(origin,"patientId");
        var person=center.get("/daily").get("patients").valueStream().filter(p->id.equals(str(p,"id"))).findFirst().orElseThrow();
        var date=str(slots.getFirst(),"sessionDate");
        var edit=new HashMap<String,Object>(Map.of("version",person.get("version").asInt(),"name",str(person,"name"),
                "active",true,"unavailableFrom",date,"unavailableThrough",date,"endQuality","ESTIMATED"));
        ok("/daily/patients/"+id,edit);
        assertEquals(0,match(1).get("affected").asInt());
        edit.put("endQuality","CERTAIN");edit.put("version",person.get("version").asInt()+1);
        ok("/daily/patients/"+id,edit);
        assertEquals(0,match(0).get("affected").asInt());var candidate=offer(1);delivery(candidate,"DELIVERED");
        var hostDate=str(slots.get(1),"sessionDate"); var room=center.resource("ROOM",0);
        var resource=center.get("/daily").get("resources").valueStream().filter(r->room.equals(str(r,"id"))).findFirst().orElseThrow();
        var blocked=ok("/daily/resources/"+room+"/blocks",Map.of("version",resource.get("version").asInt(),"reason","Verifica sala",
                "start",hostDate+"T09:55","end",hostDate+"T12:00"));
        respond(candidate,"ACCEPT",false).expect(200);
        assertEquals("INCOMPATIBLE",str(row("offers",str(candidate,"id")),"state"));
        var other=schedule("Gruppo in verifica","10:00",1);
        post("/group-schedules/"+other+"/materializations",Map.of("month",month.toString())).expect(409);
        assertFalse(calendar().get("sessions").valueStream().anyMatch(s->other.equals(str(s,"scheduleId"))));
        ok("/daily/blocks/"+str(blocked,"id")+"/revoke",Map.of());
        ok("/group-schedules/"+other+"/materializations",Map.of("month",month.toString()));
        edit.remove("unavailableFrom");edit.remove("unavailableThrough");edit.remove("endQuality");edit.put("version",person.get("version").asInt()+2);
        ok("/daily/patients/"+id,edit);
    }

    private JsonNode preview(int index) throws Exception {
        return center.get("/rules/match-preview?sessionId="+str(slots.get(index),"id"));
    }

    private String originPatient() throws Exception {
        return calendar().get("participants").valueStream().filter(p->origins.getFirst().equals(str(p,"id")))
                .findFirst().orElseThrow().get("patientId").asString();
    }

    private Result windows(String patient,List<?> windows) throws Exception {
        var person=center.get("/daily").get("patients").valueStream()
                .filter(p->patient.equals(str(p,"id"))).findFirst().orElseThrow();
        return post("/daily/patients/"+patient,Map.of("version",person.get("version").asInt(),
                "name",str(person,"name"),"active",true,"recoveryWindows",windows));
    }

    private Map<String,Object> operations() {
        return Map.of("manualReviewMinutes",5,"allowWaiver",true,"prolongedMinDays",2,"alertMinutes",45);
    }
    private Map<String,Object> waiver(String offer) {
        var input=new HashMap<String,Object>();
        input.put("reason","Rinuncia espressa in sede");
        input.put("confirmed",true);
        if (offer!=null) input.put("offerId",offer);
        return input;
    }

    @Test
    void waiverIsExplicitPinnedAuditedAndReleasesWithoutCreatingAnAttempt() throws Exception {
        var old=notice(2,30);
        publishLimits(operations());
        post("/recovery-rights/"+old+"/waiver",waiver(null)).expect(409);
        var first=notice(0,200);
        var next=notice(1,100);
        var path="/recovery-rights/"+first+"/waiver";
        var proposal=offer(0);
        var id=str(proposal,"id");
        assertEquals(first,str(proposal,"rightId"));
        post(path,waiver(null)).expect(409);
        var input=waiver(id);
        solo.command(path,UUID.randomUUID(),null,input).expect(403);
        post(path,Map.of("offerId",id,"confirmed",false,"reason","Prova")).expect(400);
        var key=UUID.randomUUID();
        var receipt=center.command(path,key,null,input).expect(200);
        assertEquals(receipt,center.command(path,key,null,input).expect(200));
        post(path,input).expect(409);
        assertEquals("WAIVED",str(row("rights",first),"state"));
        assertEquals("RELEASED",str(row("offers",id),"participationStatus"));
        assertTrue(row("offers",id).get("attempt").isNull());
        var audit=center.get("/communications").get("rights").valueStream().filter(w->first.equals(str(w,"id"))).findFirst().orElseThrow();
        assertEquals(input.get("reason"),str(audit,"waiverReason"));
        assertEquals("centro.demo",str(audit,"waivedBy"));
        assertEquals(next,str(offer(0),"rightId"));
    }

    @Test
    void aDeferredReplyWinsOverAStaleWaiverAndBookedRightsAreProtected() throws Exception {
        publishLimits(operations());
        var first=notice(0,150);
        var second=notice(1,50);
        ok("/recovery-rights/"+second+"/waiver",waiver(null));
        var o=offer(0);
        delivery(o,"DELIVERED");
        respond(o,"ACCEPT",true).expect(200);
        String path="/recovery-rights/"+first+"/waiver";
        post(path,waiver(str(o,"id"))).expect(409);
        ok("/recovery-simulator/process",Map.of());
        post(path,waiver(null)).expect(409);
        assertEquals("BOOKED",str(row("rights",first),"state"));
    }

    @Test
    void durableCallBlocksDuplicateContactAndResumesWithoutLosingFifo() throws Exception {
        publishLimits(operations());
        String right=notice(0,90);
        var priority=row("rights",right).get("priorityAt");
        var o=offer(0);
        String id=str(o,"id");
        String path="/communications/"+id+"/calls";
        var start=Map.of("permissionVersion",1,"attempts",0);
        post(path,start).expect(409);
        permit(originPatient(),"PHONE",0,"Recapito di prova",true);
        var race=compete(()->post(path,start),()->post(path,start));
        assertEquals(List.of(200,409),race.stream().map(Result::code).sorted().toList());
        var call=center.get("/communications").get("calls").get(0);
        var endpoint="/manual-contacts/"+str(call,"id")+"/outcome";
        post("/communications/"+id+"/phone-delivery",Map.of()).expect(409);
        post("/recovery-offers/"+id+"/delivery",Map.of("outcome","DELIVERED")).expect(409);
        post("/recovery-rights/"+right+"/waiver",waiver(id)).expect(409);
        advance(str(call,"reviewAt"));
        var newSession=new Client("centro.demo");
        assertEquals(call,newSession.get("/communications").get("calls").get(0));
        post(path,start).expect(409);
        ok(endpoint,Map.of("outcome","UNCERTAIN"));
        post(path,start).expect(409);
        ok(endpoint,Map.of("outcome","NO_ANSWER","reason","Nessuna risposta verificata"));
        assertTrue(row("offers",id).get("deadline").isNull());
        assertEquals(priority,row("rights",right).get("priorityAt"));
        post(path,start).expect(409);
        var second=ok(path,Map.of("permissionVersion",1,"attempts",1));
        var confirmation="/manual-contacts/"+str(second,"id")+"/outcome";
        var key=UUID.randomUUID();
        var data=Map.of("outcome","DELIVERED","reason","Consegna verificata");
        var received=center.command(confirmation,key,null,data).expect(200);
        assertEquals(received,newSession.command(confirmation,key,null,data).expect(200));
        post(confirmation,data).expect(409);
        assertEquals(1,center.get("/communications").get("events").size());
        assertFalse(row("offers",id).get("deadline").isNull());
        ok("/communications/"+id+"/phone-response",Map.of("decision","DECLINE"));
        assertEquals(priority,row("rights",right).get("priorityAt"));
        assertEquals("OFFERED",str(row("rights",right),"state"));
    }

    @Test
    void revokedPermissionAndSessionStartCannotProduceAnUnverifiedDelivery() throws Exception {
        publishLimits(operations());
        notice(0,60);
        var o=offer(0);
        var pid=originPatient();
        permit(pid,"PHONE",0,"Contatto di prova",true);
        var call=ok("/communications/"+str(o,"id")+"/calls",Map.of("permissionVersion",1,"attempts",0));
        var path="/manual-contacts/"+str(call,"id")+"/outcome";
        permit(pid,"PHONE",1,"Contatto di prova",false);
        post(path,Map.of("outcome","DELIVERED","reason","Da verificare")).expect(409);
        advance(str(o,"startsAt"));
        ok(path,Map.of("outcome","ARCHIVED","reason","Proposta chiusa, nessun invio"));
        assertTrue(center.get("/communications").get("events").isEmpty());
    }

    private Map<String,Object> period() throws Exception {
        var p=new HashMap<String,Object>();
        p.put("patientId",originPatient());
        p.put("starts",month.atDay(1).toString());
        p.put("ends",month.atDay(7).toString());
        p.put("communicatedAt",OffsetDateTime.now().minusSeconds(120).toString());
        p.put("reason","Periodo concordato in sede");
        return p;
    }
    private void inspectPeriod(Map<String,Object> p) throws Exception {
        var plan=ok("/prolonged-absences/preview",p);
        assertEquals(2,plan.get("sessions").size());
        p.put("policyId",str(plan,"policyId"));
        p.put("origins",plan.get("sessions").valueStream().map(s->str(s,"id")).toList());
    }

    @Test
    void periodIsAtomicBlocksAllMakeUpsAndPreservesOriginalPrioritiesAndExpiry() throws Exception {
        var data=period();
        post("/prolonged-absences/preview",data).expect(409);
        publishLimits(operations());
        solo.command("/prolonged-absences/preview",UUID.randomUUID(),null,data).expect(403);
        var shortPeriod=new HashMap<>(data);
        shortPeriod.put("ends",data.get("starts"));
        post("/prolonged-absences/preview",shortPeriod).expect(400);
        inspectPeriod(data);
        assertTrue(board().get("rights").isEmpty());
        var key=UUID.randomUUID();
        var result=center.command("/prolonged-absences",key,null,data).expect(200);
        assertEquals(2,result.get("affected").asInt());
        assertEquals(result,center.command("/prolonged-absences",key,null,data).expect(200));
        post("/prolonged-absences",data).expect(409);
        assertEquals(2,center.get("/communications").get("periods").get(0).get("sessions").asInt());
        var rights=board().get("rights");
        assertEquals(2,rights.size());
        for (var entry:rights) {
            assertEquals(entry.get("communicatedAt"),entry.get("priorityAt"));
            assertEquals(month.plusMonths(1).atDay(1).atStartOfDay(zone).toInstant(),OffsetDateTime.parse(str(entry,"expiresAt")).toInstant());
        }
        var later=notice(1,30);
        assertEquals("PROLONGED_ABSENCE",str(preview(1).get(0),"reason"));
        assertEquals(later,str(offer(1),"rightId"));
        assertEquals(str(rights.get(0),"id"),str(offer(2),"rightId"));
    }

    @Test
    void stalePeriodRefusesPartialChangesAndSettingsAreStrict() throws Exception {
        for (var invalid:List.of(Map.of("prolongedMinDays",0), Map.of("manualReviewMinutes",10081),
                Map.of("allowWaiver","yes"),Map.of("alertMinutes",0.5))) {
            var draft=new HashMap<>(policy(today,30,3));
            draft.putAll(invalid);
            post("/rules/drafts",draft).expect(400);
        }
        publishLimits(operations());
        var data=period();
        inspectPeriod(data);
        notice(0,60);
        post("/prolonged-absences",data).expect(409);
        assertEquals(1,board().get("rights").size());
        assertTrue(center.get("/communications").get("periods").isEmpty());
    }

    @Test
    void reviewRecordsStayInTheCenterAndStaleOrConflictingCommandsFail() throws Exception {
        publishLimits(operations());
        var p=period();
        inspectPeriod(p);
        var submissions=compete(()->post("/prolonged-absences",p),()->post("/prolonged-absences",p));
        assertEquals(List.of(200,409),submissions.stream().map(Result::code).sorted().toList());
        var first=str(board().get("rights").get(0),"id");
        ok("/recovery-rights/"+first+"/waiver",waiver(null));
        permit(originPatient(),"PHONE",0,"Recapito di prova",true);
        var o=offer(2);
        var offerId=str(o,"id");
        var path="/communications/"+offerId+"/calls";
        var start=Map.of("permissionVersion",1,"attempts",0);
        delivery(o,"UNKNOWN");
        post(path,start).expect(409);
        delivery(o,"FAILED");
        var key=UUID.randomUUID();
        var result=center.command(path,key,null,start).expect(200);
        assertEquals(result,center.command(path,key,null,start).expect(200));
        center.command(path,key,null,Map.of("permissionVersion",1,"attempts",1)).expect(409);
        assertTrue(row("offers",offerId).get("pendingCall").asBoolean());
        solo.command(path,UUID.randomUUID(),null,start).expect(403);
        solo.command("/manual-contacts/"+str(result,"id")+"/outcome",UUID.randomUUID(),null,Map.of("outcome","UNCERTAIN")).expect(403);
        try (var c=runtimeConnection();var sql=c.createStatement()) {
            c.setAutoCommit(false);
            for (int scope:List.of(2,1)) {
                sql.execute("SELECT set_config('riabil.org_id','00000000-0000-4000-8000-00000000000"+scope+"',true)");
                try (var rows=sql.executeQuery("SELECT (SELECT count(*) FROM manual_contact),"+
                        "(SELECT count(*) FROM recovery_period),(SELECT count(*) FROM recovery_waiver)")) {
                    assertTrue(rows.next());
                    for (int column=1;column<=3;column++) assertEquals(scope==2?1:0,rows.getInt(column));
                }
            }
        }
    }

    @Test
    void waiverAndAcceptanceCannotBothClaimTheSameOffer() throws Exception {
        publishLimits(operations());
        var right=notice(0,120);
        var o=offer(0);
        delivery(o,"DELIVERED");
        var id=str(o,"id");
        var results=compete(()->post("/recovery-rights/"+right+"/waiver",waiver(id)),()->respond(o,"ACCEPT",false));
        assertEquals(List.of(200,409),results.stream().map(Result::code).sorted().toList());
        boolean waived=results.get(0).code()==200;
        assertEquals(waived?"WAIVED":"BOOKED",str(row("rights",right),"state"));
        assertEquals(waived?"RELEASED":"EXPECTED",str(row("offers",id),"participationStatus"));
    }

    private void publishLimits(Map<String,Object> limits) throws Exception {
        var draft=new HashMap<>(policy(today,30,3));
        draft.putAll(limits);
        var id=str(ok("/rules/drafts",draft),"id");
        ok("/rules/"+id+"/publish",Map.of());
    }

    @Test
    void omittedWindowsSurviveOlderClientsAndWindowEditsAreScopedToCenters() throws Exception {
        var patient=originPatient();
        var available=Map.of("weekday",1,"kind","AVAILABLE","starts","09:00","ends","15:00");
        var practice=solo.get("/daily").get("patients").get(0);
        solo.command("/daily/patients/"+str(practice,"id"),UUID.randomUUID(),null,Map.of(
                "version",practice.get("version").asInt(),"name",str(practice,"name"),"active",true,
                "recoveryWindows",List.of(available))).expect(403);
        assertEquals(practice,solo.get("/daily").get("patients").get(0));
        try {
            windows(patient,List.of(available)).expect(200);
            var daily=center.get("/daily");
            var person=daily.get("patients").valueStream().filter(p->patient.equals(str(p,"id"))).findFirst().orElseThrow();
            var legacy=Map.of("version",person.get("version").asInt(),"name",str(person,"name"),"active",true);
            var requestKey=UUID.randomUUID();
            for(int i=0;i<2;i++) center.command("/daily/patients/"+patient,requestKey,null,legacy).expect(200);
            assertEquals(daily.get("recoveryWindows"),center.get("/daily").get("recoveryWindows"));
            try (var c=DriverManager.getConnection(db.getJdbcUrl(),"riabil_runtime","runtime-demo");var sql=c.createStatement()) {
                c.setAutoCommit(false);
                sql.execute("SELECT set_config('riabil.org_id','00000000-0000-4000-8000-000000000001',true)");
                assertEquals(0,sql.executeUpdate("DELETE FROM recovery_window"));
                c.rollback();
            }
            assertEquals(daily.get("recoveryWindows"),center.get("/daily").get("recoveryWindows"));
        } finally {
            windows(patient,List.of()).expect(200);
        }
    }

    @Test
    void fullSessionWindowsSkipWithoutReorderingAndRecheckAtDeliveryAndAcceptance() throws Exception {
        var patient=originPatient();
        int day=LocalDate.parse(str(slots.getFirst(),"sessionDate")).getDayOfWeek().getValue();
        var partial=Map.of("weekday",day,"kind","AVAILABLE","starts","11:00","ends","11:44");
        var fits=Map.of("weekday",day,"kind","AVAILABLE","starts","11:00","ends","11:45");
        var block=Map.of("weekday",day,"kind","BLOCKED","starts","11:44","ends","12:00");
        var adjacent=Map.of("weekday",day,"kind","BLOCKED","starts","11:45","ends","12:00");
        var first=notice(0,100);
        var second=notice(1,20);
        try {
            windows(patient,List.of(partial,partial)).expect(400);
            windows(patient,List.of(Map.of("weekday",day,"kind","BLOCKED","starts","14:00","ends","13:00"))).expect(400);
            windows(patient,List.of(partial,block)).expect(200);
            assertEquals(2,center.get("/daily").get("recoveryWindows").size());
            assertEquals(0,solo.get("/daily").get("recoveryWindows").size());
            var skipped=preview(0).get(0);
            assertEquals(first,str(skipped,"rightId"));
            assertEquals(List.of("OUTSIDE_HOURS","BLOCKED_HOURS"),skipped.get("exclusions").valueStream().map(n->n.asString()).toList());
            assertEquals("11:00–11:44",str(skipped,"allowedHours"));
            assertEquals(second,str(offer(0),"rightId"));
            windows(patient,List.of(fits,adjacent)).expect(200);
            var history=center.get("/communications").get("decisions").valueStream()
                    .filter(d->first.equals(str(d,"rightId"))).findFirst().orElseThrow();
            assertEquals(skipped.get("exclusions"),history.get("exclusions"));
            assertEquals(skipped.get("allowedHours"),history.get("allowedHours"));
            assertEquals("OUTSIDE_HOURS",str(preview(1).get(0),"reason"));
            assertEquals("ELIGIBLE",str(preview(2).get(0),"reason"));
            var o=offer(2);
            assertEquals(first,str(o,"rightId"));
            windows(patient,List.of(block)).expect(200);
            post("/recovery-offers/"+str(o,"id")+"/delivery",Map.of("outcome","DELIVERED")).expect(409);
            windows(patient,List.of(fits)).expect(200);
            delivery(o,"DELIVERED");
            windows(patient,List.of(block)).expect(200);
            respond(o,"ACCEPT",false).expect(200);
            assertEquals("INCOMPATIBLE",str(row("offers",str(o,"id")),"state"));
            assertEquals("WAITING",str(row("rights",first),"state"));
            assertEquals(skipped.get("priorityAt"),row("rights",first).get("priorityAt"));
        } finally {
            windows(patient,List.of()).expect(200);
        }
    }

    @Test
    void attendanceRulesAreOptInPinnedAndExplainEveryExclusion() throws Exception {
        var old=notice(0,100);
        var draft=new HashMap<>(policy(today,30,3));
        for (var bad:List.of(0,-1,1.5,"2")) {
            draft.put("dailyLimit",bad);
            post("/rules/drafts",draft).expect(400);
        }
        publishLimits(Map.of("dailyLimit",1,"weeklyLimit",2,"weeklyRecoveryLimit",1,"excludeRegularDays",true));
        var fresh=notice(1,20);
        var candidates=preview(4);
        assertEquals(old,str(candidates.get(0),"rightId"));
        assertEquals("ELIGIBLE",str(candidates.get(0),"reason"));
        var c=candidates.get(1);
        assertEquals(fresh,str(c,"rightId"));
        assertEquals(1,c.get("dailyCount").asInt());
        assertEquals(2,c.get("weeklyCount").asInt());
        assertEquals(0,c.get("weeklyRecoveries").asInt());
        assertEquals(List.of("DAILY_LIMIT","WEEKLY_LIMIT","REGULAR_DAY"),
                c.get("exclusions").valueStream().map(n->n.asString()).toList());
        assertEquals(old,str(offer(4),"rightId"));
        var history=center.get("/communications").get("decisions").valueStream()
                .filter(d->fresh.equals(str(d,"rightId"))).findFirst().orElseThrow();
        assertEquals(c.get("exclusions"),history.get("exclusions"));
        assertEquals(2,history.get("weeklyLimit").asInt());
        assertEquals(2,history.get("weeklyCount").asInt());
        assertEquals(0,preview(0).get(0).get("dailyCount").asInt());
    }

    @Test
    void competingOffersCountHoldsOnceAndResetAtTheNextMonday() throws Exception {
        publishLimits(Map.of("dailyLimit",2,"weeklyLimit",3,"weeklyRecoveryLimit",1));
        var patient=originPatient();
        var first=notice(0,100);
        var c=calendar();
        var next=c.get("sessions").valueStream().filter(s->source.equals(str(s,"scheduleId"))).skip(1).findFirst().orElseThrow();
        var other=c.get("participants").valueStream().filter(p->patient.equals(str(p,"patientId"))
                && next.get("id").equals(p.get("sessionId"))).findFirst().orElseThrow();
        ok("/participations/"+str(other,"id")+"/personal-absence",Map.of("communicatedAt",OffsetDateTime.now().minusSeconds(10).toString()));
        int monday=LocalDate.parse(str(slots.get(2),"sessionDate")).getDayOfWeek()==DayOfWeek.MONDAY?2:3;
        var results=compete(
                ()->post("/recovery-match-runs",Map.of("sessionId",str(slots.get(monday),"id"))),
                ()->post("/recovery-match-runs",Map.of("sessionId",str(slots.get(monday+1),"id"))));
        assertEquals(1,results.stream().map(res->res.expect(200)).mapToInt(n->n.get("affected").asInt()).sum());
        var held=board().get("offers").get(0);
        assertEquals(first,str(held,"rightId"));
        int available=preview(monday).at("/0/reason").asString().equals("FULL")?monday+1:monday;
        var blocked=preview(available).get(0);
        assertEquals(1,blocked.get("weeklyRecoveries").asInt());
        assertEquals(3,blocked.get("weeklyCount").asInt());
        assertEquals(List.of("WEEKLY_LIMIT","WEEKLY_RECOVERY_LIMIT"),
                blocked.get("exclusions").valueStream().map(n->n.asString()).toList());
        delivery(held,"DELIVERED");
        respond(held,"ACCEPT",false).expect(200);
        assertEquals("BOOKED",str(row("rights",first),"state"));
        assertEquals(blocked.get("exclusions"),preview(available).get(0).get("exclusions"));
        assertEquals("ELIGIBLE",str(preview(monday+2).get(0),"reason"));
    }

    @Test
    void fifoUsesCommunicationTimeAndSerializesTheLastSeat() throws Exception {
        var later=notice(1,10);
        var path="/participations/"+origins.getFirst()+"/personal-absence";
        var data=Map.of("communicatedAt",OffsetDateTime.now().minusSeconds(100).toString());
        var repeats=compete(()->post(path,data),()->post(path,data));
        var first=str(repeats.getFirst().expect(200),"id");
        assertEquals(first,str(repeats.getLast().expect(200),"id"));
        var matchData=Map.of("sessionId",str(slots.getFirst(),"id"),"responseMinutes",10);
        var matches=compete(()->post("/recovery-match-runs",matchData),()->post("/recovery-match-runs",matchData));
        assertEquals(1,matches.stream().map(r->r.expect(200)).mapToInt(r->r.get("affected").asInt()).sum());
        var b=board();
        assertEquals(2,b.get("rights").size()); assertEquals(1,b.get("offers").size());
        assertEquals(first,str(b.get("offers").get(0),"rightId")); assertEquals("WAITING",str(row("rights",later),"state"));
        var day=LocalDate.parse(str(slots.getFirst(),"sessionDate"));
        center.book(center.booking(day+"T11:00",0,1,1,0)).expect(409);
        var held=calendar().get("participants").valueStream().filter(p->"HELD".equals(str(p,"status"))).findFirst().orElseThrow();
        post("/participations/"+str(held,"id")+"/personal-absence",data).expect(404);
        solo.send(HttpRequest.newBuilder(URI.create(origin+"/api/v1/recoveries")).GET()).expect(403);
        solo.command(path,UUID.randomUUID(),null,data).expect(403);
        try (var c=DriverManager.getConnection(db.getJdbcUrl(),"riabil_runtime","runtime-demo");var sql=c.createStatement()) {
            c.setAutoCommit(false);
            sql.execute("SELECT set_config('riabil.org_id','00000000-0000-4000-8000-000000000001',true)");
            try (var rows=sql.executeQuery("SELECT (SELECT count(*) FROM recovery_right)+(SELECT count(*) FROM recovery_offer)")) {
                assertTrue(rows.next()); assertEquals(0,rows.getInt(1));
            }
        }
    }

    @Test
    void declineReplacesOfferAndTimelyDelayedAcceptanceKeepsTheSeat() throws Exception {
        var id=notice(0,5);
        var r=row("rights",id);
        var first=offer(0);
        delivery(first,"DELIVERED");
        var key=UUID.randomUUID();
        var path="/recovery-offers/"+str(first,"id")+"/response";
        var receipt=center.command(path,key,null,answer(first,"DECLINE",false)).expect(200);
        assertEquals(receipt,center.command(path,key,null,answer(first,"DECLINE",false)).expect(200));
        var offers=board().get("offers");
        assertEquals(2,offers.size());
        var second=offers.valueStream().filter(o->"OPEN".equals(str(o,"state"))).findFirst().orElseThrow();
        assertEquals(id,str(second,"rightId")); assertEquals(first.get("id"),second.get("previousId"));
        assertNotEquals(first.get("sessionId"),second.get("sessionId")); assertEquals(r.get("priorityAt"),row("rights",id).get("priorityAt"));
        assertTrue(row("offers",str(first,"id")).get("attempt").isNull());
        delivery(second,"DELIVERED");
        var deadline=str(row("offers",str(second,"id")),"deadline");
        post("/recovery-offers/"+str(second,"id")+"/response",Map.of("token",UUID.randomUUID(),"decision","ACCEPT")).expect(404);
        respond(second,"ACCEPT",true).expect(200);
        advance(OffsetDateTime.parse(deadline).plusSeconds(30).toString());
        var confirmed=row("offers",str(second,"id"));
        assertEquals("ACCEPTED",str(confirmed,"state")); assertEquals(1,confirmed.get("attempt").asInt());
        assertTrue(OffsetDateTime.parse(str(confirmed,"receivedAt")).isBefore(OffsetDateTime.parse(deadline)));
        advance(str(second,"endsAt")); attendance(second,"PRESENT");
        assertEquals("SATISFIED",str(row("rights",id),"state"));
        post("/group-sessions/"+str(second,"sessionId")+"/cancel",Map.of()).expect(409);
        assertTrue(calendar().get("additionalSessions").isEmpty());
    }

    @Test
    void uncertainEndNeedsConfirmationAndAvailabilityIsRecheckedAtAcceptance() throws Exception {
        var id=notice(0,10);
        var path="/recovery-rights/"+id+"/availability";
        var day=str(slots.getFirst(),"sessionDate");
        ok(path,Map.of("unavailableFrom",day,"unavailableThrough",day,"endQuality","ESTIMATED"));
        assertEquals(0,match(1).get("affected").asInt());
        ok(path,Map.of("unavailableFrom",day,"unavailableThrough",day,"endQuality","CERTAIN"));
        assertEquals(0,match(0).get("affected").asInt());
        var selected=offer(1); delivery(selected,"DELIVERED");
        ok(path,Map.of("unavailableFrom",str(slots.get(1),"sessionDate")));
        respond(selected,"ACCEPT",false).expect(200);
        var closed=row("offers",str(selected,"id"));
        assertEquals("INCOMPATIBLE",str(closed,"state")); assertTrue(closed.get("attempt").isNull());
        assertEquals("RELEASED",str(closed,"participationStatus")); assertEquals("WAITING",str(row("rights",id),"state"));
        post("/recovery-simulator/realtime",Map.of()).expect(409);
        advance(str(row("rights",id),"expiresAt"));
        ok("/recovery-simulator/realtime",Map.of());
        assertFalse(board().get("simulated").asBoolean());
        assertEquals("SUBSCRIPTION_END",str(row("rights",id),"reason"));
    }

    @Test
    void onlyDeliveredSilenceExpiresAndALateReplyCannotBook() throws Exception {
        var id=notice(0,5); var o=offer(0);
        delivery(o,"FAILED"); delivery(o,"UNKNOWN");
        advance(OffsetDateTime.parse(str(board(),"now")).plusHours(3).toString());
        var failed=row("offers",str(o,"id"));
        assertEquals("OPEN",str(failed,"state")); assertTrue(failed.get("deadline").isNull());
        respond(o,"ACCEPT",false).expect(409);
        delivery(o,"DELIVERED"); var sent=row("offers",str(o,"id"));
        var deadline=OffsetDateTime.parse(str(sent,"deadline"));
        advance(deadline.minusSeconds(1).toString()); delivery(o,"DELIVERED");
        assertEquals(sent.get("deadline"),row("offers",str(o,"id")).get("deadline"));
        assertEquals("OPEN",str(row("offers",str(o,"id")),"state"));
        advance(deadline.toString()); respond(o,"ACCEPT",false).expect(409);
        var closed=row("offers",str(o,"id"));
        assertEquals("NO_RESPONSE_TIMEOUT",str(closed,"state")); assertEquals("RELEASED",str(closed,"participationStatus"));
        assertTrue(closed.get("attempt").isNull()); assertEquals("NO_RESPONSE",str(row("rights",id),"reason"));
        advance(str(row("rights",id),"expiresAt")); assertEquals("NO_RESPONSE",str(row("rights",id),"reason"));
    }

    @Test
    void explicitTrialWindowsCrossTheEveningBoundaryAndStopAtTheMorningSession() throws Exception {
        var evening=LocalDate.parse(str(slots.getFirst(),"sessionDate"));
        var morning=evening.plusDays(1);
        var group=str(ok("/group-schedules",Map.of("name","Posturale mattutina","capacity",3,"durationMinutes",30,
                "roomId",center.resource("ROOM",1),"therapistId",center.resource("THERAPIST",1),
                "slots",List.of(Map.of("weekday",morning.getDayOfWeek().getValue(),"starts","08:30")))),"id");
        ok("/group-schedules/"+group+"/materializations",Map.of("month",month.toString()));
        var candidate=calendar().get("sessions").valueStream().filter(s->group.equals(str(s,"scheduleId"))
                && morning.toString().equals(str(s,"sessionDate"))).findFirst().orElseThrow();
        var sessionId=str(candidate,"id");
        var nextMorning=OffsetDateTime.parse(str(candidate,"startsAt")).toInstant();
        post("/recovery-match-runs",Map.of("sessionId",sessionId,"responseMinutes",1.5)).expect(400);
        for (int i=0;i<3;i++) notice(i,150-i);
        for (int i=0;i<3;i++) {
            var sent=evening.atTime(18,59).plusMinutes(i).atZone(zone).toOffsetDateTime();
            int minutes=i==2?1440:10;
            advance(sent.toString());
            var id=str(ok("/recovery-match-runs",Map.of("sessionId",sessionId,"responseMinutes",minutes)),"id");
            delivery(row("offers",id),"DELIVERED");
            var deadline=OffsetDateTime.parse(str(row("offers",id),"deadline")).toInstant();
            assertEquals(i==2?nextMorning:sent.plusMinutes(minutes).toInstant(),deadline);
        }
        advance(nextMorning.toString());
        assertEquals(3,board().get("rights").valueStream().filter(r->"NO_RESPONSE".equals(str(r,"reason"))).count());
    }

    @Test
    void missedRecoveryReentersOnceBehindWaitingPatientsAndEndsAfterTwoAttempts() throws Exception {
        var id=notice(0,60); var waiting=notice(1,10);
        var first=offer(0); delivery(first,"DELIVERED"); respond(first,"ACCEPT",false).expect(200);
        advance(str(first,"endsAt")); attendance(first,"ABSENT"); var reentered=row("rights",id);
        assertEquals(reentered.get("priorityAt"),reentered.get("reentryAt"));
        assertNotEquals(reentered.get("communicatedAt"),reentered.get("reentryAt"));
        attendance(first,"ABSENT"); assertEquals(reentered.get("reentryAt"),row("rights",id).get("reentryAt"));
        var older=offer(1); assertEquals(waiting,str(older,"rightId"));
        var last=offer(2); assertEquals(id,str(last,"rightId"));
        delivery(last,"DELIVERED"); respond(last,"ACCEPT",false).expect(200);
        assertEquals(2,row("offers",str(last,"id")).get("attempt").asInt());
        advance(str(last,"endsAt")); attendance(last,"ABSENT");
        var terminal=row("rights",id);
        assertEquals("LAST_RECOVERY_MISSED",str(terminal,"reason")); assertEquals(reentered.get("expiresAt"),terminal.get("expiresAt"));
        assertEquals(2,board().get("offers").valueStream().filter(o->id.equals(str(o,"rightId"))).count());
    }

    @Test
    void estimatedAvailabilityNeedsVerificationAndRefusalWithoutAlternativeWaitsUntilSubscriptionEnd() throws Exception {
        var last=slots.getLast();
        var available=str(last,"sessionDate");
        var id=str(ok("/participations/"+origins.getFirst()+"/personal-absence",Map.of("communicatedAt",
                OffsetDateTime.now().minusSeconds(2).toString(),"availableFrom",available,"quality","ESTIMATED")),"id");
        assertEquals(0,match(slots.size()-1).get("affected").asInt());
        ok("/recovery-rights/"+id+"/availability",Map.of("availableFrom",available,"quality","CERTAIN"));
        var offer=offer(slots.size()-1); delivery(offer,"DELIVERED"); respond(offer,"DECLINE",false).expect(200);
        assertEquals(1,board().get("offers").size()); assertEquals("WAITING",str(row("rights",id),"state"));
        assertEquals(0,match(slots.size()-1).get("affected").asInt());
        advance(str(row("rights",id),"expiresAt"));
        assertEquals("SUBSCRIPTION_END",str(row("rights",id),"reason"));
    }
}
