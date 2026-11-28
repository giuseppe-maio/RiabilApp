package it.riabilapp.daily;

import it.riabilapp.groups.GroupCommands.Result;
import java.security.Principal;
import java.util.UUID;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api/v1/daily")
class DailyController {
    private final DailyDirectory directory;
    DailyController(DailyDirectory directory) { this.directory=directory; }
    @GetMapping
    DailyDirectory.Directory read(Principal actor) { return directory.read(actor.getName()); }
    @PostMapping("/patients/{id}")
    Result patient(Principal actor,@RequestHeader("Idempotency-Key") UUID key,@PathVariable UUID id,@RequestBody DailyDirectory.PatientEdit edit) {
        return directory.patient(actor.getName(),key,id,edit);
    }
    @PostMapping("/resources/{id}")
    Result resource(Principal actor,@RequestHeader("Idempotency-Key") UUID key,@PathVariable UUID id,@RequestBody DailyDirectory.ResourceEdit edit) {
        return directory.resource(actor.getName(),key,id,edit);
    }
    @PostMapping("/resources/{id}/blocks")
    Result block(Principal actor,@RequestHeader("Idempotency-Key") UUID key,@PathVariable UUID id,@RequestBody DailyDirectory.BlockEdit edit) {
        return directory.block(actor.getName(),key,id,edit);
    }
    @PostMapping("/blocks/{id}/revoke")
    Result revoke(Principal actor,@RequestHeader("Idempotency-Key") UUID key,@PathVariable UUID id) { return directory.revoke(actor.getName(),key,id); }
}
