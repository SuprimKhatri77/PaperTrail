"use client";

import { Plus } from "@phosphor-icons/react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { ChoiceGroup } from "@/components/ui/choice-group";
import { Field, useFieldIds } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Sheet } from "@/components/ui/sheet";
import { fieldError, formMessage, useActionMutation } from "@/lib/admin/use-action";
import { documentNames, prices, tierNames, type Tier } from "@/lib/pricing";
import type { DocKind } from "@/lib/project-docs/model";
import { createCodeAction } from "./actions";

const kinds = Object.keys(documentNames) as DocKind[];
const tiers = Object.keys(tierNames) as Tier[];

/**
 * "Make code" in the page's title band: a drawer with the form, so the page is the list of codes. A code made is
 * shown in the drawer until "Make another" or "Done": it can't be shown again, so closing the drawer by accident
 * (Esc, the scrim) keeps it for when it's opened again.
 */
export function MakeCodeButton() {
  const [open, setOpen] = useState(false);
  const [code, setCode] = useState<string | null>(null);
  return (
    <>
      <Button onClick={() => setOpen(true)}>
        <Plus size={14} weight="bold" aria-hidden />
        Make code
      </Button>
      <Sheet
        open={open}
        onOpenChange={setOpen}
        size="narrow"
        title="Make a code"
        description="After a student pays: one code for one document of one type."
      >
        {code ? (
          <MadeCode
            code={code}
            onAnother={() => setCode(null)}
            onDone={() => {
              setCode(null);
              setOpen(false);
            }}
          />
        ) : (
          <CodeForm onMade={setCode} />
        )}
      </Sheet>
    </>
  );
}

function CodeForm({ onMade }: { onMade: (code: string) => void }) {
  const ids = useFieldIds();
  const router = useRouter();
  const [documentKind, setDocumentKind] = useState<DocKind>("report");
  const [tier, setTier] = useState<Tier>("manual");
  const [note, setNote] = useState("");

  const create = useActionMutation(createCodeAction, {
    onSuccess: (data) => {
      onMade(data.code);
      // The list behind the drawer gets the new row.
      router.refresh();
    },
  });
  const message = formMessage(create.error);

  return (
    <form
      className="grid gap-6 p-5"
      onSubmit={(event) => {
        event.preventDefault();
        create.mutate({ documentKind, tier, note });
      }}
    >
      <div className="grid gap-6 sm:grid-cols-2">
        <ChoiceGroup
          name="documentKind"
          legend="Document"
          value={documentKind}
          onChange={setDocumentKind}
          className="[&>div]:flex-col [&>div]:gap-y-3"
          options={kinds.map((kind) => ({ value: kind, label: documentNames[kind] }))}
        />
        <ChoiceGroup
          name="tier"
          legend="Tier"
          value={tier}
          onChange={setTier}
          className="[&>div]:flex-col [&>div]:gap-y-3"
          options={tiers.map((value) => ({
            value,
            label: `${tierNames[value]} · Rs ${prices[documentKind][value]}`,
          }))}
        />
      </div>
      <Field
        label="Note"
        htmlFor={ids("note")}
        hint="The eSewa or Khalti transaction id. No names or phone numbers."
        error={fieldError(create.error, "note")}
      >
        <Input id={ids("note")} value={note} maxLength={200} onChange={(event) => setNote(event.target.value)} />
      </Field>
      <div className="grid gap-3 border-t border-line pt-5">
        <p className="flex items-baseline justify-between gap-3 text-sm">
          <span className="text-ink-soft">
            {documentNames[documentKind]} · {tierNames[tier]}
          </span>
          <span className="tabular font-mono text-ink">Rs {prices[documentKind][tier]}</span>
        </p>
        {message ? (
          <p role="alert" className="text-sm text-danger">
            {message}
          </p>
        ) : null}
        <Button type="submit" size="lg" pending={create.isPending} className="w-full">
          Make code
        </Button>
      </div>
    </form>
  );
}

function MadeCode({ code, onAnother, onDone }: { code: string; onAnother: () => void; onDone: () => void }) {
  async function copy() {
    try {
      await navigator.clipboard.writeText(code);
      toast.success("Code copied");
    } catch {
      toast.error("Couldn't copy. Select the code and copy it by hand.");
    }
  }

  return (
    <div className="grid gap-5 p-5" aria-live="polite">
      <div className="grid gap-3 border border-ink/20 bg-sunken p-4">
        <span className="font-mono text-2xl font-medium tracking-wider break-all text-ink select-all">{code}</span>
        <p className="text-[13px] text-ink-muted">Shown once. Copy it now and send it to the student.</p>
        <div>
          <Button variant="secondary" size="sm" onClick={copy}>
            Copy
          </Button>
        </div>
      </div>
      <div className="flex flex-wrap gap-2">
        <Button variant="secondary" onClick={onAnother}>
          Make another
        </Button>
        <Button variant="ghost" onClick={onDone}>
          Done
        </Button>
      </div>
    </div>
  );
}
