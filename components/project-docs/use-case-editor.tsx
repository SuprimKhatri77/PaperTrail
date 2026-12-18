"use client";

import { ArrowDown, ArrowUp, Minus, Plus } from "@phosphor-icons/react";
import { type ReactNode, useId } from "react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Tip } from "@/components/ui/tooltip";
import {
  maxUseCaseActors,
  maxUseCases,
  type UseCaseDiagram,
  type UseCaseRelation,
  type UseCaseSide,
} from "@/lib/project-docs/model";
import { useCaseEdits } from "@/lib/project-docs/use-case";
import { cn } from "@/lib/utils";
import { changedSince, useLatest } from "./undo";

/*
 * A use case diagram as lists: the system's name, the actors (each on a side
 * of the box), the use cases with a tick for each actor who uses one, and the
 * «include» / «extend» arrows between cases. The pages draw it from these.
 */

const rowAction =
  "grid size-6 place-items-center text-ink-muted opacity-0 transition-opacity hover:text-ink focus-visible:opacity-100 group-hover/row:opacity-100 group-focus-within/row:opacity-100 pointer-coarse:opacity-100 disabled:invisible";

function Action({
  label,
  onClick,
  disabled,
  danger,
  children,
}: {
  label: string;
  onClick: () => void;
  disabled?: boolean;
  danger?: boolean;
  children: ReactNode;
}) {
  return (
    <Tip label={label}>
      <button
        type="button"
        aria-label={label}
        disabled={disabled}
        onClick={onClick}
        className={cn(rowAction, danger && "hover:text-danger")}
      >
        {children}
      </button>
    </Tip>
  );
}

const heading = "font-mono text-[11px] text-ink-muted";
const nameInput =
  "h-8 w-full min-w-0 bg-transparent px-2 outline-none placeholder:text-ink-muted/70 focus:bg-sunken/70";
const smallSelect =
  "h-8 cursor-pointer bg-transparent px-1 text-xs outline-none focus:bg-sunken/70 disabled:cursor-default";
const addButton = "h-7 w-fit gap-1 px-2 text-xs";

export function UseCaseEditor({
  diagram,
  onChange,
  projectTitle,
  names,
}: {
  diagram: UseCaseDiagram;
  onChange: (diagram: UseCaseDiagram) => void;
  /** Names the box when the system's name is left empty. */
  projectTitle: string;
  /** Names the document's diagrams use, offered when naming an actor. */
  names: string[];
}) {
  const id = useId();
  const latest = useLatest(diagram);
  const actorName = (index: number) => diagram.actors[index].name.trim() || `Actor ${index + 1}`;
  // Names from the document's other diagrams, not ones this diagram already has.
  const own = new Set(diagram.actors.map((actor) => actor.name.trim().toLowerCase()));
  const suggestions = names.filter((name) => !own.has(name.toLowerCase()));
  const caseName = (index: number) => diagram.cases[index].name.trim() || `Use case ${index + 1}`;

  /** A change that takes away something with a name in it can be undone (until the diagram changes again). */
  function withUndo(next: UseCaseDiagram, message: string | null) {
    onChange(next);
    if (!message) return;
    toast(message, {
      action: {
        label: "Undo",
        onClick: () => (JSON.stringify(latest.current) === JSON.stringify(next) ? onChange(diagram) : changedSince()),
      },
    });
  }

  return (
    <div className="grid gap-5">
      <label className="grid max-w-md gap-0.5 text-xs text-ink-muted">
        <span>System (the name on the box)</span>
        <input
          value={diagram.system}
          placeholder={projectTitle.trim() || "The system’s name"}
          onChange={(event) => onChange({ ...diagram, system: event.target.value })}
          className="h-8 border-b border-line-strong bg-transparent text-sm text-ink outline-none placeholder:text-ink-muted/70 focus:border-ink"
        />
      </label>

      <section aria-labelledby={`${id}-actors`} className="grid gap-1">
        <h4 id={`${id}-actors`} className={heading}>
          Actors: who uses the system
        </h4>
        <datalist id={`${id}-names`}>
          {suggestions.map((name) => (
            <option key={name} value={name} />
          ))}
        </datalist>
        {/* One column no wider than the form: else a row's widest content widens the whole figure on a phone. */}
        <div className="grid grid-cols-1">
          {diagram.actors.map((actor, index) => (
            <div key={actor.id} className="group/row flex items-center gap-1 border-t border-line text-[13px]">
              <input
                aria-label={`Actor ${index + 1}`}
                list={suggestions.length ? `${id}-names` : undefined}
                value={actor.name}
                placeholder="Actor, e.g. Librarian"
                onChange={(event) => onChange(useCaseEdits.setActor(diagram, actor.id, { name: event.target.value }))}
                className={cn(nameInput, "flex-1 font-semibold")}
              />
              <select
                aria-label={`Side of ${actorName(index)}`}
                value={actor.side}
                onChange={(event) =>
                  onChange(useCaseEdits.setActor(diagram, actor.id, { side: event.target.value as UseCaseSide }))
                }
                className={cn(smallSelect, "w-16 text-ink-soft")}
              >
                <option value="left">Left</option>
                <option value="right">Right</option>
              </select>
              <Action
                label={`Remove ${actorName(index)}`}
                danger
                onClick={() =>
                  withUndo(
                    useCaseEdits.removeActor(diagram, actor.id),
                    actor.name.trim() ? `${actor.name.trim()} removed` : null,
                  )
                }
              >
                <Minus size={12} aria-hidden />
              </Action>
            </div>
          ))}
        </div>
        <Button
          variant="ghost"
          className={addButton}
          disabled={diagram.actors.length >= maxUseCaseActors}
          onClick={() => onChange(useCaseEdits.addActor(diagram))}
        >
          <Plus size={12} aria-hidden /> Actor
        </Button>
      </section>

      <section aria-labelledby={`${id}-cases`} className="grid gap-1">
        <h4 id={`${id}-cases`} className={heading}>
          Use cases: what they do with it, and who does each
        </h4>
        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-[13px]">
            <thead>
              <tr className="text-left font-mono text-[11px] text-ink-muted">
                <th className="px-2 py-1 font-normal">Use case</th>
                {diagram.actors.map((actor, index) => (
                  <th
                    key={actor.id}
                    className="w-16 max-w-16 truncate px-1 text-center font-normal"
                    title={actorName(index)}
                  >
                    {actorName(index)}
                  </th>
                ))}
                <th className="w-px" />
              </tr>
            </thead>
            <tbody>
              {diagram.cases.map((item, index) => (
                <tr key={item.id} className="group/row border-t border-line">
                  <td className="p-0">
                    <input
                      aria-label={`Use case ${index + 1}`}
                      value={item.name}
                      placeholder="Use case, e.g. Issue book"
                      onChange={(event) =>
                        onChange(useCaseEdits.setCase(diagram, item.id, { name: event.target.value }))
                      }
                      className={cn(nameInput, "min-w-40")}
                    />
                  </td>
                  {diagram.actors.map((actor, actorIndex) => (
                    <td key={actor.id} className="p-0 text-center">
                      <input
                        type="checkbox"
                        aria-label={`${actorName(actorIndex)} uses ${caseName(index)}`}
                        checked={item.actors.includes(actor.id)}
                        onChange={(event) =>
                          onChange(useCaseEdits.setUses(diagram, item.id, actor.id, event.target.checked))
                        }
                        className="size-3.5 cursor-pointer accent-ink"
                      />
                    </td>
                  ))}
                  <td className="pl-1">
                    <div className="flex">
                      <Action
                        label={`Move ${caseName(index)} up`}
                        disabled={index === 0}
                        onClick={() => onChange(useCaseEdits.moveCase(diagram, item.id, -1))}
                      >
                        <ArrowUp size={12} aria-hidden />
                      </Action>
                      <Action
                        label={`Move ${caseName(index)} down`}
                        disabled={index === diagram.cases.length - 1}
                        onClick={() => onChange(useCaseEdits.moveCase(diagram, item.id, 1))}
                      >
                        <ArrowDown size={12} aria-hidden />
                      </Action>
                      <Action
                        label={`Remove ${caseName(index)}`}
                        danger
                        onClick={() =>
                          withUndo(
                            useCaseEdits.removeCase(diagram, item.id),
                            item.name.trim() ? `${item.name.trim()} removed` : null,
                          )
                        }
                      >
                        <Minus size={12} aria-hidden />
                      </Action>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <div className="flex flex-wrap items-center gap-1">
          <Button
            variant="ghost"
            className={addButton}
            disabled={diagram.cases.length >= maxUseCases}
            onClick={() => onChange(useCaseEdits.addCase(diagram))}
          >
            <Plus size={12} aria-hidden /> Use case
          </Button>
          <span className="ml-auto text-[11px] text-ink-muted">
            The pages keep each actor&apos;s cases together, so their lines don&apos;t cross other cases.
          </span>
        </div>
      </section>

      {diagram.cases.length >= 2 ? (
        <section aria-labelledby={`${id}-relations`} className="grid gap-1">
          <h4 id={`${id}-relations`} className={heading}>
            Include and extend (optional)
          </h4>
          <div className="grid grid-cols-1">
            {diagram.relations.map((relation, index) => (
              <RelationRow
                key={relation.id}
                relation={relation}
                number={index + 1}
                cases={diagram.cases.map((item, caseIndex) => ({ id: item.id, name: caseName(caseIndex) }))}
                onChange={(patch) => onChange(useCaseEdits.setRelation(diagram, relation.id, patch))}
                onRemove={() => onChange(useCaseEdits.removeRelation(diagram, relation.id))}
              />
            ))}
          </div>
          <div className="flex flex-wrap items-center gap-1">
            <Button variant="ghost" className={addButton} onClick={() => onChange(useCaseEdits.addRelation(diagram))}>
              <Plus size={12} aria-hidden /> Include or extend
            </Button>
            <span className="ml-auto max-w-md text-right text-[11px] text-ink-muted">
              Includes: always does the other too (Borrow book includes Log in). Extends: sometimes adds to the other
              (Pay fine extends Return book).
            </span>
          </div>
        </section>
      ) : null}
    </div>
  );
}

function RelationRow({
  relation,
  number,
  cases,
  onChange,
  onRemove,
}: {
  relation: UseCaseRelation;
  number: number;
  cases: { id: string; name: string }[];
  onChange: (patch: Partial<Pick<UseCaseRelation, "kind" | "from" | "to">>) => void;
  onRemove: () => void;
}) {
  const caseSelect = (value: string, label: string, onPick: (id: string) => void) => (
    <select
      aria-label={label}
      value={value}
      onChange={(event) => onPick(event.target.value)}
      className={cn(smallSelect, "min-w-0 flex-1 text-[13px] text-ink")}
    >
      {cases.map((item) => (
        <option key={item.id} value={item.id}>
          {item.name}
        </option>
      ))}
    </select>
  );
  const same = relation.from === relation.to;
  return (
    <div className="group/row flex items-center gap-1 border-t border-line">
      {caseSelect(relation.from, `Arrow ${number}: from`, (from) => onChange({ from }))}
      <select
        aria-label={`Arrow ${number}: kind`}
        value={relation.kind}
        onChange={(event) => onChange({ kind: event.target.value as UseCaseRelation["kind"] })}
        className={cn(smallSelect, "w-20 font-mono text-ink-soft")}
      >
        <option value="include">includes</option>
        <option value="extend">extends</option>
      </select>
      {caseSelect(relation.to, `Arrow ${number}: to`, (to) => onChange({ to }))}
      {same ? <span className="text-[11px] text-danger">Pick two different cases</span> : null}
      <Action label={`Remove arrow ${number}`} danger onClick={onRemove}>
        <Minus size={12} aria-hidden />
      </Action>
    </div>
  );
}
