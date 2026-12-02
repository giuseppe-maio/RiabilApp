package it.riabilapp.reporting;

import java.security.Principal;
import java.time.LocalDate;
import java.util.List;
import java.util.UUID;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api/v1")
class ReportController {
    private final FinancialReport financial;
    private final ReportPatients patients;

    ReportController(FinancialReport financial, ReportPatients patients) {
        this.financial = financial;
        this.patients = patients;
    }

    @GetMapping("/reports/patients")
    List<ReportPatients.Patient> patients(Principal actor) {
        return patients.read(actor.getName());
    }

    @GetMapping("/reports/patients/{id}")
    ReportPatients.FormPatient formPatient(Principal actor, @PathVariable UUID id) {
        return patients.forForm(actor.getName(), id);
    }

    @GetMapping("/admin/report")
    FinancialReport.Report financial(Principal actor, @RequestParam LocalDate from, @RequestParam LocalDate to,
                                     @RequestParam(required = false) UUID patientId) {
        return financial.read(actor.getName(), from, to, patientId);
    }
}
