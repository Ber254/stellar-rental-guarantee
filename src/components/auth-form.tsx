"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";

import { apiErrorMessage } from "@/lib/i18n";

import { useI18n } from "./i18n-provider";
import { Alert, Button, Card, Field, Input } from "./ui";

export function AuthForm({
  mode,
  next = "/dashboard",
}: {
  mode: "login" | "register";
  /** Where to land after signing in; already sanitized by the page. */
  next?: string;
}) {
  const router = useRouter();
  const { t } = useI18n();
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const [alias, setAlias] = useState("");
  const [aliasCheck, setAliasCheck] = useState<{ alias: string; available: boolean } | null>(null);
  const isRegister = mode === "register";
  const aliasTooShort = alias.trim().length < 3;
  const aliasStatus: "idle" | "checking" | "available" | "unavailable" = aliasTooShort
    ? "idle"
    : aliasCheck?.alias !== alias
      ? "checking"
      : aliasCheck.available
        ? "available"
        : "unavailable";

  useEffect(() => {
    if (!isRegister || aliasTooShort) return;
    let cancelled = false;
    const timeout = setTimeout(async () => {
      const response = await fetch(`/api/users/alias?alias=${encodeURIComponent(alias)}`);
      const body = await response.json().catch(() => ({}));
      if (!cancelled) setAliasCheck({ alias, available: Boolean(body.available) });
    }, 300);
    return () => {
      cancelled = true;
      clearTimeout(timeout);
    };
  }, [alias, isRegister, aliasTooShort]);

  async function onSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    setPending(true);
    const form = new FormData(event.currentTarget);
    const response = await fetch(`/api/auth/${mode}`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(Object.fromEntries(form)),
    });
    setPending(false);

    if (!response.ok) {
      const body = await response.json().catch(() => ({}));
      setError(apiErrorMessage(t, body, t.auth.genericError));
      return;
    }
    router.replace(next);
    router.refresh();
  }

  async function quickLogin(email: string, password: string) {
    setError(null);
    setPending(true);
    const response = await fetch("/api/auth/login", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ email, password }),
    });
    setPending(false);

    if (!response.ok) {
      const body = await response.json().catch(() => ({}));
      setError(apiErrorMessage(t, body, t.auth.genericError));
      return;
    }
    router.replace(next);
    router.refresh();
  }

  return (
    <div className="mx-auto max-w-md space-y-6">
      <div className="flex flex-col items-center text-center">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src="/safexy-icon.png"
          alt="Safexy"
          className="h-14 w-auto drop-shadow-[0_4px_14px_rgba(56,152,255,0.4)]"
        />
        <p className="mt-2 text-2xl font-extrabold lowercase tracking-tight text-fg">
          safexy
        </p>
        <p className="text-xs font-medium text-muted">Tu garantía, sin vueltas.</p>
      </div>
      <Card
        title={isRegister ? t.auth.createTitle : t.auth.signInTitle}
        description={
          isRegister ? t.auth.createDescription : t.auth.signInDescription
        }
      >
        <form onSubmit={onSubmit} className="space-y-4">
          {isRegister && (
            <Field label={t.auth.name}>
              <Input name="name" required minLength={2} autoComplete="given-name" />
            </Field>
          )}
          {isRegister && (
            <Field label={t.auth.lastName}>
              <Input name="lastName" autoComplete="family-name" />
            </Field>
          )}
          {isRegister && (
            <Field
              label={t.auth.alias}
              hint={
                aliasStatus === "checking"
                  ? t.profile.aliasChecking
                  : aliasStatus === "available"
                    ? t.profile.aliasAvailable
                    : aliasStatus === "unavailable"
                      ? t.profile.aliasUnavailable
                      : t.auth.aliasHint
              }
            >
              <Input
                name="alias"
                required
                minLength={3}
                maxLength={30}
                pattern="[a-z0-9](?:[a-z0-9._-]{1,28}[a-z0-9])?"
                placeholder={t.auth.aliasPlaceholder}
                value={alias}
                onChange={(event) => setAlias(event.target.value.toLowerCase())}
              />
            </Field>
          )}
          <Field label={t.auth.email}>
            <Input name="email" type="email" required autoComplete="email" />
          </Field>
          <Field label={t.auth.password}>
            <Input
              name="password"
              type="password"
              required
              minLength={isRegister ? 8 : 1}
              autoComplete={isRegister ? "new-password" : "current-password"}
            />
          </Field>
          {isRegister && (
            <Field
              label={t.auth.stellarAddress}
              hint={t.auth.stellarAddressHint}
            >
              <Input name="stellarAddress" placeholder="G..." />
            </Field>
          )}
          {error && <Alert tone="error">{error}</Alert>}
          <Button type="submit" disabled={pending} className="w-full">
            {pending
              ? t.auth.wait
              : isRegister
                ? t.nav.signUp
                : t.nav.signIn}
          </Button>
        </form>
        <p className="mt-4 text-sm text-muted">
          {isRegister ? (
            <>
              {t.auth.haveAccount}{" "}
              <Link href="/login" className="underline">
                {t.nav.signIn}
              </Link>
            </>
          ) : (
            <>
              {t.auth.noAccount}{" "}
              <Link href="/register" className="underline">
                {t.auth.createOne}
              </Link>
            </>
          )}
        </p>

        {!isRegister && (
          <div className="mt-5 space-y-2 border-t border-line pt-4">
            <p className="text-xs font-medium text-fg">{t.auth.reviewerTitle}</p>
            <p className="text-xs text-muted">{t.auth.reviewerHint}</p>
            <div className="flex flex-col gap-2 pt-1">
              <Button
                type="button"
                variant="secondary"
                disabled={pending}
                onClick={() => quickLogin("alice@example.com", "demo1234")}
              >
                {t.auth.reviewerGuarantor}
              </Button>
              <Button
                type="button"
                variant="secondary"
                disabled={pending}
                onClick={() => quickLogin("bob@example.com", "demo1234")}
              >
                {t.auth.reviewerLandlord}
              </Button>
            </div>
          </div>
        )}
      </Card>
    </div>
  );
}
