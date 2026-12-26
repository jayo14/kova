"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { adoptGuestApps, listApps, removeApp, runAgain, setDaily, WatchedApp } from "@/lib/api/checks";
import { card, Frame, primaryButton, quietButton, sandCard } from "./frame";
import { LinkForm } from "./link-form";

const HEALTH = {
  works: { label: "Working", dot: "bg-green-600" },
  broken: { label: "Something is broken", dot: "bg-red-600" },
  unknown: { label: "Not checked yet", dot: "bg-gray-400" },
};

export function MyApps() {
  const router = useRouter();
  const [apps, setApps] = useState<WatchedApp[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      setApps((await listApps()).apps);
      setError(null);
    } catch (problem) {
      setError((problem as Error).message);
    }
  }, []);

  useEffect(() => {
    // A failed move must not stop the list from loading.
    adoptGuestApps().catch(() => {}).then(load);
  }, [load]);

  async function act(work: () => Promise<unknown>) {
    setError(null);
    try {
      await work();
      await load();
    } catch (problem) {
      setError((problem as Error).message);
    }
  }

  return (
    <Frame>
      <div className="rise flex flex-wrap items-end justify-between gap-4 px-2 py-8">
        <h1 className="font-heading text-4xl font-bold tracking-tight sm:text-6xl">
          My <em className="font-serif font-normal italic text-[#8A3513]">apps.</em>
        </h1>
        {!!apps?.length && <Link href="/" className={primaryButton}>Check another app</Link>}
      </div>
      {error && <p role="alert" className="mb-4 text-sm font-medium text-red-700">{error}</p>}
      {!apps && !error && <p role="status" className="text-[#6B5646]">Loading…</p>}

      {apps?.length === 0 && (
        <div className={`${sandCard} flex flex-col items-center text-center`}>
          <p className="mb-5 text-lg text-[#6B5646]">Paste the link to your app and Kova will check it.</p>
          <LinkForm />
        </div>
      )}

      <ul className={`grid gap-4 ${apps && apps.length > 1 ? "md:grid-cols-2" : ""}`}>
        {apps?.map((app) => {
          const running = app.checkup_status === "queued" || app.checkup_status === "running";
          const health = app.checkup_status === "failed"
            ? { label: "Last check did not finish", dot: "bg-amber-500" }
            : HEALTH[app.health];
          return (
            <li key={app.app_id} className={`${card} rise flex flex-col`}>
              <div className="flex items-center gap-3">
                <span className={`h-3 w-3 shrink-0 rounded-full ${running ? "animate-pulse bg-[#8A3513]" : health.dot}`} />
                <h2 className="break-all font-heading text-2xl font-bold tracking-tight">{app.name}</h2>
              </div>
              <p className="mt-2 text-sm text-[#6B5646]">
                {running ? "Checking now" : health.label}
                {app.checked_at && !running && ` · checked ${new Date(app.checked_at).toLocaleString()}`}
                {app.daily && " · daily"}
              </p>
              <div className="mt-auto flex flex-wrap gap-2 pt-6">
                {app.checkup_id && <Link href={`/check/${app.checkup_id}`} className={primaryButton}>See results</Link>}
                <button type="button" className={quietButton} disabled={running} onClick={async () => {
                  setError(null);
                  try {
                    router.push(`/check/${(await runAgain(app.app_id)).checkup_id}`);
                  } catch (problem) {
                    setError((problem as Error).message);
                  }
                }}>Check now</button>
                <button type="button" className={quietButton} onClick={() => act(() => setDaily(app.app_id, !app.daily))}>
                  {app.daily ? "Stop daily checks" : "Check daily"}
                </button>
                <button type="button" className={quietButton} onClick={() => {
                  if (window.confirm(`Remove ${app.name} and its results?`)) act(() => removeApp(app.app_id));
                }}>Remove</button>
              </div>
            </li>
          );
        })}
      </ul>
    </Frame>
  );
}
