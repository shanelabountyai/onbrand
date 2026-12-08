// `npm run fixtures:check`: the golden files match MANIFEST.json, nothing unlisted, and fixtures/ is committed.
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { goldenFiles } from './cases';

const ROOT = join(import.meta.dirname, '..', '..');
const problems: string[] = [];
const manifest = (JSON.parse(readFileSync(join(ROOT, 'fixtures', 'golden', 'MANIFEST.json'), 'utf8')) as { files: Record<string, string> }).files;
const listed = Object.keys(manifest);
for (const f of goldenFiles().filter((n) => n !== 'MANIFEST.json')) {
  if (!(f in manifest)) problems.push(`${f}: not in MANIFEST.json`);
}
for (const f of listed) {
  let sha: string;
  try {
    sha = createHash('sha256').update(readFileSync(join(ROOT, 'fixtures', 'golden', f))).digest('hex');
  } catch {
    problems.push(`${f}: listed in MANIFEST.json but missing`);
    continue;
  }
  if (sha !== manifest[f]) problems.push(`${f}: sha256 ${sha} differs from the manifest's ${manifest[f]}`);
}
const dirty = execFileSync('git', ['status', '--porcelain', '--', 'fixtures'], { cwd: ROOT, encoding: 'utf8' }).trim();
if (dirty) problems.push(`fixtures/ has uncommitted changes:\n${dirty}`);
if (problems.length > 0) {
  console.log(`fixtures:check: ${problems.length} problem(s)`);
  for (const p of problems) console.log(`  ${p}`);
  process.exit(1);
}
console.log(`fixtures:check: 0 problems (${listed.length} golden files match MANIFEST.json, fixtures/ committed)`);
