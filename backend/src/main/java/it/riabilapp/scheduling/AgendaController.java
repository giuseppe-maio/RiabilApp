package it.riabilapp.scheduling;

import java.security.Principal;
import java.sql.SQLException;
import java.time.LocalDate;
import java.util.UUID;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.http.HttpStatus;
import org.springframework.http.ProblemDetail;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.server.ResponseStatusException;

@RestController
@RequestMapping("/api/v1")
class AgendaController {
    record Cancellation(String reason) {}

    private final AgendaReader agendas;
    private final AppointmentScheduler scheduler;

    AgendaController(AgendaReader agendas, AppointmentScheduler scheduler) {
        this.agendas = agendas;
        this.scheduler = scheduler;
    }

    @GetMapping("/agenda")
    AgendaReader.Day agenda(Principal actor, @RequestParam(required = false) LocalDate date,
                            @RequestParam(required = false) UUID therapistId) {
        return agendas.read(actor.getName(), date, therapistId);
    }

    @PostMapping("/appointments")
    ResponseEntity<AppointmentScheduler.Receipt> create(Principal actor, @RequestHeader("Idempotency-Key") UUID key,
                                                        @RequestBody AppointmentScheduler.Booking booking) {
        var result = scheduler.execute(actor.getName(), key, new AppointmentScheduler.Command("book", null, null, booking, null));
        return ResponseEntity.status(HttpStatus.CREATED).eTag(String.valueOf(result.version())).body(result);
    }

    @PostMapping("/appointments/{id}/reschedule")
    ResponseEntity<AppointmentScheduler.Receipt> reschedule(Principal actor, @PathVariable UUID id,
            @RequestHeader("Idempotency-Key") UUID key, @RequestHeader(value = "If-Match", required = false) String etag,
            @RequestBody AppointmentScheduler.Booking booking) {
        var result = scheduler.execute(actor.getName(), key,
                new AppointmentScheduler.Command("reschedule", id, version(etag), booking, booking.reason()));
        return ResponseEntity.ok().eTag(String.valueOf(result.version())).body(result);
    }

    @PostMapping("/appointments/{id}/cancel")
    ResponseEntity<AppointmentScheduler.Receipt> cancel(Principal actor, @PathVariable UUID id,
            @RequestHeader("Idempotency-Key") UUID key, @RequestHeader(value = "If-Match", required = false) String etag,
            @RequestBody Cancellation cancellation) {
        var result = scheduler.execute(actor.getName(), key,
                new AppointmentScheduler.Command("cancel", id, version(etag), null, cancellation.reason()));
        return ResponseEntity.ok().eTag(String.valueOf(result.version())).body(result);
    }

    private static int version(String etag) {
        if (etag == null) throw new ResponseStatusException(HttpStatus.PRECONDITION_REQUIRED, "Invia la versione dell’appuntamento.");
        if (!etag.matches("\"[1-9][0-9]*\"")) throw AppointmentScheduler.invalid("Versione non valida.");
        try {
            return Integer.parseInt(etag.substring(1, etag.length() - 1));
        } catch (NumberFormatException ex) {
            throw AppointmentScheduler.invalid("Versione fuori intervallo.");
        }
    }

    @ExceptionHandler(DataIntegrityViolationException.class)
    ProblemDetail conflict(DataIntegrityViolationException ex) {
        if (ex.getMostSpecificCause() instanceof SQLException sql && "23P01".equals(sql.getSQLState())) {
            return ProblemDetail.forStatusAndDetail(HttpStatus.CONFLICT, "Paziente o risorsa già impegnati. Scegli un altro orario o una risorsa disponibile.");
        }
        throw ex;
    }
}
