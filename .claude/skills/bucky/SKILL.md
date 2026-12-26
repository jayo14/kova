---
name: bucky
description: Design or redesign a landing page or marketing site so it looks premium, minimal and alive, not generated. Researches real Framer, Webflow and Behance work first, uses a flat palette, licensed photography, rounded layout and scroll-driven motion, then shows it as screenshots and a scroll recording. Use whenever someone asks for a landing page, homepage, marketing or product site, or says a page looks boring, dated, generic or "vibe coded", even if they do not say "Bucky".
---

# Bucky

Build a marketing page that someone with taste would keep. The approach comes
from a redesign that was accepted after several rejected attempts; the rules
below are mostly about why those attempts failed.

## 1. Understand the product before the pixels

Read the code or ask until you can say, in one sentence a stranger would get,
what the visitor receives. List what the product really does today.

Every claim, example and mock on the page must be true of that list. If the
strongest example needs a feature that does not exist, say so and ask whether to
build it. Label illustrative UI as an example. Do not invent testimonials,
customer logos or numbers.

## 2. Look at real work first

Designing from memory produces the average of everything, which is what "vibe
coded" means to people. Before writing code, look at a handful of current
references and actually view the images:

- Framer marketplace templates and their live demos
- Webflow template galleries
- Behance and Dribbble shots for the product's category

Screenshot full pages with whatever browsing tool is available. Note section
order, hero composition, type scale, spacing, how product UI is framed and what
moves on scroll. Combine the best ideas. Do not copy a template's layout
wholesale, or reuse its images, text or code.

## 3. Commit to one direction

- **Colour:** the brand's colours as flat fills: a warm or neutral ground, one
  dark ink, one or two accents. Large gradients, glows, aurora blobs and glossy
  surfaces read as generated; leave them out unless the brand asks.
- **Type:** one characterful display face, one quiet body face, optionally a
  serif italic for two or three accented words. Big headlines, tight tracking.
- **Shape:** generous rounding (cards around 2rem, pill buttons and nav), few
  borders, soft shadows only under things that float.
- **Space:** let sections breathe. One idea per screenful.
- **Pictures:** real photography of the people or things the product serves,
  from a source whose licence allows it (Pexels, Unsplash, Wikimedia Commons).
  Download the files into the project, write useful alt text, and view every
  image before using it.

## 4. Make the first screen earn the scroll

The first view needs the headline, one plain sentence, the primary action and
enough of a large image that it clearly continues. Check this on a real
viewport: a photo cropped to someone's hair sells nothing, so set the crop.

Lay a few small pieces of real product UI over the image to show the outcome.
Use the most serious thing the product catches or solves ("people can't pay
you"), not the most minor. Keep the hero simple; do not turn it into a control
panel the visitor must operate before understanding anything.

## 5. Section shapes that work

Pick what the product needs, roughly in this order:

1. Pill navigation that floats
2. Hero with a wide rounded photo that widens as you scroll
3. A strip of what it works with (only true ones)
4. One large sentence that darkens word by word, naming the reader's worry
5. How it works: a sticky panel beside numbered steps (`assets/sticky-steps.tsx`)
6. What it covers: tabs that change one large card, beside a photo
7. Pricing as rounded cards, the available plan in the dark colour
8. Questions that slide open
9. A dark closing card with photo, the action again, and an oversized wordmark

## 6. Motion

Scrolling should change something in most sections, gently. `assets/motion.tsx`
has `Reveal` (slide in when reached) and `useScrollProgress` (writes 0 to 1 into
a `--p` CSS variable for scroll-linked scale or opacity). `assets/motion.css` has
the matching styles. They assume React and Tailwind; translate them for other
stacks and follow the project's own conventions.

Anything already on screen at load should not start hidden, and everything must
stay readable with reduced motion turned on.

## 7. Verify by looking, then show

Run the page and record it:

```bash
node <this-skill>/scripts/record.js http://localhost:3000 review
```

It needs Playwright. View every still yourself, desktop and phone, and fix what
is wrong: awkward headline breaks, wrapped buttons, a main button that looks
disabled, sideways overflow, empty gaps, bad crops. Run the type check, linter
and tests the project has.

Then send the person the recordings, not only stills, because motion is what
they are judging. Say what is illustrative and what you could not check, and ask
what to change section by section. If they reject it, find out what they saw
rather than adding more effects: more decoration is usually the wrong fix.
