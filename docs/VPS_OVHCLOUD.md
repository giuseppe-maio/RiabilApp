# Initial setup for two pilot instances on OVHcloud

> Historical provisioning example. To update the existing Aruba server, follow [VPS updates](VPS_UPDATES.md). Do not run these setup commands against the live deployment.

This procedure hosts two copies of the 0.10.0 synthetic demo on an VPS Linux. Each copy has its own PostgreSQL data and credentials. External access depends on the domain and verification of the email on Cloudflare Access. Within each copy the demo has the two profile buttons. A profile change remains in the same copy.

## Order and access to the server

1. In the Italian configurator select **one VPS-2 2027**, **12 months**, a datacenter in the European Union and **Ubuntu 24.04** without panels. Leave the 75 GB local disk and standard backup included. Check the summary of the actual city before payment. The Europa tab can be active while the summary contains a city from another region. [OVHcloud Configurator](https://www.ovhcloud.com/it/vps/configurator/?planCode=vps-2027-model2)
2. For the domain order only **riabilapp.it** for one year. Check price with IVA, expiration date and renewal for both services. The holder completes data and payment directly on OVHcloud. [Registering .it domains](https://www.ovhcloud.com/it/domains/tld/it/)
3. On delivery use the user indicated by the provider and an SSH key of which the holder retains the private part. Verify the server's host key fingerprint from the OVHcloud console before accepting it. Install Ubuntu updates, Docker Engine with the Compose plugin and PowerShell 7.3 or later. Pilot contacts only need a browser. [First access OVHcloud](https://help.ovhcloud.com/csm/it-vps-getting-started?id=kb_article_view&sysparm_article=KB0047735) · [Docker for Ubuntu](https://docs.docker.com/engine/install/ubuntu/) · [PowerShell for Ubuntu](https://learn.microsoft.com/powershell/scripting/install/install-ubuntu)

## Starting copies on the VPS

On a new VPS, clone the branch containing the English scripts after those changes have been published.

```bash
git clone --branch develop --depth 1 https://github.com/giuseppe-maio/RiabilApp.git ~/RiabilApp
```

If the VPS needs your local bootstrap kit, transfer the matching scripts together. From PowerShell in the root of the project transfer the following files. Replace the placeholder value with the user and address received from OVHcloud.

```powershell
$vps = 'user@vps-address'
scp -r ./infra/vps "${vps}:RiabilApp/infra/"
scp ./scripts/seed-demo.ps1 ./scripts/verify-demo.ps1 "${vps}:RiabilApp/scripts/"
```

On the VPS always use the same account for booting. The following two commands execute Docker as administrator, keep the private state under the root home, and build the image from the checkout.

```bash
cd ~/RiabilApp
sudo -H bash infra/vps/start.sh practice
sudo -H bash infra/vps/start.sh center
sudo systemctl enable --now docker
curl -fsS http://127.0.0.1:18101/actuator/health
curl -fsS http://127.0.0.1:18102/actuator/health
```

The script generates secrets on the server, assigns a volume to each copy, and prepares the scenarios of the month. Keep output with visit day and group month. A second boot reuses configuration and volume. Apps and databases restart when the VPS is restarted. The application listens on the indicated loopback ports and PostgreSQL stays on the private network of each project. `studio.env` and `centro.env` files under `/root/.config/riabilapp-vps/` contain secrets and should also be protected in security copies.

## Domain and two private access points

1. Add the domain you purchased to Cloudflare on the free plan. Compare existing DNS records, including MX and TXT, before delegating. If DNSSEC is active on the domain, follow the order indicated by Cloudflare to remove the old DS before switching. In the OVHcloud panel of the domain set the two assigned nameservers. Wait for the **Active** state, then configure DNSSEC again with the new handler data. [Full DNS configuration](https://developers.cloudflare.com/dns/zone-setups/full-setup/setup/)
2. In Cloudflare Zero Trust enable **One-time PIN**. In **Access → Applications**, create **two separate self-hosted applications**, each for the entire hostname. In each application set an **Allow → Include → Emails** policy with only the address of the respective referent. Store addresses in the private panel. [Access to self-hosted applications](https://developers.cloudflare.com/cloudflare-one/access-controls/applications/http-apps/self-hosted-public-app/)
3. Create a named tunnel and install **cloudflared as a system service directly on the VPS** with the panel's Linux procedure. This way `127.0.0.1` indicates the server on which the two apps listen. The connector token remains on the VPS. Wait for **Healthy**. [Tunnel Configuration](https://developers.cloudflare.com/tunnel/get-started/)
4. When both policies are active, add the two published routes shown below. For each one enable **Protect with Access**, setting the team and audience of the respective application. Maintain the origin only accessible from the tunnel and administration via SSH. [Validation of the token at the origin](https://developers.cloudflare.com/cloudflare-one/access-controls/applications/http-apps/self-hosted-public-app/)

| Hostname | Local Tunnel Service | Access |
| --- | --- | --- |
| `studio.riabilapp.it` | `http://127.0.0.1:18101` | Study contact |
| `centro.riabilapp.it` | `http://127.0.0.1:18102` | Contact person of the center |

## Testing before delivery

From an external network and in private windows, open each hostname and its `/api/v1/session`. Both must require Cloudflare Access. With each referent verify that the PIN opens its hostname and that the other is denied. The practice portal must retain the change to a synthetic visit after reopening the browser. The same modification must be absent from the other copy. In the center also try a make-up offer with the simulator. After an agreed restart of the VPS repeat access points and reread the visit and proposal. Record the outcome in private tabs before distributing links.

For a logical copy use `scripts/backup-demo.ps1 -Project <project-name> -Archive <new-path>` from the checkout with Docker permissions. Transfer the dump and its footprint to a private archive outside the VPS and try restoring it to a separate demo like in the [verified procedure](PILOTS_AND_DISTRIBUTION.md). Email logins protect these synthetic evidence. Operational use with personal data requires the decisions described in the same guide.
