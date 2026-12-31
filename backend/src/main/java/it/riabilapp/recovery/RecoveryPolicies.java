package it.riabilapp.recovery;

import com.fasterxml.jackson.annotation.JsonInclude;
import it.riabilapp.groups.GroupCommands;
import it.riabilapp.groups.GroupCommands.Result;
import it.riabilapp.identity.OrganizationContext;
import java.time.*;
import java.util.List;
import java.util.Set;
import java.util.UUID;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.ObjectMapper;
import static it.riabilapp.groups.GroupCommands.*;

@Service
class RecoveryPolicies {
    record Draft(LocalDate effectiveFrom,Integer capacityLimit,Integer responseMinutes,LocalTime quietFrom,LocalTime quietUntil,String reason,
                 @JsonInclude(JsonInclude.Include.NON_NULL) Integer dailyLimit,
                 @JsonInclude(JsonInclude.Include.NON_NULL) Integer weeklyLimit,
                 @JsonInclude(JsonInclude.Include.NON_NULL) Integer weeklyRecoveryLimit,
                 @JsonInclude(JsonInclude.Include.NON_NULL) Boolean excludeRegularDays,
                 @JsonInclude(JsonInclude.Include.NON_NULL) Integer manualReviewMinutes,
                 @JsonInclude(JsonInclude.Include.NON_NULL) Boolean allowWaiver,
                 @JsonInclude(JsonInclude.Include.NON_NULL) Integer prolongedMinDays,
                 @JsonInclude(JsonInclude.Include.NON_NULL) Integer alertMinutes) {}
    record Policy(UUID id,int version,LocalDate effectiveFrom,int capacityLimit,int responseMinutes,LocalTime quietFrom,
                  LocalTime quietUntil,String reason,String actor,OffsetDateTime publishedAt,String publishedBy,
                  Integer dailyLimit,Integer weeklyLimit,Integer weeklyRecoveryLimit,boolean excludeRegularDays,
                  Integer manualReviewMinutes,boolean allowWaiver,Integer prolongedMinDays,Integer alertMinutes) {}
    record Scenario(OffsetDateTime deliveredAt,OffsetDateTime startsAt,OffsetDateTime expiresAt,Integer groupCapacity) {}
    record Evaluation(OffsetDateTime clockStartsAt,OffsetDateTime deadline,String limit) {}
    record Preview(int version,int capacity,Evaluation timing) {}
    private final JdbcClient jdbc;
    private final GroupCommands commands;
    private final ObjectMapper json;
    private final OrganizationContext organizations;
    private static final String FIELDS="id,version,effective_from,capacity_limit,response_minutes,quiet_from,quiet_until,reason,actor,published_at,published_by,daily_limit,weekly_limit,weekly_recovery_limit,exclude_regular_days,manual_review_minutes,allow_waiver,prolonged_min_days,alert_minutes";
    RecoveryPolicies(JdbcClient jdbc,GroupCommands commands,ObjectMapper json,OrganizationContext organizations) {
        this.jdbc=jdbc; this.commands=commands; this.json=json; this.organizations=organizations;
    }

    List<Policy> list() {
        return jdbc.sql("SELECT "+FIELDS+" FROM recovery_policy WHERE org_id=current_org() ORDER BY version DESC").query(Policy.class).list();
    }
    Policy byId(UUID id) {
        return jdbc.sql("SELECT "+FIELDS+" FROM recovery_policy WHERE org_id=current_org() AND id=?").param(id)
                .query(Policy.class).optional().orElseThrow(GroupCommands::unavailable);
    }

    Result draft(String actor,UUID key,JsonNode body) {
        if (body==null || !body.isObject() || !Set.of("effectiveFrom","capacityLimit","responseMinutes","quietFrom","quietUntil","reason",
                "dailyLimit","weeklyLimit","weeklyRecoveryLimit","excludeRegularDays","manualReviewMinutes","allowWaiver","prolongedMinDays","alertMinutes").containsAll(body.propertyNames()))
            throw invalid("La bozza contiene campi non previsti dalle regole della posturale.");
        for (var field:List.of("capacityLimit","responseMinutes"))
            if (!body.path(field).isIntegralNumber() || !body.path(field).canConvertToInt() || body.path(field).asInt()<1)
                throw invalid("Indica un intero positivo per capienza e termine.");
        for (var field:List.of("dailyLimit","weeklyLimit","weeklyRecoveryLimit")) {
            var limit=body.get(field);
            if (limit!=null && !limit.isNull() && (!limit.isIntegralNumber() || !limit.canConvertToInt() || limit.asInt()<1))
                throw invalid("Indica limiti di frequenza interi positivi o lascia vuoti i campi.");
        }
        if (body.has("excludeRegularDays") && !body.path("excludeRegularDays").isBoolean())
            throw invalid("Verifica la scelta sui giorni ordinari.");
        if (body.has("allowWaiver") && !body.path("allowWaiver").isBoolean())
            throw invalid("Verifica la scelta sulla rinuncia.");
        for (var field:List.of("manualReviewMinutes","prolongedMinDays","alertMinutes")) {
            var value=body.get(field);
            int max=field.equals("prolongedMinDays")?366:10080;
            if (value!=null && !value.isNull() && (!value.isIntegralNumber() || !value.canConvertToInt()
                    || value.asInt()<1 || value.asInt()>max))
                throw invalid("Indica giorni da 1 a 366 e minuti da 1 a 10080, oppure lascia vuoti i campi.");
        }
        if (!body.path("effectiveFrom").isString() || !body.path("reason").isString())
            throw invalid("Indica decorrenza e motivo come testo.");
        for (var field:List.of("quietFrom","quietUntil")) {
            var value=body.get(field);
            if (value!=null && !value.isNull() && !value.isString()) throw invalid("Indica gli orari della fascia al minuto.");
        }
        Draft d;
        try { d=json.treeToValue(body,Draft.class); } catch (RuntimeException ex) { throw invalid("Controlla date e orari della bozza."); }
        return commands.run(actor,key,"rules-draft",d,org->{
            if (d.effectiveFrom()==null || d.reason()==null || d.reason().isBlank() || d.reason().strip().length()>300)
                throw invalid("Indica decorrenza e motivazione (massimo 300 caratteri).");
            if ((d.quietFrom()==null)!=(d.quietUntil()==null) || (d.quietFrom()!=null &&
                    (!d.quietFrom().isAfter(d.quietUntil()) || !minute(d.quietFrom()) || !minute(d.quietUntil()))))
                throw invalid("La fascia serale richiede inizio e fine al minuto, con riapertura la mattina successiva.");
            checkCapacity(d.capacityLimit());
            var id=UUID.randomUUID();
            jdbc.sql("""
                    INSERT INTO recovery_policy(org_id,id,version,effective_from,capacity_limit,response_minutes,quiet_from,quiet_until,reason,actor,
                        daily_limit,weekly_limit,weekly_recovery_limit,exclude_regular_days,manual_review_minutes,allow_waiver,prolonged_min_days,alert_minutes)
                    SELECT current_org(),:id,coalesce(max(version),0)+1,:day,:cap,:minutes,:start,:end,:reason,:actor,
                           :daily,:weekly,:recoveries,:exclude,:review,:waiver,:period,:alert
                    FROM recovery_policy WHERE org_id=current_org()
                    """).param("id",id).param("day",d.effectiveFrom()).param("cap",d.capacityLimit()).param("minutes",d.responseMinutes())
                    .param("start",d.quietFrom()).param("end",d.quietUntil()).param("reason",d.reason().strip()).param("actor",actor)
                    .param("daily",d.dailyLimit()).param("weekly",d.weeklyLimit()).param("recoveries",d.weeklyRecoveryLimit())
                    .param("exclude",Boolean.TRUE.equals(d.excludeRegularDays())).param("review",d.manualReviewMinutes())
                    .param("waiver",Boolean.TRUE.equals(d.allowWaiver())).param("period",d.prolongedMinDays()).param("alert",d.alertMinutes()).update();
            return new Result(id,1);
        });
    }
    private static boolean minute(LocalTime t) { return t.getSecond()==0 && t.getNano()==0; }
    private void checkCapacity(int capacity) {
        int max=jdbc.sql("SELECT coalesce(max(group_capacity),0) FROM schedule_resource WHERE org_id=current_org() AND active AND kind='ROOM'").query(Integer.class).single();
        if (capacity>max) throw invalid("La capienza supera quella delle stanze disponibili.");
    }
    Result publish(String actor,UUID key,UUID id) {
        return commands.run(actor,key,"rules-publish",id,org->{
            var p=byId(id);
            if (p.publishedAt()!=null) return new Result(id,0);
            var now=jdbc.sql("SELECT coalesce((SELECT simulated_at FROM recovery_simulator_clock WHERE org_id=current_org()),clock_timestamp())").query(OffsetDateTime.class).single();
            if (p.effectiveFrom().isBefore(now.atZoneSameInstant(ZoneId.of(org.timezone())).toLocalDate()))
                throw invalid("La decorrenza precede la giornata corrente del simulatore.");
            checkCapacity(p.capacityLimit());
            if (jdbc.sql("SELECT EXISTS(SELECT FROM recovery_policy WHERE org_id=current_org() AND published_at IS NOT NULL AND effective_from=?)")
                    .param(p.effectiveFrom()).query(Boolean.class).single()) throw conflict("Una versione è già pubblicata per la stessa decorrenza.");
            jdbc.sql("UPDATE recovery_policy SET published_at=?,published_by=? WHERE org_id=current_org() AND id=?").params(now,actor,id).update();
            return new Result(id,1);
        });
    }

    @Transactional(readOnly=true)
    public Preview simulate(String actor,UUID id,Scenario s) {
        var org=center(organizations.open(actor));
        var p=byId(id);
        if (s.deliveredAt()==null || s.expiresAt()==null || s.startsAt()==null || s.groupCapacity()==null || s.groupCapacity()<1
                || !s.deliveredAt().isBefore(s.startsAt()) || !s.deliveredAt().isBefore(s.expiresAt()))
            throw invalid("Indica capienza positiva e una consegna anteriore a seduta e scadenza.");
        return new Preview(p.version(),Math.min(p.capacityLimit(),s.groupCapacity()),
                evaluate(p,p.responseMinutes(),ZoneId.of(org.timezone()),s.deliveredAt(),s.startsAt(),s.expiresAt()));
    }

    static Evaluation evaluate(Policy policy,int minutes,ZoneId zone,OffsetDateTime delivered,OffsetDateTime session,OffsetDateTime expiry) {
        var start=delivered;
        if (policy!=null && policy.quietFrom()!=null) {
            var local=delivered.atZoneSameInstant(zone);
            var time=local.toLocalTime();
            if (!time.isBefore(policy.quietFrom()) || time.isBefore(policy.quietUntil())) {
                var day=time.isBefore(policy.quietUntil())?local.toLocalDate():local.toLocalDate().plusDays(1);
                start=day.atTime(policy.quietUntil()).atZone(zone).toOffsetDateTime();
            }
        }
        var deadline=start.plusMinutes(minutes);
        if (!expiry.isAfter(deadline) && !expiry.isAfter(session)) return new Evaluation(start,expiry,"SUBSCRIPTION_END");
        if (!session.isAfter(deadline)) return new Evaluation(start,session,"SESSION_START");
        return new Evaluation(start,deadline,"RESPONSE_WINDOW");
    }
}
