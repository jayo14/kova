/** Kova's hand: a rounded arrow with no tail, a pointing hand and a text beam. */
import { RUST, SANS } from "./theme";

export type CursorKind = "arrow" | "hand" | "text";

const Shape = ({ kind }: { kind: CursorKind }) => {
  if (kind === "arrow") {
    // Tip at the top left, so it sits exactly on the target.
    const d = "M3 3 L3 29 L11 21.5 L23 21 Z";
    return (
      <>
        <path d={d} fill="#fff" stroke="#fff" strokeWidth={6} strokeLinejoin="round" />
        <path d={d} fill="#17100c" stroke="#17100c" strokeWidth={1.8} strokeLinejoin="round" />
      </>
    );
  }
  if (kind === "text") {
    const d = "M9 4 Q14 4 14 8 Q14 4 19 4 M14 8 V26 M9 30 Q14 30 14 26 Q14 30 19 30";
    return (
      <>
        <path d={d} fill="none" stroke="#fff" strokeWidth={6} strokeLinecap="round" />
        <path d={d} fill="none" stroke="#17100c" strokeWidth={2.4} strokeLinecap="round" />
      </>
    );
  }
  const parts = [
    [9, 2, 6.5, 22], // index finger
    [15, 12, 6, 12],
    [20.5, 13.5, 6, 11],
    [9, 17, 17.5, 16], // palm
    [3.5, 17, 7, 11], // thumb
  ];
  const rects = (extra: object) =>
    parts.map(([x, y, w, h]) => <rect key={`${x}-${y}`} x={x} y={y} width={w} height={h} rx={3.2} {...extra} />);
  return (
    <>
      {rects({ fill: "#17100c", stroke: "#17100c", strokeWidth: 4.5 })}
      {rects({ fill: "#fff" })}
    </>
  );
};

/** Where each shape's active point sits inside its 36x36 box. */
const HOTSPOT: Record<CursorKind, [number, number]> = { arrow: [3, 3], hand: [12, 3], text: [14, 17] };

export const Cursor = ({ x, y, kind, press, ripple }: {
  x: number;
  y: number;
  kind: CursorKind;
  press: number;
  ripple: { opacity: number; scale: number };
}) => {
  const size = 46;
  const [hx, hy] = HOTSPOT[kind];
  return (
    <div style={{ position: "absolute", left: x, top: y }}>
      <div
        style={{
          position: "absolute", left: -22, top: -22, width: 44, height: 44, borderRadius: 99,
          border: `3px solid ${RUST}`, opacity: ripple.opacity, transform: `scale(${ripple.scale})`,
        }}
      />
      <svg
        viewBox="0 0 36 36" width={size} height={size}
        style={{
          position: "absolute", left: (-hx * size) / 36, top: (-hy * size) / 36, overflow: "visible",
          transform: `scale(${1 - (1 - press) * 0.18})`, filter: "drop-shadow(0 4px 6px rgba(0,0,0,.28))",
        }}
      >
        <Shape kind={kind} />
      </svg>
      <div
        style={{
          position: "absolute", left: 20, top: 34, background: RUST, color: "#fff", fontFamily: SANS,
          fontWeight: 700, fontSize: 14, padding: "3px 10px", borderRadius: 99, whiteSpace: "nowrap",
        }}
      >
        Kova
      </div>
    </div>
  );
};
