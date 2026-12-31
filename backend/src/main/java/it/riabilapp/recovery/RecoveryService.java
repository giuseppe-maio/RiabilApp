package it.riabilapp.recovery;

import it.riabilapp.groups.GroupCommands;
import it.riabilapp.groups.GroupCommands.Result;
import java.math.BigDecimal;
import java.time.*;
import java.util.UUID;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Service;
import static it.riabilapp.groups.GroupCommands.*;

@Service
class RecoveryService {
    record Notice(OffsetDateTime communicatedAt, LocalDate availableFrom, String quality, LocalDate unavailableFrom, LocalDate unavailableThrough, String endQuality) {}
    record Availability(LocalDate availableFrom, String quality, LocalDate unavailableFrom, LocalDate unavailableThrough, String endQuality) {}
    record Match(UUID sessionId, BigDecimal responseMinutes) {}
    record Transport(String outcome) {}
    record Reply(UUID token, String decision, Boolean defer) {}
    record Outcome(String status) {}
    record Advance(OffsetDateTime to) {}
    private record Target(UUID id,Object input) {}
    private record ExistingRight(UUID id,String state) {}
    private record Origin(String status, LocalDate monthStart, LocalDate registeredOn) {}
    private record Attempt(UUID rightId, int attempt, String status, OffsetDateTime endsAt, String rightState) {}

    private final JdbcClient jdbc;
    private final GroupCommands commands;
    private final RecoveryLifecycle life;
    private final RecoveryMatcher matcher;
    private final RecoveryPolicies policies;
    private final ContactLog contacts;
    RecoveryService(JdbcClient jdbc,GroupCommands commands,RecoveryLifecycle life,RecoveryMatcher matcher,RecoveryPolicies policies,ContactLog contacts) {
        this.jdbc=jdbc; this.commands=commands; this.life=life; this.matcher=matcher;this.policies=policies;this.contacts=contacts;
    }

    private static void validateAvailability(LocalDate date,String quality,LocalDate start,LocalDate end,String endQuality) {
        if ((date==null)!=(quality==null) || (quality!=null && !quality.equals("CERTAIN") && !quality.equals("ESTIMATED")))
            throw invalid("Specifica se la prima disponibilità indicata è certa o stimata.");
        if ((end==null)!=(endQuality==null) || (end!=null && (start==null || end.isBefore(start)
                || !("CERTAIN".equals(endQuality) || "ESTIMATED".equals(endQuality)))))
            throw invalid("Verifica inizio, fine e qualifica dell’indisponibilità.");
    }

    Result notice(String actor, UUID key, UUID id, Notice input) {
        return commands.run(actor,key,"personal-absence",new Target(id,input),
                org -> recordAbsence(id,input,life.now(),ZoneId.of(org.timezone())));
    }

    Result recordAbsence(UUID id, Notice input, OffsetDateTime now, ZoneId zone) {
        var origin=jdbc.sql("""
                SELECT p.status,s.month_start,s.registered_on FROM group_participation p JOIN monthly_subscription s
                ON (s.org_id,s.id)=(p.org_id,p.subscription_id)
                JOIN group_session origin ON (origin.org_id,origin.id)=(p.org_id,p.session_id) WHERE NOT origin.cancelled AND p.org_id=current_org() AND p.id=? AND p.recovery_offer_id IS NULL
                """).param(id).query(Origin.class).optional().orElseThrow(GroupCommands::unavailable);
        if ("PRESENT".equals(origin.status())) throw conflict("Presenza già registrata. È necessaria una rettifica.");
        var old=jdbc.sql("SELECT id,state FROM recovery_right WHERE org_id=current_org() AND origin_id=?").param(id).query(ExistingRight.class).optional();
        if (old.isPresent() && !old.get().state().equals("WITHDRAWN")) return new Result(old.get().id(),0);
        var communicated=input.communicatedAt();
        if (communicated==null || communicated.isAfter(now) || communicated.toInstant().isBefore(origin.registeredOn().atStartOfDay(zone).toInstant()))
            throw invalid("Indica una comunicazione già avvenuta, successiva alla sottoscrizione.");
        validateAvailability(input.availableFrom(),input.quality(),input.unavailableFrom(),input.unavailableThrough(),input.endQuality());
        var end=origin.monthStart().plusMonths(1).atStartOfDay(zone).toOffsetDateTime();
        var right=old.map(ExistingRight::id).orElseGet(UUID::randomUUID);
        jdbc.sql("UPDATE group_participation SET status='ABSENT' WHERE org_id=current_org() AND id=?").param(id).update();
        jdbc.sql("""
                INSERT INTO recovery_right(org_id,id,origin_id,communicated_at,recorded_at,priority_at,expires_at,state,reason,available_from,availability_quality,unavailable_from,unavailable_through,end_quality,policy_id)
                VALUES (current_org(),:right,:id,:at,:now,:at,:end,:state,:reason,:available,:quality,:from,:through,:endQuality,
                  (SELECT id FROM recovery_policy WHERE org_id=current_org() AND published_at IS NOT NULL AND effective_from<=:day ORDER BY effective_from DESC LIMIT 1))
                ON CONFLICT (org_id,origin_id) DO UPDATE SET communicated_at=excluded.communicated_at,recorded_at=excluded.recorded_at,
                policy_id=excluded.policy_id,priority_at=excluded.priority_at,state=excluded.state,reason=excluded.reason,available_from=excluded.available_from,
                availability_quality=excluded.availability_quality,unavailable_from=excluded.unavailable_from,
                unavailable_through=excluded.unavailable_through,end_quality=excluded.end_quality WHERE recovery_right.state='WITHDRAWN'
                """).param("day",now.atZoneSameInstant(zone).toLocalDate()).param("right",right).param("id",id).param("at",communicated).param("now",now).param("end",end)
                .param("state",now.isBefore(end)?"WAITING":"FORFEITED").param("reason",now.isBefore(end)?null:"SUBSCRIPTION_END")
                .param("available",input.availableFrom()).param("quality",input.quality())
                .param("from",input.unavailableFrom()).param("through",input.unavailableThrough()).param("endQuality",input.endQuality()).update();
        return new Result(right,1);
    }

    Result availability(String actor,UUID key,UUID id,Availability data) {
        return commands.run(actor,key,"recovery-availability",new Target(id,data),org -> {
            validateAvailability(data.availableFrom(),data.quality(),data.unavailableFrom(),data.unavailableThrough(),data.endQuality());
            int updated=jdbc.sql("""
                    UPDATE recovery_right SET available_from=:date,availability_quality=:quality,
                    unavailable_from=:from,unavailable_through=:through,end_quality=:endQuality
                    WHERE org_id=current_org() AND id=:id AND state IN ('WAITING','OFFERED')
                    """).param("date",data.availableFrom()).param("quality",data.quality()).param("from",data.unavailableFrom())
                    .param("through",data.unavailableThrough()).param("endQuality",data.endQuality()).param("id",id).update();
            if (updated==0) throw conflict("Diritto non disponibile per la verifica.");
            return new Result(id,1);
        });
    }

    Result match(String actor,UUID key,Match data) {
        return commands.run(actor,key,"recovery-match",data,org -> {
            int minutes;
            try {
                minutes=data.responseMinutes()==null?0:data.responseMinutes().intValueExact();
            } catch (ArithmeticException e) {
                throw invalid("Il termine deve essere un numero intero di minuti valido.");
            }
            if ((data.responseMinutes()!=null && minutes<1) || data.sessionId()==null)
                throw invalid("Scegli la seduta e indica un termine positivo per questa prova.");
            var now=life.now();
            life.sweep(now,true);
            matcher.requireSession(data.sessionId());
            UUID offer=matcher.match(data.sessionId(),minutes,now,null);
            return new Result(offer==null?data.sessionId():offer,offer==null?0:1);
        });
    }

    Result deliver(String actor,UUID key,UUID id,Transport input) {
        return deliver(actor,key,id,input,ContactLog.Channel.SIMULATOR);
    }

    Result deliver(String actor,UUID key,UUID id,Transport input,ContactLog.Channel channel) {
        return commands.run(actor,key,channel==ContactLog.Channel.SIMULATOR?"sim-delivery":"phone-delivery",new Target(id,input),org -> {
            var now=life.now();
            life.sweep(now,false);
            var offer=life.offer(id);
            if (!offer.state().equals("OPEN")) return new Result(id,0);
            if (offer.underReview() && !"DELIVERED".equals(offer.delivery())) throw conflict("Diritto in verifica per una rettifica.");
            var outcome=input.outcome();
            if (!"DELIVERED".equals(outcome) && !"UNKNOWN".equals(outcome) && !"FAILED".equals(outcome))
                throw invalid("Esito di trasporto non valido.");
            if ("DELIVERED".equals(offer.delivery())) return new Result(id,0);
            if (contacts.pending(id)) throw conflict("Un contatto è in corso. Verifica l’esito nella coda telefonica.");
            if (channel==ContactLog.Channel.PHONE && offer.policyId()!=null && policies.byId(offer.policyId()).manualReviewMinutes()!=null)
                throw conflict("Avvia il contatto dalla coda telefonica prima di registrare la consegna.");
            var recipient=contacts.authorized(id,channel);
            if (!offer.available()) throw conflict("La seduta o la disponibilità del paziente richiede verifica.");
            return recordDelivery(actor,offer,channel,recipient,outcome,now,ZoneId.of(org.timezone()));
        });
    }

    Result recordDelivery(String actor,RecoveryLifecycle.Offer offer,ContactLog.Channel channel,String recipient,
                          String outcome,OffsetDateTime now,ZoneId zone) {
        UUID id=offer.id();
        if ("DELIVERED".equals(outcome)) {
            var policy=offer.policyId()==null?null:policies.byId(offer.policyId());
            var deadline=RecoveryPolicies.evaluate(policy,offer.responseMinutes(),zone,now,offer.startsAt(),offer.expiresAt()).deadline();
            jdbc.sql("UPDATE recovery_offer SET delivery='DELIVERED',delivered_at=?,deadline=? WHERE org_id=current_org() AND id=?")
                    .params(now,deadline,id).update();
        } else {
            jdbc.sql("UPDATE recovery_offer SET delivery=? WHERE org_id=current_org() AND id=?").params(outcome,id).update();
        }
        contacts.event(id,channel,recipient,outcome,now,actor);
        return new Result(id,1);
    }

    Result receive(String actor,UUID key,UUID id,Reply input) {
        var result = commands.run(actor,key,"sim-reply",new Target(id,input),org -> {
            var o=life.offer(id);
            if (!o.replyToken().equals(input.token())) throw unavailable();
            var delivery=contacts.delivered(id);
            if (delivery!=null && !"SIMULATOR".equals(delivery.channel()))
                throw conflict("La proposta è stata comunicata per telefono. Registra la risposta assistita.");
            return applyReply(o,input.decision(),life.now(),Boolean.TRUE.equals(input.defer()),ContactLog.Channel.SIMULATOR,
                    delivery==null?"Simulatore precedente":delivery.recipient(),actor);
        });
        return timely(result);
    }

    Result phoneReply(String actor,UUID key,UUID id,String decision) {
        return timely(commands.run(actor,key,"phone-reply",new Target(id,decision),org->{
            var recipient=contacts.authorized(id,ContactLog.Channel.PHONE);
            return applyReply(life.offer(id),decision,life.now(),false,ContactLog.Channel.PHONE,recipient,actor);
        }));
    }

    private static Result timely(Result r) {
        if (r.affected()<0) throw conflict("Risposta ricevuta dopo il termine della proposta.");
        return r;
    }

    Result applyReply(RecoveryLifecycle.Offer o,String decision,OffsetDateTime received,boolean defer,
                      ContactLog.Channel channel,String recipient,String actor) {
        if (!"ACCEPT".equals(decision) && !"DECLINE".equals(decision)) throw invalid("Risposta non riconosciuta.");
        var id=o.id();
        if (!o.state().equals("OPEN")) {
            if (decision.equals(o.reply()) && ("ACCEPTED".equals(o.state()) || "DECLINED".equals(o.state()))) return new Result(id,0);
            throw conflict("La proposta è chiusa. La risposta non è applicabile.");
        }
        if (!"DELIVERED".equals(o.delivery())) throw conflict("Conferma prima la comunicazione al destinatario.");
        if (o.reply()!=null && !o.reply().equals(decision)) throw conflict("È già stata acquisita una risposta diversa.");
        if (o.reply()==null) {
            jdbc.sql("UPDATE recovery_offer SET reply=?,received_at=? WHERE org_id=current_org() AND id=?")
                    .params(decision,received,id).update();
            contacts.event(id,channel,recipient,decision,received,actor);
        }
        life.resolve(life.offer(id),life.now(),!defer);
        if (o.receivedAt()==null && !received.isBefore(o.deadline())) return new Result(id,-1);
        return new Result(id,o.reply()==null?1:0);
    }

    Result tick(String actor,UUID key,Advance advance) {
        return commands.run(actor,key,advance==null?"sim-process":"sim-clock",advance==null?"process":advance,org -> {
            var now=life.now();
            if (advance!=null) {
                if (advance.to()==null || advance.to().isBefore(now)) throw invalid("L’orologio dei recuperi può avanzare soltanto.");
                now=advance.to();
                jdbc.sql("""
                        INSERT INTO recovery_simulator_clock VALUES(current_org(),?)
                        ON CONFLICT (org_id) DO UPDATE SET simulated_at=excluded.simulated_at
                        """).param(now).update();
            }
            life.sweep(now,true);
            return new Result(org.id(),1);
        });
    }

    Result realtime(String actor,UUID key) {
        return commands.run(actor,key,"sim-realtime","resume",org -> {
            life.sweep(life.now(),true);
            boolean open=jdbc.sql("SELECT EXISTS(SELECT FROM recovery_right WHERE org_id=current_org() AND state IN ('WAITING','OFFERED','BOOKED','TO_RECONCILE'))")
                    .query(Boolean.class).single();
            if (open) throw conflict("Concludi i diritti aperti prima di tornare al tempo reale.");
            int reset=jdbc.sql("DELETE FROM recovery_simulator_clock WHERE org_id=current_org()").update();
            return new Result(org.id(),reset);
        });
    }

    Result attend(String actor,UUID key,UUID id,Outcome input) {
        return commands.run(actor,key,"recovery-attendance",new Target(id,input),org -> {
            var now=life.now();
            life.sweep(now,false);
            var a=jdbc.sql("""
                    SELECT o.right_id,o.attempt,p.status,s.ends_at,r.state AS right_state
                    FROM recovery_offer o JOIN recovery_right r ON (r.org_id,r.id)=(o.org_id,o.right_id)
                    JOIN group_participation p ON (p.org_id,p.recovery_offer_id)=(o.org_id,o.id)
                    JOIN group_session s ON (s.org_id,s.id)=(o.org_id,o.session_id)
                    WHERE o.org_id=current_org() AND o.id=? AND o.state='ACCEPTED'
                    """).param(id).query(Attempt.class).optional().orElseThrow(GroupCommands::unavailable);
            if (!"ABSENT".equals(input.status()) && !"PRESENT".equals(input.status())) throw invalid("Seleziona un esito della partecipazione.");
            if (a.status().equals(input.status())) return new Result(a.rightId(),0);
            if (!a.status().equals("EXPECTED") || !a.rightState().equals("BOOKED") || a.endsAt().isAfter(now))
                throw conflict("Esito disponibile per un recupero concluso con diritto ancora valido.");
            jdbc.sql("UPDATE group_participation SET status=? WHERE org_id=current_org() AND recovery_offer_id=?").params(input.status(),id).update();
            if ("PRESENT".equals(input.status())) {
                jdbc.sql("UPDATE recovery_right SET state='SATISFIED' WHERE org_id=current_org() AND id=?").param(a.rightId()).update();
            } else if (a.attempt()==1) {
                jdbc.sql("UPDATE recovery_right SET state='WAITING',priority_at=?,reentry_at=? WHERE org_id=current_org() AND id=?")
                        .params(now,now,a.rightId()).update();
            } else {
                jdbc.sql("UPDATE recovery_right SET state='FORFEITED',reason='LAST_RECOVERY_MISSED' WHERE org_id=current_org() AND id=?")
                        .param(a.rightId()).update();
            }
            return new Result(a.rightId(),1);
        });
    }
}
