import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useId,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import type { ReactNode, FormEvent } from "react";
import { Button } from "./Controls";
import { Icon } from "./Icon";

type Question = { title: string; message: string; accept: string; cancel?: string; danger?: boolean };
type Prompt = Question & { proceed: () => void };
type Guard = {
  register: (node: HTMLFormElement, dirty: boolean) => void;
  leave: (proceed: () => void, scope?: HTMLElement | null) => void;
  confirm: (question: Question, proceed: () => void) => void;
  block: () => () => void;
  canSubmit: (form: HTMLFormElement) => boolean;
};
const Context = createContext<Guard | null>(null);
export function useChanges() {
  const guard = useContext(Context);
  if (!guard) throw new Error("ChangesProvider mancante");
  return guard;
}
function ConfirmDialog({ prompt, close }: { prompt: Prompt; close: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const title = useId(),
    description = useId();
  useLayoutEffect(() => {
    const node = dialog.current!;
    node.showModal();
    return () => node.close();
  }, []);
  return (
    <dialog
      ref={dialog}
      aria-labelledby={title}
      aria-describedby={description}
      onCancel={(e) => {
        e.preventDefault();
        close();
      }}
    >
      <h2 id={title}>{prompt.title}</h2>
      <p id={description}>{prompt.message}</p>
      <div className="actions">
        <Button onClick={close}>{prompt.cancel ?? "Annulla"}</Button>
        <Button
          variant={prompt.danger ? "danger" : "primary"}
          onClick={() => {
            close();
            prompt.proceed();
          }}
        >
          {prompt.accept}
        </Button>
      </div>
      <Button
        className="close-dialog"
        variant="quiet"
        icon="close"
        aria-label="Chiudi"
        title="Chiudi"
        onClick={close}
      />
    </dialog>
  );
}

function warn(event: BeforeUnloadEvent) {
  event.preventDefault();
  event.returnValue = true;
}
export function ChangesProvider({ children }: { children: ReactNode }) {
  const [prompt, setPrompt] = useState<Prompt | null>(null);
  const dirty = useRef(new Set<HTMLFormElement>());
  const pending = useRef(0);
  const [waiting, setWaiting] = useState(false);
  const approvedForm = useRef<HTMLFormElement | null>(null);
  const guard = useMemo<Guard>(() => {
    function sync() {
      if (dirty.current.size || pending.current) window.addEventListener("beforeunload", warn);
      else window.removeEventListener("beforeunload", warn);
    }
    function confirm(q: Question, proceed: () => void) {
      setPrompt((old) => old ?? { ...q, proceed });
    }
    return {
      register(node, changed) {
        if (changed) dirty.current.add(node);
        else dirty.current.delete(node);
        sync();
      },
      confirm,
      canSubmit(form) {
        const others = Array.from(dirty.current).filter((node) => node !== form && node.isConnected);
        if (!others.length || approvedForm.current === form) return true;
        confirm(
          {
            title: "Altre modifiche non salvate",
            message: "Il salvataggio aggiornerà i dati. Le modifiche negli altri moduli potrebbero andare perse.",
            cancel: "Resta",
            accept: "Prosegui con il salvataggio",
            danger: true,
          },
          () => {
            approvedForm.current = form;
            form.requestSubmit();
            approvedForm.current = null;
          },
        );
        return false;
      },
      block() {
        pending.current++;
        sync();
        return () => {
          pending.current--;
          sync();
          if (!pending.current) setWaiting(false);
        };
      },
      leave(proceed, scope) {
        if (pending.current) {
          setWaiting(true);
          return;
        }
        const affected = Array.from(dirty.current).filter((form) => !scope || scope.contains(form));
        if (!affected.length) {
          proceed();
          return;
        }
        confirm(
          {
            title: "Modifiche non salvate",
            message: "Se esci ora perderai le modifiche a questa scheda.",
            accept: "Esci senza salvare",
            cancel: "Resta",
            danger: true,
          },
          () => {
            affected.forEach((form) => dirty.current.delete(form));
            sync();
            proceed();
          },
        );
      },
    };
  }, []);
  useEffect(() => () => window.removeEventListener("beforeunload", warn), []);
  return (
    <Context.Provider value={guard}>
      {children}
      {waiting && (
        <div role="status" className="wait-message">
          Attendi l’esito dell’invio.
        </div>
      )}
      {prompt && <ConfirmDialog prompt={prompt} close={() => setPrompt(null)} />}
    </Context.Provider>
  );
}

const inputs = (node: HTMLFormElement) =>
  Array.from(
    node.querySelectorAll<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>("input,select,textarea"),
  );
function snapshot(node: HTMLFormElement) {
  return JSON.stringify(
    inputs(node).map((input) => [
      input.name,
      input.type,
      input instanceof HTMLInputElement && /^(radio|checkbox)$/.test(input.type) ? input.checked : input.value.trim(),
    ]),
  );
}
type EditProps = {
  children: ReactNode;
  review?: (data: FormData) => Question | undefined;
  className?: string;
  onSubmit: (event: FormEvent<HTMLFormElement>) => Promise<boolean>;
};
const FormContext = createContext({ valid: true, dirty: false, sending: false });

export function EditForm({ children, onSubmit, review, className = "booking-form" }: EditProps) {
  const ref = useRef<HTMLFormElement>(null);
  const original = useRef("");
  const approved = useRef("");
  const messageId = useId();
  const touched = useRef(new WeakSet<Element>());
  const lock = useRef(false);
  const guard = useChanges();
  const [dirty, setDirty] = useState(false),
    [valid, setValid] = useState(true),
    [sending, setSending] = useState(false);
  const [invalid, setInvalid] = useState("");
  const sync = useCallback(() => {
    const node = ref.current;
    if (!node || lock.current) return;
    const changed = snapshot(node) !== original.current;
    guard.register(node, changed);
    setDirty(changed);
    const fields = inputs(node);
    for (const f of fields) {
      if (f.required && f.type === "text")
        f.setCustomValidity(f.value && !f.value.trim() ? "Inserisci un valore." : "");
    }
    const bad = fields.find((f) => f.willValidate && !f.validity.valid);
    for (const f of fields) {
      if (f === bad && !f.hasAttribute("aria-describedby")) f.setAttribute("aria-describedby", messageId);
      if (f !== bad && f.getAttribute("aria-describedby") === messageId) f.removeAttribute("aria-describedby");
      if (touched.current.has(f)) {
        if (f.willValidate && !f.validity.valid) f.setAttribute("aria-invalid", "true");
        else f.removeAttribute("aria-invalid");
      }
    }
    setValid(!bad);
    const label = bad?.labels?.[0]?.firstChild?.textContent?.trim();
    setInvalid(bad ? "Controlla il campo " + (label || "obbligatorio") + "." : "");
  }, [guard, messageId]);
  useLayoutEffect(() => {
    const node = ref.current!;
    original.current = snapshot(node);
    sync();
    return () => guard.register(node, false);
  }, [guard, sync]);
  useLayoutEffect(sync, [children, sync]);
  async function save(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (lock.current || !e.currentTarget.reportValidity()) return;
    const question = review?.(new FormData(e.currentTarget));
    const signature = snapshot(e.currentTarget);
    if (question && approved.current !== signature) {
      guard.confirm(question, () => {
        approved.current = signature;
        ref.current?.requestSubmit();
        approved.current = "";
      });
      return;
    }
    if (!guard.canSubmit(e.currentTarget)) return;
    lock.current = true;
    setSending(true);
    const unblock = guard.block();
    try {
      if ((await onSubmit(e)) && ref.current) {
        original.current = snapshot(ref.current);
        guard.register(ref.current, false);
        setDirty(false);
      }
    } finally {
      lock.current = false;
      unblock();
      setSending(false);
      sync();
    }
  }
  return (
    <form
      ref={ref}
      className={className + " edit-form"}
      onSubmit={save}
      onKeyDown={(e) => {
        if (e.key !== "Escape" || e.defaultPrevented || e.nativeEvent.isComposing || sending) return;
        // I menu nativi usano Esc per chiudere l’elenco o il calendario.
        if (
          e.target instanceof Element &&
          e.target.matches("select, input:is([type=date],[type=time],[type=month],[type=datetime-local])")
        )
          return;
        const cancel = e.currentTarget.querySelector<HTMLButtonElement>("[data-cancel-form]");
        if (cancel) {
          e.preventDefault();
          cancel.click();
        }
      }}
      onBlur={(e) => {
        touched.current.add(e.target);
        sync();
      }}
      onChange={() => queueMicrotask(sync)}
      aria-busy={sending}
      inert={sending || undefined}
    >
      <FormContext.Provider value={{ valid, dirty, sending }}>
        {children}
        <div className="form-notes">
          <small className="required-note">* Campo obbligatorio</small>
          {invalid && <small id={messageId}>{invalid}</small>}
          {dirty && (
            <small className="dirty">
              <Icon name="edit" size={14} />
              Modifiche non salvate
            </small>
          )}
        </div>
      </FormContext.Provider>
    </form>
  );
}

export function FormActions({
  cancel,
  submit,
  danger,
  disabled,
  cancelText = "Annulla",
  children,
}: {
  cancel?: () => void;
  submit: string;
  disabled?: boolean;
  danger?: boolean;
  cancelText?: string;
  children?: ReactNode;
}) {
  const { leave } = useChanges();
  const { valid, sending } = useContext(FormContext);
  return (
    <div className="actions full form-actions">
      {children}
      {cancel && (
        <Button data-cancel-form disabled={sending} onClick={(e) => leave(cancel, e.currentTarget.form)}>
          {cancelText}
        </Button>
      )}
      <Button
        type="submit"
        variant={danger ? "danger" : "primary"}
        icon={danger ? "ban" : "save"}
        busy={sending}
        disabled={!valid || disabled}
      >
        {submit}
      </Button>
    </div>
  );
}
