import Link from "next/link";
import { TextPage } from "@/components/shared/text-page";
import { COMPANY, pageMetadata, REPOSITORY } from "@/lib/seo";

const path = "/about";
const description = "Kova is a free, open-source tool that uses your web app like a customer and reports what is broken, in plain English.";

export const metadata = pageMetadata({ title: "About Kova: The App That Checks Your App Works", description, path });

export default function AboutPage() {
  return (
    <TextPage path={path} title="About Kova" description={description} type="AboutPage">
      <p>
        Kova is a free web app that checks whether your own web app still works. You paste a link, it uses the app in a
        real browser, and it tells you in plain English what works and what is broken. Its code is open source under the
        MIT licence.
      </p>
      <h2>Who makes it?</h2>
      <p>
        <a href={COMPANY.url}>{COMPANY.name}</a>, an independent software studio that designs and builds websites, business
        systems, automation and digital products.
      </p>
      <h2>Who is it for?</h2>
      <p>
        People who run a web app without a testing team, and above all people who built one with an AI tool such as
        Lovable, Bolt, Replit, v0, Cursor or Base44. You do not need to read code to use the results.
      </p>
      <h2>How does it decide that something is broken?</h2>
      <p>
        It has to see it happen: an error page, a server error, a crash, or a button that does nothing. It then tries a
        second time. If the second try works, it does not call the thing broken, and says that it failed once.
      </p>
      <h2>What does it not do?</h2>
      <ul>
        <li>It never pays, enters a card or submits a delete form.</li>
        <li>It sends no form except search until you show that the app is yours.</li>
        <li>It does not prove that your whole app is correct. It covers what the results page lists.</li>
      </ul>
      <h2>Where can I ask a question or report a problem?</h2>
      <p>
        Open an issue on <a href={`${REPOSITORY}/issues`}>Kova&apos;s GitHub page</a>, or{" "}
        <a href={COMPANY.contact}>contact {COMPANY.name}</a> about anything private. The{" "}
        <Link href="/docs">documentation</Link> covers how to use Kova and how to run it yourself, and{" "}
        the <Link href="/privacy">privacy policy</Link> and <Link href="/terms">terms</Link> cover the rest.
      </p>
    </TextPage>
  );
}
