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
                            @RequestParam(required = false) UUID therapistId,
                            @RequestParam(required = false) UUID roomId,
                            @RequestParam(defaultValue = "day") AgendaReader.Period period,
                            @RequestParam(defaultValue = "false") boolean preferPopulatedWeek) {
        return agendas.read(actor.getName(), date, therapistId, roomId, period, preferPopulatedWeek);
    }

    @PostMapping("/appointments")
    ResponseEntity<AppointmentCommands.Receipt> create(Principal actor, @RequestHeader("Idempotency-Key") UUID key,
                                                        @RequestBody AppointmentScheduler.Booking booking) {
        var result = scheduler.execute(actor.getName(), key, new AppointmentScheduler.Command("book", null, null, booking, null));
        return ResponseEntity.status(HttpStatus.CREATED).eTag(String.valueOf(result.version())).body(result);
    }

    @PostMapping("/appointments/{id}/reschedule")
    ResponseEntity<AppointmentCommands.Receipt> reschedule(Principal actor, @PathVariable UUID id,
            @RequestHeader("Idempotency-Key") UUID key, @RequestHeader(value = "If-Match", required = false) String etag,
            @RequestBody AppointmentScheduler.Booking booking) {
        var result = scheduler.execute(actor.getName(), key,
                new AppointmentScheduler.Command("reschedule", id, AppointmentCommands.version(etag), booking, booking.reason()));
        return ResponseEntity.ok().eTag(String.valueOf(result.version())).body(result);
    }

    @PostMapping("/appointments/{id}/cancel")
    ResponseEntity<AppointmentCommands.Receipt> cancel(Principal actor, @PathVariable UUID id,
            @RequestHeader("Idempotency-Key") UUID key, @RequestHeader(value = "If-Match", required = false) String etag,
            @RequestBody Cancellation cancellation) {
        var result = scheduler.execute(actor.getName(), key,
                new AppointmentScheduler.Command("cancel", id, AppointmentCommands.version(etag), null, cancellation.reason()));
        return ResponseEntity.ok().eTag(String.valueOf(result.version())).body(result);
    }

    @ExceptionHandler(DataIntegrityViolationException.class)
    ProblemDetail conflict(DataIntegrityViolationException ex) {
        if (ex.getMostSpecificCause() instanceof SQLException sql && "23P01".equals(sql.getSQLState())) {
            return ProblemDetail.forStatusAndDetail(HttpStatus.CONFLICT, "Paziente o risorsa già impegnati. Scegli un altro orario o una risorsa disponibile.");
        }
        throw ex;
    }
}
