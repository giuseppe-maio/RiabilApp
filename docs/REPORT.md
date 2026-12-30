# Report

The **Report** entry opens the documents of the practice or center. The **Agenda → Stampe PDF** shortcut opens the summary with the week, therapist and any selected room. You can change the filters before printing. For a facsimile choose the patient and check the contact details or select **Modello vuoto da compilare a mano**. If the browser blocks the print tab, use **Scarica PDF**. The financial summary is read-only. To record a payment go to **Amministrazione**.

| Document | Data and format |
| --- | --- |
| Summary of the week | Monday to Friday, visits and groups in the organization's time zone. PDF A4 horizontal with repeated headers. In the center each room starts on a new page. Room filters and therapist apply. |
| Privacy notice and acknowledgment | Facsimile A4 registered to the patient with name, domicile and telephone. Signature to acknowledge receipt. |
| Informed consent to physiotherapy | Same patient details, with fields for proposal, individual risks, decision and signatures. |
| Economic Summary | Period and patient consultation. Print and CSV share data and format with Administration. |

For both facsimiles, choose the patient from the list and check the data shown before printing or downloading the PDF. An absent home or phone is referred to as ‘Not registered’. You can update the contact details in **Gestione quotidiana → Pazienti**. For a card to be filled in by hand explicitly select **Modello vuoto da compilare a mano**.

## Module boundaries

The Spring Modulith `it.riabilapp.reporting` package contains the read controller for reports, financial projection and patient list. `GET /api/v1/reports/patients` returns only ID and name in the authorized session. The financial API maintains the `GET /api/v1/admin/report` path, parameters and `billing.report` permission. Billing commands belong to `billing`.

The `GET /api/v1/reports/patients/{id}` reading uses the `daily.manage` registry permission and returns the name, domicile and phone of the only patient selected in the current organization (RF-PAZ-001/002, RT-DAT-003). The documents use the patient's registry contact details.

In the frontend, `src/reporting/` contains the Report page, the three PDF models, the printable financial summary and the CSV export. For the week, the module queries the authorized calendar endpoint and uses the same composition as the cells in the interactive view. The PDF generator and its fonts load on first use. The financial summary can also be consulted in Administration, which adds to the component its own registration and rectification actions.

## Facsimiles and sources

- **Privacy.** The model describes the management of data for appointments, care and tax compliance. The signature acknowledges receipt of the privacy notice. The data controller fills in addresses, recipients, retention periods and any transfers. The reference for the structure is the manual of the Order of Doctors of Messina. The privacy authority’s guidance was consulted for the legal basis of processing necessary for care. [Manual with facsimile](https://www.omceo.me.it/wp-content/uploads/2024/05/Manuale-Privacy-Linee-guida-per-gli-adempimenti.pdf) · [Guarantor, measure of 14 May 2026](https://www.garanteprivacy.it/web/guest/home/docweb/-/docweb-display/docweb/10263774)
- **Physiotherapy.** The module provides for proposed treatment, objectives, specific risks, precautions, alternatives and consequences of the waiver. After the interview the patient may indicate adherence, limits or rejection. Date and signatures of patient and physiotherapist are provided. The adapted public example is the tab ‘Informed consent to physiotherapy treatment’ of the ASL in Pescara. [Procedure and form of the ASL of Pescara](https://www.ausl.pe.it/DownloadAllegatoAtti.jsp?id=83511) · [Law 219/2017](https://www.gazzettaufficiale.it/eli/id/2018/01/16/18G00006/sg)

Both sample forms need to be adapted to the practice and service. Generating a PDF does not register a signature or a communication permit in the app. DEC-019 and DEC-020 keep the conservation aspects and definitive formats of the pilots open.

## Verifications

The prefilled form tests of November 29, 2026 include 41 Maven tests passed. The HTTP test reads updated contact details after a concurrent change and verifies the rejection of an anonymous reading or from another organization. In Chrome, for both profiles, print and download produced the same text on an A4 page for each document. Patient change, missing contact details, empty model, and recovery after a loading error were also tried.

On November 29, 2026, the Modulith test and 39 integration tests passed. HTTP tests also verify the rejection of anonymous requests to the name list and the correspondence of ID and names with the authenticated organization.

Chrome has verified direct access from the menu and filtered week, printing and downloading PDFs. The financial summary produced byte-identical CSV files from Report and Administration. The financial summary printed on A4, and the payment form reopened in **Amministrazione**. For verification with 80 visits and a group session see [Test of the week](CALENDAR.md#november-29-2026).
