// Checks every level file in levels/ (npm run levels). Prints each file's
// problems and exits with code 1 if any level is invalid, so it can run in CI.
import { readFileSync, readdirSync } from 'node:fs';
import { validateLevel } from '../src/levels/validateLevel.js';

const dir = new URL('../levels/', import.meta.url);
const files = readdirSync(dir).filter((f) => f.endsWith('.json')).sort();
let failed = 0;

for (const file of files) {
  let problems;
  try {
    problems = validateLevel(JSON.parse(readFileSync(new URL(file, dir), 'utf8')));
  } catch (error) {
    problems = [`not valid JSON: ${error.message}`];
  }
  if (problems.length === 0) {
    console.log(`ok    levels/${file}`);
  } else {
    failed += 1;
    console.log(`FAIL  levels/${file}`);
    for (const p of problems) console.log(`        - ${p}`);
  }
}

console.log(`\n${files.length - failed} of ${files.length} levels valid`);
process.exit(failed ? 1 : 0);
