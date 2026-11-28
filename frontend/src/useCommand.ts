import { useRef, useState } from "react";

type Receipt = { id: string; affected: number };
export type Submit = (path: string, data: object, success: (receipt: Receipt) => string) => Promise<void>;

export function useCommand(csrf:string) {
  const [revision,setRevision] = useState(0);
  const [pending,setPending] = useState(false);
  const [notice,setNotice] = useState("");
  const [error,setError] = useState("");
  const busy = useRef(false);
  const retry = useRef({signature:"",key:""});
  const submit: Submit = async (path,payload,success) => {
    if (busy.current) return;
    busy.current=true; setPending(true); setNotice(""); setError("");
    const body=JSON.stringify(payload), signature=path+body;
    if (signature!==retry.current.signature) retry.current={signature,key:crypto.randomUUID()};
    try {
      const r=await fetch("/api/v1"+path,{method:"POST",body,headers:{"Content-Type":"application/json","X-CSRF-TOKEN":csrf,"Idempotency-Key":retry.current.key}});
      if (!r.ok) throw new Error((await r.json().catch(() => null))?.detail || "Operazione non riuscita.");
      setNotice(success(await r.json())); retry.current={signature:"",key:""};
      setRevision(n=>n+1);
    } catch (ex) { setError(ex instanceof TypeError ? "Risposta non disponibile. Ripeti lo stesso invio." : ex instanceof Error ? ex.message : "Operazione non riuscita."); }
    finally { busy.current=false;setPending(false); }
  };
  return {revision,setRevision,pending,notice,setNotice,error,setError,submit};
}
