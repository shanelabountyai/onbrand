// `npm run brand:lint`: src/lib/brand/ imports only itself and zod, and uses no clock, randomness, network,
// environment, float parsing, square root, regular-expression-free division outside num.ts, or provider name.
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';

const ROOT = join(import.meta.dirname, '..', '..');
const DIR = join(ROOT, 'src', 'lib', 'brand');

// Removes comments and the contents of string and template literals so code tokens can be searched.
export function stripNonCode(src: string): string {
  let out = '';
  let i = 0;
  while (i < src.length) {
    const c = src[i]!;
    const n = src[i + 1];
    if (c === '/' && n === '/') {
      while (i < src.length && src[i] !== '\n') i += 1;
    } else if (c === '/' && n === '*') {
      i += 2;
      while (i < src.length && !(src[i] === '*' && src[i + 1] === '/')) i += 1;
      i += 2;
    } else if (c === "'" || c === '"' || c === '`') {
      i += 1;
      while (i < src.length && src[i] !== c) i += src[i] === '\\' ? 2 : 1;
      i += 1;
      out += '""';
    } else {
      out += c;
      i += 1;
    }
  }
  return out;
}

const TOKENS: [string, RegExp][] = [
  ['Date', /\bDate\b/],
  ['Math.random', /Math\s*\.\s*random/],
  ['Math.sqrt', /Math\s*\.\s*sqrt/],
  ['process.env', /process\s*\.\s*env/],
  ['fetch', /\bfetch\b/],
  ['parseFloat', /\bparseFloat\b/],
  ['toFixed', /\btoFixed\b/],
  ['Number.EPSILON', /Number\s*\.\s*EPSILON/],
  ['require(', /\brequire\s*\(/],
  ['dynamic import(', /\bimport\s*\(/],
];
const WORDS = ['prisma', '@/core', '@/modules', '@/app', 'anthropic', 'openai', '@ai-sdk'];

const files = readdirSync(DIR).filter((f) => f.endsWith('.ts')).sort();
const problems: string[] = [];
for (const f of files) {
  const raw = readFileSync(join(DIR, f), 'utf8');
  for (const m of raw.matchAll(/(?:from|import)\s*\(?\s*['"]([^'"]+)['"]/g)) {
    const spec = m[1]!;
    if (!(spec === 'zod' || (spec.startsWith('./') && !spec.slice(2).includes('/')))) problems.push(`${f}: forbidden import "${spec}"`);
  }
  const code = stripNonCode(raw);
  for (const [name, re] of TOKENS) if (re.test(code)) problems.push(`${f}: forbidden token ${name}`);
  for (const w of WORDS) if (raw.toLowerCase().includes(w)) problems.push(`${f}: forbidden word "${w}"`);
  if (f !== 'num.ts' && code.includes('/')) problems.push(`${f}: division outside num.ts (use idiv)`);
}
if (problems.length > 0) {
  console.log(`brand:lint: ${problems.length} problem(s)`);
  for (const p of problems) console.log(`  ${p}`);
  process.exit(1);
}
console.log(`brand:lint: 0 problems (${files.length} files under src/lib/brand/)`);
