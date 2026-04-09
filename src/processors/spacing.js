/**
 * Spacing token processor.
 * Normalizes spacing values and detects the underlying scale.
 */

/**
 * Parse a CSS value to a number (handles px, rem, em).
 * @param {string} val
 * @returns {number}
 */
function parseToNumber(val) {
  if (val.endsWith('rem')) return parseFloat(val) * 16;
  if (val.endsWith('em')) return parseFloat(val) * 16;
  return parseFloat(val.replace('px', ''));
}

/**
 * Sort entries by frequency.
 * @param {Record<string, number>} map
 * @returns {Array<{ value: string, count: number, px: number }>}
 */
function sortByValue(map) {
  return Object.entries(map)
    .map(([value, count]) => ({
      value,
      count,
      px: parseToNumber(value),
    }))
    .filter((e) => !isNaN(e.px) && e.px > 0)
    .sort((a, b) => a.px - b.px);
}

/**
 * Detect the base unit (GCD of all values).
 * @param {number[]} values
 * @returns {number}
 */
function detectBaseUnit(values) {
  if (values.length === 0) return 4;

  const integers = values.map(Math.round).filter((v) => v > 0);
  if (integers.length === 0) return 4;

  /** @param {number} a @param {number} b @returns {number} */
  const gcd = (a, b) => (b === 0 ? a : gcd(b, a % b));
  let result = integers[0];
  for (let i = 1; i < integers.length; i++) {
    result = gcd(result, integers[i]);
    if (result === 1) break;
  }

  // Prefer common base units (4, 8) over 1 or 2
  if (result <= 2 && integers.some((v) => v % 4 === 0)) return 4;
  return result;
}

/**
 * Process raw spacing data into a structured spacing system.
 * @param {{ margins: Record<string, number>, paddings: Record<string, number>, gaps: Record<string, number> }} raw
 * @returns {import('./types.js').ProcessedSpacing}
 */
export function processSpacing(raw) {
  const margins = sortByValue(raw.margins);
  const paddings = sortByValue(raw.paddings);
  const gaps = sortByValue(raw.gaps);

  // Merge all values for scale detection
  const allValues = new Set([
    ...margins.map((m) => m.px),
    ...paddings.map((p) => p.px),
    ...gaps.map((g) => g.px),
  ]);
  const sortedValues = [...allValues].sort((a, b) => a - b);

  const baseUnit = detectBaseUnit(sortedValues);

  // Build a unified scale
  /** @type {Array<{ value: string, px: number, multiplier: string }>} */
  const scale = sortedValues.map((px) => ({
    value: `${px}px`,
    px,
    multiplier: baseUnit > 0 ? `${(px / baseUnit).toFixed(1)}×` : '—',
  }));

  return { margins, paddings, gaps, scale, baseUnit };
}
