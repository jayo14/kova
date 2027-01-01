"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { startCheck } from "@/lib/api/checks";
import { primaryButton } from "./frame";

export function LinkForm() {
  const router = useRouter();
  const [url, setUrl] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    if (busy) return;
    if (!url.trim()) return document.getElementById("app-url")?.focus();
    setBusy(true);
    setError(null);
    try {
      const { checkup_id } = await startCheck(url);
      router.push(`/check/${checkup_id}`);
    } catch (problem) {
      setError((problem as Error).message);
      setBusy(false);
    }
  }

  return (
    <div className="mx-auto w-full max-w-xl">
      <form
        onSubmit={submit}
        className="flex flex-col gap-2 rounded-3xl border border-ink/10 bg-surface p-2 shadow-lg sm:flex-row sm:rounded-full"
      >
        <label htmlFor="app-url" className="sr-only">Link to your app</label>
        <input
          id="app-url"
          value={url}
          onChange={(event) => setUrl(event.target.value)}
          placeholder="yourapp.com"
          inputMode="url"
          autoCapitalize="none"
          autoCorrect="off"
          className="min-w-0 flex-1 bg-transparent px-4 py-2 text-base text-ink outline-none placeholder:text-mut"
        />
        <button type="submit" disabled={busy} className={primaryButton}>
          {busy ? "Starting…" : "Check my app"}
        </button>
      </form>
      {error && <p role="alert" className="mt-3 rounded-2xl bg-surface px-4 py-3 text-sm font-medium text-red-700 dark:text-red-400">{error}</p>}
    </div>
  );
}
