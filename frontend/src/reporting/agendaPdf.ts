import pdfMake from "pdfmake/build/pdfmake";
import fonts from "pdfmake/build/vfs_fonts";
import type { Content, TableCell, TDocumentDefinitions } from "pdfmake/interfaces";
import type { Week } from "../agendaData";

pdfMake.addVirtualFileSystem(fonts);
export type ReportKind = "week" | "privacy" | "consent";
export type FormPatient = { id: string; name: string; homeLocation: string | null; phone: string | null };
export type PdfReport = { organization: string } & (
  { kind: "week"; week: Week; timezone: string; therapist: string } | { kind: "privacy" | "consent"; patient: FormPatient | null }
);
const titles = { week: "Agenda settimanale", privacy: "Informativa sul trattamento dei dati personali", consent: "Consenso informato alla fisioterapia" };
const teal = "#195850";
const dateLabel = (iso: string) => iso.split("-").reverse().join("/");

function weekTable(week: Week, room?: Week["rooms"][number]): Content {
  const header = ["Ora", ...week.days.map(d => d.label)];
  const body: TableCell[][] = [header.map(text => ({ text, bold: true, color: "white", fillColor: teal }))];
  if (room) body.unshift([{ text:room.name, colSpan:6, bold:true, fillColor:"#dbeae1" }, {}, {}, {}, {}, {}]);
  const indices = week.columns.flatMap((col, i) => col.room?.id === room?.id ? [i] : []);
  for (const slot of week.slots) {
    const cells = indices.map(i => slot.cells[i]);
    const count = Math.max(...cells.map(cell => cell.events.length));
    if (!count && (room || slot.time.endsWith(":30"))) continue;
    for (let i = 0; i < Math.max(count, 1); i++) {
      body.push([{ text: i === 0 ? slot.time : "", bold: true }, ...cells.map(cell => {
        const event = cell.events[i];
        if (!event) return { text:i === 0 && cell.continuedUntil ? "Fino alle " + cell.continuedUntil : " " };
        return { stack: [
          { text: event.time + "–" + event.end, bold: true }, { text: event.title, bold: true },
          event.details.join(" · "), { text: event.status, italics: true }
        ], fillColor: event.cancelled ? "#f3f2ee" : "#eef5f2" };
      })]);
    }
  }
  if (room && body.length === 2) body.push([{ text:"Nessun impegno nella settimana", colSpan:6 }, {}, {}, {}, {}, {}]);
  return { table: { headerRows: room ? 2 : 1, dontBreakRows: true, widths: [33, "*", "*", "*", "*", "*"], body },
      layout: { hLineWidth: () => 0.5, vLineWidth: () => 0.5, hLineColor: () => "#b9cbc4", vLineColor: () => "#b9cbc4",
        paddingTop: () => 2.5, paddingBottom: () => 2.5 }, fontSize: 9, lineHeight: 1.1 };
}

function weekly(week: Week, timezone: string, therapist: string): Content[] {
  const sections = week.rooms.length ? week.rooms.map((room, i): Content => ({
    stack:[weekTable(week, room)], pageBreak:i ? "before" : undefined
  })) : [weekTable(week)];
  return [
    { text: "Dal " + dateLabel(week.days[0].date) + " al " + dateLabel(week.days[4].date), style: "subtitle" },
    { text: therapist + "  ·  Orari " + timezone, margin: [0, 0, 0, 12] }, ...sections
  ];
}

const heading = (text: string): Content => ({ text, style: "section" });
const field = (text: string): Content => ({
  table: { widths: ["auto", "*"], body: [[{ text, border: [false, false, false, false] },
    { text: " ", border: [false, false, false, true] }]] },
  layout: { hLineWidth: () => 0.5, hLineColor: () => "#71867e", paddingLeft: () => 0, paddingRight: () => 8, paddingBottom: () => 0 },
  margin: [0, 8, 0, 0]
});
function patientFields(patient: FormPatient | null): Content {
  if (!patient) return { stack: [field("Nome e cognome del paziente"), field("Domicilio"), field("Telefono")] };
  return {
    stack: [
      { text: [{ text: "Paziente   ", bold: true }, patient.name] },
      { text: [{ text: "Domicilio   ", bold: true }, patient.homeLocation || "Non registrato"] },
      { text: [{ text: "Telefono   ", bold: true }, patient.phone || "Non registrato"] }
    ],
    margin: [0, 2, 0, 5]
  };
}

function privacy(patient: FormPatient | null): Content[] {
  return [
    { text: "Art. 13 del Regolamento (UE) 2016/679 · Facsimile da completare a cura dello studio", style: "subtitle" },
    patientFields(patient),
    field("Titolare del trattamento"), field("Sede e recapito per i diritti"), field("Contatto del DPO, se designato"),
    heading("Perché raccogliamo i suoi dati"),
    "Lo studio usa i dati identificativi e di contatto per organizzare le visite e i dati sulla salute necessari per valutare e svolgere il percorso fisioterapico. Il conferimento dei dati necessari permette di erogare la prestazione richiesta. Se mancano, lo studio può non essere in grado di prenderla in carico.",
    "La gestione della prestazione si fonda sull’esecuzione del rapporto con il paziente (art. 6.1.b GDPR). Per i dati sanitari si applica la finalità di cura da parte di professionisti vincolati al segreto (art. 9.2.h e 9.3). Per fatturazione e adempimenti fiscali la base è l’obbligo di legge (art. 6.1.c).",
    heading("Chi può accedervi e per quanto tempo"),
    "Ciascun operatore accede ai soli dati necessari al proprio compito. I dati possono essere comunicati ai fornitori incaricati e agli enti che devono riceverli per legge, nei limiti delle rispettive funzioni.",
    field("Destinatari applicabili"), field("Tempi o criteri di conservazione"), field("Eventuali trasferimenti extra SEE e garanzie"),
    heading("Come esercitare i suoi diritti"),
    "Può rivolgersi al titolare ai recapiti indicati per chiedere accesso, rettifica e, quando applicabili, cancellazione, limitazione, portabilità e opposizione. Può presentare reclamo al Garante per la protezione dei dati personali (www.garanteprivacy.it).",
    heading("Presa visione"),
    "Confermo di aver ricevuto l’informativa e di aver potuto chiedere chiarimenti sull’uso dei miei dati.",
    field("Luogo e data"), field("Firma per ricevuta")
  ];
}

function consent(patient: FormPatient | null): Content[] {
  return [
    { text: "Legge 22 dicembre 2017, n. 219 · Facsimile da completare con il fisioterapista", style: "subtitle" },
    patientFields(patient), field("Fisioterapista"),
    heading("Il percorso proposto"),
    field("Trattamento e zona interessata"), field("Modalità e durata previste"), field("Obiettivi e benefici attesi"),
    heading("Rischi e alternative discussi"),
    "Gli effetti dipendono dalla tecnica e dalle condizioni personali. Durante o dopo una seduta il dolore può temporaneamente aumentare. Alcuni trattamenti strumentali possono irritare la pelle. I benefici attesi possono essere parziali o mancare.",
    "Il fisioterapista descrive qui i rischi pertinenti alla tecnica proposta, le precauzioni personali, i segnali da riferire e le opzioni disponibili.",
    field("Rischi specifici e precauzioni"), field("Alternative possibili"), field("Conseguenze prevedibili della rinuncia"),
    heading("La mia decisione"),
    "Ho discusso il percorso con il fisioterapista e ho ricevuto risposta alle mie domande. Posso rifiutare singole prestazioni o revocare il consenso in qualsiasi momento, anche durante la seduta.",
    { text: "[  ] Acconsento al trattamento descritto.       [  ] Rifiuto il trattamento descritto.", bold: true, margin: [0, 8, 0, 3] },
    field("Eventuali limiti alla mia adesione"), field("Luogo e data"), field("Firma del paziente"), field("Firma del fisioterapista")
  ];
}

export function agendaPdf(report: PdfReport) {
  const { kind, organization } = report;
  const definition: TDocumentDefinitions = {
    info: { title: titles[kind], author: organization },
    pageSize: "A4", pageOrientation: kind === "week" ? "landscape" : "portrait", pageMargins: [38, 34, 38, 42],
    defaultStyle: { fontSize: 10.5, color: "#203b34", lineHeight: 1.18 },
    styles: {
      title: { fontSize: 23, bold: true, color: teal, margin: [0, 4, 0, 4] },
      subtitle: { fontSize: 11, margin: [0, 0, 0, 8] },
      section: { fontSize: 13, bold: true, color: teal, margin: [0, 12, 0, 4] }
    },
    footer: (page, total) => ({ columns: [{ width: "*", text: kind === "week"
      ? organization + " · Settimana del " + dateLabel(report.week.days[0].date) + " · " + report.therapist + (report.week.rooms.length ? " · formato 2" : " · formato 1")
      : "RiabilApp · Facsimile · formato 1" },
      { width: "auto", text: page + " / " + total }], margin: [38, 12, 38, 0], fontSize: 9, color: "#466057" }),
    content: [{ text: organization, bold: true }, { text: titles[kind], style: "title" },
      ...(kind === "week" ? weekly(report.week, report.timezone, report.therapist) :
        kind === "privacy" ? privacy(report.patient) : consent(report.patient))]
  };
  return pdfMake.createPdf(definition);
}
