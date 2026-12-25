"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { ChoiceGroup } from "@/components/ui/choice-group";
import { Field, useFieldIds } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { fieldError, formMessage, useActionMutation } from "@/lib/admin/use-action";
import { documentNames, prices, tierNames, type Tier } from "@/lib/pricing";
import type { DocKind } from "@/lib/project-docs/model";
import { createCodeAction } from "./actions";

const kinds = Object.keys(documentNames) as DocKind[];
const tiers = Object.keys(tierNames) as Tier[];

export function CreateCodeForm() {
  const ids = useFieldIds();
  const router = useRouter();
  const [documentKind, setDocumentKind] = useState<DocKind>("report");
  const [tier, setTier] = useState<Tier>("manual");
  const [note, setNote] = useState("");
  // Kept until another code is made: the code can't be shown again once this page is left.
  const [code, setCode] = useState<string | null>(null);

  const create = useActionMutation(createCodeAction, {
    onSuccess: (data) => {
      setCode(data.code);
      setNote("");
      toast.success("Code made");
      router.refresh();
    },
  });

  async function copy() {
    if (!code) return;
    try {
      await navigator.clipboard.writeText(code);
      toast.success("Code copied");
    } catch {
      toast.error("Couldn't copy. Select the code and copy it by hand.");
    }
  }

  const message = formMessage(create.error);

  return (
    <div className="grid gap-6 border border-line p-5">
      <form
        className="grid gap-6"
        onSubmit={(event) => {
          event.preventDefault();
          create.mutate({ documentKind, tier, note });
        }}
      >
        <div className="flex flex-wrap gap-x-12 gap-y-6">
          <ChoiceGroup
            name="documentKind"
            legend="Document"
            value={documentKind}
            onChange={setDocumentKind}
            options={kinds.map((kind) => ({
              value: kind,
              label: `${documentNames[kind]} · Rs ${prices[kind][tier]}`,
            }))}
          />
          <ChoiceGroup
            name="tier"
            legend="Tier"
            value={tier}
            onChange={setTier}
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
          className="max-w-md"
        >
          <Input id={ids("note")} value={note} maxLength={200} onChange={(event) => setNote(event.target.value)} />
        </Field>
        {message ? (
          <p role="alert" className="text-sm text-danger">
            {message}
          </p>
        ) : null}
        <div>
          <Button type="submit" pending={create.isPending}>
            Make code
          </Button>
        </div>
      </form>
      {code ? (
        <div className="grid gap-3 border border-ink/20 bg-sunken p-4" aria-live="polite">
          <div className="flex flex-wrap items-center gap-4">
            <span className="font-mono text-2xl font-medium tracking-wider text-ink select-all">{code}</span>
            <Button variant="secondary" size="sm" onClick={copy}>
              Copy
            </Button>
          </div>
          <p className="text-[13px] text-ink-muted">Shown once. Copy it now and send it to the student.</p>
        </div>
      ) : null}
    </div>
  );
}
