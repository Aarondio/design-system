#!/usr/bin/env node

/**
 * Desgn.md CLI
 * Generate a comprehensive design.md for any website.
 *
 * Usage: node cli.js <url> [options]
 */

import { Command } from 'commander';
import chalk from 'chalk';
import ora from 'ora';
import { writeFile } from 'fs/promises';
import { resolve } from 'path';
import { extractDesignData } from './src/extractor.js';
import { generateDesignMarkdown, generateDesignJSON } from './src/generator.js';

const program = new Command();

program
  .name('desgn')
  .description('Generate a comprehensive design.md (full design system) for any website')
  .version('1.0.0')
  .argument('<url>', 'Website URL to analyze')
  .option('-o, --output <path>', 'Output file path (default: <domain>_design_system.md)')
  .option('-j, --json', 'Also export design-tokens.json')
  .option('-v, --verbose', 'Show detailed extraction progress')
  .option('--no-headless', 'Show browser window during extraction')
  .action(async (url, options) => {
    const banner = `
${chalk.bold.hex('#7C3AED')('┌─────────────────────────────────┐')}
${chalk.bold.hex('#7C3AED')('│')}  ${chalk.bold('📐 Desgn.md')}  ${chalk.dim('Design System Generator')} ${chalk.bold.hex('#7C3AED')('│')}
${chalk.bold.hex('#7C3AED')('└─────────────────────────────────┘')}
`;
    console.log(banner);

    // Normalize URL
    if (!url.startsWith('http://') && !url.startsWith('https://')) {
      url = `https://${url}`;
    }

    let parsedUrl;
    try {
      parsedUrl = new URL(url);
    } catch {
      console.error(chalk.red('✗ Invalid URL provided.'));
      process.exit(1);
    }
    
    // Resolve output path dynamically if not provided
    let outputPath;
    if (options.output) {
      outputPath = resolve(options.output);
    } else {
      const cleanDomain = parsedUrl.hostname.replace(/^www\./, '').replace(/[^a-zA-Z0-9]/g, '_');
      outputPath = resolve(`./${cleanDomain}_design_system.md`);
    }

    const spinner = ora({
      text: `Analyzing ${chalk.cyan(url)}…`,
      color: 'magenta',
    }).start();

    try {
      const onProgress = (/** @type {string} */ msg) => {
        spinner.text = msg;
        if (options.verbose) {
          spinner.info(msg);
          spinner.start();
        }
      };

      // Extract
      const rawData = await extractDesignData(url, {
        headless: options.headless,
        verbose: options.verbose,
        onProgress,
      });

      // Generate Markdown
      spinner.text = `Generating ${outputPath.split('/').pop()}…`;
      const markdown = generateDesignMarkdown(rawData);
      await writeFile(outputPath, markdown, 'utf-8');

      spinner.succeed(
        `Design system saved to ${chalk.green.bold(outputPath)}`,
      );

      // Optionally generate JSON
      if (options.json) {
        const jsonSpinner = ora('Generating design-tokens.json…').start();
        const jsonData = generateDesignJSON(rawData);
        const jsonPath = outputPath.replace(/\.md$/, '-tokens.json');
        await writeFile(jsonPath, JSON.stringify(jsonData, null, 2), 'utf-8');
        jsonSpinner.succeed(
          `Design tokens saved to ${chalk.green.bold(jsonPath)}`,
        );
      }

      // Print summary
      console.log();
      console.log(chalk.dim('─'.repeat(50)));
      console.log(
        chalk.bold('  Summary for ') + chalk.cyan(rawData.metadata.title),
      );
      console.log(chalk.dim('─'.repeat(50)));

      const stats = [
        ['CSS Variables', Object.keys(rawData.cssCustomProperties).length],
        ['Unique Colors', new Set([
          ...Object.keys(rawData.colors.backgrounds),
          ...Object.keys(rawData.colors.texts),
          ...Object.keys(rawData.colors.borders),
        ]).size],
        ['Font Families', Object.keys(rawData.typography.fontFamilies).length],
        ['Font Sizes', Object.keys(rawData.typography.fontSizes).length],
        ['Breakpoints', rawData.breakpoints.length],
        ['Button Variants', rawData.components.buttons.length],
        ['Card Patterns', rawData.components.cards.length],
      ];

      for (const [label, count] of stats) {
        console.log(
          `  ${chalk.hex('#7C3AED')('●')} ${label.padEnd(20)} ${chalk.bold(String(count))}`,
        );
      }

      console.log(chalk.dim('─'.repeat(50)));
      console.log();
    } catch (/** @type {any} */ error) {
      spinner.fail(chalk.red('Extraction failed'));
      console.error(chalk.red(`\n  ${error.message}`));
      if (options.verbose && error.stack) {
        console.error(chalk.dim(error.stack));
      }
      process.exit(1);
    }
  });

program.parse();
