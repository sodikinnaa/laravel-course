// Small, dependency-free helpers for turning data into safe HTML.

export const esc = (s: string): string =>
  s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');

/** Hints are authored with `backticks` for code. Input must already be escaped. */
export const inlineCode = (escaped: string): string => escaped.replace(/`([^`]+)`/g, '<code>$1</code>');

/** Belt names are lower case so they read as "Sabuk kuning". One belt per module, in the order of the course. `on` is the check-mark colour that stays legible on the belt. */
export const BELTS = [
  { name: 'kuning', color: '#e2b83b', on: '#1b2236' },
  { name: 'oranye', color: '#dc7f32', on: '#1b2236' },
  { name: 'hijau', color: '#7f9f2f', on: '#1b2236' },
  { name: 'biru', color: '#3f67bd', on: '#ffffff' },
  { name: 'cokelat', color: '#8a5a3c', on: '#ffffff' },
  { name: 'hitam', color: '#1b2236', on: '#ffffff' },
] as const;

export function beltFor(moduleIndex: number): (typeof BELTS)[number] {
  return BELTS[moduleIndex % BELTS.length] as (typeof BELTS)[number];
}

/** Colours PHP/PHPUnit diagnostics (PHP Fatal error, Parse error, file:line) in the console. */
export function colorizeDiagnostics(text: string): string {
  return text
    .split('\n')
    .map((raw) =>
      esc(raw)
        .replace(/^((?:PHP )?(?:Fatal error|Parse error|Error|[A-Za-z\\]*Exception|[A-Za-z\\]*Error))(:)/, '<span class="d-err">$1</span>$2')
        .replace(/^((?:PHP )?(?:Warning|Deprecated|Notice))(:)/, '<span class="d-warn">$1</span>$2')
        .replace(/((?:\/|\b)[\w./-]+\.php(?::\d+| on line \d+))/g, '<span class="d-loc">$1</span>'),
    )
    .join('\n');
}

export function seconds(ms: number): string {
  return `${(ms / 1000).toFixed(1).replace('.', ',')} dtk`;
}
