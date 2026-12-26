# Kova intro video

A 32 second, 1920x1080 intro made with [Remotion](https://www.remotion.dev) and
[Remocn](https://remocn.dev) components. Every scene starts on a beat of the
original 120 BPM soundtrack written by `music.py`.

```bash
npm install
node fonts.js        # downloads the typefaces
python3 music.py     # needs numpy
npm run render       # out/kova-intro.mp4
```

Rendering needs the footage in `public/footage`. To record it, run Kova, then the
demo shop (`python3 demo_shop.py`, with `OWNER_TAG_FILE` set to the same value
for both commands), then `npm run capture` with `SHOP` set to the shop's address.
Kova only accepts a local shop as `localhost` or `127.0.0.1`, with
`ALLOW_LOCALHOST=true`.

The Kova screens and results in the video are recorded from a real run against
the demo shop. The cursor and the order of the shop screens are animated to show
what Kova does; the email card is an illustration.

Remotion is free for individuals and teams of up to three; larger companies need
a [licence](https://www.remotion.dev/license). Remocn is MIT.
