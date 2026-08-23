// Standalone regression test for a real bug found and fixed in
// CustomerDashboard.tsx: two buttons bound their onClick directly to
// `openCopilot` (`onClick={openCopilot}`). React invokes an onClick handler
// with the native MouseEvent as its first argument, so `openCopilot` was
// actually called as `openCopilot(mouseEvent)` — binding its `prompt`
// parameter to the MouseEvent object instead of leaving it `undefined`.
// Because a MouseEvent is truthy, `prompt ?? defaultPrompt` never fell back
// to the intended default question, and the downstream `cleanText()` guard
// in copilot.ts correctly rejected the non-string MouseEvent, silently
// dropping the prompt entirely — so "Ask what to do next" opened the AI
// drawer with no question asked. Confirmed independently by TypeScript
// (TS2322 at both call sites) and by tracing the full event pipeline
// through copilot.ts and AppShell.tsx.
//
// No test framework is installed in this repository, so this is a minimal,
// dependency-free script that reads the real source files and asserts on
// their real text content — it does not reimplement or simulate the click
// behaviour itself (that would require a DOM/browser test harness, which is
// out of scope here).
//
// Run with:
//   node scripts/copilot-click-handler-regression.test.ts
// (from the project/ directory; requires Node 23.6+/24+ for built-in
//  TypeScript type stripping).

import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

let passed = 0;
let failed = 0;

function test(name: string, fn: () => void): void {
  try {
    fn();
    passed += 1;
    console.log(`ok - ${name}`);
  } catch (err) {
    failed += 1;
    console.error(`not ok - ${name}`);
    console.error(`    ${(err as Error).message}`);
  }
}

const dashboardSource = readFileSync('src/pages/CustomerDashboard.tsx', 'utf8');

const brokenPattern = /onClick=\{openCopilot\}/g;
const fixedPattern = /onClick=\{\(\)\s*=>\s*openCopilot\(\)\}/g;

test('1: exactly two Copilot button bindings exist in the previously-broken locations (fixedPattern matches)', () => {
  const fixedMatches = dashboardSource.match(fixedPattern) ?? [];
  assert.equal(fixedMatches.length, 2, `expected exactly 2 corrected "onClick={() => openCopilot()}" bindings, found ${fixedMatches.length}`);
});

test('2: no remaining occurrence of the broken "onClick={openCopilot}" pattern', () => {
  const brokenMatches = dashboardSource.match(brokenPattern) ?? [];
  assert.equal(brokenMatches.length, 0, `found ${brokenMatches.length} unfixed "onClick={openCopilot}" binding(s) — the MouseEvent-as-prompt bug has regressed`);
});

test('3: both Copilot bindings use the corrected wrapped invocation "onClick={() => openCopilot()}"', () => {
  const fixedMatches = dashboardSource.match(fixedPattern) ?? [];
  assert.equal(fixedMatches.length, 2);
});

test('4: openCopilot still exists with its original default prompt text', () => {
  assert.match(dashboardSource, /const openCopilot = useCallback\(\(prompt\?: string, context\?: string\) => \{/);
  assert.match(dashboardSource, /What should I focus on next in my dashboard today\?/);
});

test('5: copilot.ts was not modified by this fix (cleanText guard and signatures intact)', () => {
  const copilotSource = readFileSync('src/lib/copilot.ts', 'utf8');
  assert.match(copilotSource, /function cleanText\(value: string \| null \| undefined\): string \| null \{/);
  assert.match(copilotSource, /export function openCopilotWithPrompt\(prompt: string, context\?: string \| null\): void \{/);
});

test('5: AppShell.tsx was not modified by this fix (handleOpen consumer intact)', () => {
  const appShellSource = readFileSync('src/components/AppShell.tsx', 'utf8');
  assert.match(appShellSource, /const prompt = typeof detail\?\.prompt === 'string' \? detail\.prompt\.trim\(\) : '';/);
});

console.log(`\n${passed} passed, ${failed} failed, ${passed + failed} total`);
if (failed > 0) {
  process.exitCode = 1;
}
