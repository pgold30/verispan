const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const read = (f) => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');

test('demo page CSP allows its own media and nothing else new', () => {
  const html = read('demo/index.html');
  const csp = html.match(/Content-Security-Policy" content="([^"]+)"/)[1];
  assert.match(csp, /default-src 'none'/);
  assert.match(csp, /media-src 'self'/);
  assert.match(csp, /connect-src 'none'/);
  assert.doesNotMatch(csp, /https?:/);
});

test('the sequel film stays user-started and silent', () => {
  const html = read('demo/index.html');
  const tag = html.match(/<video id="nextbill"[^>]*>/)[0];
  assert.match(tag, /\bmuted\b/);
  assert.match(tag, /\bcontrols\b/);
  assert.match(tag, /preload="none"/);
  assert.doesNotMatch(tag, /\bautoplay\b/);
});

test('the sequel film is excluded from the November printout', () => {
  const css = read('demo/story.css');
  const print = css.slice(css.indexOf('@media print'));
  assert.match(print, /\.story \.nextbill/);
});

test('decision-memory card separates forecast from result', () => {
  const html = read('index.html');
  assert.match(html, /Forecast vs\. result<\/dt><dd>\$1,600 expected · \$1,300 observed/);
  assert.doesNotMatch(html, /Expected benefit<\/dt><dd>\$1,300/);
});

test('sequel transcript states the final figures only', () => {
  const t = read('next-bill-transcript.txt');
  assert.doesNotMatch(t, /1,212/);
  assert.match(t, /\$1,600/);
  assert.match(t, /\$1,300/);
  assert.match(t, /\$13,000 at the old rate/);
  assert.match(t, /\$11,700/);
});

test('fictional Northstar arithmetic is consistent', () => {
  const oldRate = 13000, newBill = 11700, work = 2000, forecast = 1600;
  const benefit = oldRate - newBill;
  assert.strictEqual(benefit, 1300);
  assert.strictEqual(forecast - benefit, 300);
  assert.strictEqual(work - benefit, 700);
  const heldNet = benefit + benefit - work;
  assert.strictEqual(heldNet, 600);
  const fadedBenefit = oldRate - 12740;
  assert.strictEqual(fadedBenefit, 260);
  assert.strictEqual(benefit + fadedBenefit - work, -440);
  assert.strictEqual(Math.round((1 - fadedBenefit / benefit) * 100), 80);
});

test('capacity example has three cases and the incomplete-evidence rule', () => {
  const html = read('method.html');
  assert.strictEqual((html.match(/class="cap-case"/g) || []).length, 3);
  assert.match(html, /Fictional example · Local prototype/);
  assert.match(html, /24 fewer paid machine-hours/);
  assert.match(html, /\$1\.50<\/b>\s*<span>less per 1,000 successful orders/);
  assert.match(html, /unknown never equals zero/);
  assert.match(html, /never added to billed savings/);
  assert.match(html, /does not connect to a cluster/);
  const js = read('capacity.js');
  assert.doesNotMatch(js, /fetch\(|XMLHttpRequest|https?:\/\//);
});

test('no private identifiers in public pages', () => {
  const files = ['index.html','compare.html','method.html','pilot-scope.html','capacity.js','next-bill-transcript.txt','demo/index.html'];
  for (const f of files) {
    const t = read(f);
    assert.doesNotMatch(t, /project-[0-9a-f]{8}-|\/Users\/|\/private\/|gserviceaccount|BEGIN (RSA|PRIVATE)/, f);
  }
});
