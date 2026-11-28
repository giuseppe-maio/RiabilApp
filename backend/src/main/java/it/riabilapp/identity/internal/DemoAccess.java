package it.riabilapp.identity.internal;

import it.riabilapp.identity.IdentityPort;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.context.annotation.Profile;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.security.core.userdetails.User;
import org.springframework.security.core.userdetails.UserDetailsService;
import org.springframework.security.provisioning.InMemoryUserDetailsManager;

@Configuration(proxyBeanMethods = false)
@Profile("demo & !pilot")
class DemoAccess implements IdentityPort {
    private final Map<String, UUID> memberships = Map.of(
            "domicilio.demo", UUID.fromString("00000000-0000-4000-8000-000000000001"),
            "centro.demo", UUID.fromString("00000000-0000-4000-8000-000000000002"));

    @Bean
    UserDetailsService demoUsers() {
        return new InMemoryUserDetailsManager(memberships.keySet().stream()
                .map(subject -> {
                    var permissions = new ArrayList<>(List.of("ROLE_DEMO", "schedule.read", "schedule.book",
                            "schedule.reschedule", "schedule.cancel", "performance.record", "billing.record", "billing.report", "billing.correct", "daily.manage"));
                    if (subject.equals("centro.demo"))
                        permissions.addAll(List.of("groups.read", "groups.schedule", "subscriptions.manage", "attendance.record",
                                "recovery.match", "recovery.respond", "recovery.simulate", "rules.manage", "communications.manage"));
                    return User.withUsername(subject).password("{noop}demo")
                            .authorities(permissions.toArray(String[]::new)).build();
                })
                .toList());
    }

    @Override
    public UUID organizationFor(String authenticatedSubject) {
        var organization = memberships.get(authenticatedSubject);
        if (organization == null) {
            throw new AccessDeniedException("Organizzazione non disponibile");
        }
        return organization;
    }
}
