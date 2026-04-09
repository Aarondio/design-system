/**
 * Color token processor.
 * Normalizes raw color values to hex, deduplicates, clusters, and assigns semantics.
 */

/**
 * Convert an rgb/rgba string to hex.
 * @param {string} raw
 * @returns {string}
 */
export function rgbToHex(raw) {
  const match = raw.match(
    /rgba?\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)\s*(?:,\s*[\d.]+)?\s*\)/,
  );
  if (!match) return raw;

  const [, r, g, b] = match.map(Number);
  return `#${((1 << 24) | (r << 16) | (g << 8) | b).toString(16).slice(1)}`;
}

/**
 * Convert hex to HSL components.
 * @param {string} hex
 * @returns {{ h: number, s: number, l: number }}
 */
export function hexToHSL(hex) {
  let r = 0, g = 0, b = 0;
  const clean = hex.replace('#', '');
  if (clean.length === 6) {
    r = parseInt(clean.slice(0, 2), 16) / 255;
    g = parseInt(clean.slice(2, 4), 16) / 255;
    b = parseInt(clean.slice(4, 6), 16) / 255;
  }

  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const l = (max + min) / 2;
  let h = 0;
  let s = 0;

  if (max !== min) {
    const d = max - min;
    s = l > 0.5 ? d / (2 - max - min) : d / (max + min);

    switch (max) {
      case r:
        h = ((g - b) / d + (g < b ? 6 : 0)) / 6;
        break;
      case g:
        h = ((b - r) / d + 2) / 6;
        break;
      case b:
        h = ((r - g) / d + 4) / 6;
        break;
    }
  }

  return {
    h: Math.round(h * 360),
    s: Math.round(s * 100),
    l: Math.round(l * 100),
  };
}

/**
 * Calculate relative luminance for contrast ratio.
 * @param {string} hex
 * @returns {number}
 */
function luminance(hex) {
  const clean = hex.replace('#', '');
  const r = parseInt(clean.slice(0, 2), 16) / 255;
  const g = parseInt(clean.slice(2, 4), 16) / 255;
  const b = parseInt(clean.slice(4, 6), 16) / 255;

  const adjust = (c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
  return 0.2126 * adjust(r) + 0.7152 * adjust(g) + 0.0722 * adjust(b);
}

/**
 * Calculate WCAG contrast ratio between two hex colors.
 * @param {string} hex1
 * @param {string} hex2
 * @returns {number}
 */
export function contrastRatio(hex1, hex2) {
  const l1 = luminance(hex1);
  const l2 = luminance(hex2);
  const lighter = Math.max(l1, l2);
  const darker = Math.min(l1, l2);
  return Number(((lighter + 0.05) / (darker + 0.05)).toFixed(2));
}

/**
 * Classify a color based on HSL values.
 * @param {{ h: number, s: number, l: number }} hsl
 * @returns {string}
 */
function classifyColor(hsl) {
  if (hsl.s <= 10) {
    if (hsl.l >= 95) return 'white';
    if (hsl.l <= 10) return 'black';
    return 'neutral';
  }
  if (hsl.l <= 15) return 'neutral';
  if (hsl.l >= 90) return 'neutral';

  // Classify by hue
  if (hsl.h <= 15 || hsl.h >= 345) return 'red';
  if (hsl.h <= 45) return 'orange';
  if (hsl.h <= 65) return 'yellow';
  if (hsl.h <= 170) return 'green';
  if (hsl.h <= 200) return 'cyan';
  if (hsl.h <= 260) return 'blue';
  if (hsl.h <= 290) return 'purple';
  if (hsl.h <= 345) return 'pink';
  return 'other';
}

/**
 * Process raw color data into a structured palette.
 * @param {{ backgrounds: Record<string, number>, texts: Record<string, number>, borders: Record<string, number> }} raw
 * @returns {import('./types.js').ProcessedColors}
 */
export function processColors(raw) {
  /** @type {Map<string, { hex: string, count: number, contexts: string[], hsl: { h: number, s: number, l: number }, group: string }>} */
  const colorIndex = new Map();

  /**
   * @param {Record<string, number>} map
   * @param {string} context
   */
  function indexColors(map, context) {
    for (const [rawColor, count] of Object.entries(map)) {
      const hex = rgbToHex(rawColor).toLowerCase();
      if (!hex.startsWith('#') || hex.length !== 7) continue;

      const existing = colorIndex.get(hex);
      if (existing) {
        existing.count += count;
        if (!existing.contexts.includes(context)) {
          existing.contexts.push(context);
        }
      } else {
        const hsl = hexToHSL(hex);
        colorIndex.set(hex, {
          hex,
          count,
          contexts: [context],
          hsl,
          group: classifyColor(hsl),
        });
      }
    }
  }

  indexColors(raw.backgrounds, 'background');
  indexColors(raw.texts, 'text');
  indexColors(raw.borders, 'border');

  // Sort by usage count
  const allColors = [...colorIndex.values()].sort((a, b) => b.count - a.count);

  // Group by classification
  /** @type {Record<string, typeof allColors>} */
  const groups = {};
  for (const color of allColors) {
    if (!groups[color.group]) groups[color.group] = [];
    groups[color.group].push(color);
  }

  // Determine primary/accent heuristic
  const chromatic = allColors.filter(
    (c) => !['white', 'black', 'neutral'].includes(c.group),
  );

  const primary = chromatic[0] ?? null;
  const accent = chromatic.find((c) => c.group !== primary?.group) ?? null;

  // Semantic color detection
  const semanticMap = {
    success: allColors.find((c) => c.group === 'green'),
    warning: allColors.find((c) => c.group === 'orange' || c.group === 'yellow'),
    error: allColors.find((c) => c.group === 'red'),
    info: allColors.find((c) => c.group === 'blue' || c.group === 'cyan'),
  };

  return {
    all: allColors,
    groups,
    primary,
    accent,
    semantic: semanticMap,
    neutrals: allColors.filter((c) =>
      ['white', 'black', 'neutral'].includes(c.group),
    ),
  };
}
