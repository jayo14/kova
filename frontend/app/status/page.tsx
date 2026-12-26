"use client";

import { ThemeToggle } from "@/components/theme/theme-toggle";
import { useEffect, useState } from "react";
import Link from "next/link";
import { MaterialIcon } from "@/components/shared/material-icon";
import { checkBackendReadiness, type ReadyCheckResponse } from "@/lib/api/health";

export default function StatusPage() {
  const [readyInfo, setReadyInfo] = useState<ReadyCheckResponse | null>(null);
  const [checked, setChecked] = useState(false);
  const [lastChecked, setLastChecked] = useState<Date>(new Date());

  useEffect(() => {
    async function checkHealth() {
      try {
        const data = await checkBackendReadiness(5000);
        setReadyInfo(data);
      } catch {
        setReadyInfo(null);
      } finally {
        setChecked(true);
        setLastChecked(new Date());
      }
    }

    checkHealth();
    const interval = setInterval(checkHealth, 30000);
    return () => clearInterval(interval);
  }, []);

  const isHealthy = readyInfo?.status === "ok";

  const workerStatus = readyInfo?.worker?.status === "WORKER_ALIVE"
    ? `Operational (${readyInfo.worker.count} active)`
    : readyInfo?.worker?.status === "NO_WORKER"
    ? "No Workers Running"
    : readyInfo?.worker?.status === "UNKNOWN"
    ? "Unknown (Redis Unreachable)"
    : "Degraded";

  const workerOperational = readyInfo?.worker?.status === "WORKER_ALIVE";
  const redisOperational = readyInfo?.redis?.status === "ok";
  const postgresOperational = readyInfo?.postgres?.status === "ok";

  // The API did not answer, so nothing behind it can be reported on.
  const unknown = (status: string) => (!checked ? "Checking…" : readyInfo ? status : "Unknown");

  const components = [
    {
      name: "Autonomous Execution Workers",
      status: unknown(workerStatus),
      operational: workerOperational,
      details: readyInfo?.worker?.message,
    },
    {
      name: "Redis Distributed Broker & Lock Store",
      status: unknown(redisOperational ? `Operational (TLS: ${readyInfo?.redis?.tls_mode || "default"})` : "Unreachable"),
      operational: redisOperational,
      details: readyInfo?.redis?.error,
    },
    {
      name: "PostgreSQL Database Cluster",
      status: unknown(postgresOperational ? "Operational" : "Unreachable"),
      operational: postgresOperational,
      details: readyInfo?.postgres?.error,
    },
    { name: "API", status: checked ? (readyInfo ? "Operational" : "Unreachable") : "Checking…", operational: Boolean(readyInfo) },
  ];

  return (
    <div className="min-h-screen bg-background text-foreground flex flex-col justify-between p-6 max-w-4xl mx-auto">
      <div className="space-y-8 py-6">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-border/60 pb-6">
          <div className="flex items-center gap-3">
            <div className="h-10 w-10 rounded-2xl bg-primary flex items-center justify-center text-primary-foreground font-bold text-lg">
              K
            </div>
            <div>
              <h1 className="text-xl font-bold tracking-tight">Kova System Status</h1>
              <p className="text-xs text-muted-foreground">Live platform telemetry and service health</p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <Link href="/apps" className="text-xs text-muted-foreground hover:text-foreground">
              Return to My apps →
            </Link>
            <ThemeToggle />
          </div>
        </div>

        {/* Global status banner */}
        <div
          className={`p-6 rounded-2xl border flex items-center justify-between gap-4 ${
            isHealthy
              ? "bg-emerald-500/10 border-emerald-500/30 text-emerald-950 dark:text-emerald-300"
              : "bg-amber-500/10 border-amber-500/30 text-amber-950 dark:text-amber-300"
          }`}
        >
          <div className="flex items-center gap-3">
            <MaterialIcon
              name={isHealthy ? "check_circle" : "warning"}
              size={28}
              className={isHealthy ? "text-emerald-500" : "text-amber-500"}
            />
            <div>
              <div className="text-lg font-bold">
                {checked ? (isHealthy ? "All Systems Operational" : "Service Degraded") : "Checking…"}
              </div>
              <div className="text-xs text-muted-foreground" suppressHydrationWarning>
                {`Last checked: ${lastChecked.toLocaleTimeString()} (auto-refreshes every 30s)`}
              </div>
            </div>
          </div>
        </div>

        {/* Components Table */}
        <div className="border border-border/70 rounded-2xl bg-card/40 p-6 space-y-4">
          <h2 className="text-base font-semibold">Service Components</h2>
          <div className="divide-y divide-border/40">
            {components.map((comp) => (
              <div key={comp.name} className="py-3 flex items-center justify-between text-sm">
                <div>
                  <span className="font-medium text-foreground">{comp.name}</span>
                  {comp.details && !comp.operational && (
                    <p className="text-xs text-destructive mt-0.5">{comp.details}</p>
                  )}
                </div>
                <div className="flex items-center gap-4">
                  <span
                    className={`inline-flex items-center gap-1.5 text-xs font-medium ${
                      comp.operational
                        ? "text-emerald-600 dark:text-emerald-400"
                        : "text-amber-600 dark:text-amber-400"
                    }`}
                  >
                    <span
                      className={`w-2 h-2 rounded-full ${
                        comp.operational ? "bg-emerald-500" : "bg-amber-500"
                      }`}
                    />
                    {comp.status}
                  </span>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>

      <div className="text-center text-xs text-muted-foreground border-t border-border/40 pt-6">
        Powered by Kova Observability Stack • OpenTelemetry & Prometheus
      </div>
    </div>
  );
}
