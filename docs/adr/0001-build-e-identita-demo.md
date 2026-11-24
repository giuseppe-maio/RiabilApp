# ADR 0001 · Build e identità per la demo locale

Decisione tecnica del bootstrap del 23 novembre 2026. Ambito RT-ARC-001–004, RT-DAT-001, RT-SEC-002–003 e RT-OPS-001.

## Contesto

L'AT v1.2 propone Temurin 25, Spring Boot 4.2, Modulith 2.2, PostgreSQL 18, React 19, TypeScript 7, Vite 8 e Node 26 LTS. La shell Windows risolve Java 8 e il compilatore 17. Docker Desktop può eseguire le versioni richieste in container Linux. Le patch, le fonti e gli esiti sono registrati nel [rapporto ambiente](../AMBIENTE.md).

## Decisione

1. Compose costruisce gli asset React e li inserisce nel JAR di Spring Boot. Il browser usa una sola origine, inclusi cookie di sessione, login e logout. Il processo applicativo gira con UID 10001. Il solo ingresso pubblicato è HTTP sul loopback della workstation.
2. Il wrapper Apache 3.3.4 in formato binario scarica Maven 3.10.2 e verifica SHA-256 dello ZIP su entrambi i sistemi. Durante la prova il wrapper `only-script`, in assenza di `unzip` nell'immagine JDK, ha scelto il tar.gz e ha correttamente rifiutato il checksum dello ZIP. Il wrapper Java usa lo stesso archivio della build Windows. Il BOM di Boot governa JDBC, Flyway, Spring Security e Testcontainers. Il lockfile di npm governa le dipendenze frontend. I quattro riferimenti alle immagini includono il digest del manifest.
3. Il container `migrate` termina dopo Flyway e usa le credenziali del proprietario dello schema. L'app si avvia dopo il suo completamento con un ruolo diverso, di sola lettura per il catalogo. La migrazione V1 definisce schema e RLS, V2 nella posizione `db/demo` carica le fixture nella transazione di migrazione. Il volume PostgreSQL 18 è montato su `/var/lib/postgresql`.
4. Il primo adapter di `IdentityPort` espone due identità sintetiche nel profilo Spring `demo`. Spring Security mantiene la sessione sul server. Il soggetto autenticato determina l'organizzazione, poi il backend verifica la membership registrata nel database. L'identificativo organizzativo vale per una sola transazione. L'API legge il catalogo sotto RLS e usa anche un predicato SQL esplicito.
5. La modalità pilota richiederà un adapter di identità proprio. L'adapter demo è escluso dal profilo `pilot`; senza un adapter disponibile manca una dipendenza necessaria all'avvio. Le credenziali in Compose e nei form sono valori pubblici della demo locale. Il database rimane sulla rete interna di Compose.

## Conseguenze

La demo segue le famiglie di versioni dell'AT. Su Windows il percorso Compose richiede Docker Desktop con motore Linux e Compose. Il percorso Maven nativo richiede un JDK 25 selezionato per la sessione. Il medesimo digest PostgreSQL serve per sviluppo e test di isolamento.

La consultazione è il primo comportamento eseguibile. La matrice dei permessi operativi, le risorse prenotabili e i tempi di trasferimento dipendono ancora da DEC-001–003. Messaggistica, tempi di viaggio e OIDC saranno integrati quando esisterà il relativo flusso. L'incremento non tratta i termini di DEC-011.
