import { AbsoluteFill, interpolate, Sequence, spring, useCurrentFrame, useVideoConfig } from "remotion";
import { MarkerHighlight } from "@/components/remocn/marker-highlight";
import { SoftBlurIn } from "@/components/remocn/soft-blur-in";
import { SpringScaleIn } from "@/components/remocn/spring-scale-in";
import { at, Screen } from "./Screen";
import { BEAT, CLAY, CREAM, HEADING, INK, RUST, SAND, SANS, SERIF } from "./theme";
import steps from "../public/footage/steps.json";

/** Remocn's text components read this variable for their font. */
const headingFont = { "--font-geist-sans": HEADING } as React.CSSProperties;

const Backdrop = ({ colour = CREAM, children }: { colour?: string; children: React.ReactNode }) => (
  <AbsoluteFill style={{ background: colour, ...headingFont }}>{children}</AbsoluteFill>
);

/** A label that pops up on the beat and says what is happening. */
const Caption = ({ children, from = 0 }: { children: React.ReactNode; from?: number }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  if (frame < from) return null;
  const enter = spring({ frame: frame - from, fps, config: { damping: 14, stiffness: 160 } });
  return (
    <div style={{ position: "absolute", bottom: 30, width: "100%", display: "flex", justifyContent: "center" }}>
      <div
        style={{
          background: INK, color: CREAM, fontFamily: HEADING, fontSize: 40, padding: "18px 42px", borderRadius: 99,
          opacity: enter, transform: `translateY(${(1 - enter) * 40}px)`, boxShadow: "0 20px 40px -20px rgba(0,0,0,.4)",
        }}
      >
        {children}
      </div>
    </div>
  );
};

export const Hook = () => (
  <Backdrop>
    <Sequence durationInFrames={2 * BEAT}>
      <SoftBlurIn text="You shipped it." fontSize={150} color={INK} fontWeight={700} speed={2} />
    </Sequence>
    <Sequence from={2 * BEAT} durationInFrames={2 * BEAT}>
      <SoftBlurIn text="People are paying you." fontSize={130} color={INK} fontWeight={700} speed={2} />
    </Sequence>
    <Sequence from={4 * BEAT}>
      <MarkerHighlight
        before="Is checkout " highlight="still working?" markerColor={RUST} baseColor={INK}
        highlightedTextColor={CREAM} fontSize={120} fontWeight={700} speed={1.4}
      />
    </Sequence>
  </Backdrop>
);

/** Frames of typing that were recorded for a field, in order. */
const typed = (prefix: string, from: number, every: number): [number, string][] =>
  Object.keys(steps)
    .filter((key) => key.startsWith(`${prefix}-`))
    .map((key) => Number(key.slice(prefix.length + 1)))
    .sort((a, b) => a - b)
    .map((count, i) => [from + i * every, `${prefix}-${count}`]);

export const Paste = () => (
  <Backdrop colour={SAND}>
    <Screen
      url="kova"
      shots={[[0, "kova-home"], ...typed("kova-link", 34, 4)]}
      path={[
        { at: 0, x: 1100, y: 700 },
        { at: 30, ...at("kova-home", "input", -120), click: true, duration: 24 },
        { at: 96, ...at("kova-home", "input", -120) },
        { at: 8 * BEAT, ...at("kova-home", "button"), click: true, duration: 22 },
      ]}
      kinds={[[0, "arrow"], [22, "text"], [110, "hand"]]}
      zoom={{ from: 6, to: 40, scale: 1.32, x: 640, y: 480 }}
    />
    <Caption from={BEAT}>Paste your link. That&apos;s the setup.</Caption>
  </Backdrop>
);

export const Running = () => (
  <Backdrop colour={SAND}>
    <Screen
      url="kova"
      shots={[[0, "kova-running"], [2 * BEAT, "kova-first"]]}
      path={[{ at: 0, x: 900, y: 500 }, { at: 40, x: 1050, y: 640, duration: 36 }]}
      kinds={[[0, "arrow"]]}
    />
    <Caption>Kova uses your app like a customer.</Caption>
  </Backdrop>
);

export const ShopHome = () => (
  <Backdrop colour={CLAY}>
    <Screen
      url="sunnybakes.example"
      shots={[[0, "shop-home"]]}
      path={[{ at: 0, x: 1000, y: 650 }, { at: 3 * BEAT, ...at("shop-home", "cta"), click: true, duration: 30 }]}
      kinds={[[0, "arrow"], [32, "hand"]]}
    />
    <Caption>It opens your pages…</Caption>
  </Backdrop>
);

export const ShopSignup = () => (
  <Backdrop colour={CLAY}>
    <Screen
      url="sunnybakes.example/signup"
      shots={[[0, "shop-signup"], ...typed("shop-email", 12, 2), ...typed("shop-password", 46, 3), [70, "shop-ready"]]}
      path={[
        { at: 0, x: 800, y: 600 },
        { at: 10, ...at("shop-signup", "email", -60), click: true, duration: 10 },
        { at: 36, ...at("shop-signup", "email", -60) },
        { at: 45, ...at("shop-signup", "password", -60), click: true, duration: 9 },
        { at: 66, ...at("shop-signup", "password", -60) },
        { at: 75, ...at("shop-signup", "button"), click: true, duration: 9 },
      ]}
      kinds={[[0, "arrow"], [7, "text"], [69, "hand"]]}
      zoom={{ from: 0, to: 20, scale: 1.3, x: 640, y: 380 }}
    />
    <Caption>…fills in your forms…</Caption>
  </Backdrop>
);

export const ShopCheckout = () => {
  const frame = useCurrentFrame();
  const click = 2 * BEAT;
  const found = 3 * BEAT;
  const shake = frame >= found && frame < found + 10 ? Math.sin(frame * 2.6) * 14 : 0;
  return (
    <Backdrop colour={frame >= found ? RUST : CLAY}>
      <AbsoluteFill style={{ transform: `translateX(${shake}px)` }}>
        <Screen
          url="sunnybakes.example/pricing"
          shots={[[0, "shop-pricing"], [click + 3, "shop-pricing-after"]]}
          path={[{ at: 0, x: 960, y: 640 }, { at: click, ...at("shop-pricing", "buy"), click: true, duration: 22 }]}
          kinds={[[0, "arrow"], [20, "hand"]]}
          zoom={{ from: 0, to: click, scale: 1.55, x: 640, y: 330 }}
        >
          {frame >= found && (
            <div
              style={{
                position: "absolute", left: 500, top: at("shop-pricing", "buy").y + 62, background: "#b91c1c",
                color: "#fff", fontFamily: "monospace", fontSize: 19, padding: "10px 18px", borderRadius: 14,
                transform: `scale(${spring({ frame: frame - found, fps: 30, config: { damping: 11 } })})`,
              }}
            >
              POST /checkout → 500
            </div>
          )}
        </Screen>
      </AbsoluteFill>
      <Caption>{frame < found ? "…and presses Buy. It never pays." : "Your customer sees nothing happen."}</Caption>
    </Backdrop>
  );
};

export const Results = () => {
  const frame = useCurrentFrame();
  const click = 4 * BEAT;
  const slide = spring({ frame: frame - click - 8, fps: 30, config: { damping: 16 } });
  const lines = String((steps as { fixPrompt?: string }).fixPrompt ?? "").split("\n").slice(0, 9);
  return (
    <Backdrop colour={SAND}>
      <Screen
        url="kova · results"
        shots={[[0, "kova-broken"], [click + 2, "kova-copied"]]}
        path={[{ at: 0, x: 1000, y: 700 }, { at: click, ...at("kova-broken", "fix"), click: true, duration: 26 }]}
        kinds={[[0, "arrow"], [click - 6, "hand"]]}
        zoom={{ from: 4, to: 40, scale: 1.4, x: 420, y: 420 }}
      />
      {frame > click + 8 && (
        <div
          style={{
            position: "absolute", right: 70, top: 230, width: 720, background: INK, color: CREAM, borderRadius: 32,
            padding: 40, fontFamily: "monospace", fontSize: 23, lineHeight: 1.6, whiteSpace: "pre-wrap",
            transform: `translateX(${(1 - slide) * 820}px)`, boxShadow: "0 40px 80px -30px rgba(0,0,0,.5)",
          }}
        >
          <div style={{ color: CLAY, fontFamily: SANS, fontWeight: 700, fontSize: 24, marginBottom: 16 }}>Your fix prompt</div>
          {lines.join("\n")}
        </div>
      )}
      <Caption>{frame < click + 8 ? "Plain English: what broke." : "Paste the fix into your AI builder."}</Caption>
    </Backdrop>
  );
};

export const Daily = () => {
  const frame = useCurrentFrame();
  const enter = spring({ frame: frame - BEAT, fps: 30, config: { damping: 13 } });
  return (
    <Backdrop colour={CLAY}>
      <div style={{ position: "absolute", left: 0, right: 0, top: 80, height: 260 }}>
        <SpringScaleIn text="Then it checks every day." fontSize={96} color={INK} fontWeight={700} staggerDelay={3} />
      </div>
      <div
        style={{
          position: "absolute", left: 510, top: 420, width: 900, background: "#fff", borderRadius: 40, padding: 56,
          fontFamily: SANS, color: INK, transform: `translateY(${(1 - enter) * 700}px)`,
          boxShadow: "0 50px 90px -40px rgba(42,23,13,.6)",
        }}
      >
        <div style={{ fontSize: 26, color: "#6B5646" }}>Email from Kova</div>
        <div style={{ fontFamily: HEADING, fontSize: 50, marginTop: 14 }}>Something broke on your app</div>
        <div style={{ fontSize: 30, marginTop: 26, background: SAND, borderRadius: 22, padding: "24px 30px" }}>
          People can pay you: pressing “Buy now” causes a server error.
        </div>
      </div>
    </Backdrop>
  );
};

export const End = () => {
  const frame = useCurrentFrame();
  const enter = (delay: number) => spring({ frame: frame - delay, fps: 30, config: { damping: 13 } });
  const rise = (delay: number) => ({ opacity: enter(delay), transform: `translateY(${(1 - enter(delay)) * 60}px)` });
  const pulse = 1 + 0.03 * interpolate(frame % BEAT, [0, 7], [1, 0], { extrapolateRight: "clamp" });
  return (
    <AbsoluteFill style={{ background: INK, color: CREAM, alignItems: "center", justifyContent: "center", textAlign: "center" }}>
      <div style={{ fontFamily: HEADING, fontSize: 140, letterSpacing: "-0.04em", ...rise(0) }}>Know your app</div>
      <div style={{ fontFamily: SERIF, fontStyle: "italic", fontSize: 170, color: CLAY, lineHeight: 1, ...rise(BEAT) }}>
        still works.
      </div>
      <div
        style={{
          marginTop: 70, background: CREAM, color: INK, borderRadius: 99, padding: "26px 60px",
          fontFamily: HEADING, fontSize: 44, transform: `scale(${enter(2 * BEAT) * pulse})`,
        }}
      >
        Paste your link at Kova
      </div>
      <div style={{ marginTop: 34, fontFamily: SANS, fontSize: 30, opacity: enter(3 * BEAT) * 0.7 }}>
        Free during early access
      </div>
    </AbsoluteFill>
  );
};
