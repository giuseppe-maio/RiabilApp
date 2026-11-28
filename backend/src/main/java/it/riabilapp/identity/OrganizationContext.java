package it.riabilapp.identity;

import java.util.UUID;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;

@Service
public class OrganizationContext {
    public record Organization(UUID id, String name, String profile, String timezone, int therapists, int administrators) {}

    private final IdentityPort identities;
    private final JdbcClient jdbc;

    public OrganizationContext(IdentityPort identities, JdbcClient jdbc) {
        this.identities = identities;
        this.jdbc = jdbc;
    }

    @Transactional(propagation = Propagation.MANDATORY)
    public Organization openForAgendaWrite(String subject) {
        var org = open(subject);
        jdbc.sql("SELECT pg_advisory_xact_lock(hashtextextended(CAST(? AS text),0))")
                .param(org.id()).query((rs, row) -> true).single();
        return org;
    }

    @Transactional(propagation = Propagation.MANDATORY, readOnly = true)
    public Organization open(String subject) {
        var orgId = identities.organizationFor(subject);
        jdbc.sql("SELECT set_config('riabil.org_id', ?, true)").param(orgId.toString()).query(String.class).single();
        return jdbc.sql("""
                SELECT org_id AS id, name, profile, timezone,
                       (SELECT count(*) FROM operator_account WHERE org_id = :org AND role = 'THERAPIST') AS therapists,
                       (SELECT count(*) FROM operator_account WHERE org_id = :org AND role = 'ADMIN') AS administrators
                FROM organization
                WHERE org_id = :org AND EXISTS
                    (SELECT 1 FROM operator_account WHERE org_id = :org AND subject = :subject)
                """).param("org", orgId).param("subject", subject).query(Organization.class).optional()
                .orElseThrow(() -> new AccessDeniedException("Organizzazione non disponibile"));
    }
}
