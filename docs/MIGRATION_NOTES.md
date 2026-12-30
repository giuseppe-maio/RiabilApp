# Notes on existing Flyway migrations

Deployments record checksums for applied SQL files. Even changing a comment in one of those files would change its contents. These are the English translations of the original inline notes in [the migration and demo scripts](../backend/src/main/resources/db/). New migrations should use English comments.

| Version | Original design note |
| --- | --- |
| V2 | Flyway runs this PostgreSQL migration in a single transaction. |
| V4 | Time intervals and durations are demo fixtures for DEC-002. |
| V5 | An individual appointment has one service and one charge. In the demo each payment is allocated in full to a single charge. |
| V6 | Each schedule defines an immutable set of recurrence rules and resources. Both session types use the same `resource_busy` exclusion constraint. |
| V7 | Together with the two existing patients, these fixtures allow a test of a request for the 21st seat. |
| V8 | Under the DEC-009 demo assumption, estimated availability affecting a session requires review. An offer also stores the durable intent to send it to the simulator and the first response received. |
| V9 | An additional session has its own identity. This increment records that it still needs scheduling. |
| V11 | Payments from V5 retain their identity, date and links to commands already executed. |
