import { loadFont } from "@remotion/fonts";
import { staticFile } from "remotion";

const font = (family: string, file: string) => {
  void loadFont({ family, url: staticFile(`fonts/${file}.ttf`) });
  return family;
};

export const HEADING = font("KovaHeading", "heading");
export const SANS = font("KovaSans", "sans");
export const SERIF = font("KovaSerif", "serif");

export const CREAM = "#FBF7F0";
export const INK = "#2A170D";
export const RUST = "#8A3513";
export const CLAY = "#D58A56";
export const SAND = "#F1E7D8";

export const BEAT = 15; // 120 BPM at 30 fps
