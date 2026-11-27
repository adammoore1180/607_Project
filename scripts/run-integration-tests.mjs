/**
 * Verified-service integration runner. Does not silently convert unavailable
 * PostgreSQL/Kafka services into a passing test run. Writes an explicit
 * NOT RUN report when prerequisites are missing.
 *
 * Usage (PowerShell): $env:WS_ALLOW_INTEGRATION_WRITES='yes'; npm run test:integration
 * Optional full-stack: $env:WS_TEST_PIPELINE='1'
 */
import { spawnSync } from 'node:child_process';
import { createConnection } from 'node:net';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';

const outDir = resolve('docs/testing');
await mkdir(outDir, { recursive: true });
const started = new Date().toISOString();
const definitions = [
  { name: 'PostgreSQL', file: 'tests/integration/postgres.integration.test.mjs' },
  { name: 'Kafka', file: 'tests/integration/kafka.integration.test.mjs' },
  { name: 'Live pipeline (opt-in)', file: 'tests/integration/pipeline.integration.test.mjs',
    optional: true }
];
const cases = [];
for (const group of definitions) {
  const source = await readFile(group.file, 'utf8');
  group.cases = [...source.matchAll(/test\(['"]([^'"\n]+)['"]/g)].map(m => m[1]);
  for (const name of group.cases) cases.push({ suite: group.name, test: name,
    status: 'NOT RUN', reason: '' });
}
const rootEnv = {
  POSTGRES_HOST: process.env.POSTGRES_HOST || '127.0.0.1',
  POSTGRES_PORT: Number(process.env.POSTGRES_PORT || 5432),
  KAFKA_BROKERS: process.env.KAFKA_BROKERS || '127.0.0.1:9092',
  WS_TEST_API_URL: process.env.WS_TEST_API_URL || 'http://127.0.0.1:3001'
};
const blockers = [];
if (process.env.WS_ALLOW_INTEGRATION_WRITES !== 'yes')
  blockers.push('Set WS_ALLOW_INTEGRATION_WRITES=yes to authorize temporary test schemas/topics.');
if (!process.env.POSTGRES_USER || !process.env.POSTGRES_PASSWORD || !process.env.POSTGRES_DB)
  blockers.push('POSTGRES_USER, POSTGRES_PASSWORD and POSTGRES_DB must be configured in .env or the environment.');

async function reachable(host, port) {
  return await new Promise(resolve => {
    const socket = createConnection({ host, port });
    socket.setTimeout(1800);
    socket.on('connect', () => { socket.destroy(); resolve(true); });
    socket.on('timeout', () => { socket.destroy(); resolve(false); });
    socket.on('error', () => resolve(false));
  });
}
function splitHostPort(entry) {
  const [host, port] = entry.trim().replace(/^\[|\]$/g, '').split(':');
  return { host, port: Number(port) };
}
if (!(await reachable(rootEnv.POSTGRES_HOST, rootEnv.POSTGRES_PORT)))
  blockers.push(`PostgreSQL unreachable at ${rootEnv.POSTGRES_HOST}:${rootEnv.POSTGRES_PORT} (start docker compose).`);
for (const broker of rootEnv.KAFKA_BROKERS.split(',')) {
  const { host, port } = splitHostPort(broker);
  if (!host || !Number.isInteger(port) || !(await reachable(host, port))) {
    blockers.push(`Kafka unreachable at ${broker}. From the host, use KAFKA_BROKERS=localhost:9092.`);
    break;
  }
}
const runPipeline = process.env.WS_TEST_PIPELINE === '1';
if (runPipeline) {
  try {
    const url = new URL(rootEnv.WS_TEST_API_URL);
    if (!['127.0.0.1', 'localhost'].includes(url.hostname))
      blockers.push('Full pipeline requires a localhost API URL; do not run it against production.');
    const res = await fetch(`${url.origin}/api/health`, { signal: AbortSignal.timeout(2500) });
    if (!res.ok) blockers.push(`API health returned HTTP ${res.status}.`);
  } catch (error) { blockers.push(`Live API not reachable: ${error.message}`); }
}
let logs = `Weather Sentry service integration tests\nStarted: ${started}\n`;
const suiteResults = [];
const baseEnv = { ...process.env, ...rootEnv, WS_INTEGRATION: '1', KAFKAJS_NO_PARTITIONER_WARNING: '1' };
if (blockers.length) {
  logs += `\nNOT RUN — prerequisites unavailable:\n${blockers.map(v => '- ' + v).join('\n')}\n`;
  for (const item of cases) item.reason = blockers.join(' ');
  for (const group of definitions) suiteResults.push({ name: group.name, status: 'NOT RUN', reason: blockers.join(' ') });
} else {
  for (const group of definitions) {
    if (group.optional && !runPipeline) {
      const reason = 'Requires WS_TEST_PIPELINE=1 and the full disposable Docker Compose stack.';
      suiteResults.push({ name: group.name, status: 'NOT RUN', reason });
      cases.filter(c => c.suite === group.name).forEach(c => c.reason = reason);
      logs += `\n${group.name}: NOT RUN — ${reason}\n`;
      continue;
    }
    const run = spawnSync(process.execPath, ['--test', '--test-reporter=tap', group.file], {
      cwd: process.cwd(), env: baseEnv, encoding: 'utf8', timeout: 65000, maxBuffer: 8 * 1024 * 1024
    });
    const output = `${run.stdout || ''}\n${run.stderr || ''}`;
    logs += `\n===== ${group.name} =====\n${output}\n`;
    const actual = [];
    for (const line of output.split(/\r?\n/)) {
      // Only top-level test records: nested subtest summaries are not double-counted.
      const match = line.match(/^(ok|not ok)\s+\d+\s+-\s+(.+)$/);
      if (match) actual.push({ test: match[2].replace(/\s+#.*$/, ''), status: match[1] === 'ok' ? 'PASS' : 'FAIL' });
    }
    for (const row of cases.filter(c => c.suite === group.name)) {
      const found = actual.find(a => a.test === row.test);
      row.status = found?.status ?? 'NOT RUN';
      row.reason = found ? '' : 'Test process did not emit a result for this case.';
    }
    const matched = cases.filter(c => c.suite === group.name);
    const passed = run.status === 0 && !run.error && matched.every(c => c.status === 'PASS');
    suiteResults.push({ name: group.name, status: passed ? 'PASS' : 'FAIL',
      exitCode: run.status, error: run.error?.message || null, tests: matched.length });
    if (run.error) logs += `Runner error: ${run.error.message}\n`;
  }
}
const passed = cases.filter(c => c.status === 'PASS').length;
const failed = cases.filter(c => c.status === 'FAIL').length;
const notRun = cases.filter(c => c.status === 'NOT RUN').length;
const status = suiteResults.some(s => s.status === 'FAIL') ? 'FAIL' :
  suiteResults.every(s => s.status === 'PASS') ? 'PASS' : 'NOT RUN / PARTIAL';
const report = { started, finished: new Date().toISOString(), status, totals: { passed, failed, notRun },
  target: rootEnv, blockers, suites: suiteResults, cases };
const markdown = [
  '# Weather Sentry — Integration Test Results', '',
  `**Run started:** ${started}`, `**Overall:** ${status}`,
  `**Individual tests:** ${passed} passed, ${failed} failed, ${notRun} not executed.`, '',
  'These are **real PostgreSQL/Kafka integration checks**, not simulated substitutes. `NOT RUN` does not mean passed.', '',
  '## Suites', '', '| Suite | Status | Notes |', '|---|---|---|',
  ...suiteResults.map(s => `| ${s.name} | ${s.status} | ${(s.reason || s.error || '').replaceAll('|', '\\|')} |`), '',
  '## Every integration test', '', '| Test case | Result |', '|---|---|',
  ...cases.map(c => `| ${c.test.replaceAll('|', '\\|')} | ${c.status} |`), '',
  ...(blockers.length ? ['## Prerequisites blocking execution', '', ...blockers.map(b => `- ${b}`), ''] : []),
  '## Reproduce', '', '```powershell', 'docker compose up -d --build', "$env:WS_ALLOW_INTEGRATION_WRITES = 'yes'", 'npm run test:integration', '# For the live API → Kafka → PostgreSQL pipeline (disposable stack ONLY):', "$env:WS_TEST_PIPELINE = '1'", 'npm run test:integration', '```', '',
  'See `docs/testing/INTEGRATION_AND_BROWSER_TEST_PLAN.md` for isolation, safety and setup details.', ''
].join('\n');
await writeFile(`${outDir}/INTEGRATION_TEST_RESULTS.json`, JSON.stringify(report, null, 2) + '\n');
await writeFile(`${outDir}/INTEGRATION_TEST_RESULTS.md`, markdown);
await writeFile(`${outDir}/INTEGRATION_TEST_OUTPUT.txt`, logs);
console.log(`${status}: ${passed} passed; ${failed} failed; ${notRun} NOT RUN`);
if (blockers.length) console.error(blockers.join('\n'));
if (suiteResults.some(s => s.status === 'FAIL') || blockers.length) process.exitCode = 1;
