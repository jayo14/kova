"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Frame, PageTitle, quietButton } from "@/components/checks/frame";
import { PLANS } from "@/components/checks/content";
import { PlanCard } from "@/components/checks/plans";
import { MaterialIcon } from "@/components/shared/material-icon";
import { Badge } from "@/components/ui/badge";
import {
  createPortal,
  getInvoices,
  getSubscription,
  type Invoice,
  type Subscription,
} from "@/lib/api/billing";
import { getUsage, type UsageSummary } from "@/lib/api/usage";
import type { User } from "@/lib/auth/custom";
import { getErrorMessage } from "@/lib/api/errors";

interface BillingContentProps {
  user: User;
}

export function BillingContent({ user }: BillingContentProps) {
  const router = useRouter();
  const [subscription, setSubscription] = useState<Subscription | null>(null);
  const [usage, setUsage] = useState<UsageSummary | null>(null);
  const [invoices, setInvoices] = useState<Invoice[]>([]);
  const [loading, setLoading] = useState(true);
  const [actionLoading, setActionLoading] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    async function loadData() {
      setLoading(true);
      setError(null);
      try {
        const [sub, usg, invs] = await Promise.all([
          getSubscription().catch(() => null),
          getUsage().catch(() => null),
          getInvoices().catch(() => []),
        ]);
        if (sub) setSubscription(sub);
        if (usg) setUsage(usg);
        if (invs) setInvoices(invs);
      } catch (err: unknown) {
        setError(getErrorMessage(err, "Failed to load billing details"));
      } finally {
        setLoading(false);
      }
    }
    loadData();
  }, []);

  const handlePortal = async () => {
    setActionLoading("portal");
    try {
      const res = await createPortal();
      if (res?.portal_url) {
        window.location.href = res.portal_url;
      }
    } catch (err: unknown) {
      alert(getErrorMessage(err, "Failed to open billing portal"));
      setActionLoading(null);
    }
  };

  const currentPlan = subscription?.plan || usage?.plan || "free";
  const currentStatus = subscription?.status || "active";
  // Only someone who has paid has anything to manage with the payment provider.
  const hasPaid = currentPlan !== "free" || invoices.length > 0;

  const execUsagePct = usage
    ? Math.min(100, Math.round((usage.executions_this_month / Math.max(1, usage.executions_limit)) * 100))
    : 0;
  const storageUsagePct = usage
    ? Math.min(100, Math.round((usage.evidence_storage_mb / Math.max(1, usage.evidence_storage_limit_mb)) * 100))
    : 0;

  return (
    <Frame>
      <PageTitle
        action={hasPaid && (
          <button type="button" onClick={handlePortal} disabled={actionLoading === "portal"} className={quietButton}>
            {actionLoading === "portal" ? "Opening…" : "Manage billing and cards"}
          </button>
        )}
      >
        Your <em>plan.</em>
      </PageTitle>
      <p className="-mt-4 max-w-xl px-2 pb-8 text-lg text-mut">
        Kova is free during early access. Paid plans are not open yet, so join the waiting list to hear when they are.
      </p>

      {error && (
        <div className="p-4 rounded-xl bg-destructive/10 border border-destructive/20 text-destructive text-sm flex items-center gap-2">
          <MaterialIcon name="error" size={18} />
          <span>{error}</span>
        </div>
      )}

      <div className="grid gap-3 lg:grid-cols-3">
          {PLANS.map((plan) => (
            <PlanCard key={plan.name} plan={plan} email={user.email} onStart={() => router.push("/")} />
          ))}
      </div>

      {/* Only for accounts that use runs from the API or CI; checks are not counted. */}
      {usage && (usage.executions_this_month > 0 || usage.evidence_storage_mb > 0) && (
      <div className="mt-3 grid gap-3 md:grid-cols-3">
        <div className="space-y-3 rounded-[2rem] bg-sand p-6">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-muted-foreground uppercase tracking-wider">Current Plan</span>
            <Badge variant={currentPlan === "free" ? "secondary" : "default"} className="uppercase font-mono text-xs">
              {currentPlan}
            </Badge>
          </div>
          <div className="text-2xl font-bold capitalize">{currentPlan} Tier</div>
          <div className="text-xs text-muted-foreground flex items-center gap-1.5">
            <span className={`w-2 h-2 rounded-full ${currentStatus === "active" ? "bg-emerald-500" : "bg-amber-500"}`} />
            Status: <span className="capitalize font-medium text-foreground">{currentStatus}</span>
          </div>
        </div>

        <div className="space-y-3 rounded-[2rem] bg-sand p-6">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-muted-foreground uppercase tracking-wider">Monthly Executions</span>
            <span className="text-xs font-mono text-muted-foreground">{execUsagePct}%</span>
          </div>
          <div className="text-2xl font-bold">
            {usage ? usage.executions_this_month : 0} <span className="text-sm font-normal text-muted-foreground">/ {usage ? usage.executions_limit : 50}</span>
          </div>
          <div className="w-full bg-secondary/80 h-2 rounded-full overflow-hidden">
            <div
              className={`h-full transition-all duration-500 ${execUsagePct > 90 ? "bg-destructive" : "bg-primary"}`}
              style={{ width: `${execUsagePct}%` }}
            />
          </div>
          <div className="text-xs text-muted-foreground">
            {usage ? usage.executions_remaining : 50} runs remaining in cycle
          </div>
        </div>

        <div className="space-y-3 rounded-[2rem] bg-sand p-6">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-muted-foreground uppercase tracking-wider">Evidence Storage</span>
            <span className="text-xs font-mono text-muted-foreground">{storageUsagePct}%</span>
          </div>
          <div className="text-2xl font-bold">
            {usage ? usage.evidence_storage_mb : 0} <span className="text-sm font-normal text-muted-foreground">/ {usage ? usage.evidence_storage_limit_mb : 100} MB</span>
          </div>
          <div className="w-full bg-secondary/80 h-2 rounded-full overflow-hidden">
            <div
              className="h-full bg-primary transition-all duration-500"
              style={{ width: `${storageUsagePct}%` }}
            />
          </div>
          <div className="text-xs text-muted-foreground">
            Screenshots, video traces, and DOM snapshot storage
          </div>
        </div>
      </div>
      )}

      {/* Invoice History */}
      {invoices.length > 0 && (
        <div className="mt-3 space-y-4 rounded-[2rem] bg-card p-6 sm:p-8">
          <h2 className="text-lg font-semibold tracking-tight">Invoice History</h2>
          <div className="overflow-x-auto">
              <table className="w-full text-sm text-left">
                <thead className="text-xs uppercase text-muted-foreground border-b border-border/60">
                  <tr>
                    <th className="py-2.5 px-3">Date</th>
                    <th className="py-2.5 px-3">Invoice ID</th>
                    <th className="py-2.5 px-3">Amount</th>
                    <th className="py-2.5 px-3">Status</th>
                    <th className="py-2.5 px-3 text-right">Receipt</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border/40">
                  {invoices.map((inv) => (
                    <tr key={inv.id} className="hover:bg-muted/30 transition-colors">
                      <td className="py-3 px-3 text-muted-foreground font-mono text-xs">
                        {new Date(inv.created_at).toLocaleDateString()}
                      </td>
                      <td className="py-3 px-3 font-mono text-xs">{inv.stripe_invoice_id}</td>
                      <td className="py-3 px-3 font-medium">
                        {(inv.amount_paid / 100).toLocaleString("en-US", {
                          style: "currency",
                          currency: inv.currency.toUpperCase(),
                        })}
                      </td>
                      <td className="py-3 px-3">
                        <Badge variant={inv.status === "paid" ? "outline" : "destructive"} className="text-xs capitalize">
                          {inv.status}
                        </Badge>
                      </td>
                      <td className="py-3 px-3 text-right">
                        {inv.hosted_invoice_url ? (
                          <a
                            href={inv.hosted_invoice_url}
                            target="_blank"
                            rel="noreferrer"
                            className="text-primary text-xs hover:underline inline-flex items-center gap-1"
                          >
                            View PDF
                            <MaterialIcon name="open_in_new" size={14} />
                          </a>
                        ) : (
                          <span className="text-muted-foreground text-xs">—</span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
        </div>
      )}
    </Frame>
  );
}
