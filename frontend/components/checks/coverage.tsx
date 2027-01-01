import { Reveal } from "./motion";
import { accent, heading } from "./type";

const FROM_A_LINK = [
  ["Home page", "Opens it and looks for errors or a blank screen."],
  ["Links", "Follows up to eight pages linked from it."],
  ["Search", "Types something in and waits for an answer."],
];

const ONCE_YOURS = [
  ["Checkout", "Presses your buy button and waits for the payment page."],
  ["Sign up", "Creates an account with made-up details."],
  ["Log in", "Signs in with a test account you give it."],
  ["Contact", "Sends a test message through your form."],
  ["Subscribe", "Adds a made-up address to your list."],
];

/** What Kova tries, split by what it needs from you first. */
export function Coverage() {
  return (
    <section id="checks" className="mx-auto mt-32 max-w-[84rem] scroll-mt-28 px-3 sm:mt-44 sm:px-10">
      <Reveal>
        <h2 className={`${heading} max-w-4xl px-2`}>The parts that lose you <span className={accent}>customers.</span></h2>
      </Reveal>
      <div className="mt-12 grid gap-3 lg:grid-cols-[1fr_1.35fr]">
        <div className="grid gap-3 lg:grid-rows-[1fr_auto]">
          <div className="rounded-[2rem] bg-sand p-6 sm:p-10">
            <h3 className="text-mut">With just your link</h3>
            <Checks items={FROM_A_LINK} size="text-4xl" />
          </div>
          <div className="rounded-[2rem] bg-clay p-6 text-[#2A170D] sm:p-10">
            <p className="font-heading text-3xl font-bold leading-[1.05] xl:text-4xl tracking-[-0.03em]">
              Never pays. Never enters a card. Never submits a delete form.
            </p>
          </div>
        </div>
        <div className="flex flex-col rounded-[2rem] bg-night p-6 text-cream sm:p-10">
          <h3 className="text-cream/75">Once you show the app is yours</h3>
          <Checks items={ONCE_YOURS} size="text-4xl sm:text-5xl" />
          <p className="mt-auto pt-8 text-sm leading-relaxed text-cream/75">
            You add one line to your home page and say yes to test data. Each check tries up to three forms.
          </p>
        </div>
      </div>
    </section>
  );
}

function Checks({ items, size }: { items: string[][]; size: string }) {
  return (
    <dl className="mt-8 space-y-7">
      {items.map(([name, does], index) => (
        <Reveal key={name} delay={index * 60}>
          <dt className={`font-heading font-bold leading-none tracking-[-0.035em] ${size}`}>{name}</dt>
          <dd className="mt-2 opacity-75">{does}</dd>
        </Reveal>
      ))}
    </dl>
  );
}
