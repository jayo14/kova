"use client";

import { useCallback, useEffect, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import Link from "next/link";
import {
  CheckError,
  Checkup,
  CheckResult,
  getCheckup,
  keepAccount,
  runAgain,
  setDaily,
  Status,
} from "@/lib/api/checks";
import { card, field, Frame, primaryButton, quietButton, sandCard } from "./frame";

const POLL_MS = 1500;

const BADGES: Record<Status, { label: string; className: string }> = {
  works: { label: "Works", className: "bg-green-100 text-green-800 dark:bg-green-950 dark:text-green-300" },
  broken: { label: "Broken", className: "bg-red-100 text-red-800 dark:bg-red-950 dark:text-red-300" },
  needs_help: { label: "Needs your help", className: "bg-amber-100 text-amber-900 dark:bg-amber-950 dark:text-amber-200" },
};

const host = (url: string) => url.replace(/^https?:\/\//, "").replace(/\/$/, "");
const image = (data: string) => `data:image/jpeg;base64,${data}`;

export function CheckView() {
  const { checkupId } = useParams<{ checkupId: string }>();
  const [checkup, setCheckup] = useState<Checkup | null>(null);
  const [error, setError] = useState<CheckError | null>(null);
  const [reload, setReload] = useState(0);

  useEffect(() => {
    let stopped = false;
    let timer: ReturnType<typeof setTimeout>;
    const poll = async () => {
      try {
        const next = await getCheckup(checkupId);
        if (stopped) return;
        setCheckup(next);
        setError(null);
        if (next.status === "queued" || next.status === "running") timer = setTimeout(poll, POLL_MS);
      } catch (problem) {
        if (stopped) return;
        const failure = problem as CheckError;
        setError(failure);
        // Keep trying through dropped connections and busy moments.
        if (failure.status === 0 || failure.status === 429 || failure.status >= 500) {
          timer = setTimeout(poll, POLL_MS * 3);
        }
      }
    };
    poll();
    return () => {
      stopped = true;
      clearTimeout(timer);
    };
  }, [checkupId, reload]);

  const refresh = useCallback(() => setReload((n) => n + 1), []);

  if (!checkup) {
    return (
      <Frame>
        {error ? (
          <div className={`${card} flex flex-col items-start`}>
            <p role="alert" className="font-medium">
              {error.status === 401 || error.status === 404
                ? "These results belong to another browser or account."
                : error.message}
            </p>
            <Link href="/" className={`${primaryButton} mt-3`}>Check an app</Link>
          </div>
        ) : (
          <p role="status" className="py-20 text-center text-mut">Loading…</p>
        )}
      </Frame>
    );
  }

  return <Results checkup={checkup} refresh={refresh} />;
}

function Results({ checkup, refresh }: { checkup: Checkup; refresh: () => void }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const running = checkup.status === "queued" || checkup.status === "running";
  const broken = checkup.results.filter((r) => r.status === "broken").length;
  const needsPermission = checkup.results.some((r) => r.needs === "permission");
  const needsLogin = checkup.results.some((r) => r.needs === "login");
  const needsOwnership = checkup.results.some((r) => r.needs === "ownership");

  async function rerun(options: Parameters<typeof runAgain>[1] = {}) {
    setBusy(true);
    setError(null);
    try {
      const { checkup_id } = await runAgain(checkup.app_id, options);
      if (checkup_id === checkup.id) refresh();
      else router.push(`/check/${checkup_id}`);
    } catch (problem) {
      setError((problem as Error).message);
    } finally {
      setBusy(false);
    }
  }

  const headline = running
    ? "Kova is using your app"
    : checkup.status === "failed"
      ? "The check did not finish"
      : broken
        ? `${broken} thing${broken > 1 ? "s are" : " is"} broken`
        : needsPermission || needsLogin || needsOwnership
          ? "Nothing broken so far"
          : "Everything checked works";

  const found = (status: Status) => checkup.results.filter((result) => result.status === status);
  const tone = broken ? "bg-brand" : "bg-night";

  return (
    <Frame>
      <section className={`mb-3 flex min-h-72 flex-col rounded-[2rem] p-6 text-cream transition-colors duration-500 sm:min-h-96 sm:p-10 ${tone}`}>
        <p className="break-all font-semibold text-cream/85">{host(checkup.url)}</p>
        <h1 className="mt-3 max-w-4xl text-balance font-heading text-5xl font-bold leading-[0.95] tracking-[-0.04em] sm:text-7xl" aria-live="polite">{headline}</h1>
        <div className="mt-auto flex flex-wrap items-end justify-between gap-6 pt-10">
          <dl className="flex gap-8">
            {(Object.keys(BADGES) as Status[]).map((status) => (
              <div key={status} className="flex flex-col-reverse">
                <dt className="text-sm text-cream/80">{BADGES[status].label}</dt>
                <dd className="font-heading text-4xl font-bold leading-none tracking-tight">{found(status).length}</dd>
              </div>
            ))}
          </dl>
          {!running && (
            <button type="button" className="rounded-full bg-cream px-6 py-3 text-sm font-semibold text-[#2A170D] transition hover:opacity-90 disabled:opacity-50" disabled={busy} onClick={() => rerun()}>
              Check again
            </button>
          )}
        </div>
      </section>

      {error && <p role="alert" className={`${card} mb-3 font-medium text-red-700 dark:text-red-400`}>{error}</p>}
      {checkup.error_message && <p role="alert" className={`${card} mb-3 font-medium`}>{checkup.error_message}</p>}

      {running && (
        <div className="mb-3 rounded-[2rem] bg-sand p-3 sm:p-5">
          <div className="flex items-center gap-3 px-3 py-2">
            <span className="size-2.5 shrink-0 rounded-full bg-brand motion-safe:animate-pulse" />
            <p role="status" className="font-semibold">
              {checkup.status === "queued" ? "Waiting for a free browser…" : `${checkup.current_step ?? "Working"}…`}
            </p>
          </div>
          {checkup.live_frame && (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={image(checkup.live_frame)} alt="What Kova sees right now" className="mt-2 w-full rounded-[1.5rem]" />
          )}
          <p className="px-3 pb-1 pt-3 text-sm text-mut">A small app takes about a minute and a large one a few. Results appear below as each one is proven.</p>
        </div>
      )}

      <ul className="space-y-3">
        {found("broken").map((result) => <BrokenCard key={result.key} result={result} />)}
      </ul>

      <div className={`mt-3 grid gap-3 ${found("needs_help").length && found("works").length ? "lg:grid-cols-2" : ""}`}>
        <ResultList title="Needs your help" results={found("needs_help")} tone="bg-sand" />
        <ResultList title="Works" results={found("works")} tone="bg-surface" />
      </div>

      {!running && needsOwnership && checkup.verify_tag && (
        <OwnershipPanel tag={checkup.verify_tag} busy={busy} onAdded={() => rerun({ allow_test_data: true })} />
      )}
      {!running && needsPermission && <PermissionPanel busy={busy} onAllow={() => rerun({ allow_test_data: true })} />}
      {!running && needsLogin && <LoginPanel busy={busy} onLogin={(login) => rerun({ login })} />}
      {!running && checkup.status === "done" && <DailyPanel checkup={checkup} refresh={refresh} />}
    </Frame>
  );
}

/** The most important thing on the page: what broke, the proof, and the fix. */
function BrokenCard({ result }: { result: CheckResult }) {
  const [copied, setCopied] = useState<"no" | "yes" | "failed">("no");

  async function copy() {
    try {
      await navigator.clipboard.writeText(result.fix_prompt!);
      setCopied("yes");
    } catch {
      setCopied("failed");
    }
  }

  return (
    <li className={`grid gap-8 rounded-[2rem] bg-surface p-6 sm:p-10 ${result.screenshot ? "lg:grid-cols-2" : ""}`}>
      <div className="flex min-w-0 flex-col items-start">
        <Badge status={result.status} />
        <h2 className="mt-4 font-heading text-3xl font-bold leading-none tracking-[-0.03em] sm:text-4xl">{result.title}</h2>
        <p className="mt-3 text-lg leading-relaxed text-mut">{result.summary}</p>
        {result.steps.length > 0 && (
          <ol className="mt-5 list-decimal space-y-1 break-words pl-5 text-sm text-mut">
            {result.steps.map((step, index) => <li key={index}>{step}</li>)}
          </ol>
        )}
        {result.details.length > 0 && <Details details={result.details} />}
        {result.fix_prompt && (
          <div className="mt-auto w-full pt-8">
            <button type="button" onClick={copy} className={primaryButton}>
              {copied === "yes" ? "Copied. Paste it into your AI builder." : "Copy fix prompt"}
            </button>
            {copied === "failed" && (
              <textarea readOnly value={result.fix_prompt} rows={8} aria-label="Fix prompt" className={`${field} mt-2 text-sm`} onFocus={(e) => e.target.select()} />
            )}
          </div>
        )}
      </div>
      {result.screenshot && (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={image(result.screenshot)} alt={`Screenshot: ${result.title}`} className="w-full self-start rounded-2xl border border-ink/10" />
      )}
    </li>
  );
}

function ResultList({ title, results, tone }: { title: string; results: CheckResult[]; tone: string }) {
  if (!results.length) return null;
  return (
    <section className={`self-start rounded-[2rem] p-6 sm:p-8 ${tone}`}>
      <h2 className="font-heading text-2xl font-bold tracking-tight">{title}</h2>
      <ul className="mt-4 divide-y divide-ink/10">
        {results.map((result) => (
          <li key={result.key} className="py-4 last:pb-0">
            <h3 className="font-semibold">{result.title}</h3>
            <p className="mt-1 leading-relaxed text-mut">{result.summary}</p>
            {(result.screenshot || result.details.length > 0) && (
              <details className="mt-2 text-sm">
                <summary className="cursor-pointer font-medium text-accent-ink">See what Kova saw</summary>
                {result.screenshot && (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={image(result.screenshot)} alt={`Screenshot: ${result.title}`} className="mt-3 w-full rounded-2xl border border-ink/10" />
                )}
                {result.details.length > 0 && <Details details={result.details} />}
              </details>
            )}
          </li>
        ))}
      </ul>
    </section>
  );
}

const Badge = ({ status }: { status: Status }) => (
  <span className={`rounded-full px-3 py-1 text-xs font-bold ${BADGES[status].className}`}>{BADGES[status].label}</span>
);

const Details = ({ details }: { details: string[] }) => (
  <ul className="mt-3 w-full space-y-1 break-words font-mono text-xs text-mut">
    {details.map((detail, index) => <li key={index}>{detail}</li>)}
  </ul>
);

function PermissionPanel({ busy, onAllow }: { busy: boolean; onAllow: () => void }) {
  const [agreed, setAgreed] = useState(false);
  return (
    <section className={`${sandCard} mt-3`}>
      <h2 className="font-heading text-2xl font-bold tracking-tight">Let Kova try your forms and checkout</h2>
      <p className="mt-1 text-sm text-mut">
        Kova will sign up, send messages and open your checkout, without paying, using fake details ending in @example.com. These will
        appear in your app&apos;s data and in any notifications it sends.
      </p>
      <label className="mt-3 flex items-start gap-2 text-sm">
        <input type="checkbox" checked={agreed} onChange={(e) => setAgreed(e.target.checked)} className="mt-1" />
        This is my app and I am happy for Kova to submit test data to it.
      </label>
      <button type="button" disabled={!agreed || busy} onClick={onAllow} className={`${primaryButton} mt-3`}>Check my forms</button>
    </section>
  );
}

function OwnershipPanel({ tag, busy, onAdded }: { tag: string; busy: boolean; onAdded: () => void }) {
  const [agreed, setAgreed] = useState(false);
  const [copied, setCopied] = useState(false);
  const prompt = `Add this tag inside the <head> of my app's home page, then publish. Change nothing else.\n\n${tag}`;

  return (
    <section className={`${sandCard} mt-3`}>
      <h2 className="font-heading text-2xl font-bold tracking-tight">Let Kova try your forms and checkout</h2>
      <p className="mt-1 text-sm text-mut">
        First show that this app is yours. Paste this into your AI builder and publish your app.
      </p>
      <pre className="mt-3 whitespace-pre-wrap break-all rounded-2xl bg-surface p-4 font-mono text-xs">{prompt}</pre>
      <button
        type="button"
        className={`${quietButton} mt-2`}
        // Where copying is blocked, the text above can still be selected by hand.
        onClick={() => navigator.clipboard.writeText(prompt).then(() => setCopied(true), () => {})}
      >
        {copied ? "Copied" : "Copy"}
      </button>
      <label className="mt-4 flex items-start gap-2 text-sm">
        <input type="checkbox" checked={agreed} onChange={(e) => setAgreed(e.target.checked)} className="mt-1" />
        Kova may sign up, send messages and open checkout (never paying) with fake @example.com details. These will appear in my app&apos;s data.
      </label>
      <button type="button" disabled={!agreed || busy} onClick={onAdded} className={`${primaryButton} mt-3`}>
        I&apos;ve published it, check my forms
      </button>
    </section>
  );
}

function LoginPanel({ busy, onLogin }: { busy: boolean; onLogin: (login: { email: string; password: string }) => void }) {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  return (
    <form
      className={`${card} mt-3`}
      onSubmit={(event) => {
        event.preventDefault();
        onLogin({ email, password });
      }}
    >
      <h2 className="font-heading text-2xl font-bold tracking-tight">Check that people can log in</h2>
      <p className="mt-1 text-sm text-mut">
        Give Kova a test account on your app, not your own. The password is stored encrypted.
      </p>
      <div className="mt-3 grid gap-2 sm:grid-cols-2">
        <input required value={email} onChange={(e) => setEmail(e.target.value)} placeholder="Test account email" aria-label="Test account email" autoComplete="off" className={field} />
        <input required type="password" value={password} onChange={(e) => setPassword(e.target.value)} placeholder="Test account password" aria-label="Test account password" autoComplete="new-password" className={field} />
      </div>
      <button type="submit" disabled={busy} className={`${primaryButton} mt-3`}>Check login</button>
    </form>
  );
}

function DailyPanel({ checkup, refresh }: { checkup: Checkup; refresh: () => void }) {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<CheckError | null>(null);

  async function act(work: () => Promise<unknown>) {
    setBusy(true);
    setError(null);
    try {
      await work();
      refresh();
    } catch (problem) {
      setError(problem as CheckError);
    } finally {
      setBusy(false);
    }
  }

  const alerts = checkup.email_alerts
    ? "Kova emails you when something that worked stops working."
    : "Email alerts are not set up on this server yet, so look at My apps to see the result.";

  if (checkup.daily) {
    return (
      <section className={`${card} mt-3`}>
        <h2 className="font-heading text-2xl font-bold tracking-tight">Checking this app every day</h2>
        <p className="mt-1 text-sm text-mut">{alerts}</p>
        <div className="mt-3 flex flex-wrap gap-2">
          <Link href="/apps" className={primaryButton}>My apps</Link>
          <button type="button" disabled={busy} className={quietButton} onClick={() => act(() => setDaily(checkup.app_id, false))}>Stop daily checks</button>
        </div>
      </section>
    );
  }

  return (
    <section className={`${card} mt-3`}>
      <h2 className="font-heading text-2xl font-bold tracking-tight">Check this every day</h2>
      <p className="mt-1 text-sm text-mut">
        {alerts}
        {checkup.allow_test_data && " Each daily check sends test details to your forms again."}
      </p>
      {checkup.is_guest ? (
        <form
          className="mt-3 space-y-2"
          onSubmit={(event) => {
            event.preventDefault();
            act(async () => {
              await keepAccount(email, password);
              await setDaily(checkup.app_id, true);
            });
          }}
        >
          <div className="grid gap-2 sm:grid-cols-2">
            <input required type="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="Your email" aria-label="Your email" autoComplete="email" className={field} />
            <input type="password" minLength={8} required={!checkup.email_alerts} value={password} onChange={(e) => setPassword(e.target.value)} placeholder={checkup.email_alerts ? "Password (optional)" : "Choose a password"} aria-label="Password" autoComplete="new-password" className={field} />
          </div>
          <button type="submit" disabled={busy} className={primaryButton}>Start daily checks</button>
          <p className="text-sm text-mut">
            This makes an account. You accept the <Link href="/terms" className="underline">terms</Link> and{" "}
            <Link href="/privacy" className="underline">privacy policy</Link>.
          </p>
        </form>
      ) : (
        <button type="button" disabled={busy} className={`${primaryButton} mt-3`} onClick={() => act(() => setDaily(checkup.app_id, true))}>Start daily checks</button>
      )}
      {error && (
        <p role="alert" className="mt-2 text-sm font-medium text-red-700 dark:text-red-400">
          {error.message}{" "}
          {error.status === 409 && <Link href="/auth/login?redirect=/apps" className="underline">Sign in</Link>}
        </p>
      )}
    </section>
  );
}
