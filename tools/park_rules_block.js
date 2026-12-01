#!/usr/bin/env node
/* ============ park_rules_block.js: put the published-parks rules into the rules that are LIVE, without replacing them ============
 * The Firestore rules that run in the console are the ones last deployed, and they may have moved on since this repository's firestore.rules was
 * written. Replacing them with this file could undo a newer rule. This tool takes only the published-parks block (between the markers
 * `park-published-begin` / `park-published-end`) and puts it into the live rules, just before the closed default (`match /{document=**}`):
 *
 *   node tools/park_rules_block.js --print                     the block alone (to paste by hand)
 *   node tools/park_rules_block.js live-rules.txt > merged.txt   the live rules (copied from the console) with the block added
 *   node tools/park_rules_block.js --check live-rules.txt        only says whether it can be merged and what is missing
 *
 * It refuses when the live rules already have the block (`match /parkVisits`), when a helper the block calls (signedIn, me, admin, every) is not defined there
 * (the message says which), or when there is no closed default to insert before. The output keeps the line endings of its input.
 * Then paste merged.txt in Firebase console > Firestore Database > Rules > Publish, or save it as firestore.rules and
 * `npx firebase-tools@13 deploy --only firestore:rules --project pokesurvivor-free`. Run tools/test_rules_emulator.js on it first if you can.
 */
const fs = require('node:fs');
const path = require('node:path');

const BEGIN = 'park-published-begin',
  END = 'park-published-end';
const HELPERS = ['signedIn', 'me', 'admin', 'every'];

/** The block of the repository's rules, with its line endings turned to \n: from the begin marker's line to the end marker's line. */
function blockOf(rules) {
  const t = rules.replace(/\r\n/g, '\n');
  const a = t.indexOf(BEGIN),
    b = t.indexOf(END);
  if (a < 0 || b < a) throw new Error('the published-parks block (markers) is not in this rules file');
  const from = t.lastIndexOf('\n', a) + 1;
  const to = t.indexOf('\n', b);
  return t.slice(from, to < 0 ? t.length : to + 1);
}

/** → { ok, merged } or { ok: false, why } */
function merge(live, block) {
  const eol = /\r\n/.test(live) ? '\r\n' : '\n';
  const t = live.replace(/\r\n/g, '\n');
  if (/match\s*\/parkVisits\b|park-published-begin/.test(t)) return { ok: false, why: 'the live rules already have the published-parks rules (match /parkVisits). Nothing to do.' };
  const missing = HELPERS.filter((h) => !new RegExp('function\\s+' + h + '\\s*\\(').test(t));
  if (missing.length) return { ok: false, why: 'the live rules do not define ' + missing.map((m) => m + '()').join(', ') + ', which the block calls: add them (see firestore.rules) or paste the block by hand and adapt it.' };
  const re = /^[ \t]*match\s*\/\{document=\*\*\}\s*\{/gm;
  let last = null,
    m;
  while ((m = re.exec(t))) last = m;
  if (!last) return { ok: false, why: 'the live rules have no closed default (match /{document=**}) to insert the block before.' };
  const merged = t.slice(0, last.index) + block + '\n' + t.slice(last.index);
  return { ok: true, merged: eol === '\r\n' ? merged.replace(/\n/g, '\r\n') : merged };
}

module.exports = { blockOf, merge, BEGIN, END, HELPERS };

if (require.main === module) {
  const args = process.argv.slice(2);
  const own = fs.readFileSync(path.join(__dirname, '..', 'firestore.rules'), 'utf8');
  const block = blockOf(own);
  if (args.includes('--print') || !args.length) {
    process.stdout.write(block);
    process.exit(0);
  }
  const file = args.find((a) => !a.startsWith('--'));
  if (!file || !fs.existsSync(file)) {
    console.error('park_rules_block: give the file with the live rules (copy them from the Firebase console)');
    process.exit(2);
  }
  const r = merge(fs.readFileSync(file, 'utf8'), block);
  if (!r.ok) {
    console.error('park_rules_block: ' + r.why);
    process.exit(1);
  }
  if (args.includes('--check')) console.log('park_rules_block: the block can be merged into this file (all helpers are defined, a closed default is there).');
  else process.stdout.write(r.merged);
}
