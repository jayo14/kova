"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { MaterialIcon } from "@/components/shared/material-icon";
import { checkBackendReadiness, type ReadyCheckResponse } from "@/lib/api/health";

export function DegradedBanner() {
  const [readyInfo, setReadyInfo] = useState<ReadyCheckResponse | null>(null);
  const [dismissed, setDismissed] = useState(false);

  useEffect(() => {
    let active = true;

    async function pollReadiness() {
      const data = await checkBackendReadiness(4000);
      if (active) {
        setReadyInfo(data);
      }
    }

    pollReadiness();
    const interval = setInterval(pollReadiness, 20000);
    return () => {
      active = false;
      clearInterval(interval);
    };
  }, []);

  if (dismissed || !readyInfo || readyInfo.status !== "degraded") {
    return null;
  }

  const workerMsg = readyInfo.worker?.message;

  return (
    <div
      role="status"
      className="fixed bottom-3 right-3 z-40 flex w-[calc(100%-1.5rem)] max-w-sm items-start justify-between rounded-2xl border border-amber-500/40 bg-amber-100 px-4 py-3 text-xs text-amber-950 shadow-lg dark:bg-amber-950 dark:text-amber-200"
    >
      <div className="flex flex-1 flex-wrap items-center gap-x-2 gap-y-1">
        <MaterialIcon name="warning" size={16} className="text-amber-500 shrink-0" />
        <span className="font-semibold">Service degraded:</span>
        <span>
          {workerMsg || "Worker or background services are temporarily experiencing delays."}
        </span>
        <Link href="/status" className="underline hover:text-foreground font-medium shrink-0">
          View Status →
        </Link>
      </div>
      <button
        onClick={() => setDismissed(true)}
        aria-label="Dismiss banner"
        className="p-1 hover:bg-amber-500/20 rounded text-amber-700 dark:text-amber-300 ml-2 shrink-0"
      >
        <MaterialIcon name="close" size={14} />
      </button>
    </div>
  );
}
