package it.riabilapp.groups;

import it.riabilapp.identity.OrganizationContext;
import java.nio.charset.StandardCharsets;
import java.time.*;
import java.util.List;
import java.util.UUID;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Isolation;
import org.springframework.transaction.annotation.Transactional;
import tools.jackson.databind.ObjectMapper;
import static it.riabilapp.groups.GroupCommands.*;

@Service
class AttendanceCorrections {
    record Change(String status,String reason,UUID preview) {}
    record Keep(String reason) {}
    record Case(UUID id,UUID participationId,String patient,String groupName,LocalDate sessionDate,String beforeStatus,String requestedStatus,
                String state,String actor,String reason,OffsetDateTime createdAt,String closedBy,String resolution,String effect) {}
    record Offer(UUID id,int sequenceNo,String groupName,OffsetDateTime startsAt,String state,String participationStatus) {}
    record Conflict(UUID eventId,String label,OffsetDateTime startsAt) {}
    record Preview(UUID token,UUID caseId,String beforeStatus,String requestedStatus,UUID rightId,String rightState,List<Offer> offers,
                   List<Conflict> conflicts,String action,String effect) {}
    private record Current(String status,boolean cancelled,boolean finished,UUID rightId,String rightState,String rightReason,boolean expired,
                           UUID offerId,Integer attempt,OffsetDateTime reentryAt,int revisions,UUID caseId,String pendingStatus,boolean relatedReview) {}
    private record Target(UUID id,Object data) {}
    private final JdbcClient db;
    private final GroupCommands commands;
    private final OrganizationContext orgs;
    private final ObjectMapper json;
    AttendanceCorrections(JdbcClient db,GroupCommands commands,OrganizationContext orgs,ObjectMapper json) {
        this.db=db;this.commands=commands;this.orgs=orgs;this.json=json;
    }

    @Transactional(readOnly=true,isolation=Isolation.REPEATABLE_READ)
    public List<Case> cases(String actor) {
        center(orgs.open(actor));
        return db.sql("""
                SELECT c.id,p.id AS participation_id,a.name AS patient,g.name AS group_name,s.session_date,
                    c.before_status,c.requested_status,c.state,c.actor,c.reason,c.created_at,c.closed_by,c.resolution,c.impact->>'effect' AS effect
                FROM attendance_correction c JOIN group_participation p ON (p.org_id,p.id)=(c.org_id,c.participation_id)
                JOIN patient a ON (a.org_id,a.id)=(p.org_id,p.patient_id) JOIN group_session s ON (s.org_id,s.id)=(p.org_id,p.session_id)
                JOIN group_schedule g ON (g.org_id,g.id)=(s.org_id,s.schedule_id)
                WHERE c.org_id=current_org() ORDER BY (c.state='REVIEW') DESC,c.created_at DESC,c.id
                """).query(Case.class).list();
    }
    @Transactional(readOnly=true,isolation=Isolation.REPEATABLE_READ)
    public Preview preview(String actor,UUID id,String status) {
        center(orgs.open(actor));return inspect(id,status);
    }

    private Preview inspect(UUID id,String status) {
        var current=db.sql("""
                SELECT p.status,s.cancelled,s.ends_at<=CASE WHEN o.id IS NULL THEN now() ELSE coalesce(clock.simulated_at,now()) END AS finished,
                    r.id AS right_id,r.state AS right_state,r.reason AS right_reason,
                    coalesce(r.expires_at<=coalesce(clock.simulated_at,now()),false) AS expired,
                    o.id AS offer_id,o.attempt,r.reentry_at,
                    (SELECT count(*) FROM attendance_correction c WHERE (c.org_id,c.participation_id)=(p.org_id,p.id)) AS revisions,
                    pending.id AS case_id,pending.requested_status AS pending_status,
                    EXISTS(SELECT FROM attendance_correction other WHERE (other.org_id,other.right_id)=(r.org_id,r.id)
                        AND other.participation_id<>p.id AND other.state='REVIEW') AS related_review
                FROM group_participation p JOIN group_session s ON (s.org_id,s.id)=(p.org_id,p.session_id)
                LEFT JOIN recovery_offer o ON (o.org_id,o.id)=(p.org_id,p.recovery_offer_id)
                LEFT JOIN recovery_right r ON r.org_id=p.org_id AND (r.id=o.right_id OR (o.id IS NULL AND r.origin_id=p.id AND r.state<>'WITHDRAWN'))
                LEFT JOIN recovery_simulator_clock clock ON clock.org_id=p.org_id
                LEFT JOIN attendance_correction pending ON (pending.org_id,pending.participation_id)=(p.org_id,p.id) AND pending.state='REVIEW'
                WHERE p.org_id=current_org() AND p.id=?
                """).param(id).query(Current.class).optional().orElseThrow(GroupCommands::unavailable);
        if (current.cancelled() || !List.of("PRESENT","ABSENT").contains(current.status()))
            throw conflict("Seleziona un esito registrato su una seduta attiva.");
        if (current.relatedReview()) throw conflict("Una pratica aperta riguarda lo stesso diritto. Consultala in Gestione quotidiana.");
        if (current.caseId()!=null && !current.pendingStatus().equals(status)) throw conflict("È già aperta una pratica per un altro esito.");
        if (status==null || current.status().equals(status) || !(current.finished()?List.of("PRESENT","ABSENT"):List.of("EXPECTED")).contains(status))
            throw invalid("L’esito richiesto non è applicabile alla seduta.");
        List<Offer> offers=current.rightId()==null?List.of():db.sql("""
                SELECT o.id,o.sequence_no,g.name AS group_name,s.starts_at,o.state,p.status AS participation_status
                FROM recovery_offer o JOIN group_session s ON (s.org_id,s.id)=(o.org_id,o.session_id)
                JOIN group_schedule g ON (g.org_id,g.id)=(s.org_id,s.schedule_id)
                JOIN group_participation p ON (p.org_id,p.recovery_offer_id)=(o.org_id,o.id)
                WHERE o.org_id=current_org() AND o.right_id=? ORDER BY o.sequence_no
                """).param(current.rightId()).query(Offer.class).list();
        List<Conflict> conflicts=status.equals("ABSENT")?List.of():db.sql("""
                SELECT q.id AS event_id,a.name AS label,lower(q.occupied) AS starts_at FROM group_participation p
                JOIN group_participation q ON q.org_id=p.org_id AND q.id<>p.id AND q.status NOT IN ('ABSENT','RELEASED')
                    AND ((q.session_id=p.session_id AND q.seat_no=p.seat_no) OR (q.patient_id=p.patient_id AND q.occupied && p.occupied))
                JOIN patient a ON (a.org_id,a.id)=(q.org_id,q.patient_id) WHERE p.org_id=current_org() AND p.id=:id
                UNION ALL SELECT a.id,'Visita individuale',a.starts_at FROM group_participation p JOIN appointment a ON a.org_id=p.org_id
                    AND a.patient_id=p.patient_id AND a.status<>'CANCELLED' AND tstzrange(a.starts_at,a.ends_at,'[)') && p.occupied
                WHERE p.org_id=current_org() AND p.id=:id ORDER BY starts_at,event_id
                """).param("id",id).query(Conflict.class).list();
        String action="APPLY", effect;
        if (!conflicts.isEmpty()) {
            action="REVIEW";effect="Il posto o l’intervallo è già assegnato. Occorre verificare gli impegni elencati.";
        } else if (current.rightId()==null) {
            effect=status.equals("ABSENT")?"Il posto sarà liberato. L’assenza personale può essere comunicata dal registro.":"Il posto tornerà occupato dal partecipante.";
        } else if (current.offerId()==null && offers.isEmpty() && "WAITING".equals(current.rightState()) && !current.expired()) {
            effect="La rettifica ritirerà dalla coda il diritto ancora senza proposte e ripristinerà il posto.";
        } else if (current.offerId()==null) {
            action="REVIEW";effect="L’assenza ha generato un diritto. Occorre decidere il trattamento del diritto e delle sue eventuali proposte.";
        } else if (current.expired() || offers.isEmpty() || !current.offerId().equals(offers.getLast().id())
                || !"ACCEPTED".equals(offers.getLast().state()) || !simpleRecovery(current,status)) {
            action="REVIEW";effect="La scadenza, una proposta successiva o lo stato del diritto richiedono una verifica.";
        } else if (status.equals("PRESENT")) {
            effect="La presenza soddisferà lo stesso diritto. La cronologia dei tentativi sarà conservata.";
        } else {
            effect=current.attempt()==1?"Il primo recupero mancato riporterà lo stesso diritto in coda con priorità di rientro."
                    :"L’ultimo recupero mancato chiuderà il diritto.";
        }
        var signature=json.writeValueAsString(List.of(id,status,current,offers,conflicts,action));
        return new Preview(UUID.nameUUIDFromBytes(signature.getBytes(StandardCharsets.UTF_8)),current.caseId(),current.status(),status,current.rightId(),
                current.rightState(),offers,conflicts,action,effect);
    }

    private static boolean simpleRecovery(Current c,String status) {
        if (status.equals("ABSENT")) return "SATISFIED".equals(c.rightState()) && (c.attempt()==2 || c.reentryAt()==null);
        return c.attempt()==1 ? "WAITING".equals(c.rightState()) : "LAST_RECOVERY_MISSED".equals(c.rightReason());
    }
    private static String motivation(String reason) {
        if(reason==null || reason.isBlank() || reason.strip().length()>250) throw invalid("Indica un motivo da 1 a 250 caratteri.");
        return reason.strip();
    }
    Result correct(String actor,UUID key,UUID id,Change change) {
        return commands.run(actor,key,"attendance-correction",new Target(id,change),org->{
            String reason=motivation(change.reason());
            var preview=inspect(id,change.status());
            if (!preview.token().equals(change.preview())) throw conflict("La situazione è cambiata. Rileggi l’anteprima.");
            boolean apply=preview.action().equals("APPLY");
            if (preview.caseId()!=null && !apply) throw conflict("La pratica è ancora da verificare.");
            if (apply) {
                db.sql("UPDATE group_participation SET status=? WHERE org_id=current_org() AND id=?").params(change.status(),id).update();
                if(preview.rightId()!=null) {
                    if(preview.offers().isEmpty()) {
                        db.sql("UPDATE recovery_right SET state='WITHDRAWN' WHERE org_id=current_org() AND id=?")
                                .param(preview.rightId()).update();
                    } else correctRecovery(id,preview.rightId(),change.status());
                }
            }
            if (preview.caseId()!=null) {
                db.sql("""
                        UPDATE attendance_correction SET state='APPLIED',closed_by=?,closed_at=now(),resolution=?,resolution_impact=CAST(? AS jsonb)
                        WHERE org_id=current_org() AND id=?
                        """).params(actor,reason,json.writeValueAsString(preview),preview.caseId()).update();
                return new Result(preview.caseId(),1);
            }
            var caseId=UUID.randomUUID();
            db.sql("""
                    INSERT INTO attendance_correction(org_id,id,participation_id,right_id,before_status,requested_status,reason,actor,state,impact)
                    VALUES(current_org(),:case,:id,:right,:before,:after,:reason,:actor,:state,CAST(:impact AS jsonb))
                    """).param("case",caseId).param("id",id).param("right",preview.rightId()).param("before",preview.beforeStatus())
                    .param("after",change.status()).param("reason",reason).param("actor",actor).param("state",apply?"APPLIED":"REVIEW")
                    .param("impact",json.writeValueAsString(preview)).update();
            return new Result(caseId,1);
        });
    }
    private void correctRecovery(UUID participation,UUID right,String status) {
        if ("PRESENT".equals(status)) {
            db.sql("UPDATE recovery_right SET state='SATISFIED',reason=NULL WHERE org_id=current_org() AND id=?").param(right).update();
        } else {
            db.sql("""
                    UPDATE recovery_right r SET state=CASE WHEN o.attempt=1 THEN 'WAITING' ELSE 'FORFEITED' END,
                    reason=CASE WHEN o.attempt=2 THEN 'LAST_RECOVERY_MISSED' END,
                    reentry_at=CASE WHEN o.attempt=1 THEN t.at ELSE r.reentry_at END,
                    priority_at=CASE WHEN o.attempt=1 THEN t.at ELSE r.priority_at END
                    FROM group_participation p JOIN recovery_offer o ON (o.org_id,o.id)=(p.org_id,p.recovery_offer_id)
                    CROSS JOIN (SELECT coalesce((SELECT simulated_at FROM recovery_simulator_clock WHERE org_id=current_org()),now()) AS at) t
                    WHERE p.org_id=current_org() AND p.id=? AND (r.org_id,r.id)=(o.org_id,o.right_id)
                    """).param(participation).update();
        }
    }
    Result keep(String actor,UUID key,UUID id,Keep input) {
        return commands.run(actor,key,"attendance-keep",new Target(id,input),org->{
            int count=db.sql("""
                    UPDATE attendance_correction SET state='KEPT',closed_by=?,closed_at=now(),resolution=?
                    WHERE org_id=current_org() AND id=? AND state='REVIEW'
                    """).params(actor,motivation(input.reason()),id).update();
            if(count==0) throw conflict("La pratica non è aperta.");
            return new Result(id,1);
        });
    }
}
