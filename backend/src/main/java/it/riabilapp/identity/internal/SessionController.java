package it.riabilapp.identity.internal;

import java.security.Principal;
import org.springframework.security.web.csrf.CsrfToken;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
class SessionController {
    record Session(String subject, String csrf) {}

    @GetMapping("/api/v1/session")
    Session current(Principal principal, CsrfToken csrf) {
        return new Session(principal == null ? null : principal.getName(), csrf.getToken());
    }
}
