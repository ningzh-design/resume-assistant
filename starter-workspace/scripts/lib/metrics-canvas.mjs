// Fallback text measurement for verify-layout when the native `canvas`
// package cannot load (for example a Linux VM or cloud container that has the
// macOS build in node_modules). It sums Roboto advance widths without kerning,
// which slightly over-estimates line length, so it errs on the safe side.
// The exported PDF remains the authority on real line breaks and page count.

import { readFileSync } from "node:fs";

const METRICS = JSON.parse(readFileSync(new URL("./roboto-advance-widths.json", import.meta.url), "utf8"));

export function parseFont(font = "") {
  const match = /(?:(\d{3}|bold|normal)\s+)?([\d.]+)px/.exec(font) || [];
  let weight = match[1] === "bold" ? 700 : match[1] && /^\d+$/.test(match[1]) ? Number(match[1]) : 400;
  weight = weight >= 600 ? 700 : weight >= 500 ? 500 : 400;
  return { weight, size: Number(match[2] || 10) };
}

export function measureWidth(text, font) {
  const { weight, size } = parseFont(font);
  const table = METRICS.weights[String(weight)];
  let width = 0;
  for (const character of String(text)) {
    width += (table[character.codePointAt(0)] ?? METRICS.default) * size;
  }
  return width;
}

class MetricsContext {
  constructor() {
    this.font = "10px sans-serif";
  }

  measureText(text) {
    const { size } = parseFont(this.font);
    return {
      width: measureWidth(text, this.font),
      actualBoundingBoxAscent: size * 0.8,
      actualBoundingBoxDescent: size * 0.2,
    };
  }
}

export function createMetricsCanvas() {
  return { getContext: () => new MetricsContext() };
}
