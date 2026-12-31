package it.riabilapp.recovery;

import it.riabilapp.groups.GroupCommands;
import it.riabilapp.groups.GroupCommands.Result;
import it.riabilapp.identity.OrganizationContext;
import java.time.*;
import java.util.List;
import java.util.Objects;
import java.util.UUID;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Isolation;
import org.springframework.transaction.annotation.Transactional;
import static it.riabilapp.groups.GroupCommands.*;

@Service
class RecoveryActions {
    record Waiver(UUID offerId, String reason, Boolean confirmed) {}
    private record WaiverTarget(UUID id, Waiver input) {}
    private record Right(String state, boolean enabled, UUID offerId, String reply, boolean underReview) {}
    record Period(UUID patientId, LocalDate starts, LocalDate ends, OffsetDateTime communicatedAt,
                  String reason, UUID policyId, List<UUID> origins) {}
    record Session(UUID id, String groupName, OffsetDateTime startsAt, LocalDate registeredOn) {}
    record Preview(UUID policyId, int version, List<Session> sessions) {}

    private final JdbcClient db;
    private final OrganizationContext organizations;
    private final GroupCommands commands;
    private final RecoveryLifecycle life;
    private final RecoveryService service;
    private final ContactLog contacts;
    private final RecoveryPolicies policies;

    RecoveryActions(JdbcClient db, OrganizationContext organizations, GroupCommands commands, RecoveryLifecycle life,
                    RecoveryService service, ContactLog contacts, RecoveryPolicies policies) {
        this.db=db;
        this.organizations=organizations;
        this.commands=commands;
        this.life=life;
        this.service=service;
        this.contacts=contacts;
        this.policies=policies;
    }

    Result waive(String actor, UUID key, UUID id, Waiver input) {
        return commands.run(actor,key,"recovery-waiver",new WaiverTarget(id,input),org -> {
            if (!Boolean.TRUE.equals(input.confirmed())) throw invalid("Conferma la rinuncia esplicita del paziente.");
            var reason=ContactLog.note(input.reason(),300,"Indica come hai acquisito la rinuncia.");
            var now=life.now();
            life.sweep(now,false);
            var right=db.sql("""
                    SELECT r.state,coalesce(pol.allow_waiver,false) AS enabled,o.id AS offer_id,o.reply,
                           EXISTS(SELECT FROM attendance_correction c WHERE (c.org_id,c.right_id)=(r.org_id,r.id)
                                  AND c.state='REVIEW') AS under_review
                    FROM recovery_right r LEFT JOIN recovery_policy pol ON (pol.org_id,pol.id)=(r.org_id,r.policy_id)
                    LEFT JOIN recovery_offer o ON (o.org_id,o.right_id)=(r.org_id,r.id) AND o.state='OPEN'
                    WHERE r.org_id=current_org() AND r.id=?
                    """).param(id).query(Right.class).optional().orElseThrow(GroupCommands::unavailable);
            if (!right.enabled() || right.underReview() || right.reply()!=null
                    || !Objects.equals(right.offerId(),input.offerId())
                    || !(right.state().equals("WAITING") || right.state().equals("OFFERED")))
                throw conflict("Rinuncia non consentita o diritto modificato. Aggiorna i dati.");
            if (right.offerId()!=null) {
                if (contacts.pending(right.offerId())) throw conflict("Verifica prima il contatto in corso.");
                db.sql("UPDATE recovery_offer SET state='WAIVED' WHERE org_id=current_org() AND id=?")
                        .param(right.offerId()).update();
                db.sql("UPDATE group_participation SET status='RELEASED' WHERE org_id=current_org() AND recovery_offer_id=? AND status='HELD'")
                        .param(right.offerId()).update();
            }
            db.sql("UPDATE recovery_right SET state='WAIVED' WHERE org_id=current_org() AND id=?").param(id).update();
            db.sql("""
                    INSERT INTO recovery_waiver(org_id,right_id,offer_id,actor,recorded_at,reason)
                    VALUES(current_org(),:right,:offer,:actor,:at,:reason)
                    """).param("right",id).param("offer",right.offerId()).param("actor",actor)
                    .param("at",now).param("reason",reason).update();
            return new Result(id,1);
        });
    }

    @Transactional(readOnly=true,isolation=Isolation.REPEATABLE_READ)
    public Preview preview(String actor, Period input) {
        var org=center(organizations.open(actor));
        return inspect(input,life.now(),ZoneId.of(org.timezone()));
    }

    private Preview inspect(Period p, OffsetDateTime now, ZoneId zone) {
        if (p.patientId()==null || p.starts()==null || p.ends()==null || p.ends().isBefore(p.starts())
                || p.communicatedAt()==null || p.communicatedAt().isAfter(now))
            throw invalid("Verifica paziente, periodo e data di comunicazione già avvenuta.");
        var today=now.atZoneSameInstant(zone).toLocalDate();
        var policy=policies.list().stream().filter(v->v.publishedAt()!=null && !v.effectiveFrom().isAfter(today))
                .max(java.util.Comparator.comparing(RecoveryPolicies.Policy::effectiveFrom))
                .filter(v->v.prolongedMinDays()!=null)
                .orElseThrow(()->conflict("Assenze prolungate non attive nel centro."));
        if (p.ends().toEpochDay()-p.starts().toEpochDay()+1<policy.prolongedMinDays())
            throw invalid("Il periodo deve comprendere almeno "+policy.prolongedMinDays()+" giorni.");
        if (db.sql("""
                SELECT EXISTS(SELECT FROM recovery_period WHERE org_id=current_org() AND patient_id=?
                              AND starts<=? AND ends>=?)
                """).params(p.patientId(),p.ends(),p.starts()).query(Boolean.class).single())
            throw conflict("Il periodo si sovrappone a un’assenza prolungata già registrata.");
        if (db.sql("""
                SELECT EXISTS(SELECT FROM group_participation p JOIN group_session s ON (s.org_id,s.id)=(p.org_id,p.session_id)
                    WHERE p.org_id=current_org() AND p.patient_id=? AND NOT s.cancelled AND s.session_date BETWEEN ? AND ?
                    AND (p.status='PRESENT' OR (p.recovery_offer_id IS NOT NULL AND p.status IN ('EXPECTED','HELD'))
                        OR EXISTS(SELECT FROM attendance_correction c WHERE (c.org_id,c.participation_id)=(p.org_id,p.id) AND c.state='REVIEW')))
                """).params(p.patientId(),p.starts(),p.ends()).query(Boolean.class).single())
            throw conflict("Il periodo include presenze, recuperi riservati o rettifiche aperte. Verifica prima il registro.");
        var sessions=db.sql("""
                SELECT p.id,g.name AS group_name,s.starts_at,sub.registered_on
                FROM group_participation p JOIN group_session s ON (s.org_id,s.id)=(p.org_id,p.session_id)
                JOIN group_schedule g ON (g.org_id,g.id)=(s.org_id,s.schedule_id)
                JOIN monthly_subscription sub ON (sub.org_id,sub.id)=(p.org_id,p.subscription_id)
                WHERE p.org_id=current_org() AND p.patient_id=? AND p.recovery_offer_id IS NULL
                    AND NOT s.cancelled AND s.session_date BETWEEN ? AND ? AND p.status='EXPECTED'
                ORDER BY s.starts_at,p.id
                """).params(p.patientId(),p.starts(),p.ends()).query(Session.class).list();
        if (sessions.isEmpty()) throw conflict("Nessuna seduta ordinaria in programma nel periodo.");
        if (sessions.stream().anyMatch(s->s.registeredOn().isAfter(p.communicatedAt().atZoneSameInstant(zone).toLocalDate())))
            throw invalid("La comunicazione precede la sottoscrizione di un abbonamento.");
        return new Preview(policy.id(),policy.version(),sessions);
    }

    Result register(String actor,UUID key,Period p) {
        return commands.run(actor,key,"prolonged-absence",p,org->{
            var reason=ContactLog.note(p.reason(),300,"Indica il motivo della registrazione.");
            var now=life.now();
            var zone=ZoneId.of(org.timezone());
            var preview=inspect(p,now,zone);
            var origins=preview.sessions().stream().map(Session::id).toList();
            if (!preview.policyId().equals(p.policyId()) || !origins.equals(p.origins()))
                throw conflict("Sedute o regole modificate. Verifica la nuova anteprima.");
            var id=UUID.randomUUID();
            db.sql("""
                    INSERT INTO recovery_period(org_id,id,patient_id,policy_id,starts,ends,origins,actor,recorded_at,communicated_at,reason)
                    VALUES(current_org(),?,?,?,?,?,CAST(? AS uuid[]),?,?,?,?)
                    """).params(id,p.patientId(),p.policyId(),p.starts(),p.ends(),origins.toArray(UUID[]::new),
                            actor,now,p.communicatedAt(),reason).update();
            var notice=new RecoveryService.Notice(p.communicatedAt(),null,null,null,null,null);
            for (var origin:origins) {
                if (service.recordAbsence(origin,notice,now,zone).affected()!=1)
                    throw conflict("Assenza già comunicata. Aggiorna l’anteprima.");
            }
            return new Result(id,origins.size());
        });
    }
}
