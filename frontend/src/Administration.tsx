import { useState } from "react";
import type { FormEvent } from "react";
import { useCommand } from "./useCommand";
import type { Submit } from "./useCommand";
import { FinancialOverview } from "./reporting/FinancialOverview";
import { date, euro, localToday } from "./reporting/financialReport";
import type { Payment, Position } from "./reporting/financialReport";

type Editor = {action:"price"|"collect"|"correct"; position:Position; payment?:Payment};
function MoneyForm({editor,submit,pending,close}:{editor:Editor;submit:Submit;pending:boolean;close:()=>void}) {
  const {action,position:p,payment}=editor;
  const prior=payment?.amount??p.amountDue;
  const title=action==="price"?"Registra dovuto":action==="collect"?"Registra incasso":payment?"Rettifica incasso":"Rettifica dovuto";
  async function save(event:FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data=new FormData(event.currentTarget);
    const field=(name:string)=>String(data.get(name)??"").trim();
    const amount=field("amount").replace(",",".");
    const target={id:p.id,kind:p.kind,version:p.version,amount};
    const done=(message:string)=>{close();return message;};
    if(action==="price") await submit("/admin/obligations",{subscriptionId:p.id,amount,terms:field("terms"),dueOn:field("dueOn")||null},()=>done("Dovuto registrato."));
    if(action==="collect") await submit("/admin/payments",{...target,paidOn:field("paidOn"),method:field("method")},()=>done("Incasso registrato."));
    if(action==="correct") await submit("/admin/corrections",{...target,paymentId:payment?.id??null,reason:field("reason")},()=>done("Rettifica registrata."));
  }
  return <form className="booking-form no-print" onSubmit={save}>
    <h4>{title}</h4>
    {action==="correct" && <p>Importo attuale <strong>{euro(prior!)}</strong>{payment && " · "+date(payment.paidOn)+" · "+payment.method}</p>}
    <fieldset disabled={pending}>
      <label>{action==="correct"?"Importo corretto (€)":action==="collect"?"Importo incassato (€)":"Importo dovuto (€)"}
        <input name="amount" inputMode="decimal" pattern="[0-9]{1,9}([.,][0-9]{1,2})?" required
          defaultValue={action==="collect"?p.remaining??"":action==="correct"?prior??"":""}/></label>
      {action==="price" && <><label>Condizioni concordate<input name="terms" maxLength={300} required/></label>
        <label>Scadenza concordata (facoltativa)<input name="dueOn" type="date"/></label></>}
      {action==="collect" && <><label>Data incasso<input name="paidOn" type="date" defaultValue={localToday()} max={localToday()} required/></label>
        <label>Modalità di incasso<input name="method" maxLength={80} required/></label></>}
      {action==="correct" && <label>Motivo della rettifica<input name="reason" maxLength={300} required/></label>}
      <div className="actions full"><button type="submit">Conferma {action==="correct"?"rettifica":action==="collect"?"incasso":"dovuto"}</button>
        <button type="button" className="secondary" onClick={close}>Chiudi</button></div>
    </fieldset>
  </form>;
}

export function Administration({csrf}:{csrf:string}) {
  const [editor,setEditor] = useState<Editor|null>(null);
  const cmd = useCommand(csrf);
  function edit(e:Editor) {cmd.setNotice("");cmd.setError("");setEditor(e);}
  return <section className="agenda administration" aria-labelledby="admin-title">
    <h2 id="admin-title">Amministrazione</h2>
    {cmd.error && <p className="no-print" role="alert">{cmd.error}</p>}
    {cmd.notice && <p className="no-print" role="status">{cmd.notice}</p>}
    <FinancialOverview revision={cmd.revision} pending={cmd.pending}
      onFilterChange={()=>setEditor(null)} onRefresh={()=>cmd.setError("")}
      paymentAction={(p,e)=>!editor && <button className="secondary no-print" onClick={()=>edit({action:"correct",position:p,payment:e})}>Rettifica incasso</button>}
      positionActions={p=><>
        {!editor && <div className="actions no-print">
          {p.amountDue===null?<button onClick={()=>edit({action:"price",position:p})}>Registra dovuto</button>:<>
            {Number(p.remaining)>0 && <button onClick={()=>edit({action:"collect",position:p})}>Registra incasso</button>}
            <button className="secondary" onClick={()=>edit({action:"correct",position:p})}>Rettifica dovuto</button></>}
        </div>}
        {editor?.position.id===p.id && editor.position.kind===p.kind && <MoneyForm editor={editor} pending={cmd.pending} submit={cmd.submit} close={()=>setEditor(null)}/>}
      </>}/>
  </section>;
}
