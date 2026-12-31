package it.riabilapp.recovery;

import it.riabilapp.groups.GroupCommands;
import it.riabilapp.groups.GroupCommands.Result;
import java.time.OffsetDateTime;
import java.time.ZoneId;
import java.util.Set;
import java.util.UUID;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Service;
import static it.riabilapp.groups.GroupCommands.*;

@Service
class ManualContacts {
    record Start(Integer permissionVersion, Integer attempts) {}
    record Finish(String outcome, String reason) {}
    private record Target(UUID id, Object input) {}
    private record Permission(UUID id, int version, String recipient) {}
    private record Pending(UUID offerId, UUID permissionId, String actor, OffsetDateTime reviewAt, OffsetDateTime flaggedAt) {}

    private final JdbcClient db;
    private final GroupCommands commands;
    private final RecoveryLifecycle life;
    private final RecoveryPolicies policies;
    private final RecoveryService service;
    private final ContactLog contacts;

    ManualContacts(JdbcClient db,GroupCommands commands,RecoveryLifecycle life,RecoveryPolicies policies,
                   RecoveryService service,ContactLog contacts) {
        this.db=db;
        this.commands=commands;
        this.life=life;
        this.policies=policies;
        this.service=service;
        this.contacts=contacts;
    }

    private Permission permission(UUID offer) {
        return db.sql("""
                SELECT c.id,c.version,c.recipient FROM current_channel_permission c JOIN group_participation p
                  ON (p.org_id,p.patient_id)=(c.org_id,c.patient_id)
                WHERE c.org_id=current_org() AND p.recovery_offer_id=? AND c.channel='PHONE' AND c.allowed
                """).param(offer).query(Permission.class).optional().orElse(null);
    }

    private static void checkOffer(RecoveryLifecycle.Offer offer) {
        if (!"OPEN".equals(offer.state()) || "DELIVERED".equals(offer.delivery()) || offer.underReview() || !offer.available())
            throw conflict("Proposta chiusa, già comunicata o da verificare.");
        if ("UNKNOWN".equals(offer.delivery()))
            throw conflict("Verifica prima l’esito incerto del messaggio simulato.");
    }

    Result start(String actor, UUID key, UUID offerId, Start input) {
        return commands.run(actor,key,"manual-start",new Target(offerId,input),org -> {
            var now=life.now();
            life.sweep(now,false);
            var offer=life.offer(offerId);
            checkOffer(offer);
            Integer minutes=offer.policyId()==null?null:policies.byId(offer.policyId()).manualReviewMinutes();
            if (minutes==null) throw conflict("Coda telefonica non attiva per questa proposta.");
            var permission=permission(offerId);
            if (permission==null || !Integer.valueOf(permission.version()).equals(input.permissionVersion()))
                throw conflict("Permesso telefonico assente o modificato. Aggiorna la coda.");
            // A stale tab must not start another call after someone else has already finished one.
            int previous=db.sql("SELECT count(*) FROM manual_contact WHERE org_id=current_org() AND offer_id=?")
                    .param(offerId).query(Integer.class).single();
            if (contacts.pending(offerId) || !Integer.valueOf(previous).equals(input.attempts()))
                throw conflict("Contatto già preso in carico o modificato. Aggiorna la coda.");
            UUID id=UUID.randomUUID();
            db.sql("""
                    INSERT INTO manual_contact(org_id,id,offer_id,permission_id,actor,started_at,review_at)
                    VALUES(current_org(),?,?,?,?,?,?)
                    """).params(id,offerId,permission.id(),actor,now,now.plusMinutes(minutes)).update();
            return new Result(id,1);
        });
    }

    Result finish(String actor, UUID key, UUID id, Finish input) {
        return commands.run(actor,key,"manual-finish",new Target(id,input),org -> {
            var now=life.now();
            life.sweep(now,false);
            var pending=db.sql("""
                    SELECT offer_id,permission_id,actor,review_at,flagged_at FROM manual_contact
                    WHERE org_id=current_org() AND id=? AND outcome IS NULL
                    """).param(id).query(Pending.class).optional()
                    .orElseThrow(()->conflict("Contatto non disponibile o già verificato."));
            if (!actor.equals(pending.actor()) && pending.flaggedAt()==null && now.isBefore(pending.reviewAt()))
                throw conflict("Il contatto è in carico a un altro operatore.");
            String outcome=input.outcome();
            if ("UNCERTAIN".equals(outcome)) {
                int n=db.sql("UPDATE manual_contact SET flagged_at=? WHERE org_id=current_org() AND id=? AND flagged_at IS NULL")
                        .params(now,id).update();
                return new Result(id,n);
            }
            if (outcome==null || !Set.of("DELIVERED","NO_ANSWER","NOT_CONTACTED","ARCHIVED").contains(outcome))
                throw invalid("Indica un esito valido per la telefonata.");
            String reason=ContactLog.note(input.reason(),300,"Indica come hai verificato l’esito.");
            var offer=life.offer(pending.offerId());
            var permission=permission(offer.id());
            boolean unchanged=permission!=null && permission.id().equals(pending.permissionId());
            if ("DELIVERED".equals(outcome)) {
                checkOffer(offer);
                if (!unchanged) throw conflict("Il permesso è cambiato. Verifica il contatto prima di proseguire.");
                service.recordDelivery(actor,offer,ContactLog.Channel.PHONE,permission.recipient(),outcome,now,ZoneId.of(org.timezone()));
            }
            if ("ARCHIVED".equals(outcome) && "OPEN".equals(offer.state()))
                throw conflict("La proposta è ancora aperta. Verifica l’esito prima di chiudere il contatto.");
            db.sql("""
                    UPDATE manual_contact SET outcome=?,resolved_at=?,resolved_by=?,reason=?
                    WHERE org_id=current_org() AND id=? AND outcome IS NULL
                    """).params(outcome,now,actor,reason,id).update();
            return new Result(id,1);
        });
    }
}
