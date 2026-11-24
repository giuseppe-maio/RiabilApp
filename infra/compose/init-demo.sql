-- Solo per l'inizializzazione del database locale sintetico.
CREATE ROLE riabil_migrator LOGIN PASSWORD 'migrator-demo';
CREATE ROLE riabil_runtime LOGIN PASSWORD 'runtime-demo';
REVOKE ALL ON DATABASE riabil_demo FROM PUBLIC;
GRANT CONNECT ON DATABASE riabil_demo TO riabil_migrator, riabil_runtime;
REVOKE CREATE ON SCHEMA public FROM PUBLIC;
CREATE EXTENSION btree_gist;
CREATE SCHEMA riabil AUTHORIZATION riabil_migrator;
GRANT USAGE ON SCHEMA riabil TO riabil_runtime;
ALTER ROLE riabil_migrator IN DATABASE riabil_demo SET search_path = riabil, public;
ALTER ROLE riabil_runtime IN DATABASE riabil_demo SET search_path = riabil, public;
