# RiabilApp context and baseline

## Goals and pilot profiles

The three v1.2 analyses were prepared with the project owner. Use them for the full requirements. This summary describes the starting point for local work.

The project has three goals. It should provide a reproducible professional portfolio, test how well the product supports the pilots' daily and administrative work, and establish whether multiple organizations can use the same product.

The solo practitioner mainly provides home visits and manages their own availability. The center has four therapists and a separate administrator. It also manages shared rooms and equipment. Group sessions, subscriptions and make-up sessions belong to the center profile.

## Domain rules

- Only subscription-based group postural exercise qualifies for a make-up session. Individual visits are billed for the service actually delivered. Payment timing and methods remain open under DEC-006.
- A group session occupies its therapist and room for the entire session. Capacity and frequency are configurable. The reference case uses 20 participants and two sessions per week.
- A subscription covers one month, usually a calendar month. Patients register the preceding month. The original subscription's expiry also limits its make-up entitlements.
- A patient who misses the first booked make-up session for personal reasons may try once more. Both attempts use the original entitlement. It allows at most two attempts and a single substitute attendance.
- **DEC-008 is confirmed.** After the first missed make-up session, a valid entitlement re-enters the FIFO queue with a new priority based on its re-entry time. Retries must record that time only once.
- **DEC-012 is confirmed.** A valid explicit decline closes the offer and starts another search for the same entitlement with the same priority. If no alternative exists, the entitlement waits. Declining does not count as an absence.
- Without a response, the original offer stays unchanged until its applicable response deadline. At that deadline, both the offer and entitlement lapse. **DEC-011 remains open** for duration, start time, evening window and communication or delivery conditions. No default duration has been approved.
- Keep `NO_RESPONSE`, `LAST_RECOVERY_MISSED` and `SUBSCRIPTION_END` distinct. Transport failure does not establish patient silence. A response received on time remains timely even if processed later.
- A cancellation by the center creates a separate additional group session outside existing subscriptions. It does not create a personal make-up entitlement.
- Under DEC-009, distinguish a first date requested by a patient from an estimated end of unavailability. Unconfirmed details remain open.

## Initial development sequence

1. Check the local environment, project layout, build, migrations and reproducible startup.
2. Implement individual bookings for both profiles and test persistence, isolation and resource conflicts.
3. Add groups, enrollment, subscriptions and attendance.
4. Implement entitlements and offers with versioned configuration.
5. Add integrations and administrative functions, evaluate the pilots and prepare publication.

Synthetic fixtures can support development while DEC-001 (roles), DEC-002 (services and resources) and DEC-003 (travel times) remain open. Document any assumptions.

## Traceability

The baseline links 85 functional requirements (RF) to 68 technical elements (RT) through 235 direct, supporting and verification relationships (D/S/V). Every RF has at least one proposed direct implementation. The matrix describes design coverage. Implementation progress requires separate evidence. Of the 22 recorded decisions, 20 remain at least partly open. DEC-008 and DEC-012 remain traceable and no longer block coverage.
