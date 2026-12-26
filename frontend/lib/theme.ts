export type Theme = "system" | "light" | "dark";

export const THEME_KEY = "kova-theme";
const CHANGED = "kova-theme-change";

/** Runs before the first paint, so a dark page never flashes light. */
export const THEME_SCRIPT = `(function () {
  var media = window.matchMedia("(prefers-color-scheme: dark)");
  function apply() {
    var stored;
    try { stored = localStorage.getItem("${THEME_KEY}"); } catch (e) {}
    var dark = stored === "dark" || (stored !== "light" && media.matches);
    document.documentElement.classList.toggle("dark", dark);
  }
  apply();
  media.addEventListener("change", apply);
  window.addEventListener("storage", apply);
  window.addEventListener("${CHANGED}", apply);
})();`;

export function storedTheme(): Theme {
  try {
    const value = localStorage.getItem(THEME_KEY);
    return value === "light" || value === "dark" ? value : "system";
  } catch {
    return "system";
  }
}

export function setTheme(theme: Theme) {
  try {
    localStorage.setItem(THEME_KEY, theme);
  } catch {
    // Storage is blocked: the choice cannot be kept.
  }
  window.dispatchEvent(new Event(CHANGED));
}

export function subscribeTheme(onChange: () => void) {
  window.addEventListener(CHANGED, onChange);
  window.addEventListener("storage", onChange);
  return () => {
    window.removeEventListener(CHANGED, onChange);
    window.removeEventListener("storage", onChange);
  };
}
