import type { Metadata } from "next";
import Link from "next/link";
import { card, Frame, primaryButton } from "@/components/checks/frame";

export const metadata: Metadata = {
  title: "404: Page Not Found | Kova",
  description: "The page you are looking for could not be found.",
};

export default function NotFound() {
  return (
    <Frame>
      <div className={`${card} rise flex flex-col items-center py-20 text-center`}>
        <p className="font-serif text-7xl italic text-[#D58A56]">404</p>
        <h1 className="mt-2 font-heading text-4xl font-bold tracking-tight">Page not found</h1>
        <p className="mb-8 mt-3 max-w-sm text-[#6B5646]">This address does not exist, or the page has moved.</p>
        <Link href="/" className={primaryButton}>Back to home</Link>
      </div>
    </Frame>
  );
}
