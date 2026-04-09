/**
 * Markdown generator.
 * Transforms processed design tokens into a comprehensive design.md document.
 */

import { processColors, contrastRatio } from './processors/colors.js';
import { processTypography } from './processors/typography.js';
import { processSpacing } from './processors/spacing.js';
import { processComponents } from './processors/components.js';

/**
 * Generate a complete design.md from raw design data.
 * @param {import('./types.js').RawDesignData} data
 * @returns {string}
 */
export function generateDesignMarkdown(data) {
  const colors = processColors(data.colors);
  const typography = processTypography(data.typography);
  const spacing = processSpacing(data.spacing);
  const components = processComponents(data.components);
  const now = new Date().toISOString().split('T')[0];

  /** @type {string[]} */
  const lines = [];

  const push = (/** @type {string} */ line = '') => lines.push(line);
  const table = (/** @type {string[]} */ headers, /** @type {string[][]} */ rows) => {
    if (rows.length === 0) return;
    push(`| ${headers.join(' | ')} |`);
    push(`| ${headers.map(() => '---').join(' | ')} |`);
    for (const row of rows) {
      push(`| ${row.join(' | ')} |`);
    }
    push();
  };

  // ── Header ─────────────────────────────────────────────────────────────────
  push(`# Design System — ${data.metadata.title}`);
  push();
  push(`> Auto-generated from [${data.metadata.url}](${data.metadata.url}) on ${now}`);
  if (data.metadata.description) {
    push(`>`);
    push(`> ${data.metadata.description}`);
  }
  push();

  // ── Overview ───────────────────────────────────────────────────────────────
  push('## Overview');
  push();
  const stats = [
    `**${colors.all.length}** unique colors`,
    `**${typography.fontFamilies.length}** font families`,
    `**${typography.typeScale.length}** font sizes in the type scale`,
    `**${spacing.scale.length}** spacing values`,
    `**${Object.keys(data.cssCustomProperties).length}** CSS custom properties`,
    `**${data.breakpoints.length}** breakpoints`,
    `**${components.buttons.length}** button variants`,
    `**${components.cards.length}** card patterns`,
  ];
  for (const stat of stats) push(`- ${stat}`);
  push();

  // ── CSS Custom Properties ──────────────────────────────────────────────────
  const cssVarEntries = Object.entries(data.cssCustomProperties);
  if (cssVarEntries.length > 0) {
    push('## CSS Custom Properties');
    push();

    // Group by prefix
    /** @type {Record<string, Array<[string, string]>>} */
    const groups = {};
    for (const [name, value] of cssVarEntries) {
      const prefix = name.split('-').filter(Boolean).slice(0, 2).join('-') || 'misc';
      if (!groups[prefix]) groups[prefix] = [];
      groups[prefix].push([name, value]);
    }

    for (const [group, vars] of Object.entries(groups)) {
      if (Object.keys(groups).length > 1) {
        push(`### \`${group}\``);
        push();
      }
      push('```css');
      for (const [name, value] of vars) {
        push(`${name}: ${value};`);
      }
      push('```');
      push();
    }
  }

  // ── Color Palette ──────────────────────────────────────────────────────────
  push('## Color Palette');
  push();

  if (colors.primary) {
    push('### Primary');
    push();
    push(`\`${colors.primary.hex}\` — used ${colors.primary.count}× across ${colors.primary.contexts.join(', ')}`);
    push();
  }

  if (colors.accent && colors.accent.hex !== colors.primary?.hex) {
    push('### Accent');
    push();
    push(`\`${colors.accent.hex}\` — used ${colors.accent.count}× across ${colors.accent.contexts.join(', ')}`);
    push();
  }

  // Semantic
  const semanticEntries = Object.entries(colors.semantic).filter(([, v]) => v);
  if (semanticEntries.length > 0) {
    push('### Semantic Colors');
    push();
    table(
      ['Role', 'Hex', 'Hue Group', 'Usage Count'],
      semanticEntries.map(([role, c]) => [
        role.charAt(0).toUpperCase() + role.slice(1),
        `\`${c.hex}\``,
        c.group,
        String(c.count),
      ]),
    );
  }

  // Neutrals
  if (colors.neutrals.length > 0) {
    push('### Neutrals');
    push();
    table(
      ['Hex', 'HSL Lightness', 'Used As', 'Count'],
      colors.neutrals.slice(0, 15).map((c) => [
        `\`${c.hex}\``,
        `${c.hsl.l}%`,
        c.contexts.join(', '),
        String(c.count),
      ]),
    );
  }

  // Full palette grouped by hue
  const chromaticGroups = Object.entries(colors.groups).filter(
    ([k]) => !['white', 'black', 'neutral'].includes(k),
  );
  if (chromaticGroups.length > 0) {
    push('### All Colors by Hue');
    push();
    for (const [group, groupColors] of chromaticGroups) {
      push(`#### ${group.charAt(0).toUpperCase() + group.slice(1)}`);
      push();
      table(
        ['Hex', 'H', 'S', 'L', 'Used As', 'Count'],
        groupColors.slice(0, 10).map((c) => [
          `\`${c.hex}\``,
          `${c.hsl.h}°`,
          `${c.hsl.s}%`,
          `${c.hsl.l}%`,
          c.contexts.join(', '),
          String(c.count),
        ]),
      );
    }
  }

  // Contrast matrix (top 2 bg × top 3 text)
  const topBgs = colors.all
    .filter((c) => c.contexts.includes('background'))
    .slice(0, 2);
  const topTexts = colors.all
    .filter((c) => c.contexts.includes('text'))
    .slice(0, 3);
  if (topBgs.length > 0 && topTexts.length > 0) {
    push('### Contrast Ratios');
    push();
    push('> WCAG AA requires ≥ 4.5:1 for normal text, ≥ 3:1 for large text.');
    push();
    table(
      ['Background', 'Text', 'Ratio', 'AA Normal', 'AA Large'],
      topBgs.flatMap((bg) =>
        topTexts.map((txt) => {
          const ratio = contrastRatio(bg.hex, txt.hex);
          return [
            `\`${bg.hex}\``,
            `\`${txt.hex}\``,
            `${ratio}:1`,
            ratio >= 4.5 ? '✅' : '❌',
            ratio >= 3 ? '✅' : '❌',
          ];
        }),
      ),
    );
  }

  // ── Typography ─────────────────────────────────────────────────────────────
  push('## Typography');
  push();

  push('### Font Families');
  push();
  table(
    ['Family', 'Fallbacks', 'Usage Count'],
    typography.fontFamilies.slice(0, 10).map((f) => [
      `**${f.cleanName[0] || f.value}**`,
      f.cleanName.slice(1).join(', ') || '—',
      String(f.count),
    ]),
  );

  push('### Type Scale');
  push();
  table(
    ['Name', 'Size', 'px'],
    typography.typeScale.map((s) => [
      `\`${s.name}\``,
      s.size,
      String(s.px),
    ]),
  );

  if (typography.headingStyles.length > 0) {
    push('### Heading Styles');
    push();
    table(
      ['Tag', 'Size', 'Weight', 'Line Height', 'Letter Spacing', 'Font Family'],
      typography.headingStyles.map((h) => [
        `\`<${h.tag}>\``,
        h.fontSize,
        h.fontWeight,
        h.lineHeight,
        h.letterSpacing,
        h.fontFamily.split(',')[0]?.trim() || '—',
      ]),
    );
  }

  if (typography.bodyText) {
    push('### Body Text');
    push();
    push('```');
    push(`Font Family:    ${typography.bodyText.fontFamily}`);
    push(`Font Size:      ${typography.bodyText.fontSize}`);
    push(`Font Weight:    ${typography.bodyText.fontWeight}`);
    push(`Line Height:    ${typography.bodyText.lineHeight}`);
    push(`Letter Spacing: ${typography.bodyText.letterSpacing}`);
    push('```');
    push();
  }

  push('### Font Weights');
  push();
  table(
    ['Weight', 'Name', 'Usage Count'],
    typography.fontWeights.map((w) => {
      const nameMap = {
        '100': 'Thin',
        '200': 'Extra Light',
        '300': 'Light',
        '400': 'Regular',
        '500': 'Medium',
        '600': 'Semi Bold',
        '700': 'Bold',
        '800': 'Extra Bold',
        '900': 'Black',
      };
      return [w.value, nameMap[w.value] || '—', String(w.count)];
    }),
  );

  // ── Spacing ────────────────────────────────────────────────────────────────
  push('## Spacing System');
  push();
  push(`**Base unit:** ${spacing.baseUnit}px`);
  push();

  if (spacing.scale.length > 0) {
    push('### Scale');
    push();
    table(
      ['Value', 'Multiplier'],
      spacing.scale.slice(0, 25).map((s) => [s.value, s.multiplier]),
    );
  }

  if (spacing.paddings.length > 0) {
    push('### Most Used Paddings');
    push();
    table(
      ['Value', 'Usage Count'],
      spacing.paddings.slice(0, 10).sort((a, b) => b.count - a.count).map((p) => [p.value, String(p.count)]),
    );
  }

  if (spacing.margins.length > 0) {
    push('### Most Used Margins');
    push();
    table(
      ['Value', 'Usage Count'],
      spacing.margins.slice(0, 10).sort((a, b) => b.count - a.count).map((m) => [m.value, String(m.count)]),
    );
  }

  if (spacing.gaps.length > 0) {
    push('### Gaps (Flexbox / Grid)');
    push();
    table(
      ['Value', 'Usage Count'],
      spacing.gaps.slice(0, 10).sort((a, b) => b.count - a.count).map((g) => [g.value, String(g.count)]),
    );
  }

  // ── Borders & Radii ────────────────────────────────────────────────────────
  push('## Borders & Radii');
  push();

  const borderWidths = Object.entries(data.borders.widths)
    .sort(([, a], [, b]) => b - a)
    .slice(0, 10);
  if (borderWidths.length > 0) {
    push('### Border Widths');
    push();
    table(
      ['Width', 'Usage Count'],
      borderWidths.map(([v, c]) => [v, String(c)]),
    );
  }

  const borderRadii = Object.entries(data.borders.radii)
    .sort(([, a], [, b]) => b - a)
    .slice(0, 10);
  if (borderRadii.length > 0) {
    push('### Border Radii');
    push();
    table(
      ['Radius', 'Usage Count'],
      borderRadii.map(([v, c]) => [v, String(c)]),
    );
  }

  // ── Shadows ────────────────────────────────────────────────────────────────
  const boxShadowEntries = Object.entries(data.shadows.boxShadows)
    .sort(([, a], [, b]) => b - a);
  const textShadowEntries = Object.entries(data.shadows.textShadows)
    .sort(([, a], [, b]) => b - a);

  if (boxShadowEntries.length > 0 || textShadowEntries.length > 0) {
    push('## Shadows & Elevation');
    push();

    if (boxShadowEntries.length > 0) {
      push('### Box Shadows');
      push();
      for (const [shadow, count] of boxShadowEntries.slice(0, 10)) {
        push(`- \`${shadow}\` — ${count}×`);
      }
      push();
    }

    if (textShadowEntries.length > 0) {
      push('### Text Shadows');
      push();
      for (const [shadow, count] of textShadowEntries.slice(0, 5)) {
        push(`- \`${shadow}\` — ${count}×`);
      }
      push();
    }
  }

  // ── Z-Index ────────────────────────────────────────────────────────────────
  const zEntries = Object.entries(data.zIndices)
    .sort(([a], [b]) => Number(a) - Number(b));
  if (zEntries.length > 0) {
    push('## Z-Index Scale');
    push();
    table(
      ['Layer', 'Value', 'Element Count'],
      zEntries.map(([z, count]) => {
        const val = Number(z);
        let name = '—';
        if (val < 0) name = 'Below';
        else if (val === 0) name = 'Base';
        else if (val <= 10) name = 'Content';
        else if (val <= 100) name = 'Dropdown';
        else if (val <= 500) name = 'Sticky';
        else if (val <= 1000) name = 'Fixed / Header';
        else if (val <= 2000) name = 'Modal / Overlay';
        else name = 'Toast / Tooltip';
        return [name, z, String(count)];
      }),
    );
  }

  // ── Breakpoints ────────────────────────────────────────────────────────────
  if (data.breakpoints.length > 0) {
    push('## Breakpoints');
    push();
    table(
      ['Breakpoint', 'Common Name'],
      data.breakpoints.map((bp) => {
        const px = parseFloat(bp);
        let name = 'Custom';
        if (px <= 480) name = 'Mobile (small)';
        else if (px <= 640) name = 'Mobile';
        else if (px <= 768) name = 'Tablet';
        else if (px <= 1024) name = 'Laptop';
        else if (px <= 1280) name = 'Desktop';
        else if (px <= 1536) name = 'Wide';
        else name = 'Ultra-wide';
        return [bp, name];
      }),
    );
  }

  // ── Motion ─────────────────────────────────────────────────────────────────
  const hasMotion =
    data.motions.easings.length > 0 ||
    data.motions.durations.length > 0 ||
    Object.keys(data.motions.animations).length > 0;

  if (hasMotion) {
    push('## Motion & Transitions');
    push();

    if (data.motions.durations.length > 0) {
      push('### Durations');
      push();
      for (const d of data.motions.durations) {
        push(`- \`${d}\``);
      }
      push();
    }

    if (data.motions.easings.length > 0) {
      push('### Easing Functions');
      push();
      for (const e of data.motions.easings) {
        push(`- \`${e}\``);
      }
      push();
    }

    const animEntries = Object.entries(data.motions.animations);
    if (animEntries.length > 0) {
      push('### Named Animations');
      push();
      for (const [name, count] of animEntries) {
        push(`- \`${name}\` — ${count}×`);
      }
      push();
    }
  }

  // ── Components ─────────────────────────────────────────────────────────────
  push('## Component Reference');
  push();
  push('> **Copy & Paste**: Below are the extracted structural and decorative styles for exact replication.');
  push();

  const camelToKebab = (/** @type {string} */ str) => str.replace(/[A-Z]/g, (m) => `-${m.toLowerCase()}`);

  if (components.buttons.length > 0) {
    push('### Buttons');
    push();
    for (let i = 0; i < components.buttons.length; i++) {
      const btn = components.buttons[i];
      const cls = `ds-btn-${i + 1}`;
      push(`#### Variant ${i + 1}${btn.text ? ` — "${btn.text}"` : ''}`);
      push();
      push('**HTML**');
      push('```html');
      push(`<${btn.tag} class="${cls}">${btn.text || 'Button text'}</${btn.tag}>`);
      push('```');
      push();
      push('**CSS**');
      push('```css');
      push(`.${cls} {`);
      for (const [prop, val] of Object.entries(btn.styles)) {
        push(`  ${camelToKebab(prop)}: ${val};`);
      }
      push('}');
      push('```');
      push();
    }
  }

  if (components.inputs.length > 0) {
    push('### Form Inputs');
    push();
    for (let i = 0; i < components.inputs.length; i++) {
      const input = components.inputs[i];
      const cls = `ds-input-${i + 1}`;
      push(`#### ${input.type || 'Input'} Variant ${i + 1}`);
      push();
      push('**HTML**');
      push('```html');
      if (input.type === 'textarea') {
        push(`<textarea class="${cls}" placeholder="Textarea placeholder"></textarea>`);
      } else if (input.type === 'select') {
        push(`<select class="${cls}"><option>Option</option></select>`);
      } else {
        push(`<input type="${input.type}" class="${cls}" placeholder="Input placeholder" />`);
      }
      push('```');
      push();
      push('**CSS**');
      push('```css');
      push(`.${cls} {`);
      for (const [prop, val] of Object.entries(input.styles)) {
        push(`  ${camelToKebab(prop)}: ${val};`);
      }
      push('}');
      push('```');
      push();
    }
  }

  if (components.linkStyles.length > 0) {
    push('### Link Styles');
    push();
    table(
      ['Color', 'Decoration', 'Weight', 'Size'],
      components.linkStyles.slice(0, 10).map((l) => [
        `\`${l.color}\``,
        l.textDecoration,
        l.fontWeight,
        l.fontSize,
      ]),
    );
  }

  if (components.cards.length > 0) {
    push('### Cards');
    push();
    for (let i = 0; i < components.cards.length; i++) {
      const card = components.cards[i];
      const cls = `ds-card-${i + 1}`;
      push(`#### Pattern ${i + 1} (\`<${card.tag}>\`)`);
      push();
      push('**HTML**');
      push('```html');
      push(`<${card.tag} class="${cls}">`);
      push(`  <!-- Card Content -->`);
      push(`</${card.tag}>`);
      push('```');
      push();
      push('**CSS**');
      push('```css');
      push(`.${cls} {`);
      for (const [prop, val] of Object.entries(card.styles)) {
        push(`  ${camelToKebab(prop)}: ${val};`);
      }
      push('}');
      push('```');
      push();
    }
  }

  if (components.navs.length > 0) {
    push('### Navigation');
    push();
    for (let i = 0; i < components.navs.length; i++) {
      const nav = components.navs[i];
      const cls = `ds-nav-${i + 1}`;
      push(`#### Nav Container ${i + 1} (\`<${nav.tag}>\`, ${nav.childCount} children)`);
      push();
      push('**HTML**');
      push('```html');
      push(`<${nav.tag} class="${cls}">`);
      push(`  <!-- Nav Items -->`);
      push(`</${nav.tag}>`);
      push('```');
      push();
      push('**CSS**');
      push('```css');
      push(`.${cls} {`);
      for (const [prop, val] of Object.entries(nav.styles)) {
        push(`  ${camelToKebab(prop)}: ${val};`);
      }
      push('}');
      push('```');
      push();
    }
  }

  // ── Footer ─────────────────────────────────────────────────────────────────
  push('---');
  push();
  push(`*Generated by [Desgn.md](https://github.com/desgn-md) on ${now}*`);
  push();

  return lines.join('\n');
}

/**
 * Generate a design-tokens JSON object from raw design data.
 * @param {import('./types.js').RawDesignData} data
 * @returns {object}
 */
export function generateDesignJSON(data) {
  const colors = processColors(data.colors);
  const typography = processTypography(data.typography);
  const spacing = processSpacing(data.spacing);
  const components = processComponents(data.components);

  return {
    $schema: 'https://desgn.md/schema/v1',
    generated: new Date().toISOString(),
    source: data.metadata.url,
    metadata: data.metadata,
    tokens: {
      cssCustomProperties: data.cssCustomProperties,
      colors: {
        primary: colors.primary?.hex ?? null,
        accent: colors.accent?.hex ?? null,
        semantic: Object.fromEntries(
          Object.entries(colors.semantic).map(([k, v]) => [k, v?.hex ?? null]),
        ),
        neutrals: colors.neutrals.map((c) => c.hex),
        all: colors.all.map((c) => ({
          hex: c.hex,
          hsl: c.hsl,
          group: c.group,
          contexts: c.contexts,
          count: c.count,
        })),
      },
      typography: {
        families: typography.fontFamilies.map((f) => ({
          name: f.cleanName[0],
          fallbacks: f.cleanName.slice(1),
          count: f.count,
        })),
        scale: typography.typeScale,
        weights: typography.fontWeights,
        headings: typography.headingStyles,
        body: typography.bodyText,
      },
      spacing: {
        baseUnit: spacing.baseUnit,
        scale: spacing.scale,
      },
      borders: data.borders,
      shadows: data.shadows,
      zIndex: data.zIndices,
      breakpoints: data.breakpoints,
      motion: data.motions,
    },
    components,
  };
}
