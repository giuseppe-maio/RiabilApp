package it.riabilapp.daily;

import com.fasterxml.jackson.annotation.JsonInclude;
import it.riabilapp.groups.GroupCommands;
import it.riabilapp.groups.GroupCommands.Result;
import it.riabilapp.identity.OrganizationContext;
import java.time.*;
import java.util.List;
import java.util.UUID;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Isolation;
import org.springframework.transaction.annotation.Transactional;
import static it.riabilapp.groups.GroupCommands.*;

@Service
class DailyDirectory {
    record Patient(UUID id,String name,String phone,String homeLocation,boolean active,int version,LocalDate availableFrom,
                   String availabilityQuality,LocalDate unavailableFrom,LocalDate unavailableThrough,String endQuality) {}
    record Resource(UUID id,String name,String kind,LocalTime opensAt,LocalTime closesAt,Integer capacity,boolean active,int version) {}
    record Block(UUID id,UUID resourceId,OffsetDateTime startsAt,OffsetDateTime endsAt,String reason) {}
    record Impact(UUID subjectId,UUID eventId,String label,OffsetDateTime startsAt,String kind) {}
    record Window(int weekday,String kind,LocalTime starts,LocalTime ends) {}
    record PatientWindow(UUID patientId,int weekday,String kind,LocalTime starts,LocalTime ends) {}
    record Directory(String timezone,List<Patient> patients,List<Resource> resources,List<Block> blocks,List<Impact> impacts,List<PatientWindow> recoveryWindows) {}
    // Omit absent new fields from the command fingerprint so pre-V14 retries still match.
    record PatientEdit(int version,String name,String phone,String homeLocation,Boolean active,LocalDate availableFrom,String availabilityQuality,
                       LocalDate unavailableFrom,LocalDate unavailableThrough,String endQuality,
                       @JsonInclude(JsonInclude.Include.NON_NULL) List<Window> recoveryWindows) {}
    record ResourceEdit(int version,String name,String kind,LocalTime opensAt,LocalTime closesAt,Integer capacity,Boolean active) {}
    record BlockEdit(int version,LocalDateTime start,LocalDateTime end,String reason) {}
    private record Target(UUID id,Object body) {}

    private final JdbcClient db;
    private final OrganizationContext orgs;
    private final GroupCommands commands;
    DailyDirectory(JdbcClient db,OrganizationContext orgs,GroupCommands commands) { this.db=db;this.orgs=orgs;this.commands=commands; }

    @Transactional(readOnly=true,isolation=Isolation.REPEATABLE_READ)
    public Directory read(String actor) {
        var org=orgs.open(actor);
        var patients=db.sql("""
                SELECT id,name,phone,home_location,active,version,available_from,availability_quality,unavailable_from,unavailable_through,end_quality
                FROM patient WHERE org_id=current_org() ORDER BY name,id
                """).query(Patient.class).list();
        var resources=db.sql("""
                SELECT id,name,kind,opens_at,closes_at,group_capacity AS capacity,active,version
                FROM schedule_resource WHERE org_id=current_org() ORDER BY kind,name,id
                """).query(Resource.class).list();
        var blocks=db.sql("""
                SELECT id,resource_id,starts_at,ends_at,reason FROM resource_block
                WHERE org_id=current_org() AND NOT revoked ORDER BY starts_at,id
                """).query(Block.class).list();
        var impacts=db.sql("""
                SELECT p.id AS subject_id,a.id AS event_id,p.name AS label,a.starts_at,'Visita individuale' AS kind
                FROM patient p JOIN appointment a ON (a.org_id,a.patient_id)=(p.org_id,p.id)
                JOIN service_definition svc ON (svc.org_id,svc.id)=(a.org_id,a.service_id)
                WHERE p.org_id=current_org() AND a.status='BOOKED' AND a.ends_at>now()
                AND (NOT patient_available(p,(a.starts_at AT TIME ZONE :zone)::date) OR
                     (svc.location_kind='HOME' AND a.place IS DISTINCT FROM p.home_location))
                UNION ALL
                SELECT p.id,s.id,g.name,s.starts_at,'Partecipazione di gruppo' FROM group_participation gp
                JOIN patient p ON (p.org_id,p.id)=(gp.org_id,gp.patient_id)
                JOIN group_session s ON (s.org_id,s.id)=(gp.org_id,gp.session_id)
                JOIN group_schedule g ON (g.org_id,g.id)=(s.org_id,s.schedule_id)
                WHERE p.org_id=current_org() AND gp.status IN ('EXPECTED','HELD') AND s.ends_at>now()
                  AND (NOT patient_available(p,s.session_date) OR (gp.recovery_offer_id IS NOT NULL AND
                       EXISTS (SELECT FROM recovery_times(p.id,s) t WHERE t.outside_hours OR t.blocked)))
                UNION ALL
                SELECT r.id,coalesce(a.id,s.id),coalesce(g.name,p.name),lower(x.occupied),'Impegno della risorsa'
                FROM resource_allocation x JOIN schedule_resource r ON (r.org_id,r.id)=(x.org_id,x.resource_id)
                LEFT JOIN group_session s ON (s.org_id,s.id)=(x.org_id,x.session_id)
                LEFT JOIN group_schedule g ON (g.org_id,g.id)=(s.org_id,s.schedule_id)
                LEFT JOIN appointment a ON (a.org_id,a.id)=(x.org_id,x.appointment_id)
                LEFT JOIN patient p ON (p.org_id,p.id)=(a.org_id,a.patient_id)
                WHERE x.org_id=current_org() AND x.active AND upper(x.occupied)>now() AND (s.id IS NOT NULL OR a.status='BOOKED')
                AND NOT resource_available(r,lower(x.occupied),upper(x.occupied),:zone,CASE WHEN r.kind='ROOM' THEN s.capacity END)
                ORDER BY starts_at,event_id,subject_id
                """).param("zone",org.timezone()).query(Impact.class).list();
        var windows=db.sql("""
                SELECT patient_id,weekday,kind,starts,ends FROM recovery_window
                WHERE org_id=current_org() ORDER BY patient_id,weekday,starts,ends,kind
                """).query(PatientWindow.class).list();
        return new Directory(org.timezone(),patients,resources,blocks,impacts,windows);
    }

    private static String optional(String value,int max) {
        if (value==null || value.isBlank()) return null;
        if (value.strip().length()>max) throw invalid("Testo troppo lungo.");
        return value.strip();
    }
    private static String required(String value,int max) {
        String text=optional(value,max);
        if (text==null) throw invalid("Completa i campi obbligatori.");
        return text;
    }
    private static void quality(LocalDate date,String kind) {
        if (date==null ? kind!=null : !("CERTAIN".equals(kind)||"ESTIMATED".equals(kind)))
            throw invalid("Indica se la data è certa o stimata.");
    }
    private static void saved(int count) {
        if (count!=1) throw conflict("Scheda cambiata o non disponibile. Aggiorna i dati e verifica le modifiche.");
    }

    Result patient(String actor,UUID key,UUID id,PatientEdit edit) {
        return commands.runForOrganization(actor,key,"daily-patient",new Target(id,edit),org->{
            String name=required(edit.name(),120);
            quality(edit.availableFrom(),edit.availabilityQuality()); quality(edit.unavailableThrough(),edit.endQuality());
            if (edit.active()==null || (edit.unavailableThrough()!=null &&
                    (edit.unavailableFrom()==null || edit.unavailableThrough().isBefore(edit.unavailableFrom()))))
                throw invalid("Verifica stato e periodo di indisponibilità.");
            String sql=edit.version()==0 ? """
                    INSERT INTO patient(org_id,id,name,phone,home_location,active,available_from,availability_quality,unavailable_from,unavailable_through,end_quality)
                    VALUES(current_org(),:id,:name,:phone,:home,:active,:first,:q,:start,:end,:eq) ON CONFLICT DO NOTHING
                    """ : """
                    UPDATE patient SET name=:name,phone=:phone,home_location=:home,active=:active,available_from=:first,
                    availability_quality=:q,unavailable_from=:start,unavailable_through=:end,end_quality=:eq,version=version+1
                    WHERE org_id=current_org() AND id=:id AND version=:v
                    """;
            var query=db.sql(sql).param("id",id).param("name",name).param("phone",optional(edit.phone(),80))
                    .param("home",optional(edit.homeLocation(),250)).param("active",edit.active()).param("first",edit.availableFrom())
                    .param("q",edit.availabilityQuality()).param("start",edit.unavailableFrom()).param("end",edit.unavailableThrough()).param("eq",edit.endQuality());
            saved((edit.version()==0?query:query.param("v",edit.version())).update());
            if (edit.recoveryWindows()!=null) {
                center(org);
                replaceWindows(id,edit.recoveryWindows());
            }
            return new Result(id,1);
        });
    }

    private void replaceWindows(UUID patient,List<Window> windows) {
        var unique=new java.util.HashSet<Window>();
        for (var w:windows) {
            if (w==null || w.weekday()<1 || w.weekday()>7 || !("AVAILABLE".equals(w.kind()) || "BLOCKED".equals(w.kind()))
                    || w.starts()==null || w.ends()==null || !w.starts().isBefore(w.ends())
                    || !w.starts().equals(w.starts().withSecond(0).withNano(0))
                    || !w.ends().equals(w.ends().withSecond(0).withNano(0)) || !unique.add(w))
                throw invalid("Verifica giorno e orari delle fasce di recupero. Evita duplicati e indica la fine dopo l’inizio.");
        }
        db.sql("DELETE FROM recovery_window WHERE org_id=current_org() AND patient_id=?").param(patient).update();
        for (var w:windows)
            db.sql("INSERT INTO recovery_window(org_id,patient_id,weekday,kind,starts,ends) VALUES(current_org(),?,?,?,?,?)")
                    .params(patient,w.weekday(),w.kind(),w.starts(),w.ends()).update();
    }

    Result resource(String actor,UUID key,UUID id,ResourceEdit edit) {
        return commands.runForOrganization(actor,key,"daily-resource",new Target(id,edit),org->{
            String name=required(edit.name(),120), kind=edit.kind();
            if (kind==null || !List.of("THERAPIST","ROOM","MACHINE").contains(kind) || edit.active()==null ||
                    edit.opensAt()==null || edit.closesAt()==null || !edit.opensAt().isBefore(edit.closesAt()) ||
                    (edit.capacity()!=null && (!kind.equals("ROOM") || edit.capacity()<1)))
                throw invalid("Verifica categoria, capienza e orari della risorsa.");
            if (edit.version()==0 && (!org.profile().equals("CENTER") || kind.equals("THERAPIST")))
                throw invalid("Il centro può aggiungere stanze e macchinari. I terapisti provengono dall’organico.");
            String sql=edit.version()==0 ? """
                    INSERT INTO schedule_resource(org_id,id,name,kind,opens_at,closes_at,group_capacity,active)
                    VALUES(current_org(),:id,:name,:kind,:opens,:closes,:cap,:active) ON CONFLICT DO NOTHING
                    """ : """
                    UPDATE schedule_resource SET name=:name,opens_at=:opens,closes_at=:closes,group_capacity=:cap,active=:active,version=version+1
                    WHERE org_id=current_org() AND id=:id AND version=:v AND kind=:kind
                    """;
            var query=db.sql(sql).param("id",id).param("kind",kind).param("name",name).param("opens",edit.opensAt())
                    .param("closes",edit.closesAt()).param("cap",edit.capacity()).param("active",edit.active());
            saved((edit.version()==0?query:query.param("v",edit.version())).update());
            return new Result(id,1);
        });
    }

    private OffsetDateTime at(LocalDateTime value,String zone) {
        if(value==null) throw invalid("Indica inizio e fine dell’intervallo.");
        var offsets=ZoneId.of(zone).getRules().getValidOffsets(value);
        if(offsets.size()!=1) throw invalid("Orario locale ambiguo o inesistente.");
        return value.atOffset(offsets.getFirst());
    }
    Result block(String actor,UUID key,UUID resourceId,BlockEdit edit) {
        return commands.runForOrganization(actor,key,"daily-block",new Target(resourceId,edit),org->{
            var start=at(edit.start(),org.timezone()); var end=at(edit.end(),org.timezone());
            if(!end.isAfter(start)) throw invalid("La fine deve seguire l’inizio.");
            saved(db.sql("UPDATE schedule_resource SET version=version+1 WHERE org_id=current_org() AND id=? AND version=?")
                    .params(resourceId,edit.version()).update());
            var id=UUID.randomUUID();
            db.sql("INSERT INTO resource_block(org_id,id,resource_id,starts_at,ends_at,reason) VALUES(current_org(),?,?,?,?,?)")
                    .params(id,resourceId,start,end,required(edit.reason(),250)).update();
            return new Result(id,1);
        });
    }
    Result revoke(String actor,UUID key,UUID id) {
        return commands.runForOrganization(actor,key,"daily-revoke",id,org->{
            var resource=db.sql("SELECT resource_id FROM resource_block WHERE org_id=current_org() AND id=?")
                    .param(id).query(UUID.class).optional().orElseThrow(GroupCommands::unavailable);
            int n=db.sql("UPDATE resource_block SET revoked=true WHERE org_id=current_org() AND id=? AND NOT revoked").param(id).update();
            if(n>0) db.sql("UPDATE schedule_resource SET version=version+1 WHERE org_id=current_org() AND id=?").param(resource).update();
            return new Result(id,n);
        });
    }
}
