package it.riabilapp.recovery;

import it.riabilapp.groups.GroupCommands;
import it.riabilapp.groups.GroupCommands.Result;
import java.time.OffsetDateTime;
import java.util.UUID;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Service;
import static it.riabilapp.groups.GroupCommands.*;

@Service
class ContactLog {
    enum Channel { SIMULATOR, PHONE }
    record Permission(UUID patientId,Channel channel,Integer version,String recipient,Boolean allowed,String evidence) {}
    record Delivery(String channel,String recipient) {}
    private final JdbcClient jdbc;
    private final GroupCommands commands;
    ContactLog(JdbcClient jdbc,GroupCommands commands) { this.jdbc=jdbc;this.commands=commands; }

    Result permission(String actor,UUID key,Permission p) {
        return commands.run(actor,key,"contact-permission",p,org->{
            if(p.patientId()==null || p.channel()==null || p.allowed()==null || p.version()==null) throw invalid("Seleziona paziente, canale e autorizzazione.");
            String recipient=note(p.recipient(),100,"Indica il destinatario del canale.");
            String evidence=note(p.evidence(),300,"Indica l’evidenza dell’autorizzazione o della revoca.");
            jdbc.sql("SELECT id FROM patient WHERE org_id=current_org() AND id=?").param(p.patientId()).query(UUID.class)
                    .optional().orElseThrow(GroupCommands::unavailable);
            var version=jdbc.sql("SELECT coalesce(max(version),0) FROM channel_permission WHERE org_id=current_org() AND patient_id=? AND channel=?")
                    .params(p.patientId(),p.channel().name()).query(Integer.class).single();
            if(!version.equals(p.version())) throw conflict("Il permesso è cambiato. Aggiorna i dati.");
            var id=UUID.randomUUID();
            jdbc.sql("""
                    INSERT INTO channel_permission(org_id,id,patient_id,channel,version,recipient,allowed,evidence,actor)
                    VALUES(current_org(),?,?,?,?,?,?,?,?)
                    """).params(id,p.patientId(),p.channel().name(),version+1,recipient,p.allowed(),evidence,actor).update();
            return new Result(id,1);
        });
    }
    boolean pending(UUID offer) {
        return jdbc.sql("SELECT EXISTS(SELECT FROM manual_contact WHERE org_id=current_org() AND offer_id=? AND outcome IS NULL)")
                .param(offer).query(Boolean.class).single();
    }
    String authorized(UUID offer,Channel channel) {
        return jdbc.sql("""
                SELECT c.recipient FROM current_channel_permission c JOIN group_participation p
                  ON (p.org_id,p.patient_id)=(c.org_id,c.patient_id)
                WHERE c.org_id=current_org() AND p.recovery_offer_id=? AND c.channel=? AND c.allowed
                """).params(offer,channel.name()).query(String.class).optional()
                .orElseThrow(()->conflict("Contatto non autorizzato su questo canale. Verifica i permessi del destinatario."));
    }
    Delivery delivered(UUID offer) {
        return jdbc.sql("SELECT channel,recipient FROM communication_event WHERE org_id=current_org() AND offer_id=? AND event='DELIVERED'")
                .param(offer).query(Delivery.class).optional().orElse(null);
    }
    void event(UUID offer,Channel channel,String recipient,String event,OffsetDateTime at,String actor) {
        jdbc.sql("""
                INSERT INTO communication_event(org_id,id,offer_id,channel,recipient,event,occurred_at,actor)
                VALUES(current_org(),gen_random_uuid(),?,?,?,?,?,?)
                """).params(offer,channel.name(),recipient,event,at,actor).update();
    }
    static String note(String value,int max,String message) {
        if(value==null || value.isBlank() || value.strip().length()>max) throw invalid(message);
        return value.strip();
    }
}
