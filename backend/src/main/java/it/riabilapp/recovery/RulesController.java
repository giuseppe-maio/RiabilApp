package it.riabilapp.recovery;

import it.riabilapp.groups.GroupCommands.Result;
import java.security.Principal;
import java.util.List;
import java.util.UUID;
import org.springframework.context.annotation.Profile;
import org.springframework.web.bind.annotation.*;
import tools.jackson.databind.JsonNode;

@RestController
@RequestMapping("/api/v1")
@Profile("demo & !pilot")
class RulesController {
    private final RecoveryPolicies policies;
    private final ContactLog contacts;
    private final CommunicationDesk desk;
    private final MessageInbox inbox;
    private final RecoveryService recovery;
    RulesController(RecoveryPolicies policies,ContactLog contacts,CommunicationDesk desk,MessageInbox inbox,RecoveryService recovery) {
        this.policies=policies;this.contacts=contacts;this.desk=desk;this.inbox=inbox;this.recovery=recovery;
    }
    @GetMapping("/communications")
    CommunicationDesk.Board read(Principal actor) { return desk.read(actor.getName()); }
    @GetMapping("/rules/match-preview")
    List<RecoveryMatcher.Candidate> match(Principal actor,@RequestParam UUID sessionId) { return desk.preview(actor.getName(),sessionId); }
    @PostMapping("/rules/drafts")
    Result draft(Principal actor,@RequestHeader("Idempotency-Key") UUID key,@RequestBody JsonNode data) { return policies.draft(actor.getName(),key,data); }
    @PostMapping("/rules/{id}/publish")
    Result publish(Principal actor,@RequestHeader("Idempotency-Key") UUID key,@PathVariable UUID id) { return policies.publish(actor.getName(),key,id); }
    @PostMapping("/rules/{id}/simulate")
    RecoveryPolicies.Preview simulate(Principal actor,@PathVariable UUID id,@RequestBody RecoveryPolicies.Scenario scenario) { return policies.simulate(actor.getName(),id,scenario); }
    @PostMapping("/communications/permissions")
    Result permission(Principal actor,@RequestHeader("Idempotency-Key") UUID key,@RequestBody ContactLog.Permission data) { return contacts.permission(actor.getName(),key,data); }
    @PostMapping("/communications/inbox")
    Result incoming(Principal actor,@RequestHeader("Idempotency-Key") UUID key,@RequestBody MessageInbox.Incoming data) { return inbox.acquire(actor.getName(),key,data); }
    @PostMapping("/communications/inbox/{id}/review")
    Result review(Principal actor,@RequestHeader("Idempotency-Key") UUID key,@PathVariable UUID id,@RequestBody MessageInbox.Review data) { return inbox.review(actor.getName(),key,id,data); }
    @PostMapping("/communications/{id}/phone-delivery")
    Result phone(Principal actor,@RequestHeader("Idempotency-Key") UUID key,@PathVariable UUID id) {
        return recovery.deliver(actor.getName(),key,id,new RecoveryService.Transport("DELIVERED"),ContactLog.Channel.PHONE);
    }
    record Decision(String decision) {}
    @PostMapping("/communications/{id}/phone-response")
    Result phoneReply(Principal actor,@RequestHeader("Idempotency-Key") UUID key,@PathVariable UUID id,@RequestBody Decision data) {
        return recovery.phoneReply(actor.getName(),key,id,data.decision());
    }
}
