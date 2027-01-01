/* Facts shared by what people read and what search engines are told. */

/* One list of prices, so no two pages can disagree. */
export const PLANS = [
  { id: null, name: "Free", price: "$0", note: "Available now", points: ["1 app", "Full check with screenshots", "Daily checks included for now"] },
  { id: "builder", name: "Builder", price: "$19", note: "Coming soon", points: ["For a product with paying users", "Daily checks", "Email alerts"] },
  { id: "studio", name: "Studio", price: "$59", note: "Coming soon", points: ["For agencies", "Up to 10 client apps", "Daily checks and alerts"] },
] as const;

export const QUESTIONS = [
  ["What is Kova?", "Kova is a free web app that checks whether your own web app still works. You paste a link, and it opens your app in a real browser, follows the links, and tries your sign-up, login, contact form and checkout. You see what works, what is broken, and a prompt to paste into the AI tool that built your app."],
  ["How do I check that my app still works?", "Paste the link to your live app on Kova's home page and press Check my app. You need no account and nothing to install. Results appear one by one, usually within a minute or two, each with a screenshot of what Kova saw."],
  ["Do I need to know how to code?", "No. You paste a link, and anything broken comes with a prompt you paste into the tool that built your app."],
  ["Could it mess up my app?", "To begin with Kova only reads your pages and uses search. After you show the app is yours and allow it, it sends your forms and opens your checkout. It never pays or deletes anything."],
  ["How do I show an app is mine?", "Kova gives you a short line to add to your home page. Paste it into your AI builder, publish, and run the check again."],
  ["Does it prove my whole app works?", "No. It covers what is listed on your results page, and says so when it cannot tell."],
  ["Which apps can it check?", "Web apps with a public link, however they were built. That includes apps made with Lovable, Bolt, Replit, v0, Cursor and Base44."],
  ["How is this different from uptime monitoring?", "Uptime monitoring tells you that a page answers. Kova uses the page: it presses the buy button, fills in the sign-up form and reports what happened. A home page can load perfectly while nobody can pay."],
] as const;
