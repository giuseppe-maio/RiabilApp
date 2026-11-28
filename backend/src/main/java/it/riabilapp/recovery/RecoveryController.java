package it.riabilapp.recovery;

import it.riabilapp.groups.GroupCommands.Result;
import java.security.Principal;
import java.util.UUID;
import org.springframework.context.annotation.Profile;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api/v1")
@Profile("demo & !pilot")
class RecoveryController {
    private final RecoveryBoard board;
    private final RecoveryService service;
    RecoveryController(RecoveryBoard board, RecoveryService service) {this.board=board;this.service=service;}

    @GetMapping("/recoveries")
    RecoveryBoard.Board read(Principal actor) { return board.read(actor.getName()); }

    @PostMapping("/participations/{id}/personal-absence")
    Result absence(Principal actor,@RequestHeader("Idempotency-Key") UUID key,@PathVariable UUID id,@RequestBody RecoveryService.Notice data) {
        return service.notice(actor.getName(),key,id,data);
    }

    @PostMapping("/recovery-match-runs")
    Result match(Principal actor,@RequestHeader("Idempotency-Key") UUID key,@RequestBody RecoveryService.Match data) {
        return service.match(actor.getName(),key,data);
    }

    @PostMapping("/recovery-rights/{id}/availability")
    Result availability(Principal actor,@RequestHeader("Idempotency-Key") UUID key,@PathVariable UUID id,@RequestBody RecoveryService.Availability data) {
        return service.availability(actor.getName(),key,id,data);
    }

    @PostMapping("/recovery-offers/{id}/delivery")
    Result deliver(Principal actor,@RequestHeader("Idempotency-Key") UUID key,@PathVariable UUID id,@RequestBody RecoveryService.Transport data) {
        return service.deliver(actor.getName(),key,id,data);
    }

    @PostMapping("/recovery-offers/{id}/response")
    Result receive(Principal actor,@RequestHeader("Idempotency-Key") UUID key,@PathVariable UUID id,@RequestBody RecoveryService.Reply data) {
        return service.receive(actor.getName(),key,id,data);
    }

    @PostMapping("/recovery-offers/{id}/attendance")
    Result attendance(Principal actor,@RequestHeader("Idempotency-Key") UUID key,@PathVariable UUID id,@RequestBody RecoveryService.Outcome data) {
        return service.attend(actor.getName(),key,id,data);
    }

    @PostMapping("/recovery-simulator/advance")
    Result advance(Principal actor,@RequestHeader("Idempotency-Key") UUID key,@RequestBody RecoveryService.Advance data) {
        return service.tick(actor.getName(),key,data);
    }

    @PostMapping("/recovery-simulator/realtime")
    Result realtime(Principal actor,@RequestHeader("Idempotency-Key") UUID key) { return service.realtime(actor.getName(),key); }

    @PostMapping("/recovery-simulator/process")
    Result process(Principal actor,@RequestHeader("Idempotency-Key") UUID key) { return service.tick(actor.getName(),key,null); }
}
