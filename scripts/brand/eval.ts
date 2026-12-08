// `npm run brand:eval`: runs every golden case, one line each, then totals. Exits 1 on any difference.
import { loadBase, loadCases, loadRules, runCase } from './cases';

const rules = loadRules();
const base = loadBase();
let total = 0;
let differ = 0;
for (const { family, cases } of loadCases()) {
  for (const c of cases) {
    total += 1;
    const diffs = runCase(c, rules, base);
    if (diffs.length === 0) console.log(`match  ${c.id}  (${family})`);
    else {
      differ += 1;
      console.log(`DIFF   ${c.id}  (${family})`);
      for (const d of diffs) console.log(`         ${d}`);
    }
  }
}
console.log(`${total} cases, ${total - differ} match, ${differ} differ`);
process.exit(differ === 0 ? 0 : 1);
