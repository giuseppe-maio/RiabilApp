package it.riabilapp.reporting;

import it.riabilapp.identity.OrganizationContext;
import java.util.List;
import java.util.UUID;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
class ReportPatients {
    record Patient(UUID id, String name) {}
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
}
