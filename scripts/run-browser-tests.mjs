/** Runs real Chromium browser UI tests against a live Vite frontend.
 * A missing frontend/browser is explicitly NOT RUN, never a false PASS.
 */
import { spawnSync } from 'node:child_process';
import { readFile, mkdir, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';

const outputPath = resolve('docs/testing');
await mkdir(outputPath, { recursive: true });
const timestamp = new Date().toISOString();
const source = await readFile('tests/browser/test_browser.py', 'utf8');
const cases = [...source.matchAll(/    def (test_[a-z\d_]+)\(self\):/g)]
  .map(m => ({ test: m[1], result: 'NOT RUN', error: '' }));
const issues = [];
const base = process.env.WS_BROWSER_BASE_URL || 'http://127.0.0.1:5173';
let python = process.env.WS_PYTHON || 'python';
let pythonArgs = [];
let check = spawnSync(python, ['-c', 'import playwright'], { encoding: 'utf8', timeout: 5000 });
if (check.error || check.status !== 0) {
  if (!process.env.WS_PYTHON) {
    python = 'py'; pythonArgs = ['-3'];
    check = spawnSync(python, ['-3', '-c', 'import playwright'], { encoding: 'utf8', timeout: 5000 });
  }
  if (check.error || check.status !== 0) issues.push('Python Playwright not installed: python -m pip install -r tests/browser/requirements.txt');
}
try {
  const result = await fetch(base, { signal: AbortSignal.timeout(2500) });
  const html = await result.text();
  if (!result.ok || !html.includes('<div id="root"'))
    issues.push(`Frontend ${base} did not serve the Weather Sentry React entry page.`);
} catch (error) { issues.push(`Frontend ${base} unreachable: ${error.message}. Start docker compose first.`); }
let output = `Weather Sentry Chromium browser UI tests\nStarted: ${timestamp}\nURL: ${base}\n`;
let exitCode = 1;
if (issues.length) {
  output += `\nNOT RUN\n${issues.map(e => '- ' + e).join('\n')}\n`;
} else {
  const cmd = [...pythonArgs, '-m', 'unittest', 'discover', '-s', 'tests/browser', '-p', 'test_*.py', '-v'];
  const processResult = spawnSync(python, cmd, { encoding: 'utf8', cwd: process.cwd(),
    env: process.env, timeout: 130000, maxBuffer: 5 * 1024 * 1024 });
  exitCode = processResult.status ?? 1;
  output += `\n===== Browser results =====\n${processResult.stdout || ''}\n${processResult.stderr || ''}\n`;
  if (processResult.error) output += `Test runner error: ${processResult.error.message}\n`;
  for (const row of cases) {
    const expr = new RegExp(`^${row.test} \\(.*\\) \\.\\.\\. (ok|FAIL|ERROR)\\s*$`, 'm');
    const actual = output.match(expr);
    if (actual) row.result = actual[1] === 'ok' ? 'PASS' : 'FAIL';
    else row.error = 'No individual result emitted; see raw output.';
  }
  if (exitCode === 0 && cases.some(c => c.result !== 'PASS')) exitCode = 1;
}
const passed = cases.filter(c => c.result === 'PASS').length;
const failed = cases.filter(c => c.result === 'FAIL').length;
const notRun = cases.filter(c => c.result === 'NOT RUN').length;
const status = issues.length ? 'NOT RUN' : exitCode === 0 ? 'PASS' : 'FAIL / INCOMPLETE';
const markdown = [
  '# Weather Sentry — Browser UI Test Results', '', `**Started:** ${timestamp}`, `**Status:** ${status}`,
  `**Total:** ${passed} passed, ${failed} failed, ${notRun} not executed.`, '',
  'Tests use **real Chromium and rendered React pages**. Backend HTTP calls are deliberately stubbed so this is browser UI testing, not Kafka or database testing.', '',
  '| Browser test | Result |', '|---|---|',
  ...cases.map(c => `| ${c.test} | ${c.result} |`), '',
  ...(issues.length ? ['## Blockers', '', ...issues.map(i => '- ' + i), ''] : []),
  '## Reproduce on Windows PowerShell', '', '```powershell',
  'python -m pip install -r tests/browser/requirements.txt', 'python -m playwright install chromium',
  'docker compose up -d --build', 'npm run test:browser', '```', '',
  'See `docs/testing/BROWSER_TEST_OUTPUT.txt` for unedited test output and failures.', ''
].join('\n');
await writeFile(`${outputPath}/BROWSER_TEST_RESULTS.md`, markdown);
await writeFile(`${outputPath}/BROWSER_TEST_RESULTS.json`, JSON.stringify({ timestamp, status, base, issues,
  totals: { passed, failed, notRun }, cases }, null, 2) + '\n');
await writeFile(`${outputPath}/BROWSER_TEST_OUTPUT.txt`, output);
console.log(`${status}: ${passed} passed; ${failed} failed; ${notRun} NOT RUN`);
if (issues.length) console.error(issues.join('\n'));
if (exitCode !== 0) process.exitCode = 1;
