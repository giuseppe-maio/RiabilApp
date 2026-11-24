package it.riabilapp.catalog;

import it.riabilapp.identity.OrganizationContext;
import java.security.Principal;
import java.util.List;
import java.util.UUID;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
class CatalogController {
    record ServiceItem(UUID id, String name, String mode, String locationKind) {}
    record Catalog(OrganizationContext.Organization organization, List<ServiceItem> services) {}

    private final OrganizationContext organizations;
    private final JdbcClient jdbc;

    CatalogController(OrganizationContext organizations, JdbcClient jdbc) {
        this.organizations = organizations;
        this.jdbc = jdbc;
    }

    @GetMapping("/api/v1/catalog")
    @Transactional(readOnly = true)
    public Catalog catalog(Principal principal) {
        var organization = organizations.open(principal.getName());
        var services = jdbc.sql("""
                SELECT id, name, mode, location_kind
                FROM service_definition WHERE org_id = ? ORDER BY name, id
                """).param(organization.id()).query(ServiceItem.class).list();
        return new Catalog(organization, services);
    }
}
