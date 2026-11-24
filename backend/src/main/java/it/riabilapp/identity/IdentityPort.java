package it.riabilapp.identity;

import java.util.UUID;

public interface IdentityPort {
    UUID organizationFor(String authenticatedSubject);
}
