package it.riabilapp.groups;

import it.riabilapp.identity.OrganizationContext;
import it.riabilapp.identity.OrganizationContext.Organization;
import java.util.UUID;
import java.util.function.Function;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;
import tools.jackson.databind.ObjectMapper;

@Service
public class GroupCommands {
    public record Result(UUID id, int affected) {}
    private record Saved(UUID id, int affected, boolean identical) {}
    private final JdbcClient jdbc;
    private final OrganizationContext organizations;
    private final ObjectMapper json;

    GroupCommands(JdbcClient jdbc, OrganizationContext organizations, ObjectMapper json) {
        this.jdbc = jdbc;
        this.organizations = organizations;
        this.json = json;
    }

    public static Organization center(Organization org) {
        if (!"CENTER".equals(org.profile())) throw new ResponseStatusException(HttpStatus.FORBIDDEN, "Funzione riservata al centro.");
        return org;
    }

    @Transactional
    public Result run(String actor, UUID key, String operation, Object request, Function<Organization, Result> work) {
        var org = center(organizations.openForAgendaWrite(actor));
        return execute(org,actor,key,operation,json.writeValueAsString(request),work);
    }

    @Transactional
    public Result runForOrganization(String actor, UUID key, String operation, Object request, Function<Organization, Result> work) {
        var org = organizations.openForAgendaWrite(actor);
        String digest = jdbc.sql("SELECT encode(sha256(convert_to(?, 'UTF8')), 'hex')")
                .param(json.writeValueAsString(request)).query(String.class).single();
        return execute(org,actor,key,operation,json.writeValueAsString(digest),work);
    }

    private Result execute(Organization org,String actor,UUID key,String operation,String payload,Function<Organization, Result> work) {
        var saved = jdbc.sql("""
                SELECT result_id AS id,affected,payload=CAST(? AS jsonb) AS identical FROM group_command
                WHERE org_id=current_org() AND actor=? AND operation=? AND request_key=?
                """).params(payload,actor,operation,key).query(Saved.class).optional();
        if (saved.isPresent()) {
            var old = saved.get();
            if (!old.identical()) throw conflict("Chiave già utilizzata con dati diversi.");
            return new Result(old.id(),old.affected());
        }
        var result = work.apply(org);
        jdbc.sql("""
                INSERT INTO group_command(org_id,actor,operation,request_key,payload,result_id,affected)
                VALUES (current_org(),?,?,?,CAST(? AS jsonb),?,?)
                """).params(actor,operation,key,payload,result.id(),result.affected()).update();
        return result;
    }

    public static ResponseStatusException invalid(String detail) { return new ResponseStatusException(HttpStatus.BAD_REQUEST,detail); }
    public static ResponseStatusException conflict(String detail) { return new ResponseStatusException(HttpStatus.CONFLICT,detail); }
    public static ResponseStatusException unavailable() { return new ResponseStatusException(HttpStatus.NOT_FOUND,"Elemento non disponibile nel centro."); }
}
