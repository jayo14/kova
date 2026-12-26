import Image from "next/image";
import { ThemeToggle } from "@/components/theme/theme-toggle";
import Link from "next/link";
import { card, field, primaryButton } from "@/components/checks/frame";

export const authField = `${field} h-12`;
export const authLabel = "mb-1.5 block text-sm font-semibold";
export const authSubmit = `${primaryButton} w-full py-3.5`;
export const authLink = "font-semibold text-accent-ink underline underline-offset-4 hover:text-ink";

export function AuthError({ message }: { message: string | null }) {
  if (!message) return null;
  return <p role="alert" className="rounded-2xl bg-red-100 px-4 py-3 text-sm font-medium text-red-800 dark:bg-red-950 dark:text-red-300">{message}</p>;
}

/** Sign-in screens: the form on one side, a photo with an example result on the other. */
export function AuthShell({
  title,
  accent,
  text,
  children,
}: {
  title: string;
  accent: string;
  text: React.ReactNode;
  children?: React.ReactNode;
}) {
  return (
    <div className="grid min-h-screen gap-4 bg-paper p-4 text-ink lg:grid-cols-2">
      <div className="flex flex-col">
        <header className="flex items-center justify-between px-2 py-2 sm:px-6">
          <Link href="/" className="font-heading text-2xl font-bold tracking-tight">
            Kova<span className="text-clay">.</span>
          </Link>
          <div className="flex items-center gap-2">
            <Link href="/" className="text-sm font-medium text-mut hover:text-accent-ink">
              Back to home
            </Link>
            <ThemeToggle />
          </div>
        </header>
        <main className="rise mx-auto flex w-full max-w-sm flex-1 flex-col justify-center px-2 py-12">
          <h1 className="text-balance font-heading text-4xl font-bold leading-[1.05] tracking-tight sm:text-5xl">
            {title} <em className="font-serif font-normal italic text-accent-ink">{accent}</em>
          </h1>
          <p className="mb-8 mt-3 leading-relaxed text-mut">{text}</p>
          {children}
        </main>
      </div>

      <div className="relative hidden overflow-hidden rounded-[2rem] lg:block">
        <Image src="/landing/counter.jpg" alt="A café owner working on a laptop at the counter" fill sizes="50vw" priority className="object-cover" />
        <div className={`${card} drift absolute bottom-8 left-8 max-w-xs`}>
          <p className="flex items-center justify-between gap-3 text-sm font-bold">
            People can pay you
            <span className="rounded-full bg-red-100 px-2.5 py-0.5 text-xs text-red-800 dark:bg-red-950 dark:text-red-300">Broken</span>
          </p>
          <p className="mt-2 text-sm text-mut">Pressing “Buy now” causes a server error.</p>
          <p className="mt-3 text-xs text-mut">Example result</p>
        </div>
      </div>
    </div>
  );
}
