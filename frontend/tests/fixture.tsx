import { createRoot } from "react-dom/client";
import { useState } from "react";
import { ChangesProvider, EditForm, FormActions, useChanges } from "../src/ui/Changes";
import { Button, Field } from "../src/ui/Controls";
import { Feedback } from "../src/ui/Feedback";
import { useCommand } from "../src/useCommand";
import "../src/styles/tokens.css";
import "../src/styles/controls.css";

function Fixture() {
  const [open, setOpen] = useState(true);
  const [machine, setMachine] = useState(false);
  const [removed, setRemoved] = useState(false);
  const { leave, confirm } = useChanges();
  const cmd = useCommand("test");
  return (
    <>
      <h1>Prova</h1>
      <Button onClick={() => leave(() => setOpen(false))}>Altra area</Button>
      <Button
        onClick={() =>
          confirm({ title: "Revoca", message: "Revocare il permesso?", accept: "Revoca permesso", danger: true }, () =>
            setRemoved(true),
          )
        }
      >
        {removed ? "Revocato" : "Revoca"}
      </Button>
      {open && (
        <EditForm
          onSubmit={(e) =>
            cmd.submit("/test", Object.fromEntries(new FormData(e.currentTarget)), () => "Rettifica registrata")
          }
        >
          <Field label="Importo" required>
            {(attrs) => <input {...attrs} name="importo" />}
          </Field>
          <label>
            <input type="checkbox" checked={machine} onChange={(e) => setMachine(e.target.checked)} />
            Prenota
          </label>
          {machine && (
            <Field label="Risorsa" required>
              {(attrs) => <input {...attrs} name="machine" />}
            </Field>
          )}
          <FormActions cancel={() => setOpen(false)} submit="Rettifica" />
        </EditForm>
      )}
      <Feedback error={cmd.error} notice={cmd.notice} />
    </>
  );
}
createRoot(document.getElementById("root")!).render(
  <ChangesProvider>
    <Fixture />
  </ChangesProvider>,
);
