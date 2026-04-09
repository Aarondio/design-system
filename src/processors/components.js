/**
 * Component token processor.
 * Deduplicates and summarizes detected UI component patterns.
 */

import { rgbToHex } from './colors.js';

/**
 * Summarize a style snapshot into a clean, readable format.
 * @param {Record<string, string>} styles
 * @returns {Record<string, string>}
 */
function cleanStyles(styles) {
  /** @type {Record<string, string>} */
  const clean = {};

  if (styles.backgroundColor && styles.backgroundColor !== 'rgba(0, 0, 0, 0)') {
    clean.backgroundColor = rgbToHex(styles.backgroundColor);
  }
  if (styles.backgroundImage && styles.backgroundImage !== 'none') {
    clean.backgroundImage = styles.backgroundImage;
  }
  if (styles.color) {
    clean.color = rgbToHex(styles.color);
  }
  if (styles.fontSize) {
    clean.fontSize = styles.fontSize;
  }
  if (styles.fontWeight && styles.fontWeight !== '400') {
    clean.fontWeight = styles.fontWeight;
  }
  if (styles.fontFamily) {
    clean.fontFamily = styles.fontFamily;
  }
  if (styles.borderRadius && styles.borderRadius !== '0px') {
    clean.borderRadius = styles.borderRadius;
  }
  if (styles.padding && styles.padding !== '0px') {
    clean.padding = styles.padding;
  }
  if (styles.margin && styles.margin !== '0px') {
    clean.margin = styles.margin;
  }
  if (styles.boxShadow && styles.boxShadow !== 'none') {
    clean.boxShadow = styles.boxShadow;
  }
  if (styles.border && !styles.border.includes('0px')) {
    clean.border = styles.border;
  }
  if (styles.textTransform && styles.textTransform !== 'none') {
    clean.textTransform = styles.textTransform;
  }
  if (styles.display && styles.display !== 'block' && styles.display !== 'inline') {
    clean.display = styles.display;
    if (styles.display.includes('flex')) {
      if (styles.flexDirection && styles.flexDirection !== 'row') clean.flexDirection = styles.flexDirection;
      if (styles.alignItems && styles.alignItems !== 'normal') clean.alignItems = styles.alignItems;
      if (styles.justifyContent && styles.justifyContent !== 'normal') clean.justifyContent = styles.justifyContent;
      if (styles.gap && styles.gap !== 'normal') clean.gap = styles.gap;
    }
  }
  if (styles.width && styles.width !== 'auto') clean.width = styles.width;
  if (styles.height && styles.height !== 'auto') clean.height = styles.height;
  if (styles.transition && styles.transition !== 'all 0s ease 0s') clean.transition = styles.transition;

  return clean;
}

/**
 * Deduplicate components by style fingerprint.
 * @param {Array<{ styles: Record<string, string>, [key: string]: any }>} items
 * @returns {Array<{ styles: Record<string, string>, count: number, [key: string]: any }>}
 */
function deduplicateByStyle(items) {
  /** @type {Map<string, { item: any, count: number }>} */
  const seen = new Map();

  for (const item of items) {
    const cleaned = cleanStyles(item.styles);
    const key = JSON.stringify(cleaned);

    if (seen.has(key)) {
      seen.get(key).count++;
    } else {
      seen.set(key, { item: { ...item, styles: cleaned }, count: 1 });
    }
  }

  return [...seen.values()].map((v) => ({ ...v.item, count: v.count }));
}

/**
 * Process raw component data into cleaned, deduplicated component reference.
 * @param {object} raw
 * @returns {import('./types.js').ProcessedComponents}
 */
export function processComponents(raw) {
  return {
    buttons: deduplicateByStyle(raw.buttons || []),
    inputs: deduplicateByStyle(raw.inputs || []),
    linkStyles: (raw.linkStyles || []).map((ls) => ({
      color: rgbToHex(ls.color || ''),
      textDecoration: ls.textDecoration || '',
      fontWeight: ls.fontWeight || '',
      fontSize: ls.fontSize || '',
    })),
    cards: deduplicateByStyle(raw.cards || []),
    navs: (raw.navs || []).map((n) => ({
      ...n,
      styles: cleanStyles(n.styles),
    })),
  };
}
