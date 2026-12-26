import { Composition } from "remotion";
import { Intro, LENGTH } from "./Intro";

export const Root = () => (
  <Composition id="Intro" component={Intro} durationInFrames={LENGTH} fps={30} width={1920} height={1080} />
);
