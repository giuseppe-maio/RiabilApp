-- Solo al primo avvio, prima che PostgreSQL accetti connessioni TCP.
\getenv migrator_password VPS_DB_MIGRATOR
\getenv runtime_password VPS_DB_RUNTIME
ALTER ROLE riabil_migrator PASSWORD :'migrator_password';
ALTER ROLE riabil_runtime PASSWORD :'runtime_password';
