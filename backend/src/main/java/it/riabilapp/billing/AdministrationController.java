package it.riabilapp.billing;

import it.riabilapp.groups.GroupCommands.Result;
import java.security.Principal;
import java.time.LocalDate;
import java.util.UUID;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api/v1/admin")
class AdministrationController {
    private final Administration admin;
    private final FinancialReport report;
    AdministrationController(Administration admin,FinancialReport report) { this.admin=admin; this.report=report; }

    @GetMapping("/report")
    FinancialReport.Report read(Principal actor,@RequestParam LocalDate from,@RequestParam LocalDate to,
                                @RequestParam(required=false) UUID patientId) {
        return report.read(actor.getName(),from,to,patientId);
    }
    @PostMapping("/obligations")
    Result price(Principal actor,@RequestHeader("Idempotency-Key") UUID key,@RequestBody Administration.Obligation request) {
        return admin.obligation(actor.getName(),key,request);
    }
    @PostMapping("/payments")
    Result collect(Principal actor,@RequestHeader("Idempotency-Key") UUID key,@RequestBody Administration.Collection request) {
        return admin.collect(actor.getName(),key,request);
    }
    @PostMapping("/corrections")
    Result correct(Principal actor,@RequestHeader("Idempotency-Key") UUID key,@RequestBody Administration.Correction request) {
        return admin.correct(actor.getName(),key,request);
    }
}
