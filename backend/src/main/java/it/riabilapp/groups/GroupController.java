package it.riabilapp.groups;

import java.security.Principal;
import java.sql.SQLException;
import java.time.YearMonth;
import java.util.UUID;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.http.HttpStatus;
import org.springframework.http.ProblemDetail;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api/v1")
class GroupController {
    private final GroupCalendar calendar;
    private final GroupSchedules schedules;
    private final GroupMemberships memberships;

    private final GroupCancellations cancellations;
    private final AttendanceCorrections corrections;

    GroupController(GroupCalendar calendar, GroupSchedules schedules, GroupMemberships memberships, GroupCancellations cancellations, AttendanceCorrections corrections) {
        this.corrections=corrections;
        this.cancellations = cancellations;
        this.calendar = calendar; this.schedules = schedules; this.memberships = memberships;
    }

    @GetMapping("/groups")
    GroupCalendar.Month month(Principal actor, @RequestParam(required=false) YearMonth month) {
        return calendar.read(actor.getName(),month);
    }

    @PostMapping("/group-schedules")
    GroupCommands.Result create(Principal actor, @RequestHeader("Idempotency-Key") UUID key, @RequestBody GroupSchedules.Create input) {
        return schedules.create(actor.getName(),key,input);
    }

    @PostMapping("/group-schedules/{id}/materializations")
    GroupCommands.Result generate(Principal actor, @RequestHeader("Idempotency-Key") UUID key, @PathVariable UUID id,
                                  @RequestBody GroupSchedules.Period period) {
        return schedules.generate(actor.getName(),key,id,period);
    }

    @PostMapping("/group-sessions/{id}/cancel")
    GroupCommands.Result cancel(Principal actor, @RequestHeader("Idempotency-Key") UUID key, @PathVariable UUID id,
                                @RequestBody GroupCancellations.Cancellation input) {
        return cancellations.cancel(actor.getName(),key,id,input);
    }

    @PostMapping("/subscriptions")
    GroupCommands.Result subscribe(Principal actor, @RequestHeader("Idempotency-Key") UUID key, @RequestBody GroupMemberships.Subscribe input) {
        return memberships.subscribe(actor.getName(),key,input);
    }

    @PostMapping("/enrollments")
    GroupCommands.Result enroll(Principal actor, @RequestHeader("Idempotency-Key") UUID key, @RequestBody GroupMemberships.Enroll input) {
        return memberships.enroll(actor.getName(),key,input);
    }

    @PostMapping("/participations/{id}/attendance")
    GroupCommands.Result attendance(Principal actor, @RequestHeader("Idempotency-Key") UUID key, @PathVariable UUID id,
                                   @RequestBody GroupMemberships.Attendance input) {
        return memberships.mark(actor.getName(),key,id,input);
    }

    @GetMapping("/attendance-corrections")
    java.util.List<AttendanceCorrections.Case> cases(Principal actor) { return corrections.cases(actor.getName()); }

    @GetMapping("/participations/{id}/correction")
    AttendanceCorrections.Preview preview(Principal actor,@PathVariable UUID id,@RequestParam String status) {
        return corrections.preview(actor.getName(),id,status);
    }
    @PostMapping("/participations/{id}/correction")
    GroupCommands.Result correct(Principal actor,@RequestHeader("Idempotency-Key") UUID key,@PathVariable UUID id,@RequestBody AttendanceCorrections.Change data) {
        return corrections.correct(actor.getName(),key,id,data);
    }
    @PostMapping("/attendance-corrections/{id}/keep")
    GroupCommands.Result keep(Principal actor,@RequestHeader("Idempotency-Key") UUID key,@PathVariable UUID id,@RequestBody AttendanceCorrections.Keep data) {
        return corrections.keep(actor.getName(),key,id,data);
    }

    @ExceptionHandler(DataIntegrityViolationException.class)
    ProblemDetail collision(DataIntegrityViolationException ex) {
        if (ex.getMostSpecificCause() instanceof SQLException sql && "23P01".equals(sql.getSQLState()))
            return ProblemDetail.forStatusAndDetail(HttpStatus.CONFLICT,"Il terapista, la stanza o il paziente ha già un impegno in questo intervallo.");
        throw ex;
    }
}
