package it.riabilapp;

import java.net.URI;
import java.net.http.HttpRequest;
import java.sql.DriverManager;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import tools.jackson.databind.JsonNode;
import static org.junit.jupiter.api.Assertions.*;

class AdministrationHttpIT extends DemoHttpSupport {
    private static final String REPORT="/admin/report?from=2025-12-01&to=2025-12-31";
    private Result post(Client client,String path,Object body) throws Exception {
        return client.command("/admin/"+path,UUID.randomUUID(),null,body);
    }
    private Map<String,Object> payment(String kind,String id,int version,String amount,String day) {
        return Map.of("kind",kind,"id",id,"version",version,"amount",amount,"method","Bonifico","paidOn",day);
    }
    private JsonNode report(Client client,String patient,String from,String to) throws Exception {
        return client.get("/admin/report?from="+from+"&to="+to+"&patientId="+patient);
    }
    private void totals(JsonNode report,String due,String paid,String left) {
        assertEquals(due,report.at("/totals/due").asString());
        assertEquals(paid,report.at("/totals/collected").asString());
        assertEquals(left,report.at("/totals/outstanding").asString());
    }
    @Test
    void monthlyDebtAndCashCrossYearWithCorrectionsRetriesAndIsolation() throws Exception {
        var group=center.command("/group-schedules",UUID.randomUUID(),null,Map.of("name","Posturale amministrazione","capacity",2,
                "roomId",center.resource("ROOM",0),"therapistId",center.resource("THERAPIST",0),"durationMinutes",60,
                "slots",List.of(Map.of("weekday",2,"starts","17:00")))).expect(200).get("id").asString();
        var patient=center.options.at("/patients/0/id").asString();
        var id=center.command("/subscriptions",UUID.randomUUID(),null,Map.of("scheduleId",group,"patientId",patient,
                "registeredOn","2025-11-18")).expect(200).get("id").asString();
        var terms=Map.of("subscriptionId",id,"amount","100.00","terms","Quota mensile concordata","dueOn","2025-12-20");
        assertTrue(center.get(REPORT).at("/positions/0/amountDue").isNull());
        solo.command("/admin/obligations",UUID.randomUUID(),null,terms).expect(403);
        var initial=compete(()->post(center,"obligations",terms),()->post(center,"obligations",terms));
        assertEquals(List.of(200,409),initial.stream().map(Result::code).sorted().toList());
        var pay=payment("SUBSCRIPTION",id,1,"60","2026-01-05");
        var key=UUID.randomUUID();
        var race=compete(()->center.command("/admin/payments",key,null,pay),()->center.command("/admin/payments",key,null,pay));
        var receipt=race.getFirst().expect(200);
        assertEquals(receipt,race.getLast().expect(200));
        center.command("/admin/payments",key,null,payment("SUBSCRIPTION",id,1,"61","2026-01-05")).expect(409);
        post(center,"payments",payment("SUBSCRIPTION",id,2,"41","2025-12-28")).expect(400);
        var correct=Map.of("kind","SUBSCRIPTION","id",id,"version",2,"paymentId",receipt.get("id").asString(),"amount","50","reason","Importo verificato");
        solo.command("/admin/corrections",key,null,correct).expect(404);
        var corrected=center.command("/admin/corrections",key,null,correct).expect(200);
        assertEquals(corrected,center.command("/admin/corrections",key,null,correct).expect(200));
        var lower=new HashMap<String,Object>(Map.of("kind","SUBSCRIPTION","id",id,"version",3,"amount","49","reason","Ricalcolo"));
        post(center,"corrections",lower).expect(409);
        lower.put("amount","90");
        var dueRace=compete(()->post(center,"corrections",lower),()->post(center,"corrections",lower));
        assertEquals(List.of(200,409),dueRace.stream().map(Result::code).sorted().toList());
        var december=report(center,patient,"2025-12-01","2025-12-31");
        totals(december,"90.00","0.00","40.00");
        var january=report(center,patient,"2026-01-05","2026-01-05");
        totals(january,"0.00","50.00","0.00");
        assertEquals("100.00",december.at("/positions/0/originalDue").asString());
        assertEquals("2025-12-20",december.at("/positions/0/dueOn").asString());
        assertEquals(2,january.get("corrections").size());
        assertEquals("centro.demo",january.at("/corrections/0/actor").asString());
        assertEquals("60.00",january.at("/corrections/0/previousAmount").asString());
        assertEquals("50.00",january.at("/corrections/0/newAmount").asString());
        totals(report(center,center.options.at("/patients/1/id").asString(),"2025-12-01","2026-01-31"),"0.00","0.00","0.00");
        solo.send(HttpRequest.newBuilder(URI.create(origin+"/api/v1"+REPORT+"&patientId="+patient)).GET()).expect(404);
        assertEquals(0,solo.get(REPORT).get("positions").size());
        try (var c=DriverManager.getConnection(db.getJdbcUrl(),"riabil_runtime","runtime-demo");
             var scope=c.prepareStatement("SELECT set_config('riabil.org_id',?,true)");var q=c.createStatement()) {
            c.setAutoCommit(false);
            for(var client:List.of(solo,center)) {
                scope.setString(1,client.get("/catalog").at("/organization/id").asString()); scope.execute();
                try(var rows=q.executeQuery("SELECT count(*) FROM billing_correction WHERE subscription_id='"+UUID.fromString(id)+"'")) {
                    assertTrue(rows.next());assertEquals(client==center?1:0,rows.getInt(1));
                }
                c.commit();
            }
        }
    }

    @Test
    void correctedVisitCanBeSettledAgainFromAgendaWithCurrentResidual() throws Exception {
        var day="2025-02-03";
        var id=solo.book(solo.booking(day+"T09:00",0,0,-1,-1)).expect(201).get("id").asString();
        solo.post("/"+id+"/performance",UUID.randomUUID(),1,Map.of("performedAt",day+"T09:05","therapistId",solo.resource("THERAPIST",0),
                "actualMinutes",50,"amountDue","75")).expect(200);
        var received=solo.command("/payments",UUID.randomUUID(),2,Map.of("chargeId",id,"currency","EUR","amount","75",
                "paidOn",day,"method","Carta")).expect(200).get("paymentId").asString();
        var correction=Map.of("kind","VISIT","id",id,"version",2,"paymentId",received,"amount","0","reason","Incasso imputato per errore");
        post(solo,"corrections",correction).expect(200);
        var row=solo.day(day).get(0);
        assertTrue(row.get("paidOn").isNull());
        assertEquals("75.00",row.get("remaining").asString());
        post(solo,"payments",payment("VISIT",id,3,"25","2025-02-04")).expect(200);
        var finalPay=Map.of("chargeId",id,"currency","EUR","amount","50.00","paidOn","2025-02-05","method","Bonifico");
        solo.command("/payments",UUID.randomUUID(),4,finalPay).expect(412);
        solo.command("/payments",UUID.randomUUID(),5,finalPay).expect(200);
        var report=report(solo,solo.options.at("/patients/0/id").asString(),day,"2025-02-05");
        totals(report,"75.00","75.00","0.00");
        assertEquals(3,report.get("payments").size());
        assertEquals("75.00",solo.day(day).get(0).get("amountPaid").asString());
        assertEquals("2025-02-05",solo.day(day).get(0).get("paidOn").asString());
    }
}
