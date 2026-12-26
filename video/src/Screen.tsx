/** A browser window showing real footage, with Kova's cursor moving over it. */
import { Easing, Img, interpolate, staticFile, useCurrentFrame } from "remotion";
import { cursorPathAt, type CursorWaypoint } from "@/components/remocn/use-cursor-path";
import { Cursor, type CursorKind } from "./Cursor";
import { INK, SAND, SANS } from "./theme";
import steps from "../public/footage/steps.json";

const WIDTH = 1360;
const SCALE = WIDTH / 1280; // footage was recorded in a 1280x800 window

type Box = { x: number; y: number; width: number; height: number };

/** The middle of something on a recorded page, in recorded pixels. */
export const at = (shot: string, target: string, dx = 0) => {
  const box = (steps as unknown as Record<string, Record<string, Box>>)[shot][target];
  return { x: box.x + box.width / 2 + dx, y: box.y + box.height / 2 };
};

/** The last entry whose frame has arrived. */
export function pick<T>(frame: number, entries: [number, T][]): T {
  return entries.reduce((value, [from, next]) => (frame >= from ? next : value), entries[0][1]);
}

export const Screen = ({ url, shots, path, kinds, zoom, children }: {
  url: string;
  shots: [number, string][];
  path: CursorWaypoint[];
  kinds: [number, CursorKind][];
  zoom?: { from: number; to: number; scale: number; x: number; y: number };
  children?: React.ReactNode;
}) => {
  const frame = useCurrentFrame();
  const style = cursorPathAt(path, frame);
  const z = zoom
    ? interpolate(frame, [zoom.from, zoom.to], [1, zoom.scale], {
        extrapolateLeft: "clamp", extrapolateRight: "clamp", easing: Easing.inOut(Easing.cubic),
      })
    : 1;

  return (
    <div
      style={{
        position: "absolute", left: (1920 - WIDTH) / 2, top: 34, width: WIDTH, borderRadius: 28,
        overflow: "hidden", background: "#fff", boxShadow: "0 40px 90px -40px rgba(42,23,13,.5)",
        border: `1px solid ${SAND}`,
      }}
    >
      <div style={{ height: 56, display: "flex", alignItems: "center", gap: 9, padding: "0 22px", background: SAND }}>
        {["#D58A56", "#c9b29a", "#b9a089"].map((colour) => (
          <span key={colour} style={{ width: 14, height: 14, borderRadius: 99, background: colour }} />
        ))}
        <div style={{ margin: "0 auto", background: "#fff", borderRadius: 99, padding: "7px 34px", fontFamily: SANS, fontSize: 18, color: INK }}>
          {url}
        </div>
        <span style={{ width: 60 }} />
      </div>
      <div style={{ height: 800 * SCALE, overflow: "hidden", position: "relative" }}>
        <div style={{ width: 1280, height: 800, transformOrigin: "0 0", position: "relative", transform: `scale(${SCALE})` }}>
          <div
            style={{
              width: 1280, height: 800, position: "relative",
              transformOrigin: zoom ? `${zoom.x}px ${zoom.y}px` : undefined, transform: `scale(${z})`,
            }}
          >
            <Img src={staticFile(`footage/${pick(frame, shots)}.jpg`)} style={{ width: 1280, height: 800 }} />
            {children}
            <Cursor
              x={style.x} y={style.y} kind={pick(frame, kinds)} press={style.pressScale ?? 1}
              ripple={{ opacity: style.rippleOpacity, scale: style.rippleScale }}
            />
          </div>
        </div>
      </div>
    </div>
  );
};
