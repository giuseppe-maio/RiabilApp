package it.riabilapp.billing;

import it.riabilapp.scheduling.AppointmentCommands;
import it.riabilapp.scheduling.AppointmentCommands.Receipt;
import java.security.Principal;
import java.util.UUID;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api/v1")
class BillingController {
    private final IndividualBilling billing;

    BillingController(IndividualBilling billing) { this.billing = billing; }

    @PostMapping("/appointments/{id}/performance")
    ResponseEntity<Receipt> perform(Principal actor, @PathVariable UUID id, @RequestHeader("Idempotency-Key") UUID key,
            @RequestHeader(value="If-Match", required=false) String etag, @RequestBody IndividualBilling.Performance visit) {
        var result = billing.perform(actor.getName(), key, id, AppointmentCommands.version(etag), visit);
        return ResponseEntity.ok().eTag(String.valueOf(result.version())).body(result);
    }

    @PostMapping("/payments")
    ResponseEntity<Receipt> collect(Principal actor, @RequestHeader("Idempotency-Key") UUID key,
            @RequestHeader(value="If-Match", required=false) String etag, @RequestBody IndividualBilling.Payment payment) {
        var result = billing.collect(actor.getName(), key, AppointmentCommands.version(etag), payment);
        return ResponseEntity.ok().eTag(String.valueOf(result.version())).body(result);
    }
}
