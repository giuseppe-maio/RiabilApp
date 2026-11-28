package it.riabilapp.billing;

import it.riabilapp.scheduling.AppointmentCommands;
import it.riabilapp.scheduling.AppointmentCommands.Receipt;
import java.math.BigDecimal;
import java.time.Instant;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.ZoneId;
import java.util.UUID;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Service;
import org.springframework.web.server.ResponseStatusException;

@Service
class IndividualBilling {
    record Performance(LocalDateTime performedAt, UUID therapistId, BigDecimal actualMinutes, String amountDue) {}
    record Payment(UUID chargeId, String amount, String currency, LocalDate paidOn, String method) {}
    private record Request(UUID appointmentId, int version, Object data) {}
    private record Appointment(UUID patientId, int version, String status) {}

    private final JdbcClient jdbc;
    private final AppointmentCommands commands;

    IndividualBilling(JdbcClient jdbc, AppointmentCommands commands) {
        this.jdbc = jdbc;
        this.commands = commands;
    }

    Receipt perform(String actor, UUID key, UUID id, int version, Performance visit) {
        return commands.execute(actor, key, "performance", new Request(id, version, visit), null, org -> {
            var appointment = appointment(id, version);
            if (!appointment.status().equals("BOOKED")) throw conflict("Solo una visita prenotata può essere registrata come svolta.");
            if (visit.performedAt() == null || visit.therapistId() == null || visit.actualMinutes() == null)
                throw invalid("Indica inizio effettivo, durata e terapista.");
            var minutes = visit.actualMinutes();
            if (minutes.stripTrailingZeros().scale() > 0 || minutes.compareTo(BigDecimal.ONE) < 0
                    || minutes.compareTo(BigDecimal.valueOf(1440)) > 0)
                throw invalid("Indica una durata intera fra 1 e 1440 minuti.");
            var offsets = ZoneId.of(org.timezone()).getRules().getValidOffsets(visit.performedAt());
            if (offsets.size() != 1 || visit.performedAt().getSecond() != 0 || visit.performedAt().getNano() != 0)
                throw invalid("Indica un orario locale valido con precisione al minuto.");
            var start = visit.performedAt().atOffset(offsets.getFirst());
            if (start.plusMinutes(minutes.intValueExact()).toInstant().isAfter(Instant.now()))
                throw invalid("La visita deve essere già terminata.");
            var due = amount(visit.amountDue());
            var therapist = jdbc.sql("SELECT id FROM schedule_resource WHERE org_id=current_org() AND id=? AND kind='THERAPIST'")
                    .param(visit.therapistId()).query(UUID.class).optional().orElseThrow(IndividualBilling::unavailable);
            jdbc.sql("""
                    INSERT INTO performed_service(org_id,appointment_id,patient_id,therapist_id,performed_at,actual_minutes)
                    VALUES (current_org(),?,?,?,?,?)
                    """).params(id, appointment.patientId(), therapist, start, minutes.intValueExact()).update();
            jdbc.sql("INSERT INTO individual_charge(org_id,appointment_id,amount,currency) VALUES (current_org(),?,?,'EUR')")
                    .params(id, due).update();
            return advance(id, version, null);
        });
    }

    Receipt collect(String actor, UUID key, int version, Payment payment) {
        var id = payment.chargeId();
        if (id == null) throw invalid("Seleziona il corrispettivo della visita.");
        return commands.execute(actor, key, "payment", new Request(id, version, payment), null, org -> {
            if (!appointment(id, version).status().equals("PERFORMED")) throw conflict("Registra prima la visita svolta.");
            var remaining = jdbc.sql("SELECT remaining FROM billing_position WHERE org_id=current_org() AND kind='VISIT' AND id=?")
                    .param(id).query(BigDecimal.class).single();
            if (remaining.signum()==0) throw conflict("Nessun residuo da incassare per la visita.");
            var received = amount(payment.amount());
            if (!"EUR".equals(payment.currency()) || received.compareTo(remaining)!=0)
                throw invalid("Per il saldo indica il residuo dovuto in euro.");
            var paymentId = recordPayment(jdbc,id,null,received,payment.paidOn(),payment.method(),org.timezone());
            return advance(id, version, paymentId);
        });
    }

    static UUID recordPayment(JdbcClient jdbc, UUID visit, UUID subscription, BigDecimal amount, LocalDate day, String method, String timezone) {
        if (method == null || method.isBlank() || method.strip().length() > 80)
            throw invalid("Indica la modalità dell’incasso (massimo 80 caratteri).");
        if (day == null || day.isAfter(LocalDate.now(ZoneId.of(timezone))))
            throw invalid("Indica la data in cui è stato ricevuto il pagamento.");
        var id = UUID.randomUUID();
        jdbc.sql("""
                INSERT INTO billing_payment(org_id,id,appointment_id,subscription_id,amount,currency,paid_on,method)
                VALUES (current_org(),:id,:visit,:subscription,:amount,'EUR',:day,:method)
                """).param("id",id).param("visit",visit).param("subscription",subscription).param("amount",amount)
                .param("day",day).param("method",method.strip()).update();
        return id;
    }

    private Receipt advance(UUID id, int version, UUID paymentId) {
        jdbc.sql("UPDATE appointment SET status='PERFORMED', version=? WHERE org_id=current_org() AND id=?")
                .params(version + 1, id).update();
        return new Receipt(id, version + 1, "PERFORMED", paymentId);
    }

    private Appointment appointment(UUID id, int expectedVersion) {
        var row = jdbc.sql("SELECT patient_id,version,status FROM appointment WHERE org_id=current_org() AND id=?")
                .param(id).query(Appointment.class).optional().orElseThrow(IndividualBilling::unavailable);
        if (row.version() != expectedVersion)
            throw new ResponseStatusException(HttpStatus.PRECONDITION_FAILED, "Appuntamento aggiornato. Ricarica l’agenda.");
        return row;
    }

    static BigDecimal amount(String value) {
        if (value == null || !value.matches("[0-9]{1,9}(\\.[0-9]{1,2})?"))
            throw invalid("Indica un importo positivo o zero con al massimo due decimali.");
        return new BigDecimal(value);
    }

    private static ResponseStatusException unavailable() {
        return new ResponseStatusException(HttpStatus.NOT_FOUND, "Elemento non disponibile.");
    }
    private static ResponseStatusException invalid(String message) { return new ResponseStatusException(HttpStatus.BAD_REQUEST, message); }
    private static ResponseStatusException conflict(String message) { return new ResponseStatusException(HttpStatus.CONFLICT, message); }
}
