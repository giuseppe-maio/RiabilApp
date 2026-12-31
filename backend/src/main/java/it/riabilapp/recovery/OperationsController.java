package it.riabilapp.recovery;

import it.riabilapp.groups.GroupCommands.Result;
import java.security.Principal;
import java.util.UUID;
import org.springframework.context.annotation.Profile;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api/v1")
@Profile("demo & !pilot")
class OperationsController {
    private final RecoveryActions actions;
    private final ManualContacts calls;

    OperationsController(RecoveryActions actions, ManualContacts calls) {
        this.actions=actions;
        this.calls=calls;
    }

    @PostMapping("/recovery-rights/{id}/waiver")
    Result waive(Principal actor,@RequestHeader("Idempotency-Key") UUID key,@PathVariable UUID id,
                 @RequestBody RecoveryActions.Waiver input) {
        return actions.waive(actor.getName(),key,id,input);
    }

    @PostMapping("/prolonged-absences/preview")
    RecoveryActions.Preview preview(Principal actor,@RequestBody RecoveryActions.Period input) {
        return actions.preview(actor.getName(),input);
    }

    @PostMapping("/prolonged-absences")
    Result register(Principal actor,@RequestHeader("Idempotency-Key") UUID key,@RequestBody RecoveryActions.Period input) {
        return actions.register(actor.getName(),key,input);
    }

    @PostMapping("/communications/{id}/calls")
    Result start(Principal actor,@RequestHeader("Idempotency-Key") UUID key,@PathVariable UUID id,
                 @RequestBody ManualContacts.Start input) {
        return calls.start(actor.getName(),key,id,input);
    }

    @PostMapping("/manual-contacts/{id}/outcome")
    Result finish(Principal actor,@RequestHeader("Idempotency-Key") UUID key,@PathVariable UUID id,
                  @RequestBody ManualContacts.Finish input) {
        return calls.finish(actor.getName(),key,id,input);
    }
}
