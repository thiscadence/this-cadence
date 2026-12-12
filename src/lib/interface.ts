// Interface settings: how the saved preferences become attributes that src/styles.css styles.
import type { AccentColour, Appearance, Prefs, TextSize } from "./types";

export type InterfacePrefs = Pick<Prefs, "theme" | "appearance" | "accent" | "textSize" | "highContrast" | "reducedMotion" | "strongFocus">;

export const DEFAULT_INTERFACE: InterfacePrefs = {
  theme: "light", appearance: "paper", accent: "blue", textSize: "default", highContrast: false, reducedMotion: false, strongFocus: false,
};

export const APPEARANCES: ReadonlyArray<{ value: Appearance; label: string; text: string }> = [
  { value: "paper", label: "Paper", text: "Warm paper pages in a cool grey frame." },
  { value: "ambient", label: "Ambient", text: "The whole page takes a soft tint of your accent colour." },
  { value: "paper-navy", label: "Paper Navy", text: "Paper pages with a navy frame and menu." },
];

/** `swatch` is the accent as it is drawn in the light theme. */
export const ACCENTS: ReadonlyArray<{ value: AccentColour; label: string; swatch: string }> = [
  { value: "blue", label: "Blue", swatch: "oklch(0.42 0.15 265)" },
  { value: "teal", label: "Teal", swatch: "oklch(0.42 0.13 195)" },
  { value: "green", label: "Green", swatch: "oklch(0.42 0.13 155)" },
  { value: "amber", label: "Amber", swatch: "oklch(0.42 0.13 70)" },
  { value: "rose", label: "Rose", swatch: "oklch(0.42 0.13 10)" },
  { value: "violet", label: "Violet", swatch: "oklch(0.42 0.13 305)" },
];

export const TEXT_SIZES: ReadonlyArray<{ value: TextSize; label: string }> = [
  { value: "small", label: "Small" },
  { value: "default", label: "Default" },
  { value: "large", label: "Large" },
  { value: "larger", label: "Larger" },
];

/** The attributes for one set of preferences; "" means the attribute is absent (the default look). */
export function interfaceAttributes(p: InterfacePrefs): Record<string, string> {
  return {
    "data-appearance": p.appearance === "paper" ? "" : p.appearance,
    "data-accent": p.accent === "blue" ? "" : p.accent,
    "data-text": p.textSize === "default" ? "" : p.textSize,
    "data-contrast": p.highContrast ? "high" : "",
    "data-motion": p.reducedMotion ? "reduced" : "",
    "data-focus": p.strongFocus ? "strong" : "",
  };
}

export const pickInterface = (p: Prefs): InterfacePrefs => ({
  theme: p.theme, appearance: p.appearance, accent: p.accent, textSize: p.textSize,
  highContrast: p.highContrast, reducedMotion: p.reducedMotion, strongFocus: p.strongFocus,
});

export const sameInterface = (a: InterfacePrefs, b: InterfacePrefs): boolean =>
  a.theme === b.theme && a.appearance === b.appearance && a.accent === b.accent && a.textSize === b.textSize &&
  a.highContrast === b.highContrast && a.reducedMotion === b.reducedMotion && a.strongFocus === b.strongFocus;
