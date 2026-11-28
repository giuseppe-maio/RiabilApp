# RiabilApp sul VPS dei due piloti

Questa procedura ospita due copie della demo sintetica 0.10.0 su un VPS Linux. Ogni copia ha dati e credenziali PostgreSQL propri. L’accesso esterno dipende dal dominio e dalla verifica dell’email su Cloudflare Access. All’interno di ogni copia la demo presenta i due pulsanti di profilo. Un cambio di profilo rimane nella stessa copia.

## Ordine e accesso al server

1. Nel configuratore italiano selezionare **un VPS-2 2027**, **12 mesi**, un datacenter nell’Unione europea e **Ubuntu 24.04** senza pannelli. Lasciare il disco locale da 75 GB e il backup standard incluso. Verificare nel riepilogo la città effettiva prima del pagamento. La scheda Europa può essere attiva mentre il riepilogo contiene una città di un’altra regione. [Configuratore OVHcloud](https://www.ovhcloud.com/it/vps/configurator/?planCode=vps-2027-model2)
2. Per il dominio ordinare solo **riabilapp.it** per un anno. Controllare prezzo con IVA, data di scadenza e rinnovo per entrambi i servizi. Il titolare completa dati e pagamento direttamente su OVHcloud. [Registrazione dei domini .it](https://www.ovhcloud.com/it/domains/tld/it/)
3. Alla consegna usare l’utente indicato dal provider e una chiave SSH di cui il titolare conserva la parte privata. Verificare l’impronta del server dalla console OVHcloud prima di accettarla. Installare gli aggiornamenti di Ubuntu, Docker Engine con il plugin Compose e PowerShell 7.3 o successivo. I referenti usano solo il browser. [Primo accesso OVHcloud](https://help.ovhcloud.com/csm/it-vps-getting-started?id=kb_article_view&sysparm_article=KB0047735) · [Docker per Ubuntu](https://docs.docker.com/engine/install/ubuntu/) · [PowerShell per Ubuntu](https://learn.microsoft.com/powershell/scripting/install/install-ubuntu)

## Avvio delle copie sul VPS

Sul VPS, come utente SSH, scaricare il tag della demo.

```bash
git clone --branch v0.10.0 --depth 1 https://github.com/giuseppe-maio/RiabilApp.git ~/RiabilApp
```

Il kit VPS è nella cartella di lavoro Windows e si applica sopra il tag. Da PowerShell nella radice del progetto trasferire i file seguenti. Sostituire il valore segnaposto con l’utente e l’indirizzo ricevuti da OVHcloud.

```powershell
$vps = 'utente@indirizzo-del-vps'
scp -r ./infra/vps "${vps}:RiabilApp/infra/"
scp ./scripts/scenari-prova.ps1 "${vps}:RiabilApp/scripts/"
```

Sul VPS usare sempre lo stesso account per l’avvio. I due comandi seguenti eseguono Docker come amministratore, tengono lo stato privato sotto la home di root e costruiscono l’immagine dal checkout.

```bash
cd ~/RiabilApp
sudo -H bash infra/vps/avvia.sh studio
sudo -H bash infra/vps/avvia.sh centro
sudo systemctl enable --now docker
curl -fsS http://127.0.0.1:18101/actuator/health
curl -fsS http://127.0.0.1:18102/actuator/health
```

Lo script genera i segreti sul server, assegna un volume a ciascuna copia e prepara gli scenari del mese. Conservare l’output con giorno delle visite e mese dei gruppi. Un secondo avvio riutilizza configurazione e volume. App e database ripartono al riavvio del VPS. L’applicazione ascolta sulle porte di loopback indicate e PostgreSQL resta sulla rete privata di ciascun progetto. I file `studio.env` e `centro.env` sotto `/root/.config/riabilapp-vps/` contengono segreti e vanno protetti anche nelle copie di sicurezza.

## Dominio e due accessi privati

1. Aggiungere il dominio acquistato a Cloudflare sul piano gratuito. Confrontare i record DNS esistenti, inclusi MX e TXT, prima di delegare. Se DNSSEC è attivo sul dominio, seguire l’ordine indicato da Cloudflare per rimuovere il vecchio DS prima del cambio. Nel pannello OVHcloud del dominio impostare i due nameserver assegnati. Attendere lo stato **Active**, poi configurare nuovamente DNSSEC con i dati del nuovo gestore. [Configurazione DNS completa](https://developers.cloudflare.com/dns/zone-setups/full-setup/setup/)
2. In Cloudflare Zero Trust abilitare **One-time PIN**. In **Access → Applications** creare **due applicazioni self-hosted distinte**, ciascuna per l’intero hostname. In ogni applicazione impostare una policy **Allow → Include → Emails** con il solo indirizzo del rispettivo referente. Conservare gli indirizzi nel pannello privato. [Accesso alle applicazioni self-hosted](https://developers.cloudflare.com/cloudflare-one/access-controls/applications/http-apps/self-hosted-public-app/)
3. Creare un tunnel con nome e installare **cloudflared come servizio di sistema direttamente sul VPS** con la procedura Linux del pannello. In questo modo `127.0.0.1` indica il server su cui ascoltano le due app. Il token del connettore resta sul VPS. Attendere **Healthy**. [Configurazione del tunnel](https://developers.cloudflare.com/tunnel/get-started/)
4. Quando entrambe le policy sono attive, aggiungere le due rotte pubblicate indicate sotto. Per ciascuna abilitare **Protect with Access**, impostando il team e l’audience della rispettiva applicazione. Mantenere l’origine raggiungibile solo dal tunnel e l’amministrazione via SSH. [Validazione del token all’origine](https://developers.cloudflare.com/cloudflare-one/access-controls/applications/http-apps/self-hosted-public-app/)

| Hostname | Servizio locale del tunnel | Accesso |
| --- | --- | --- |
| `studio.riabilapp.it` | `http://127.0.0.1:18101` | Referente dello studio |
| `centro.riabilapp.it` | `http://127.0.0.1:18102` | Referente del centro |

## Collaudo prima della consegna

Da una rete esterna e in finestre private, aprire ciascun hostname e il relativo `/api/v1/session`. Entrambi devono richiedere Cloudflare Access. Con ciascun referente verificare che il PIN apra il suo hostname e che l’altro sia negato. Il portale dello studio deve conservare la modifica a una visita sintetica dopo aver riaperto il browser. La stessa modifica deve risultare assente dall’altra copia. Nel centro provare anche una proposta di recupero con il simulatore. Dopo un riavvio concordato del VPS ripetere gli accessi e rileggere la visita e la proposta. Registrare l’esito nelle schede private prima di distribuire i link.

Per una copia logica usare `scripts/backup-demo.ps1 -Progetto <progetto-stampato> -Archivio <nuovo-percorso>` dal checkout con i permessi Docker. Trasferire il dump e la sua impronta in un archivio privato esterno al VPS e provarne il ripristino in una demo separata come nella [procedura verificata](PILOTI_E_PUBBLICAZIONE.md). Gli accessi email proteggono queste prove sintetiche. L’impiego operativo con dati personali richiede le decisioni descritte nella stessa guida.
