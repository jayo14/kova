import Link from "next/link";
import { TextPage } from "@/components/shared/text-page";
import { pageMetadata } from "@/lib/seo";

const path = "/privacy";
const description = "What Kova keeps when it checks your app, what it hides in screenshots, which cookies it sets, and how to delete all of it.";

export const metadata = pageMetadata({ title: "What Kova Stores About You and How to Delete It", description, path });

export default function PrivacyPage() {
  return (
    <TextPage path={path} title="What Kova stores" description={description}>
      <p>
        Kova keeps your app&apos;s link, the results and screenshots of its last 30 checks, and your email if you make an
        account. Removing an app deletes its results, and deleting your account deletes your apps with it.
      </p>
      <h2>What is kept when I check an app?</h2>
      <ul>
        <li>The link you pasted.</li>
        <li>The results, with a screenshot for each. The last 30 checks of an app are kept.</li>
        <li>Password, one-time code and token boxes are covered before a screenshot is taken. Anything else visible on your pages can appear in one.</li>
      </ul>
      <h2>What is kept when I make an account?</h2>
      <ul>
        <li>Your email address, your name if you give it, and your password as a one-way hash.</li>
        <li>A test login for your app, if you give one. Its password is stored encrypted, and used only to check that signing in works.</li>
        <li>Your email address, if you join a waiting list. This is kept apart from your account, and is not removed with it.</li>
      </ul>
      <h2>What does Kova put into my app?</h2>
      <p>
        Nothing, until you show that the app is yours and allow it. After that it signs up and sends messages with made-up
        details ending in @example.com. They stay in your app until you delete them, and daily checks send new ones.
      </p>
      <h2>Which cookies does Kova use?</h2>
      <ul>
        <li>One that keeps you signed in, or remembers your check if you have no account. It lasts seven days.</li>
        <li>Your light or dark choice is kept in your browser.</li>
      </ul>
      <p>
        Kova&apos;s pages contain no advertising or analytics trackers. Your internet address is
        counted for up to an hour to limit misuse. Some fonts load from Google, and the documentation loads a button from
        GitHub, so those companies see your internet address too.
      </p>
      <h2>How do I delete everything?</h2>
      <p>
        Remove an app in <Link href="/apps">My apps</Link>, or delete your account under{" "}
        <Link href="/settings">Account</Link>. If someone else runs the copy of Kova you use, ask them how they look after
        its server and backups.
      </p>
    </TextPage>
  );
}
