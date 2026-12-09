"use client";

import { type ReactNode, useState } from "react";

import { Field } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { slugify } from "@/lib/catalog/slug";

/**
 * Name and URL-name inputs. The URL name follows the name until the admin
 * edits it by hand; existing records keep their slug unless changed.
 */
export function NameAndSlugFields({
  nameLabel = "Name",
  defaultName = "",
  defaultSlug = "",
  urlPrefix,
  errors,
  className = { name: "sm:col-span-4", slug: "sm:col-span-4" },
  afterName,
  afterSlug,
}: {
  nameLabel?: string;
  defaultName?: string;
  defaultSlug?: string;
  /** Shown before the slug under the field, e.g. "/u/". Leave out when a preview beside the form shows the URL. */
  urlPrefix?: string;
  errors: { name?: string; slug?: string };
  /** Grid spans inside a FormGroup. */
  className?: { name?: string; slug?: string };
  /** Fields that sit beside the name and beside the URL name, in tab order. */
  afterName?: ReactNode;
  afterSlug?: ReactNode;
}) {
  const [name, setName] = useState(defaultName);
  const [slug, setSlug] = useState(defaultSlug);
  const [slugTouched, setSlugTouched] = useState(Boolean(defaultSlug));

  return (
    <>
      <Field label={nameLabel} htmlFor="name" error={errors.name} className={className.name}>
        <Input
          id="name"
          name="name"
          value={name}
          required
          maxLength={160}
          aria-invalid={Boolean(errors.name) || undefined}
          onChange={(event) => {
            setName(event.target.value);
            if (!slugTouched) setSlug(slugify(event.target.value));
          }}
        />
      </Field>
      {afterName}
      <Field
        label="URL name"
        htmlFor="slug"
        error={errors.slug}
        className={className.slug}
        hint={
          urlPrefix === undefined ? (
            "Lowercase letters, numbers and hyphens"
          ) : (
            <span className="font-mono text-xs">
              {urlPrefix}
              <span className="text-ink">{slug || "…"}</span>
            </span>
          )
        }
      >
        <Input
          id="slug"
          name="slug"
          value={slug}
          required
          maxLength={80}
          pattern="[a-z0-9]+(-[a-z0-9]+)*"
          title="Lowercase letters, numbers and single hyphens"
          className="font-mono text-sm"
          aria-invalid={Boolean(errors.slug) || undefined}
          onChange={(event) => {
            setSlugTouched(true);
            setSlug(event.target.value.toLowerCase());
          }}
        />
      </Field>
      {afterSlug}
    </>
  );
}
