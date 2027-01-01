import Link from "next/link";
import { TextPage } from "@/components/shared/text-page";
import { COMPANY, pageMetadata } from "@/lib/seo";

const path = "/privacy";
const description = "What Kova collects when it checks your app, why, who else handles it, how long it is kept, and how to see it or delete it.";

export const metadata = pageMetadata({ title: "Kova Privacy Policy: What We Keep and How to Delete It", description, path });

export default function PrivacyPage() {
  return (
    <TextPage path={path} title="Privacy" description={description}>
      <p>
        Kova is made and run by <a href={COMPANY.url}>{COMPANY.name}</a> (&ldquo;we&rdquo;). We keep your app&apos;s link,
        the results and screenshots of its last 30 checks, and your email if you make an account. We do not sell your data
        or show advertising. This policy covers the Kova website we run. If someone else runs a copy of Kova, they are
        responsible for it.
      </p>

      <h2>What do we collect?</h2>
      <ul>
        <li><strong>When you check an app:</strong> the link you paste, the results, and a screenshot for each. We cover password, one-time code and token boxes before taking a screenshot. Anything else visible on your pages can appear in one.</li>
        <li><strong>When you make an account:</strong> your email address, your name if you give it, and your password as a one-way hash that we cannot read back.</li>
        <li><strong>If you give Kova a test login:</strong> its email and password. The password is stored encrypted.</li>
        <li><strong>If you join a waiting list:</strong> your email address and the plan you chose.</li>
        <li><strong>When you visit:</strong> your internet address, which we count for up to an hour to limit misuse. It can also appear in server logs.</li>
      </ul>

      <h2>What do we use it for?</h2>
      <ul>
        <li>To run the checks you ask for and show you the results.</li>
        <li>To sign you in, reset your password, and send the alerts you turn on.</li>
        <li>To tell you when a plan you are waiting for opens.</li>
        <li>To keep Kova secure, stop misuse and fix faults.</li>
      </ul>
      <p>
        We do this to provide the service you asked for, because you agreed to it, or because we have a fair need to keep
        Kova safe and working. Checks do not use AI. Runs made through the developer API can send text and images from the
        tested pages to an AI provider.
      </p>

      <h2>Who else handles it?</h2>
      <p>Companies that help us run Kova handle data for us:</p>
      <ul>
        <li>Hosting companies, which serve the website and run our servers, database and file storage.</li>
        <li>Amazon Web Services, which delivers our emails.</li>
        <li>An error-tracking service, if it is switched on, which receives technical details when something fails.</li>
        <li>Google, which serves some of our fonts, and GitHub, which serves a button in the documentation. Your browser contacts them directly, so they see your internet address.</li>
      </ul>
      <p>
        These companies may handle data in countries other than yours. We also share data if the law requires it. Kova
        visits the apps you ask it to check, so those apps and their providers see its visit.
      </p>

      <h2>What does Kova put into my app?</h2>
      <p>
        Nothing, until you show that the app is yours and allow it. After that it signs up and sends messages with made-up
        details ending in @example.com. They stay in your app until you delete them, and daily checks send new ones.
      </p>

      <h2>Which cookies do we use?</h2>
      <p>
        One cookie keeps you signed in, or remembers your check if you have no account. It lasts seven days. Your light or
        dark choice is kept in your browser. We use no advertising or analytics cookies.
      </p>

      <h2>How long do we keep it?</h2>
      <ul>
        <li>Results and screenshots: the last 30 checks of each app, until you remove the app.</li>
        <li>Your account: until you delete it. Deleting it deletes your apps, their results and any test login.</li>
        <li>Checks made without an account, and waiting list emails: until you ask us to delete them.</li>
        <li>Backups and logs can hold copies for a while after that.</li>
      </ul>

      <h2>How do I see, correct or delete my data?</h2>
      <p>
        Remove an app in <Link href="/apps">My apps</Link>, and change or delete your account under{" "}
        <Link href="/settings">Account</Link>. For anything else, including a copy of your data, objecting to how we use it,
        or deleting a check made without an account, <a href={COMPANY.contact}>contact {COMPANY.name}</a>. Depending on
        where you live, you may have these rights by law, and can complain to your data protection authority.
      </p>

      <h2>Is Kova for children?</h2>
      <p>No. Kova is for people who run web apps. If you think a child has given us personal data, tell us and we will delete it.</p>

      <h2>What if this policy changes?</h2>
      <p>
        We will change the date at the top. If a change matters to you and we have your email, we will try to tell you
        first. See also our <Link href="/terms">terms of service</Link>.
      </p>
    </TextPage>
  );
}
