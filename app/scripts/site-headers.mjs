// Reads public/_headers, the Cloudflare Pages header rules, so the local preview server can send
// the same headers as the live site and the Playwright suite runs under the real CSP.
import { readFileSync } from 'node:fs';

/**
 * Parses `_headers` text into rules in file order: `{ pattern, headers, detach }`. Lines that
 * start with `#` are comments; `! Name` removes a header an earlier rule set.
 */
export function parseHeaders(text) {
  const rules = [];
  let rule = null;
  for (const line of text.split(/\r?\n/)) {
    if (!line.trim() || line.trim().startsWith('#')) continue;
    if (!/^\s/.test(line)) {
      rule = { pattern: line.trim(), headers: {}, detach: [] };
      rules.push(rule);
      continue;
    }
    if (!rule) throw new Error(`_headers: header line before any path: ${line.trim()}`);
    const entry = line.trim();
    if (entry.startsWith('!')) {
      rule.detach.push(entry.slice(1).trim());
      continue;
    }
    const colon = entry.indexOf(':');
    if (colon < 1) throw new Error(`_headers: not a header line: ${entry}`);
    rule.headers[entry.slice(0, colon).trim()] = entry.slice(colon + 1).trim();
  }
  return rules;
}

/** Headers that only make sense on the live HTTPS site, so the local preview leaves them out. */
const LIVE_ONLY = new Set(['strict-transport-security']);

/** The headers of the `/*` rule, for every response of the local preview server. */
export function previewHeaders(file) {
  const all = parseHeaders(readFileSync(file, 'utf8')).find((rule) => rule.pattern === '/*');
  if (!all) throw new Error(`${file} has no /* rule`);
  return Object.fromEntries(Object.entries(all.headers).filter(([name]) => !LIVE_ONLY.has(name.toLowerCase())));
}
