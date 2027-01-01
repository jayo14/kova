"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { adoptGuestApps, listApps, removeApp, runAgain, setDaily, WatchedApp } from "@/lib/api/checks";
import { Frame, PageTitle, primaryButton, sandCard } from "./frame";
import { LinkForm } from "./link-form";

const POLL_MS = 4000;

const isRunning = (app: WatchedApp) => app.checkup_status === "queued" || app.checkup_status === "running";

/** What to say about an app, and the flat colour that says it. */
function verdict(app: WatchedApp) {
  if (isRunning(app)) return { says: "Kova is using it now", tone: "bg-sand text-ink" };
  if (app.checkup_status === "failed") return { says: "The last check did not finish", tone: "bg-clay text-[#2A170D]" };
  if (app.health === "broken") return { says: "Something is broken", tone: "bg-brand text-cream" };
  if (app.health === "works") return { says: "Nothing found broken", tone: "bg-night text-cream" };
  return { says: "Not checked yet", tone: "bg-sand text-ink" };
}

function ago(moment: string) {
  const minutes = Math.round((new Date(moment).getTime() - Date.now()) / 60000);
  const words = new Intl.RelativeTimeFormat("en", { numeric: "auto" });
  if (minutes > -1) return "just now";
  if (minutes > -60) return words.format(minutes, "minute");
  if (minutes > -1440) return words.format(Math.round(minutes / 60), "hour");
  return words.format(Math.round(minutes / 1440), "day");
}

export function MyApps() {
  const router = useRouter();
  const [apps, setApps] = useState<WatchedApp[] | null>(null);
  const [emailAlerts, setEmailAlerts] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      const found = await listApps();
      setApps(found.apps);
      setEmailAlerts(found.email_alerts);
      setError(null);
    } catch (problem) {
      setError((problem as Error).message);
    }
  }, []);

  useEffect(() => {
    // A failed move must not stop the list from loading.
    adoptGuestApps().catch(() => {}).then(load);
  }, [load]);

  const waiting = apps?.some(isRunning) ?? false;
  useEffect(() => {
    if (!waiting) return;
    const timer = setInterval(load, POLL_MS);
    return () => clearInterval(timer);
  }, [waiting, load]);

  async function act(work: () => Promise<unknown>) {
    setError(null);
    try {
      await work();
      await load();
    } catch (problem) {
      setError((problem as Error).message);
    }
  }

  async function checkNow(app: WatchedApp) {
    setError(null);
    try {
      router.push(`/check/${(await runAgain(app.app_id)).checkup_id}`);
    } catch (problem) {
      setError((problem as Error).message);
    }
  }

  return (
    <Frame>
      <PageTitle action={!!apps?.length && <Link href="/" className={primaryButton}>Check another app</Link>}>
        My <em>apps.</em>
      </PageTitle>
      {error && <p role="alert" className="mb-4 px-2 text-sm font-medium text-red-700 dark:text-red-400">{error}</p>}
      {!apps && !error && <p role="status" className="px-2 text-mut">Loading…</p>}

      {apps?.length === 0 && (
        <div className={`${sandCard} sm:p-14`}>
          <p className="mb-8 max-w-lg font-heading text-3xl font-bold leading-[1.05] tracking-[-0.03em] sm:text-4xl">
            Paste the link to your app and see what works.
          </p>
          <div className="[&>div]:mx-0"><LinkForm /></div>
        </div>
      )}

      <ul className="space-y-3">
        {apps?.map((app) => (
          <AppRow
            key={app.app_id}
            app={app}
            emailAlerts={emailAlerts}
            onCheck={() => checkNow(app)}
            onDaily={() => act(() => setDaily(app.app_id, !app.daily))}
            onRemove={() => {
              if (window.confirm(`Remove ${app.name} and its results?`)) act(() => removeApp(app.app_id));
            }}
          />
        ))}
      </ul>
    </Frame>
  );
}

function AppRow({ app, emailAlerts, onCheck, onDaily, onRemove }: {
  app: WatchedApp;
  emailAlerts: boolean;
  onCheck: () => void;
  onDaily: () => void;
  onRemove: () => void;
}) {
  const running = isRunning(app);
  const { says, tone } = verdict(app);

  return (
    <li className="grid gap-3 lg:grid-cols-[1.7fr_1fr]">
      <div className={`flex min-h-80 flex-col rounded-[2rem] p-6 transition-colors duration-500 sm:p-10 ${tone}`}>
        <p className="break-all font-semibold opacity-85">{app.name}</p>
        <h2 className="mt-3 max-w-lg text-balance font-heading text-4xl font-bold leading-[0.98] tracking-[-0.035em] sm:text-6xl">{says}</h2>
        <div className="mt-auto flex flex-wrap items-center gap-2 pt-10">
          {app.checkup_id && (
            <Link href={`/check/${app.checkup_id}`} className="rounded-full bg-cream px-6 py-3 text-sm font-semibold text-[#2A170D] transition hover:opacity-90">
              {running ? "Watch it" : "See results"}
            </Link>
          )}
          {!running && (
            <button type="button" onClick={onCheck} className="rounded-full border border-current/30 px-6 py-3 text-sm font-semibold transition hover:border-current">
              Check now
            </button>
          )}
          {app.checked_at && !running && <p className="ml-auto text-sm opacity-80">Checked {ago(app.checked_at)}</p>}
        </div>
      </div>

      <div className="flex flex-col rounded-[2rem] bg-surface p-6 sm:p-8">
        <div className="flex items-center justify-between gap-4">
          <h3 className="font-heading text-2xl font-bold tracking-tight" id={`daily-${app.app_id}`}>Daily checks</h3>
          <button
            type="button"
            role="switch"
            aria-checked={app.daily}
            aria-labelledby={`daily-${app.app_id}`}
            onClick={onDaily}
            className={`relative h-8 w-14 shrink-0 rounded-full transition-colors ${app.daily ? "bg-brand" : "bg-ink/20"}`}
          >
            <span className={`absolute left-1 top-1 size-6 rounded-full bg-white transition-transform ${app.daily ? "translate-x-6" : ""}`} />
          </button>
        </div>
        <p className="mt-3 leading-relaxed text-mut">
          {!app.daily
            ? "Off. Turn it on and Kova checks this app once a day."
            : emailAlerts
              ? "On. You get an email when something that worked stops working."
              : "On. Email is not set up on this server, so look here for the result."}
        </p>
        <button type="button" onClick={onRemove} className="mt-auto self-start pt-8 text-sm font-medium text-mut underline-offset-4 hover:text-red-700 hover:underline dark:hover:text-red-400">
          Remove this app
        </button>
      </div>
    </li>
  );
}
