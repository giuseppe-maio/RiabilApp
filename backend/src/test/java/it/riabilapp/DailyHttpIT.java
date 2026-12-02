package it.riabilapp;

import java.time.*;
import java.util.*;
import java.net.URI;
import java.net.http.HttpRequest;
import org.junit.jupiter.api.Test;
import tools.jackson.databind.JsonNode;
import static org.junit.jupiter.api.Assertions.*;

class DailyHttpIT extends DemoHttpSupport {
    private Result send(Client c,String path,Object data) throws Exception {return c.command(path,UUID.randomUUID(),null,data);}
    private Map<String,Object> patient(String name,int version) {
        return new HashMap<>(Map.of("name",name,"version",version,"active",true,"phone","000-demo","homeLocation","Domicilio campione"));
    }
    @Test
    void sharedPhoneSeparateIdentitiesConcurrentEditsAndInactiveHistory() throws Exception {
        var id=UUID.randomUUID();var other=UUID.randomUUID();
        var path="/daily/patients/"+id;var create=patient("Anagrafica omonima",0);
        var key=UUID.randomUUID();
        var receipt=solo.command(path,key,null,create).expect(200);
        assertEquals(receipt,solo.command(path,key,null,create).expect(200));
        send(solo,"/daily/patients/"+other,create).expect(200);
        var day=LocalDate.now().plusWeeks(3);
        var book=solo.booking(day+"T10:00",0,0,-1,-1);
        book.put("patientId",id);solo.book(book).expect(201);
        var edit=patient("Nome aggiornato",1);edit.put("active",false);edit.put("phone","111-demo");
        var race=compete(()->send(solo,path,edit),()->send(solo,path,edit));
        assertEquals(List.of(200,409),race.stream().map(Result::code).sorted().toList());
        var directory=solo.get("/daily");
        var reportPath = "/reports/patients/" + id;
        var form = solo.get(reportPath);
        assertEquals(id.toString(), form.get("id").asString());
        assertEquals("Nome aggiornato", form.get("name").asString());
        assertEquals("111-demo", form.get("phone").asString());
        assertEquals("Domicilio campione", form.get("homeLocation").asString());
        assertEquals("000-demo", solo.get("/reports/patients/" + other).get("phone").asString());
        var formRequest = HttpRequest.newBuilder(URI.create(origin + "/api/v1" + reportPath)).GET();
        center.send(formRequest).expect(404);
        assertEquals(401, java.net.http.HttpClient.newHttpClient().send(formRequest.build(),
                java.net.http.HttpResponse.BodyHandlers.discarding()).statusCode());
        assertTrue(directory.get("impacts").valueStream().anyMatch(i->i.get("subjectId").asString().equals(id.toString())));
        assertTrue(solo.day(day.toString()).valueStream().anyMatch(a->a.get("patientId").asString().equals(id.toString())));
        book.put("start",day+"T13:00");solo.book(book).expect(409);
        assertTrue(directory.get("patients").valueStream().anyMatch(p->p.get("id").asString().equals(other.toString())&&p.get("active").asBoolean()));
        assertFalse(center.get("/daily").get("patients").valueStream().anyMatch(p->p.get("id").asString().equals(id.toString())));
        send(center,path,patient("Interferenza",2)).expect(409);
        assertEquals(2,solo.get("/daily").get("patients").valueStream().filter(p->p.get("id").asString().equals(id.toString())).findFirst().orElseThrow().get("version").asInt());
        solo.send(HttpRequest.newBuilder(URI.create(origin+"/api/v1/attendance-corrections")).GET()).expect(403);
    }

    @Test
    void resourceUnavailabilityShowsExistingVisitsAndProtectsBoundaries() throws Exception {
        var machine=UUID.randomUUID();String path="/daily/resources/"+machine;
        var edit=new HashMap<String,Object>(Map.of("name","Macchinario prova","kind","MACHINE","opensAt","08:00",
                "closesAt","18:00","version",0,"active",true));
        send(solo,path,edit).expect(400);send(center,path,edit).expect(200);
        var day=LocalDate.now().plusWeeks(4);
        var booking=center.booking(day+"T10:00",0,0,0,0);booking.put("machineId",machine);
        center.book(booking).expect(201);
        var block=send(center,path+"/blocks",Map.of("start",day+"T09:30","end",day+"T12:00","reason","Manutenzione","version",1)).expect(200);
        assertTrue(center.get("/daily").get("impacts").valueStream().anyMatch(e->e.get("subjectId").asString().equals(machine.toString())));
        booking.put("start",day+"T11:00");center.book(booking).expect(409);
        booking.put("start",day+"T12:00");center.book(booking).expect(201);
        var revoke="/daily/blocks/"+block.get("id").asString()+"/revoke";
        send(solo,revoke,Map.of()).expect(404);send(center,revoke,Map.of()).expect(200);
        assertFalse(center.get("/daily").get("impacts").valueStream().anyMatch(e->e.get("subjectId").asString().equals(machine.toString())));
        booking.put("start",day+"T11:00");center.book(booking).expect(201);
        edit.put("version",3);edit.put("closesAt","11:00");send(center,path,edit).expect(200);
        assertEquals(2,center.get("/daily").get("impacts").valueStream().filter(e->e.get("subjectId").asString().equals(machine.toString())).count());
    }
}
