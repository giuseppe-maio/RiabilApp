package it.riabilapp.reporting;

import it.riabilapp.identity.OrganizationContext;
import java.util.List;
import java.util.UUID;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

@Service
class ReportPatients {
    record Patient(UUID id, String name) {}
    record FormPatient(UUID id, String name, String phone, String homeLocation) {}
    private final OrganizationContext organizations;
    private final JdbcClient jdbc;

    ReportPatients(OrganizationContext organizations, JdbcClient jdbc) {
        this.organizations = organizations;
        this.jdbc = jdbc;
    }

    @Transactional(readOnly = true)
    public List<Patient> read(String actor) {
        organizations.open(actor);
        return inCurrentOrganization();
    }

    List<Patient> inCurrentOrganization() {
        return jdbc.sql("SELECT id,name FROM patient WHERE org_id=current_org() ORDER BY name,id").query(Patient.class).list();
    }

    @Transactional(readOnly = true)
    public FormPatient forForm(String actor, UUID id) {
        organizations.open(actor);
        return jdbc.sql("""
                SELECT id, name, phone, home_location FROM patient
                WHERE org_id=current_org() AND id=:id
                """).param("id", id).query(FormPatient.class).optional()
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Paziente non disponibile."));
    }
}
