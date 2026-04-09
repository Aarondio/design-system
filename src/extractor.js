/**
 * Core extraction engine.
 * Navigates to a URL and extracts all design tokens via in-browser evaluation.
 */

import { launchBrowser } from './browser.js';

/**
 * Extract raw design data from a single URL.
 * @param {string} url
 * @param {{ headless?: boolean, verbose?: boolean, onProgress?: (msg: string) => void }} options
 * @returns {Promise<import('./types.js').RawDesignData>}
 */
export async function extractDesignData(url, options = {}) {
  const log = options.onProgress ?? (() => {});

  log('Launching browser…');
  const browser = await launchBrowser({ headless: options.headless !== false });
  const page = await browser.newPage();

  // Block unnecessary resources for speed
  await page.setRequestInterception(true);
  page.on('request', (req) => {
    const type = req.resourceType();
    if (['image', 'media', 'font'].includes(type)) {
      req.abort();
    } else {
      req.continue();
    }
  });

  log(`Navigating to ${url}…`);
  await page.goto(url, { waitUntil: 'networkidle2', timeout: 30000 });

  // Wait a beat for any late-loading CSS
  await new Promise((r) => setTimeout(r, 1500));

  log('Extracting CSS custom properties…');
  const cssCustomProperties = await extractCSSCustomProperties(page);

  log('Extracting colors…');
  const colors = await extractColors(page);

  log('Extracting typography…');
  const typography = await extractTypography(page);

  log('Extracting spacing…');
  const spacing = await extractSpacing(page);

  log('Extracting borders & radii…');
  const borders = await extractBorders(page);

  log('Extracting shadows…');
  const shadows = await extractShadows(page);

  log('Extracting z-index layers…');
  const zIndices = await extractZIndices(page);

  log('Extracting breakpoints…');
  const breakpoints = await extractBreakpoints(page);

  log('Extracting transitions & animations…');
  const motions = await extractMotions(page);

  log('Detecting components…');
  const components = await extractComponents(page);

  log('Capturing metadata…');
  const metadata = await extractMetadata(page, url);

  await browser.close();

  return {
    metadata,
    cssCustomProperties,
    colors,
    typography,
    spacing,
    borders,
    shadows,
    zIndices,
    breakpoints,
    motions,
    components,
  };
}

// ─── Individual Extractors ───────────────────────────────────────────────────

async function extractMetadata(page, url) {
  return page.evaluate((inputUrl) => {
    return {
      title: document.title || 'Unknown',
      url: inputUrl,
      description:
        document.querySelector('meta[name="description"]')?.content ?? '',
      favicon:
        document.querySelector('link[rel="icon"]')?.href ??
        document.querySelector('link[rel="shortcut icon"]')?.href ??
        '',
    };
  }, url);
}

async function extractCSSCustomProperties(page) {
  return page.evaluate(() => {
    /** @type {Record<string, string>} */
    const vars = {};
    try {
      for (const sheet of document.styleSheets) {
        try {
          for (const rule of sheet.cssRules) {
            if (
              rule instanceof CSSStyleRule &&
              (rule.selectorText === ':root' ||
                rule.selectorText === 'html' ||
                rule.selectorText === 'body' ||
                rule.selectorText === ':root, :host')
            ) {
              for (let i = 0; i < rule.style.length; i++) {
                const prop = rule.style[i];
                if (prop.startsWith('--')) {
                  vars[prop] = rule.style.getPropertyValue(prop).trim();
                }
              }
            }
          }
        } catch {
          // CORS-restricted stylesheet, skip
        }
      }
    } catch {
      // No access
    }
    return vars;
  });
}

async function extractColors(page) {
  return page.evaluate(() => {
    const colorMap = {
      backgrounds: /** @type {Record<string, number>} */ ({}),
      texts: /** @type {Record<string, number>} */ ({}),
      borders: /** @type {Record<string, number>} */ ({}),
    };

    const elements = document.querySelectorAll('*');
    for (const el of elements) {
      const style = getComputedStyle(el);

      const bg = style.backgroundColor;
      if (bg && bg !== 'rgba(0, 0, 0, 0)' && bg !== 'transparent') {
        colorMap.backgrounds[bg] = (colorMap.backgrounds[bg] || 0) + 1;
      }

      const color = style.color;
      if (color) {
        colorMap.texts[color] = (colorMap.texts[color] || 0) + 1;
      }

      const borderColor = style.borderColor;
      if (
        borderColor &&
        borderColor !== 'rgba(0, 0, 0, 0)' &&
        borderColor !== 'transparent' &&
        style.borderWidth !== '0px'
      ) {
        colorMap.borders[borderColor] = (colorMap.borders[borderColor] || 0) + 1;
      }
    }

    return colorMap;
  });
}

async function extractTypography(page) {
  return page.evaluate(() => {
    /** @type {Record<string, number>} */
    const fontFamilies = {};
    /** @type {Record<string, number>} */
    const fontSizes = {};
    /** @type {Record<string, number>} */
    const fontWeights = {};
    /** @type {Record<string, number>} */
    const lineHeights = {};
    /** @type {Record<string, number>} */
    const letterSpacings = {};

    /** @type {Array<{tag: string, fontFamily: string, fontSize: string, fontWeight: string, lineHeight: string, letterSpacing: string, color: string}>} */
    const headingStyles = [];

    // Extract heading-specific styles
    for (let level = 1; level <= 6; level++) {
      const heading = document.querySelector(`h${level}`);
      if (heading) {
        const s = getComputedStyle(heading);
        headingStyles.push({
          tag: `h${level}`,
          fontFamily: s.fontFamily,
          fontSize: s.fontSize,
          fontWeight: s.fontWeight,
          lineHeight: s.lineHeight,
          letterSpacing: s.letterSpacing,
          color: s.color,
        });
      }
    }

    // Extract body text style
    const body = document.querySelector('body');
    const bodyStyle = body ? getComputedStyle(body) : null;
    const bodyText = bodyStyle
      ? {
          fontFamily: bodyStyle.fontFamily,
          fontSize: bodyStyle.fontSize,
          fontWeight: bodyStyle.fontWeight,
          lineHeight: bodyStyle.lineHeight,
          letterSpacing: bodyStyle.letterSpacing,
          color: bodyStyle.color,
        }
      : null;

    // Scan all text-bearing elements
    const walker = document.createTreeWalker(
      document.body,
      NodeFilter.SHOW_TEXT,
      null,
    );

    const visitedElements = new Set();
    while (walker.nextNode()) {
      const textNode = walker.currentNode;
      if (!textNode.textContent?.trim()) continue;

      const el = textNode.parentElement;
      if (!el || visitedElements.has(el)) continue;
      visitedElements.add(el);

      const s = getComputedStyle(el);
      fontFamilies[s.fontFamily] = (fontFamilies[s.fontFamily] || 0) + 1;
      fontSizes[s.fontSize] = (fontSizes[s.fontSize] || 0) + 1;
      fontWeights[s.fontWeight] = (fontWeights[s.fontWeight] || 0) + 1;
      lineHeights[s.lineHeight] = (lineHeights[s.lineHeight] || 0) + 1;
      if (s.letterSpacing !== 'normal') {
        letterSpacings[s.letterSpacing] =
          (letterSpacings[s.letterSpacing] || 0) + 1;
      }
    }

    return {
      fontFamilies,
      fontSizes,
      fontWeights,
      lineHeights,
      letterSpacings,
      headingStyles,
      bodyText,
    };
  });
}

async function extractSpacing(page) {
  return page.evaluate(() => {
    /** @type {Record<string, number>} */
    const margins = {};
    /** @type {Record<string, number>} */
    const paddings = {};
    /** @type {Record<string, number>} */
    const gaps = {};

    const elements = document.querySelectorAll('*');
    for (const el of elements) {
      const s = getComputedStyle(el);

      for (const side of ['Top', 'Right', 'Bottom', 'Left']) {
        const m = s[`margin${side}`];
        if (m && m !== '0px' && m !== 'auto') {
          margins[m] = (margins[m] || 0) + 1;
        }
        const p = s[`padding${side}`];
        if (p && p !== '0px') {
          paddings[p] = (paddings[p] || 0) + 1;
        }
      }

      const gap = s.gap;
      if (gap && gap !== 'normal' && gap !== '0px') {
        gaps[gap] = (gaps[gap] || 0) + 1;
      }
    }

    return { margins, paddings, gaps };
  });
}

async function extractBorders(page) {
  return page.evaluate(() => {
    /** @type {Record<string, number>} */
    const widths = {};
    /** @type {Record<string, number>} */
    const styles = {};
    /** @type {Record<string, number>} */
    const radii = {};

    const elements = document.querySelectorAll('*');
    for (const el of elements) {
      const s = getComputedStyle(el);

      const bw = s.borderWidth;
      if (bw && bw !== '0px') {
        widths[bw] = (widths[bw] || 0) + 1;
      }

      const bs = s.borderStyle;
      if (bs && bs !== 'none') {
        styles[bs] = (styles[bs] || 0) + 1;
      }

      const br = s.borderRadius;
      if (br && br !== '0px') {
        radii[br] = (radii[br] || 0) + 1;
      }
    }

    return { widths, styles, radii };
  });
}

async function extractShadows(page) {
  return page.evaluate(() => {
    /** @type {Record<string, number>} */
    const boxShadows = {};
    /** @type {Record<string, number>} */
    const textShadows = {};

    const elements = document.querySelectorAll('*');
    for (const el of elements) {
      const s = getComputedStyle(el);

      const bs = s.boxShadow;
      if (bs && bs !== 'none') {
        boxShadows[bs] = (boxShadows[bs] || 0) + 1;
      }

      const ts = s.textShadow;
      if (ts && ts !== 'none') {
        textShadows[ts] = (textShadows[ts] || 0) + 1;
      }
    }

    return { boxShadows, textShadows };
  });
}

async function extractZIndices(page) {
  return page.evaluate(() => {
    /** @type {Record<string, number>} */
    const layers = {};

    const elements = document.querySelectorAll('*');
    for (const el of elements) {
      const s = getComputedStyle(el);
      const z = s.zIndex;
      if (z && z !== 'auto') {
        layers[z] = (layers[z] || 0) + 1;
      }
    }

    return layers;
  });
}

async function extractBreakpoints(page) {
  return page.evaluate(() => {
    /** @type {Set<string>} */
    const breakpoints = new Set();

    try {
      for (const sheet of document.styleSheets) {
        try {
          for (const rule of sheet.cssRules) {
            if (rule instanceof CSSMediaRule) {
              const text = rule.conditionText || rule.media?.mediaText || '';
              // Extract pixel values from media queries
              const matches = text.match(/\d+(?:\.\d+)?px/g);
              if (matches) {
                matches.forEach((m) => breakpoints.add(m));
              }
            }
          }
        } catch {
          // CORS-restricted
        }
      }
    } catch {
      // No access
    }

    return [...breakpoints].sort(
      (a, b) => parseFloat(a) - parseFloat(b),
    );
  });
}

async function extractMotions(page) {
  return page.evaluate(() => {
    /** @type {Record<string, number>} */
    const transitions = {};
    /** @type {Record<string, number>} */
    const animations = {};
    /** @type {Set<string>} */
    const easings = new Set();
    /** @type {Set<string>} */
    const durations = new Set();

    const elements = document.querySelectorAll('*');
    for (const el of elements) {
      const s = getComputedStyle(el);

      const t = s.transition;
      if (t && t !== 'all 0s ease 0s' && t !== 'none 0s ease 0s') {
        transitions[t] = (transitions[t] || 0) + 1;

        const durationMatch = t.match(/(\d+(?:\.\d+)?m?s)/g);
        if (durationMatch) durationMatch.forEach((d) => durations.add(d));

        const easingMatch = t.match(
          /ease(?:-in|-out|-in-out)?|linear|cubic-bezier\([^)]+\)/g,
        );
        if (easingMatch) easingMatch.forEach((e) => easings.add(e));
      }

      const a = s.animationName;
      if (a && a !== 'none') {
        animations[a] = (animations[a] || 0) + 1;
      }
    }

    return {
      transitions,
      animations,
      easings: [...easings],
      durations: [...durations],
    };
  });
}

async function extractComponents(page) {
  return page.evaluate(() => {
    /**
     * @param {Element} el
     * @returns {Record<string, string>}
     */
    function getStyleSnapshot(el) {
      const s = getComputedStyle(el);
      return {
        fontFamily: s.fontFamily,
        fontSize: s.fontSize,
        fontWeight: s.fontWeight,
        color: s.color,
        backgroundColor: s.backgroundColor,
        backgroundImage: s.backgroundImage,
        borderRadius: s.borderRadius,
        border: `${s.borderWidth} ${s.borderStyle} ${s.borderColor}`,
        padding: s.padding,
        margin: s.margin,
        boxShadow: s.boxShadow,
        textTransform: s.textTransform,
        display: s.display,
        flexDirection: s.flexDirection,
        alignItems: s.alignItems,
        justifyContent: s.justifyContent,
        gap: s.gap,
        width: s.width,
        height: s.height,
        transition: s.transition,
      };
    }

    // Buttons
    const buttonEls = document.querySelectorAll(
      'button, [role="button"], a.btn, a.button, .btn, .button, input[type="submit"], input[type="button"]',
    );
    const buttons = [...buttonEls].slice(0, 20).map((el) => ({
      text: el.textContent?.trim().substring(0, 50) || '',
      tag: el.tagName.toLowerCase(),
      classes: el.className?.toString().substring(0, 100) || '',
      styles: getStyleSnapshot(el),
    }));

    // Inputs
    const inputEls = document.querySelectorAll(
      'input[type="text"], input[type="email"], input[type="password"], input[type="search"], input[type="number"], input[type="tel"], input[type="url"], textarea, select',
    );
    const inputs = [...inputEls].slice(0, 10).map((el) => ({
      type: el.getAttribute('type') || el.tagName.toLowerCase(),
      classes: el.className?.toString().substring(0, 100) || '',
      styles: getStyleSnapshot(el),
    }));

    // Links
    const linkEls = document.querySelectorAll('a[href]');
    /** @type {Record<string, Record<string, string>>} */
    const linkStyleMap = {};
    for (const el of [...linkEls].slice(0, 30)) {
      const s = getComputedStyle(el);
      const key = `${s.color}|${s.textDecoration}|${s.fontWeight}`;
      if (!linkStyleMap[key]) {
        linkStyleMap[key] = {
          color: s.color,
          textDecoration: s.textDecoration,
          fontWeight: s.fontWeight,
          fontSize: s.fontSize,
        };
      }
    }

    // Cards (heuristic: elements with both bg, border-radius, and padding/shadow)
    const allEls = document.querySelectorAll('div, section, article, li');
    const cards = [];
    for (const el of [...allEls].slice(0, 200)) {
      const s = getComputedStyle(el);
      const hasBg =
        s.backgroundColor !== 'rgba(0, 0, 0, 0)' &&
        s.backgroundColor !== 'transparent';
      const hasBr = s.borderRadius !== '0px';
      const hasShadow = s.boxShadow !== 'none';
      const hasPadding = s.padding !== '0px';

      if (hasBg && (hasBr || hasShadow) && hasPadding && cards.length < 10) {
        cards.push({
          tag: el.tagName.toLowerCase(),
          classes: el.className?.toString().substring(0, 100) || '',
          styles: getStyleSnapshot(el),
        });
      }
    }

    // Navigation
    const navEls = document.querySelectorAll('nav, [role="navigation"], header');
    const navs = [...navEls].slice(0, 5).map((el) => ({
      tag: el.tagName.toLowerCase(),
      classes: el.className?.toString().substring(0, 100) || '',
      styles: getStyleSnapshot(el),
      childCount: el.children.length,
    }));

    return {
      buttons,
      inputs,
      linkStyles: Object.values(linkStyleMap),
      cards,
      navs,
    };
  });
}
