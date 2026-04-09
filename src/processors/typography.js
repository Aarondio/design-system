/**
 * Typography token processor.
 * Normalizes font data and builds a clean type scale.
 */

/**
 * Sort entries by frequency (descending).
 * @param {Record<string, number>} map
 * @returns {Array<{ value: string, count: number }>}
 */
function sortByFrequency(map) {
  return Object.entries(map)
    .map(([value, count]) => ({ value, count }))
    .sort((a, b) => b.count - a.count);
}

/**
 * Parse a px string to a number.
 * @param {string} val
 * @returns {number}
 */
function parsePx(val) {
  return parseFloat(val.replace('px', ''));
}

/**
 * Process raw typography data into a structured type system.
 * @param {object} raw
 * @returns {import('./types.js').ProcessedTypography}
 */
export function processTypography(raw) {
  const fontFamilies = sortByFrequency(raw.fontFamilies);
  const fontSizes = sortByFrequency(raw.fontSizes).sort(
    (a, b) => parsePx(a.value) - parsePx(b.value),
  );
  const fontWeights = sortByFrequency(raw.fontWeights);
  const lineHeights = sortByFrequency(raw.lineHeights);
  const letterSpacings = sortByFrequency(raw.letterSpacings);

  // Build type scale — dedupe sizes and assign scale names
  const uniqueSizes = [...new Set(fontSizes.map((s) => s.value))];
  const sortedSizes = uniqueSizes
    .map((s) => parsePx(s))
    .filter((n) => !isNaN(n))
    .sort((a, b) => a - b);

  /** @type {Array<{ name: string, size: string, px: number }>} */
  const typeScale = [];
  const scaleNames = [
    'xs', 'sm', 'base', 'md', 'lg', 'xl', '2xl', '3xl', '4xl', '5xl', '6xl',
  ];

  if (sortedSizes.length <= scaleNames.length) {
    sortedSizes.forEach((px, i) => {
      typeScale.push({
        name: scaleNames[Math.min(i, scaleNames.length - 1)],
        size: `${px}px`,
        px,
      });
    });
  } else {
    // If more sizes than names, just use numbered names
    sortedSizes.forEach((px, i) => {
      typeScale.push({ name: `step-${i}`, size: `${px}px`, px });
    });
  }

  // Clean font family names
  const cleanedFamilies = fontFamilies.map((f) => ({
    ...f,
    cleanName: f.value
      .split(',')
      .map((s) => s.trim().replace(/["']/g, ''))
      .filter(Boolean),
  }));

  return {
    fontFamilies: cleanedFamilies,
    fontSizes,
    fontWeights,
    lineHeights,
    letterSpacings,
    typeScale,
    headingStyles: raw.headingStyles || [],
    bodyText: raw.bodyText || null,
  };
}
