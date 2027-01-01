import Link from "next/link";
import { TextPage } from "@/components/shared/text-page";
import { COMPANY, pageMetadata, REPOSITORY } from "@/lib/seo";

const path = "/terms";
const description = "The rules for using Kova: which apps you may check, what Kova does to them, what it does not promise, and how either side can stop.";

export const metadata = pageMetadata({ title: "Kova Terms of Service: Rules for Checking Your App", description, path });

export default function TermsPage() {
  return (
    <TextPage path={path} title="Terms of service" description={description}>
      <p>
        These terms are an agreement between you and <a href={COMPANY.url}>{COMPANY.name}</a> (&ldquo;we&rdquo;), which
        makes and runs Kova. You accept them when you check an app or make an account. The short version: check only apps
        you are allowed to check, and do not rely on Kova as your only safeguard.
      </p>

      <h2>Who can use Kova?</h2>
      <p>
        Anyone old enough to make a binding agreement where they live. If you use Kova for a company or a client, you
        confirm that you may accept these terms for them.
      </p>

      <h2>Which apps may I check?</h2>
      <p>Only apps that you own, or that you have permission to test. In particular, you must not:</p>
      <ul>
        <li>add the ownership tag to an app, or allow test data, unless you have the right to do so;</li>
        <li>give Kova a login that is not yours to share;</li>
        <li>use Kova to attack, overload, copy or look for weaknesses in someone else&apos;s service;</li>
        <li>get around Kova&apos;s limits, or use it to break the law.</li>
      </ul>

      <h2>What will Kova do to my app?</h2>
      <p>
        With only a link, it opens pages and may use your search. Once you show that the app is yours and allow test data,
        it also submits sign-up, login, contact and newsletter forms, and presses your buy button. It is built never to pay,
        enter a card or submit a delete form.
      </p>
      <p>
        This can create accounts, messages, baskets or unpaid orders in your app, and can set off emails or other actions
        connected to them. You agree to this when you allow test data, and clearing it up is your job. Where you can, use a
        test copy of your app, and give Kova a test login and not your own.
      </p>

      <h2>What does a result mean?</h2>
      <p>
        It means that the listed part worked, or did not, when Kova tried it. Kova can miss problems and can be wrong. It
        does not show that your app is secure, legal or free of faults. Read a fix prompt before you use it, and keep a
        backup: you decide what to change in your app.
      </p>

      <h2>What about my account?</h2>
      <p>
        Give a real email address, keep your password to yourself, and tell us if you think someone else has used your
        account. You are responsible for what happens under it.
      </p>

      <h2>What does it cost?</h2>
      <p>
        Kova is free during early access, with limits on how many apps and checks you can have. Paid plans are not open yet.
        We will not charge you without showing you the price and asking you first. We can change the free plan and its limits.
      </p>

      <h2>Who owns what?</h2>
      <p>
        Your app, your data and your results stay yours. You let us store and use them only to run Kova, as our{" "}
        <Link href="/privacy">privacy policy</Link> explains. Kova&apos;s code is open source under the{" "}
        <a href={`${REPOSITORY}/blob/main/LICENSE`}>MIT licence</a>, which covers what you may do with the code. These terms
        cover the service we run. The Kova name and logo are not part of that licence.
      </p>

      <h2>Can Kova stop or change?</h2>
      <p>
        Yes. Kova is in early access. It can be unavailable, miss a daily check or fail to deliver an email, and we can
        change or close it. If we close it, we will try to give notice to people with accounts.
      </p>
      <p>
        You can stop at any time and delete your account under <Link href="/settings">Account</Link>. We can limit or close
        an account that breaks these terms or puts Kova or other people at risk.
      </p>

      <h2>What are we responsible for?</h2>
      <p>
        We provide Kova as it is, without promises that it will always work, be free of faults or find every problem. As far
        as the law allows, we are not responsible for lost income, lost data, or other indirect loss from using Kova, from
        being unable to use it, or from a result that was wrong.
      </p>
      <p>
        Nothing here removes rights that the law says cannot be removed, including your rights as a consumer, or limits
        responsibility that cannot legally be limited.
      </p>

      <h2>What if we disagree?</h2>
      <p>
        <a href={COMPANY.contact}>Contact us</a> first, and we will try to put it right. If that fails, the law of the
        country where {COMPANY.name} is based applies, along with any protection that the law where you live gives you. If
        one part of these terms cannot be enforced, the rest still applies.
      </p>

      <h2>Can these terms change?</h2>
      <p>
        Yes. We will change the date at the top and, for changes that matter, try to tell people with accounts first. If you
        keep using Kova after that, the new terms apply.
      </p>
    </TextPage>
  );
}
