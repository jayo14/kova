/** The 32 second intro. Every scene starts on a beat of the 120 BPM track. */
import { linearTiming, TransitionSeries } from "@remotion/transitions";
import { AbsoluteFill, Audio, Sequence, staticFile } from "remotion";
import { pushThrough } from "@/components/remocn/push-through";
import { Daily, End, Hook, Paste, Results, Running, ShopCheckout, ShopHome, ShopSignup } from "./scenes";
import { BEAT } from "./theme";

// [scene, length in beats]
const SCENES: [React.FC, number][] = [
  [Hook, 8], [Paste, 10], [Running, 4], [ShopHome, 4], [ShopSignup, 6], [ShopCheckout, 8],
  [Results, 10], [Daily, 6], [End, 8],
];
export const LENGTH = SCENES.reduce((total, [, beats]) => total + beats * BEAT, 0);
const CHANGE = 8; // frames a transition takes, starting on the beat

const start = (scene: React.FC) =>
  SCENES.slice(0, SCENES.findIndex(([item]) => item === scene)).reduce((total, [, beats]) => total + beats * BEAT, 0);

const range = (from: number, to: number, every: number) =>
  Array.from({ length: Math.floor((to - from) / every) + 1 }, (_, i) => from + i * every);

// Sound effects, on the frames where the cursor acts.
const SOUNDS: [string, number[]][] = [
  ["click", [start(Paste) + 30, start(Paste) + 120, start(ShopHome) + 45, start(ShopSignup) + 10,
    start(ShopSignup) + 45, start(ShopSignup) + 75, start(ShopCheckout) + 30, start(Results) + 60]],
  ["key", [...range(start(Paste) + 34, start(Paste) + 82, 4), ...range(start(ShopSignup) + 12, start(ShopSignup) + 32, 2),
    ...range(start(ShopSignup) + 46, start(ShopSignup) + 62, 3)]],
  ["buzz", [start(ShopCheckout) + 45]],
  ["chime", [start(Results) + 62, start(Daily) + 15]],
];

export const Intro = () => (
  <AbsoluteFill>
    <TransitionSeries>
      {SCENES.flatMap(([Scene, beats], index) => {
        const last = index === SCENES.length - 1;
        const sequence = (
          <TransitionSeries.Sequence key={`s${index}`} durationInFrames={beats * BEAT + (last ? 0 : CHANGE)}>
            <Scene />
          </TransitionSeries.Sequence>
        );
        return last ? [sequence] : [
          sequence,
          <TransitionSeries.Transition
            key={`t${index}`} presentation={pushThrough()} timing={linearTiming({ durationInFrames: CHANGE })}
          />,
        ];
      })}
    </TransitionSeries>
    <Audio src={staticFile("music.wav")} />
    {SOUNDS.flatMap(([name, frames]) =>
      frames.map((from) => (
        <Sequence key={`${name}-${from}`} from={from} durationInFrames={30}>
          <Audio src={staticFile(`${name}.wav`)} />
        </Sequence>
      )),
    )}
  </AbsoluteFill>
);
