# ADR 0001 · Build and identity for local demo

Bootstrap decision dated November 23, 2026. Scope RT-ARC-001–004, RT-DAT-001, RT-SEC-002–003 and RT-OPS-001.

## Context

Technical analysis v1.2 proposes Temurin 25, Spring Boot 4.2, Modulith 2.2, PostgreSQL 18, React 19, TypeScript 7, Vite 8 and Node 26 LTS. The Windows shell resolves Java 8 and compiler 17. Docker Desktop can run the required versions in Linux containers. Patches, sources and outcomes are recorded in the [Environment Report](../ENVIRONMENT.md).

## Decision

1. Compose builds React assets and inserts them into Spring Boot's JAR. The browser uses only one origin, including session cookies, logins and logouts. The application process runs with UID 10001. The only published entry is HTTP on the workstation loopback.
2. Apache Maven Wrapper 3.3.4 in binary format downloads Maven 3.10.2 and verifies SHA-256 of the ZIP on both systems. During the test the `only-script` wrapper, in the absence of `unzip` in the JDK image, chose the tar.gz and correctly rejected the ZIP checksum. The Java wrapper uses the same archive as the Windows build. The Spring Boot BOM manages JDBC, Flyway, Spring Security and Testcontainers. The npm lockfile governs frontend dependencies. The four references to the images include the manifest digest.
3. The `migrate` container ends after Flyway and uses the schema owner's credentials. The app starts after its completion with a different, read-only role for the catalog. Migration V1 defines schema and RLS, V2 at the `db/demo` location loads the fixture into the migration transaction. The PostgreSQL 18 volume is mounted on `/var/lib/postgresql`.
4. The first `IdentityPort` adapter exposes two synthetic identities in the Spring `demo` profile. Spring Security keeps the session on the server. The authenticated subject determines the organization, then the backend verifies the membership recorded in the database. The organizational identifier applies to only one transaction. The API reads the catalog under RLS and also uses an explicit SQL predicate.
5. Pilot mode requires a dedicated identity adapter. The demo adapter is excluded from the `pilot` profile; without another adapter the application cannot start. Credentials in Compose and forms are public values of the local demo. The database remains on Compose's internal network.

## Consequences

The demo follows the AT version families. On Windows the Compose path requires Docker Desktop in Linux container mode and Compose. The native Maven path requires a selected JDK 25 for the session. The same PostgreSQL digest serves for development and isolation testing.

Read-only access was the first working feature. The operating permit matrix, bookable resources, and transfer times still depend on DEC-001–003. Messaging, travel times, and OIDC will be integrated when the relevant flow exists. The increment does not cover the terms of DEC-011.
