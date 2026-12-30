# RiabilApp 0.11.0 · Practice and center walkthrough

## First launch on Windows

1. Start Docker Desktop in Linux container mode. An Internet connection is required for the first start and PowerShell 7.3 or later.
2. Use the current source checkout or extract a package that includes the English scripts. Open PowerShell in the folder that contains `scripts`, `infra`, `backend` and `frontend`.
3. Run these commands and save the value of **Project** if you want to resume the test at another time.

```powershell
$demo = ./scripts/start-demo.ps1
$demo.Project
$demo.URL
$demo.Scenarios
```

Open the URL in the same computer browser. Each new run prepares an independent database with synthetic data. Practice and center can use the same package on their respective computers.

## Using the updated source build

The organization name opens the catalog. On a narrow screen select **Menu** for the other areas and for **Cambia profilo**. In Agenda scroll the week inside the grid, select a day or switch to **Giornaliera**. In the center open **Filtri** to choose therapist and room. Each button under **Filtri attivi** removes a single criterion.

If you leave a tab under edit, choose **Resta** to continue or **Esci senza salvare**. If the response to a command is lost, check the result before sending different values. After the profile change, reopen the tab from the current organization list.

## What to try

- **Entra nello studio.** The week contains twelve patients booked for home visits. Select an **+** to add a visit. To change a time or day use **Sposta** or drag the visit, enter the reason and confirm.
- **Entra nel centro.** Below every day you find **Stanza A** and **Stanza B**, with group visits and sessions in the respective column. Choose a room in **Filtra per stanza** and, if you want, a therapist as well. Open **Stampe PDF** for summary with the same filters. In **Posturale di gruppo** you find programs for the month indicated by **GroupMonth**.
- **Report.** To try the privacy policy and informed consent choose **Ada Olmi demo** in the practice or **Anna Fonti demo** in the center. Check your name, home and phone, then press **Stampa** or **Scarica PDF**. You can also print the weekly calendar. The financial summary includes a simulated payment of 65 € in the practice and 80 € in the center.

**CalendarWeek** indicates the Monday of the twelve appointments. If you start the trial on Saturday or Sunday, it is the following Monday. You can find that week again by entering the date in the **Settimana del** field. With **Cambia profilo** you return to the two sign-in options. The worksheets in `docs/pilots` propose further cases to try.

## Resume an existing demo

In the extracted folder, replace the value in quotes with the project name stored on the first start. The first command starts existing services and the second shows the browser address.

```powershell
$project = 'saved-project-name'
docker compose -p $project -f infra/compose/compose.yaml start
docker compose -p $project -f infra/compose/compose.yaml port app 8080
```

To suspend the test by retaining the changes use `docker compose -p $project -f infra/compose/compose.yaml stop`.
