import type { Colour } from "../model/types";

export type ResolvedTheme = "light" | "dark";

interface Shade {
  fill: string;
  stroke: string;
}

/** The theme chooses the shade of each palette name (D57). Text stays dark on light fills and vice versa. */
const SHADES: Record<ResolvedTheme, Record<Colour, Shade>> = {
  light: {
    red: { fill: "#fde2e1", stroke: "#c62828" },
    orange: { fill: "#ffe7cc", stroke: "#c25e00" },
    yellow: { fill: "#fff5bf", stroke: "#9a7b00" },
    green: { fill: "#dcf2dc", stroke: "#2e7d32" },
    teal: { fill: "#d4f1ee", stroke: "#00796b" },
    blue: { fill: "#dde9fb", stroke: "#1f5fbf" },
    purple: { fill: "#ece1f7", stroke: "#6a3fa0" },
    pink: { fill: "#fbe0ec", stroke: "#b0306a" },
    gray: { fill: "#ebebeb", stroke: "#5f5f5f" },
  },
  dark: {
    red: { fill: "#4a1f1f", stroke: "#ef8a85" },
    orange: { fill: "#4a3015", stroke: "#f5a85a" },
    yellow: { fill: "#45401a", stroke: "#e8d061" },
    green: { fill: "#1f3d22", stroke: "#7fcf84" },
    teal: { fill: "#143d3a", stroke: "#5fcfc0" },
    blue: { fill: "#1b2f4d", stroke: "#82affa" },
    purple: { fill: "#33244a", stroke: "#bb9ae8" },
    pink: { fill: "#4a1f34", stroke: "#f08cb9" },
    gray: { fill: "#333333", stroke: "#b0b0b0" },
  },
};

const NEUTRAL: Record<ResolvedTheme, Shade & { text: string; link: string }> = {
  light: { fill: "#ffffff", stroke: "#4a4a4a", text: "#1a1a1a", link: "#8a8a8a" },
  dark: { fill: "#262626", stroke: "#bdbdbd", text: "#f2f2f2", link: "#7a7a7a" },
};

export function shade(theme: ResolvedTheme, colour: Colour | undefined): Shade {
  return colour ? SHADES[theme][colour] : NEUTRAL[theme];
}

export function neutral(theme: ResolvedTheme) {
  return NEUTRAL[theme];
}
