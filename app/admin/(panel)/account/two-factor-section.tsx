"use client";

import { Copy, DownloadSimple } from "@phosphor-icons/react";
import { useMutation } from "@tanstack/react-query";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { toast } from "sonner";

import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Field, useFieldIds } from "@/components/ui/field";
import { OtpInput } from "@/components/ui/otp-input";
import { PasswordInput } from "@/components/ui/password-input";
import { Spinner } from "@/components/ui/spinner";
import { actionCallFailed } from "@/lib/action-errors";
import { authClient } from "@/lib/auth/client";
import { authErrorMessage } from "@/lib/auth/errors";
import { removeAuthenticator } from "./actions";

/*
 * Two-step sign-in on the account page. It's always on: after the password, a code is emailed. Here an admin can add
 * an authenticator app (with ten backup codes, shown once), get new backup codes, or remove the app (a new phone).
 */

type Step =
  | { kind: "idle" }
  | { kind: "password"; for: "setup" | "codes" | "remove" }
  | { kind: "scan"; uri: string; codes: string[] }
  | { kind: "codes"; codes: string[] };

export function TwoFactorSection({ email, hasApp }: { email: string; hasApp: boolean }) {
  const [step, setStep] = useState<Step>({ kind: "idle" });
  const router = useRouter();
  const finish = (message: string) => {
    setStep({ kind: "idle" });
    toast.success(message);
    router.refresh();
  };

  return (
    <div className="grid gap-5">
      <dl className="grid gap-3 text-sm">
        <div className="grid gap-0.5">
          <dt className="text-ink-muted">Emailed code</dt>
          <dd className="text-ink">
            On. After your password, a code goes to <b className="font-medium">{email}</b>.
          </dd>
        </div>
        <div className="grid gap-0.5">
          <dt className="text-ink-muted">Authenticator app</dt>
          <dd className="text-ink">
            {hasApp
              ? "Set up. At sign-in you can type its code instead, or one of your backup codes."
              : "Not set up. An app (Google Authenticator, 1Password, Authy…) works without email, and gives you backup codes."}
          </dd>
        </div>
      </dl>

      {step.kind === "idle" ? (
        <div className="flex flex-wrap gap-2">
          {hasApp ? (
            <>
              <Button variant="secondary" onClick={() => setStep({ kind: "password", for: "codes" })}>
                New backup codes
              </Button>
              <Button variant="ghost" onClick={() => setStep({ kind: "password", for: "remove" })}>
                Remove the app
              </Button>
            </>
          ) : (
            <Button variant="secondary" onClick={() => setStep({ kind: "password", for: "setup" })}>
              Set up an authenticator app
            </Button>
          )}
        </div>
      ) : null}

      {step.kind === "password" ? (
        <PasswordStep
          purpose={step.for}
          onCancel={() => setStep({ kind: "idle" })}
          onSetup={(uri, codes) => setStep({ kind: "scan", uri, codes })}
          onCodes={(codes) => setStep({ kind: "codes", codes })}
          onRemoved={() => finish("The app was removed. Sign-in codes come by email.")}
        />
      ) : null}

      {step.kind === "scan" ? (
        <ScanStep
          uri={step.uri}
          onCancel={() => setStep({ kind: "idle" })}
          onVerified={() => setStep({ kind: "codes", codes: step.codes })}
        />
      ) : null}

      {step.kind === "codes" ? (
        <BackupCodes codes={step.codes} onDone={() => finish("Two-step sign-in is ready with your app.")} />
      ) : null}
    </div>
  );
}

function PasswordStep({
  purpose,
  onCancel,
  onSetup,
  onCodes,
  onRemoved,
}: {
  purpose: "setup" | "codes" | "remove";
  onCancel: () => void;
  onSetup: (uri: string, codes: string[]) => void;
  onCodes: (codes: string[]) => void;
  onRemoved: () => void;
}) {
  const ids = useFieldIds();
  const run = useMutation({
    mutationFn: async (password: string) => {
      if (purpose === "setup") {
        const { data, error } = await authClient.twoFactor.enable({ password, method: "totp" });
        if (error) throw error;
        if (data.method !== "totp") throw new Error("The app couldn't be set up. Try again.");
        onSetup(data.totpURI, data.backupCodes);
      } else if (purpose === "codes") {
        const { data, error } = await authClient.twoFactor.generateBackupCodes({ password });
        if (error) throw error;
        onCodes(data.backupCodes);
      } else {
        const result = await removeAuthenticator(password).catch((error: unknown) => ({
          ok: false as const,
          error: actionCallFailed(error, "The app couldn't be removed. Try again."),
        }));
        if (!result.ok) throw new Error(result.error);
        onRemoved();
      }
    },
  });
  const labels = {
    setup: { button: "Continue", note: "Your password first, to set up the app." },
    codes: { button: "Make new codes", note: "Your old backup codes stop working once the new ones are made." },
    remove: {
      button: "Remove the app",
      note: "Sign-in codes will come by email only, and your backup codes stop working.",
    },
  }[purpose];

  return (
    <form
      className="grid max-w-sm gap-4"
      onSubmit={(event) => {
        event.preventDefault();
        run.mutate(String(new FormData(event.currentTarget).get("password")));
      }}
    >
      <p className="text-sm text-ink-soft">{labels.note}</p>
      {run.error ? <Alert>{authErrorMessage(run.error)}</Alert> : null}
      <Field label="Password" htmlFor={ids("password")}>
        <PasswordInput id={ids("password")} name="password" autoComplete="current-password" required autoFocus />
      </Field>
      <div className="flex gap-2">
        <Button type="submit" variant={purpose === "remove" ? "danger" : "secondary"} pending={run.isPending}>
          {labels.button}
        </Button>
        <Button type="button" variant="ghost" onClick={onCancel}>
          Cancel
        </Button>
      </div>
    </form>
  );
}

/**
 * The otpauth:// link as a QR code for the app to scan. Drawn in the browser (the secret never leaves it), with the
 * QR library loaded only here, when an admin sets up an app.
 */
function SetupQr({ uri }: { uri: string }) {
  const [svg, setSvg] = useState<string | null>(null);
  useEffect(() => {
    let live = true;
    import("qrcode")
      .then((qr) => qr.toString(uri, { type: "svg", margin: 0, errorCorrectionLevel: "M" }))
      .then((drawn) => live && setSvg(drawn))
      .catch(() => live && setSvg(null));
    return () => {
      live = false;
    };
  }, [uri]);
  return (
    <div className="grid size-44 place-items-center border border-line bg-white p-3">
      {svg ? (
        // eslint-disable-next-line @next/next/no-img-element -- a data URL drawn here, nothing for next/image to optimise
        <img
          src={`data:image/svg+xml;utf8,${encodeURIComponent(svg)}`}
          alt="QR code for your authenticator app"
          className="size-full"
        />
      ) : (
        <Spinner />
      )}
    </div>
  );
}

/** The app's secret from its otpauth:// link, in groups of four for typing. */
function setupKey(uri: string) {
  const secret = new URL(uri).searchParams.get("secret") ?? "";
  return secret.match(/.{1,4}/g)?.join(" ") ?? secret;
}

function ScanStep({ uri, onCancel, onVerified }: { uri: string; onCancel: () => void; onVerified: () => void }) {
  const [code, setCode] = useState("");
  const verify = useMutation({
    mutationFn: async (value: string) => {
      const { error } = await authClient.twoFactor.verifyTotp({ code: value });
      if (error) throw error;
    },
    onSuccess: onVerified,
    onError: () => setCode(""),
  });
  const key = setupKey(uri);

  return (
    <div className="grid max-w-md gap-5">
      <ol className="grid gap-4 text-sm text-ink-soft">
        <li className="grid gap-2">
          <span>
            <b className="font-medium text-ink">1.</b> Scan this with your authenticator app. Or add an account by hand
            with the setup key under it (time-based); on a phone, &ldquo;Open in the app&rdquo; fills it in.
          </span>
          <SetupQr uri={uri} />
          <code className="w-fit border border-line bg-sunken px-3 py-2 font-mono text-[15px] tracking-wider text-ink select-all">
            {key}
          </code>
          <div className="flex flex-wrap gap-2">
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={() =>
                navigator.clipboard
                  .writeText(key.replace(/\s/g, ""))
                  .then(() => toast.success("Setup key copied"))
                  .catch(() => toast.error("Couldn't copy. Select the key and copy it."))
              }
            >
              <Copy size={14} aria-hidden /> Copy the key
            </Button>
            <a
              href={uri}
              className="inline-flex h-8 items-center px-2 text-[13px] text-ink-soft underline decoration-line-strong underline-offset-4 hover:text-ink"
            >
              Open in the app
            </a>
          </div>
        </li>
        <li className="grid gap-2">
          <span>
            <b className="font-medium text-ink">2.</b> Type the 6-digit code the app shows for Hernehoraa.
          </span>
          {verify.error ? <Alert>{authErrorMessage(verify.error)}</Alert> : null}
          <OtpInput
            label="Code from the app"
            value={code}
            onChange={setCode}
            onComplete={(full) => verify.mutate(full)}
            disabled={verify.isPending}
            invalid={Boolean(verify.error)}
            autoFocus
          />
        </li>
      </ol>
      <div className="flex gap-2">
        <Button
          type="button"
          variant="secondary"
          disabled={code.length < 6}
          pending={verify.isPending}
          onClick={() => verify.mutate(code)}
        >
          Check the code
        </Button>
        <Button type="button" variant="ghost" onClick={onCancel}>
          Cancel
        </Button>
      </div>
    </div>
  );
}

function BackupCodes({ codes, onDone }: { codes: string[]; onDone: () => void }) {
  const text = `Hernehoraa admin backup codes. Each works once, instead of a code from the app.\n\n${codes.join("\n")}\n`;
  return (
    <div className="grid max-w-md gap-4">
      <Alert tone="success">
        Save these backup codes somewhere safe, away from your phone. Each one signs you in once if you don&apos;t have
        the app. They aren&apos;t shown again.
      </Alert>
      <ul aria-label="Backup codes" className="grid grid-cols-2 gap-x-6 gap-y-1.5 border border-line bg-sunken p-4">
        {codes.map((code) => (
          <li key={code} className="font-mono text-[14px] tracking-wide text-ink select-all">
            {code}
          </li>
        ))}
      </ul>
      <div className="flex flex-wrap gap-2">
        <Button
          type="button"
          variant="ghost"
          size="sm"
          onClick={() =>
            navigator.clipboard
              .writeText(text)
              .then(() => toast.success("Backup codes copied"))
              .catch(() => toast.error("Couldn't copy. Select the codes and copy them."))
          }
        >
          <Copy size={14} aria-hidden /> Copy
        </Button>
        <Button
          type="button"
          variant="ghost"
          size="sm"
          onClick={() => {
            const url = URL.createObjectURL(new Blob([text], { type: "text/plain" }));
            const link = Object.assign(document.createElement("a"), {
              href: url,
              download: "hernehoraa-backup-codes.txt",
            });
            link.click();
            URL.revokeObjectURL(url);
          }}
        >
          <DownloadSimple size={14} aria-hidden /> Download
        </Button>
      </div>
      <div>
        <Button type="button" variant="secondary" onClick={onDone}>
          I&apos;ve saved them
        </Button>
      </div>
    </div>
  );
}
