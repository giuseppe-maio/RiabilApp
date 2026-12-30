package it.riabilapp.recovery;

import it.riabilapp.groups.GroupCommands;
import it.riabilapp.groups.GroupCommands.Result;
import java.time.OffsetDateTime;
import java.util.Objects;
import java.util.UUID;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Service;
import static it.riabilapp.groups.GroupCommands.*;

@Service
class MessageInbox {
    record Incoming(UUID eventId,String recipient,String token,String decision) {}
    record Review(UUID offerId,String reason) {}
    record Item(UUID id,String recipient,String token,String decision,OffsetDateTime receivedAt,String state,UUID offerId,
                String reason,String handledBy,OffsetDateTime handledAt) {}
    private record Target(UUID id,Review review) {}
    static final String ITEMS="SELECT id,recipient,token,decision,received_at,state,offer_id,reason,handled_by,handled_at FROM communication_inbox WHERE org_id=current_org()";
    private final JdbcClient jdbc;
    private final GroupCommands commands;
    private final RecoveryLifecycle life;
    private final RecoveryService recovery;
    private final ContactLog log;
    MessageInbox(JdbcClient jdbc,GroupCommands commands,RecoveryLifecycle life,RecoveryService recovery,ContactLog log) {
        this.jdbc=jdbc; this.commands=commands;this.life=life;this.recovery=recovery;this.log=log;
    }

    Result acquire(String actor,UUID key,Incoming data) {
        return commands.run(actor,key,"inbox-acquire",data,org->{
            if(data.eventId()==null || !("ACCEPT".equals(data.decision()) || "DECLINE".equals(data.decision())))
                throw invalid("Indica identificativo evento e risposta ricevuta.");
            var recipient=ContactLog.note(data.recipient(),100,"Indica il mittente simulato.");
            String token=data.token()==null || data.token().isBlank()?null:data.token().strip();
            if (token!=null && token.length()>160) throw invalid("Il riferimento ricevuto supera 160 caratteri.");
            if (token!=null) {
                try { var parsed=UUID.fromString(token); if (parsed.toString().equalsIgnoreCase(token)) token=parsed.toString(); }
                catch(IllegalArgumentException ignored) { /* Unreadable references stay in the review queue. */ }
            }
            var id=data.eventId();
            var old=jdbc.sql(ITEMS+" AND id=?").param(id).query(Item.class).optional();
            if(old.isPresent()) {
                var item=old.get();
                if(!Objects.equals(item.token(),token) || !item.decision().equals(data.decision()) || !item.recipient().equals(recipient))
                    throw conflict("L’identificativo evento è già associato a dati diversi.");
                return new Result(id,0);
            }
            var received=life.now();
            jdbc.sql("""
                    INSERT INTO communication_inbox(org_id,id,recipient,token,decision,received_at,state)
                    VALUES(current_org(),:id,:recipient,:token,:decision,:at,'REVIEW')
                    """).param("id",id).param("recipient",recipient).param("token",token).param("decision",data.decision()).param("at",received).update();
            if(token!=null) {
                var offer=jdbc.sql("""
                        SELECT o.id FROM recovery_offer o JOIN communication_event e ON (e.org_id,e.offer_id)=(o.org_id,o.id)
                        WHERE o.org_id=current_org() AND o.reply_token::text=? AND e.event='DELIVERED' AND e.channel='SIMULATOR'
                        AND e.recipient=? AND o.state='OPEN' AND o.reply IS NULL AND o.deadline>? AND o.delivered_at<=?
                        """).params(token,recipient,received,received).query(UUID.class).optional();
                if(offer.isPresent()) {
                    recovery.applyReply(life.offer(offer.get()),data.decision(),received,false,ContactLog.Channel.SIMULATOR,recipient,actor);
                    finish(id,offer.get(),"Riferimento e destinatario verificati",actor);
                }
            }
            return new Result(id,1);
        });
    }
    Result review(String actor,UUID key,UUID id,Review input) {
        return commands.run(actor,key,"inbox-review",new Target(id,input),org->{
            var item=jdbc.sql(ITEMS+" AND id=?").param(id).query(Item.class).optional().orElseThrow(GroupCommands::unavailable);
            if(!item.state().equals("REVIEW")) throw conflict("Risposta già gestita.");
            var reason=ContactLog.note(input.reason(),300,"Indica come hai verificato la risposta.");
            if(input.offerId()!=null) {
                var offer=life.offer(input.offerId());
                var delivery=log.delivered(offer.id());
                if(delivery==null || !"SIMULATOR".equals(delivery.channel()) || !item.recipient().equals(delivery.recipient()))
                    throw conflict("Il destinatario della proposta non corrisponde al mittente.");
                if(item.token()!=null && !item.token().equals(offer.replyToken().toString())) throw conflict("Il riferimento ricevuto appartiene a un’altra proposta.");
                var valid=jdbc.sql("""
                        SELECT EXISTS(SELECT FROM recovery_offer WHERE org_id=current_org() AND id=? AND state='OPEN'
                          AND reply IS NULL AND delivered_at<=? AND deadline>?)
                        """).params(offer.id(),item.receivedAt(),item.receivedAt()).query(Boolean.class).single();
                if(!valid) throw conflict("La proposta è chiusa, ha già una risposta o non era valida alla ricezione.");
                recovery.applyReply(offer,item.decision(),item.receivedAt(),false,ContactLog.Channel.SIMULATOR,item.recipient(),actor);
            }
            finish(id,input.offerId(),reason,actor);
            return new Result(id,1);
        });
    }
    private void finish(UUID id,UUID offer,String reason,String actor) {
        jdbc.sql("""
                UPDATE communication_inbox SET state=:state,offer_id=:offer,handled_by=:actor,reason=:reason,handled_at=:at
                WHERE org_id=current_org() AND id=:id
                """).param("state",offer==null?"DISMISSED":"APPLIED").param("offer",offer).param("actor",actor)
                .param("reason",reason).param("at",life.now()).param("id",id).update();
    }
}
