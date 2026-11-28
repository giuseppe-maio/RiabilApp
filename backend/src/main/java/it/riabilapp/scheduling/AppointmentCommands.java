package it.riabilapp.scheduling;

import com.fasterxml.jackson.annotation.JsonInclude;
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
public class AppointmentCommands {
    public record Receipt(UUID id, int version, String status, @JsonInclude(JsonInclude.Include.NON_NULL) UUID paymentId) {}
    private record Saved(String hash, UUID id, int version, String status, UUID paymentId) {}

    private final JdbcClient jdbc;
    private final OrganizationContext organizations;
    private final ObjectMapper json;

    AppointmentCommands(JdbcClient jdbc, OrganizationContext organizations, ObjectMapper json) {
        this.jdbc = jdbc;
        this.organizations = organizations;
        this.json = json;
    }

    @Transactional
    public Receipt execute(String actor, UUID key, String operation, Object payload, String reason,
                           Function<Organization, Receipt> action) {
        var org = organizations.openForAgendaWrite(actor);
        var hash = jdbc.sql("SELECT encode(sha256(convert_to(?, 'UTF8')), 'hex')")
                .param(json.writeValueAsString(payload)).query(String.class).single();
        var saved = jdbc.sql("""
                SELECT encode(payload_hash,'hex') AS hash, appointment_id AS id, version, status, payment_id
                FROM agenda_command WHERE org_id=current_org() AND actor=? AND operation=? AND request_key=?
                """).params(actor, operation, key).query(Saved.class).optional();
        if (saved.isPresent()) {
            var old = saved.get();
            if (!old.hash().equals(hash)) throw AppointmentScheduler.conflict("Chiave di ripetizione già usata per un altro comando.");
            return new Receipt(old.id(), old.version(), old.status(), old.paymentId());
        }
        var result = action.apply(org);
        jdbc.sql("""
                INSERT INTO agenda_command(org_id,actor,operation,request_key,payload_hash,appointment_id,version,status,reason,payment_id)
                VALUES (current_org(),:actor,:operation,:key,decode(:hash,'hex'),:id,:version,:status,:reason,:payment)
                """).param("actor", actor).param("operation", operation).param("key", key)
                .param("hash",hash).param("id",result.id()).param("version",result.version()).param("status",result.status())
                .param("reason",reason).param("payment",result.paymentId()).update();
        return result;
    }

    public static int version(String etag) {
        if (etag == null) throw new ResponseStatusException(HttpStatus.PRECONDITION_REQUIRED, "Invia la versione dell’appuntamento.");
        if (!etag.matches("\"[1-9][0-9]*\"")) throw AppointmentScheduler.invalid("Versione non valida.");
        try {
            return Integer.parseInt(etag.substring(1, etag.length() - 1));
        } catch (NumberFormatException ex) {
            throw AppointmentScheduler.invalid("Versione fuori intervallo.");
        }
    }
}
