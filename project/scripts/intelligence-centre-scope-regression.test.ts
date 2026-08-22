// Standalone regression test for a real production bug found and fixed in
// AirdropGuardIntelligenceCentre.tsx: `stars()` was accidentally split into
// two pieces (its signature, then five unrelated function declarations and
// a type alias, then its real body), which nested those five declarations
// inside `stars()`'s local scope instead of module top level. The top-level
// sibling `DiscoveryReasonPanel` calls one of them (`buildDiscoveryReasoning`)
// and could not see it, throwing `ReferenceError: buildDiscoveryReasoning is
// not defined` whenever it rendered — confirmed via TypeScript's compiler
// (TS2304/TS6133) and via direct inspection of the production bundle (the
// declaration was absent from every built chunk while the call survived).
//
// A naive text-indentation check cannot detect this: the broken source had
// all six misnested declarations sitting flush at column 0, textually
// indistinguishable from real top-level siblings — only real parsing
// reveals the true parent scope. `typescript` is already a project
// devDependency (used to build this app), so this test uses its Compiler
// API to parse the file into a real AST and assert each declaration's
// actual parent chain, rather than reimplementing or approximating a
// parser. No new dependency or test framework is introduced.
//
// Run with:
//   node scripts/intelligence-centre-scope-regression.test.ts
// (from the project/ directory; requires Node 23.6+/24+ for built-in
//  TypeScript type stripping).

import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import ts from 'typescript';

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

const filePath = 'src/components/AirdropGuardIntelligenceCentre.tsx';
const source = readFileSync(filePath, 'utf8');
const sourceFile = ts.createSourceFile(filePath, source, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);

const topLevelFunctionNames = new Set<string>();
const topLevelTypeNames = new Set<string>();
let discoveryReasonPanelCallIsTopLevel = false;

function isTopLevel(node: ts.Node): boolean {
  return node.parent !== undefined && ts.isSourceFile(node.parent);
}

function collectTopLevelDeclarations(node: ts.Node): void {
  if (ts.isFunctionDeclaration(node) && node.name && isTopLevel(node)) {
    topLevelFunctionNames.add(node.name.text);
  }
  if (ts.isTypeAliasDeclaration(node) && isTopLevel(node)) {
    topLevelTypeNames.add(node.name.text);
  }
  ts.forEachChild(node, collectTopLevelDeclarations);
}

function walk(node: ts.Node): void {
  if (
    ts.isFunctionDeclaration(node) &&
    node.name?.text === 'DiscoveryReasonPanel' &&
    isTopLevel(node)
  ) {
    ts.forEachChild(node, function findCall(child) {
      if (
        ts.isCallExpression(child) &&
        ts.isIdentifier(child.expression) &&
        child.expression.text === 'buildDiscoveryReasoning'
      ) {
        discoveryReasonPanelCallIsTopLevel = topLevelFunctionNames.has('buildDiscoveryReasoning');
      }
      ts.forEachChild(child, findCall);
    });
  }
  ts.forEachChild(node, walk);
}

collectTopLevelDeclarations(sourceFile);
walk(sourceFile);

for (const name of ['stars', 'buildDiscoveryReasoning', 'detectEvidenceReasons', 'compactReason', 'deriveRecommendationAction', 'sentenceJoin']) {
  test(`function "${name}" is declared at true module top level (real AST parent is SourceFile, not a nested Block)`, () => {
    assert.ok(topLevelFunctionNames.has(name), `"${name}" is not a top-level FunctionDeclaration — it is nested inside an enclosing function's scope`);
  });
}

test('type "DiscoveryReasoning" is declared at true module top level', () => {
  assert.ok(topLevelTypeNames.has('DiscoveryReasoning'), '"DiscoveryReasoning" is not a top-level TypeAliasDeclaration');
});

test('DiscoveryReasonPanel\'s call to buildDiscoveryReasoning resolves to a name that is actually visible from top level (the exact historical failure mode)', () => {
  assert.ok(
    discoveryReasonPanelCallIsTopLevel,
    'DiscoveryReasonPanel calls buildDiscoveryReasoning, but buildDiscoveryReasoning is not visible at top level — this reproduces the ReferenceError bug'
  );
});

console.log(`\n${passed} passed, ${failed} failed, ${passed + failed} total`);
if (failed > 0) {
  process.exitCode = 1;
}
