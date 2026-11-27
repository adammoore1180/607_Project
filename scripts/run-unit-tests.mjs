#!/usr/bin/env node
/**
 * Run the unit suite without Kafka, PostgreSQL, SMTP, or external HTTP APIs.
 * Generates the full TAP transcript, per-test inventory, summary, LCOV data,
 * and production-only coverage tables. Exit nonzero if ANY suite fails.
 * Requires Node.js >= 22; services/api dependencies must be installed.
 */
import { spawnSync } from 'node:child_process';
import { readFileSync, writeFileSync, mkdirSync, readdirSync } from 'node:fs';
import { join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(fileURLToPath(new URL('..', import.meta.url)));
const reportDir = join(root, 'docs', 'testing');
const lcovDir = join(reportDir, 'lcov');
mkdirSync(lcovDir, { recursive: true });
const suites = [
  ['API', 'services/api/tests'],
  ['Hazard detection', 'services/hazard-detection'],
  ['Frontend', 'frontend/src'],
  ['Notifications', 'services/notification/tests'],
  ['Warning storage', 'services/warning-storage/tests'],
  ['Shared configuration', 'shared/tests'],
];
const nameMap = new Map();
const reports = [];
const allFileCoverages = new Map();
const getRelative = pathname => relative(root, pathname).replaceAll('\\', '/');
const pct = (hit, total) => total > 0 ? `${(hit * 100 / total).toFixed(2)}%` : 'N/A';

function listTests(directory) {
  const path = join(root, directory);
  return readdirSync(path, { withFileTypes: true })
    .filter(entry => entry.isFile() && entry.name.endsWith('.test.mjs'))
    .map(entry => join(path, entry.name)).sort();
}
function sourceIndex(files) {
  const map = new Map();
  for (const path of files) {
    const contents = readFileSync(path, 'utf8');
    const pattern = /\btest\(\s*(['"`])([^'"`\n]+)\1\s*,/g;
    for (const match of contents.matchAll(pattern)) map.set(match[2], getRelative(path));
  }
  return map;
}
function run(args) {
  const child = spawnSync(process.execPath, args, {
    cwd: root, env: { ...process.env, NODE_ENV: 'test' },
    encoding: 'utf8', maxBuffer: 20 * 1024 * 1024, timeout: 60_000,
  });
  return { code: child.status ?? 1, output: (child.stdout ?? '') + (child.stderr ?? '') + (child.error ? `\nPROCESS ERROR: ${child.error.message}\n` : '') };
}
function parseLCOV(content) {
  const files = new Map();
  for (const block of content.split('end_of_record')) {
    const m = /^SF:(.+)$/m.exec(block);
    if (!m) continue;
    const path = m[1].replaceAll('\\', '/');
    if (path.includes('/node_modules/') || /(?:^|\/)tests?\//.test(path) || /\.test\.mjs$/.test(path)) continue;
    const lines = new Map();
    const branches = new Map();
    const funcs = new Map();
    for (const line of block.split(/\r?\n/)) {
      if (line.startsWith('DA:')) {
        const [id, count] = line.slice(3).split(',');
        lines.set(id, Number(count) > 0);
      } else if (line.startsWith('BRDA:')) {
        const [ln, blk, br, count] = line.slice(5).split(',');
        branches.set(`${ln}:${blk}:${br}`, count !== '-' && Number(count) > 0);
      } else if (line.startsWith('FNDA:')) {
        const match = /^FNDA:(\d+),(.+)$/.exec(line);
        if (match) funcs.set(match[2], Number(match[1]) > 0);
      }
    }
    files.set(path, { lines, branches, funcs });
  }
  return files;
}
function merge(target, source) {
  for (const type of ['lines', 'branches', 'funcs']) {
    for (const [id, hit] of source[type]) target[type].set(id, Boolean(hit || target[type].get(id)));
  }
}
function emptyCov() { return { lines: new Map(), branches: new Map(), funcs: new Map() }; }
function coverageTotals(files) {
  const totals = { lines: [0, 0], branches: [0, 0], funcs: [0, 0] };
  for (const data of files.values()) for (const type of Object.keys(totals)) {
    totals[type][0] += [...data[type].values()].filter(Boolean).length;
    totals[type][1] += data[type].size;
  }
  return totals;
}
function coverageRow(label, totals) {
  return `| ${label} | ${pct(...totals.lines)} | ${pct(...totals.branches)} | ${pct(...totals.funcs)} |`;
}
function productionSourcePaths() {
  const directories = ['frontend/src', 'services/api/src', 'services/hazard-detection',
    'services/notification', 'services/warning-storage', 'shared'];
  const found = [];
  function walk(dir) {
    for (const entry of readdirSync(join(root, dir), { withFileTypes: true })) {
      const child = join(dir, entry.name);
      if (entry.isDirectory()) {
        if (!['node_modules', 'tests', '__tests__', 'coverage'].includes(entry.name)) walk(child);
      } else if (/\.(?:js|jsx|mjs)$/.test(entry.name) && !/\.test\.[cm]?js$/.test(entry.name) &&
        !entry.name.startsWith('test-')) found.push(child.replaceAll('\\', '/'));
    }
  }
  for (const directory of directories) walk(directory);
  return found.sort();
}

const timestamp = new Date().toISOString();
let transcript = `WEATHER SENTRY UNIT TEST TRANSCRIPT\nRun (UTC): ${timestamp}\nNode.js: ${process.version}\nCommand: npm test (project root)\n\n`;
for (const [name, directory] of suites) {
  const files = listTests(directory);
  if (directory === 'frontend/src') files.push(...listTests('frontend/src/utils'));
  const fileMap = sourceIndex(files);
  const paths = files.map(getRelative);
  const tap = run(['--test', '--experimental-test-coverage', '--test-reporter=tap', ...paths]);
  const label = name.toLowerCase().replaceAll(/[^a-z0-9]+/g, '-');
  const lcov = run(['--test', '--experimental-test-coverage', '--test-reporter=lcov', ...paths]);
  writeFileSync(join(lcovDir, `${label}.info`), lcov.output, 'utf8');
  transcript += `${'='.repeat(80)}\nSUITE: ${name}\nCommand: node --test --experimental-test-coverage --test-reporter=tap ${paths.join(' ')}\nExit status: ${tap.code}\n${'='.repeat(80)}\n${tap.output}\n`;
  const cases = [];
  for (const match of tap.output.matchAll(/^(ok|not ok)\s+\d+\s+-\s+(.+)$/gm)) {
    const testName = match[2].trim();
    cases.push({ name: testName, file: fileMap.get(testName) ?? '(not resolved)', status: match[1] === 'ok' ? 'PASS' : 'FAIL' });
  }
  const summary = key => Number(new RegExp(`^# ${key} (\\d+)$`, 'm').exec(tap.output)?.[1] ?? 0);
  const coverage = parseLCOV(lcov.output);
  for (const [filename, value] of coverage) {
    if (!allFileCoverages.has(filename)) allFileCoverages.set(filename, emptyCov());
    merge(allFileCoverages.get(filename), value);
  }
  reports.push({ name, directory, paths, cases, summary: { total: summary('tests'), pass: summary('pass'), fail: summary('fail'), skipped: summary('skipped') }, tapCode: tap.code, lcovCode: lcov.code, coverage });
  process.stdout.write(`${name}: ${summary('pass')}/${summary('tests')} passed; TAP exit ${tap.code}; coverage exit ${lcov.code}\n`);
}

const total = reports.reduce((sum, report) => sum + report.summary.total, 0);
const passed = reports.reduce((sum, report) => sum + report.summary.pass, 0);
const failed = reports.reduce((sum, report) => sum + report.summary.fail, 0);
const skipped = reports.reduce((sum, report) => sum + report.summary.skipped, 0);
const success = reports.every(r => r.tapCode === 0 && r.lcovCode === 0 && r.cases.length === r.summary.total) && total > 0;
const md = [
  '# Weather Sentry — Unit Test Results', '',
  `**Run time (UTC):** ${timestamp}  `,
  `**Node.js:** ${process.version}  `,
  '**Execution:** `npm test` from repository root  ',
  `**Overall:** **${passed} passed, ${failed} failed, ${skipped} skipped (out of ${total})**  `,
  `**Run status:** **${success ? 'PASS' : 'FAIL'}**`, '',
  '## Summary by component', '',
  '| Component | Passed | Failed | Skipped | Total | Status |',
  '|---|---:|---:|---:|---:|---|',
  ...reports.map(r => `| ${r.name} | ${r.summary.pass} | ${r.summary.fail} | ${r.summary.skipped} | ${r.summary.total} | ${r.tapCode === 0 && r.lcovCode === 0 ? 'PASS' : 'FAIL'} |`),
  '', '## Individual test cases and actual results', '',
  'The entries below are the test names executed by Node.js. Each status comes from the captured TAP output, **not** from a manually predicted result.',
];
for (const r of reports) {
  md.push('', `### ${r.name}`, '', '| # | Test case | File | Result |', '|---:|---|---|---|');
  r.cases.forEach((c, i) => md.push(`| ${i + 1} | ${c.name.replaceAll('|', '\\|')} | \`${c.file}\` | **${c.status}** |`));
}
md.push('', '## Evidence and interpretation', '',
  '- `UNIT_TEST_OUTPUT.txt` is the complete per-suite TAP transcript (including failures, stack traces, and Node native coverage tables).',
  '- `COVERAGE_REPORT.md` contains source-file and component-level line, branch and function coverage, excluding test files.',
  '- `lcov/*.info` provides machine-readable line/branch/function coverage for each test suite (useful with coverage viewers and CI).',
  '- Unit tests use stubbed dependencies and test modules in isolation; selected Express endpoint checks use a local in-process HTTP server, **not** a live deployed stack.',
  '- **Not verified here:** actual Kafka delivery, PostgreSQL migrations/queries against a live server, Gmail SMTP delivery, Google token validation against Google, OpenRouteService/Open-Meteo live availability, and React browser rendering and interaction. These require separate integration/end-to-end testing.',
  '- Coverage rates only describe production modules loaded by these unit suites. Unimported application files are outside the measured coverage denominator. Coverage of imported modules must not be mistaken for coverage of the complete product.',
  '', '## Rerun', '',
  'From project root: `npm test`. For a single component, run `npm test --prefix services/api`, `npm test --prefix services/hazard-detection`, `npm test --prefix frontend`, `npm test --prefix services/notification`, or `npm test --prefix services/warning-storage`.',
  'The test runner requires Node.js 22+ and installed dependencies for the API (`npm ci --prefix services/api`). Other suite files use built-in Node test support; the notification SMTP package is only loaded when a real mailer is started.',
  '', 'The reports are regenerated each time the root test runner is executed. Commit refreshed reports alongside code/test changes if required for your assignment.', '');
writeFileSync(join(reportDir, 'UNIT_TEST_RESULTS.md'), md.join('\n'));
writeFileSync(join(reportDir, 'UNIT_TEST_OUTPUT.txt'), transcript);

const productionFiles = productionSourcePaths();
const notMeasured = productionFiles.filter(path => !allFileCoverages.has(path));
const coverageMd = [
  '# Weather Sentry — Code Coverage Report', '',
  `**Measured:** ${timestamp} (UTC)  `,
  `**Node.js:** ${process.version}  `,
  '**Method:** Built-in Node.js V8 coverage (`--experimental-test-coverage`) exported as LCOV.  ',
  '**Scope:** Production JavaScript modules **loaded during the tests**; test files and dependencies in `node_modules` excluded.', '',
  '## Coverage by component', '',
  '| Component | Lines | Branches | Functions |', '|---|---:|---:|---:|',
  ...reports.map(r => coverageRow(r.name, coverageTotals(r.coverage))),
  coverageRow('**Combined (unique loaded production files)**', coverageTotals(allFileCoverages)),
  '', '## Coverage by production source file', '',
  '| File | Lines | Branches | Functions |', '|---|---:|---:|---:|',
  ...[...allFileCoverages.entries()].sort((a, b) => a[0].localeCompare(b[0])).map(([filename, value]) => coverageRow(`\`${filename}\``, coverageTotals(new Map([[filename, value]])))),
  '', `## Files excluded from measured coverage because tests did not load them (${notMeasured.length})`, '',
  `The suite loaded ${allFileCoverages.size} distinct production JavaScript files out of ${productionFiles.length} identified JS/JSX/MJS source files. The following files have **no measured coverage** in this run (this does not imply they have 0% line coverage):`, '',
  ...notMeasured.map(path => `- \`${path}\``),
  '', '## Important scope limitations', '',
  '- **These are not application-wide coverage percentages.** Node measures only JavaScript files executed/imported by these unit suites. Components/pages never imported during testing are not included in the denominator.',
  '- The API HTTP tests exercise request validation and local read-only routes; they do not test successful Kafka publishing, real Google OAuth, or a live database.',
  '- The notification suite checks email formatting, decision logic, delivery retry/deduplication with stubs, but not SMTP connectivity.',
  '- The storage suite checks message validation and mapping to SQL parameters, not a real PostgreSQL INSERT or Kafka consumer lifecycle.',
  '- The frontend suite tests pure utilities and the HTTP wrapper with stubbed storage/fetch, not React rendering in a browser.',
  '- For end-to-end confidence, supplement these with Docker Compose integration tests, mocked-contract tests for external providers, and browser tests.',
  '', '## Machine-readable coverage', '',
  'LCOV files are in `docs/testing/lcov/`: `api.info`, `hazard-detection.info`, `frontend.info`, `notifications.info`, `warning-storage.info`, and `shared-configuration.info`. They are captured from separate runs of the same test cases.',
  '', 'Recreate this report from the repository root with `npm run test:coverage`.', ''
];
writeFileSync(join(reportDir, 'COVERAGE_REPORT.md'), coverageMd.join('\n'));
writeFileSync(join(reportDir, 'UNIT_TEST_RESULTS.json'), JSON.stringify({ runAt: timestamp, node: process.version, success, total, passed, failed, skipped, suites: reports.map(({ name, directory, paths, cases, summary, tapCode, lcovCode }) => ({ name, directory, files: paths, tests: cases, summary, tapExitCode: tapCode, lcovExitCode: lcovCode })) }, null, 2) + '\n');
process.stdout.write(`\nTOTAL: ${passed}/${total} passed, ${failed} failed; ${success ? 'PASS' : 'FAIL'}\nReports: docs/testing/\n`);
if (!success) process.exitCode = 1;
