/**
 * Browser management — launches and configures Puppeteer with system Chrome.
 */

import puppeteer from 'puppeteer';

/**
 * @param {{ headless?: boolean }} options
 * @returns {Promise<import('puppeteer').Browser>}
 */
export async function launchBrowser(options = {}) {
  // Use the local cache dir to find the downloaded Chromium
  return puppeteer.launch({
    headless: options.headless !== false ? 'shell' : false,
    args: [
      '--no-sandbox',
      '--disable-setuid-sandbox',
      '--disable-dev-shm-usage',
      '--disable-gpu',
    ],
    defaultViewport: { width: 1440, height: 900 },
  });
}
