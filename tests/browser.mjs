// The browser the tests measure in: $CHROME, else the usual Chrome or Chromium locations. Without one the browser tests are
// skipped, unless REQUIRE_BROWSER is set (CI), when they fail.
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { chromium } from 'playwright-core';

const CANDIDATES = [process.env.CHROME, '/usr/bin/google-chrome', '/usr/bin/google-chrome-stable', '/usr/bin/chromium', '/usr/bin/chromium-browser',
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'];
export const CHROME = CANDIDATES.find(p => p && fs.existsSync(p));
export const skip = !CHROME && !process.env.REQUIRE_BROWSER ? 'no Chrome or Chromium found (set CHROME)' : false;
export const FONTS = path.join(path.dirname(fileURLToPath(import.meta.url)), 'fixtures/fonts');

export async function launch() {
  if (!CHROME) throw new Error('REQUIRE_BROWSER is set and no Chrome or Chromium was found (set CHROME)');
  return chromium.launch({ executablePath: CHROME, headless: true });
}
