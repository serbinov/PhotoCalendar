import { readFileSync, readdirSync, statSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

const ROOT = process.cwd();

const SCAN_DIRS = ['app', 'components', 'core', 'lib', 'services', 'stores', 'types', 'locales'];
const SCAN_FILES = ['next.config.ts', 'app/layout.tsx'];

const LOCAL_AUTHORITIES = /^https?:\/\/(localhost|127\.0\.0\.1)(:|\/|$)/;

const ALLOWED_HOSTS = [
  'example.com',
  'vk.com',
  'ok.ru',
  't.me',
  'json.schemastore.org',
  'nextjs.org',
  'reactjs.org',
  'react.dev',
  'www.w3.org',
  // XML namespace names inside PDF/X metadata; nothing is requested from them.
  'ns.adobe.com',
  'purl.org',
  'www.npes.org',
  'stylesheets.org',
  'developer.mozilla.org',
];

const BAD_ASSET_PATTERNS = [
  /fonts\.googleapis\.com/i,
  /fonts\.gstatic\.com/i,
  /cdn\.jsdelivr\.net/i,
  /unpkg\.com/i,
  /cdnjs\.cloudflare\.com/i,
  /cdn\.tailwindcss\.com/i,
  /sandbox\.tailwindcss\.com/i,
  /google-analytics\.com/i,
  /googletagmanager\.com/i,
  /connect\.facebook\.net/i,
  /placehold\.co/i,
  /via\.placeholder\.com/i,
  /dummyimage\.com/i,
  /picsum\.photos/i,
];

const NETWORK_CALLS = [
  /\bfetch\s*\(/,
  /\bsendBeacon\s*\(/,
  /\bXMLHttpRequest\b/,
  /\bnew\s+WebSocket\b/,
  /\bnew\s+EventSource\b/,
  /\bnavigator\.geolocation\b/,
];

function walk(dir: string, out: string[] = []): string[] {
  for (const entry of readdirSync(dir)) {
    const full = path.join(dir, entry);
    if (statSync(full).isDirectory()) walk(full, out);
    else if (/\.(tsx?|jsx?|mjs|css|json)$/.test(entry) && !/\.test\.tsx?$/.test(entry))
      out.push(full);
  }
  return out;
}

const files = [
  ...SCAN_DIRS.flatMap((d) => walk(path.join(ROOT, d))),
  ...SCAN_FILES.map((f) => path.join(ROOT, f)),
];

function rel(file: string): string {
  return path.relative(ROOT, file).replace(/\\/g, '/');
}

describe('local-only runtime', () => {
  it('has no remote asset or tracking URLs in shipped source', () => {
    const offenders: string[] = [];
    for (const file of files) {
      const text = readFileSync(file, 'utf8');
      for (const pattern of BAD_ASSET_PATTERNS) {
        if (pattern.test(text)) offenders.push(`${rel(file)} -> ${pattern.source}`);
      }
    }
    expect(offenders).toEqual([]);
  });

  it('has no external http(s) links beyond allowed placeholders', () => {
    const offenders: string[] = [];
    for (const file of files) {
      const text = readFileSync(file, 'utf8');
      for (const match of text.matchAll(/https?:\/\/[^\s'"`)<>]+/g)) {
        const url = match[0];
        if (LOCAL_AUTHORITIES.test(url)) continue;
        const host = (url.replace(/^https?:\/\//, '').split(/[/:?#]/)[0] ?? '').toLowerCase();
        if (!ALLOWED_HOSTS.includes(host)) offenders.push(`${rel(file)} -> ${url}`);
      }
    }
    expect(offenders).toEqual([]);
  });

  it('does not perform network calls from app code', () => {
    const offenders: string[] = [];
    for (const file of files) {
      if (!/\.(ts|tsx|js|jsx|mjs)$/.test(file)) continue;
      const text = readFileSync(file, 'utf8');
      for (const pattern of NETWORK_CALLS) {
        if (pattern.test(text)) offenders.push(`${rel(file)} -> ${pattern.source}`);
      }
    }
    expect(offenders).toEqual([]);
  });

  it('bundles fonts locally through next/font/local', () => {
    const fonts = readdirSync(path.join(ROOT, 'app', 'fonts'))
      .filter((file) => /\.(ttf|otf|woff2?)$/i.test(file))
      .sort();
    expect(fonts).toEqual([
      'caveat.woff2',
      'digits-display.woff2',
      'digits-sans.woff2',
      'digits-serif.woff2',
      'lora.woff2',
      'montserrat.woff2',
      'noto-emoji.woff2',
      'nunito-var.woff2',
      'playfair-display.woff2',
      'raleway.woff2',
      'rubik.woff2',
      'spline-sans-mono.woff2',
    ]);
    const layout = readFileSync(path.join(ROOT, 'app', 'layout.tsx'), 'utf8');
    expect(layout).toContain("from 'next/font/local'");
    for (const font of fonts) expect(layout).toContain(`./fonts/${font}`);
    const css = readFileSync(path.join(ROOT, 'app', 'globals.css'), 'utf8');
    expect(css).not.toMatch(/url\(\s*['"]?https?:/i);
    expect(css).toContain('var(--font-raleway)');
  });
});
