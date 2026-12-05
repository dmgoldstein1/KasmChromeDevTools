import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const REPO_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const require = createRequire(import.meta.url);

function tryLoadESLint9(modulePath) {
  try {
    const { ESLint } = require(modulePath);
    if (typeof ESLint === 'function' && String(ESLint.version).startsWith('9.')) {
      return ESLint;
    }
  } catch {
    // Try the next candidate path.
  }
  return null;
}

function collectPathCandidates() {
  const candidates = [];
  if (process.env.ESLINT_MODULE) candidates.push(process.env.ESLINT_MODULE);
  candidates.push('eslint');

  for (const dir of (process.env.PATH || '').split(path.delimiter).filter(Boolean)) {
    candidates.push(path.resolve(dir, '..', 'eslint'));
    const binPath = path.join(dir, 'eslint');
    if (fs.existsSync(binPath)) {
      try {
        const realBin = fs.realpathSync(binPath);
        candidates.push(path.resolve(path.dirname(realBin), '..'));
      } catch {
        // Ignore unresolvable symlinks.
      }
    }
    const modDir = path.resolve(dir, '..', 'lib', 'node_modules');
    candidates.push(
      path.join(modDir, 'eslint'),
      path.join(
        modDir,
        '@codacy',
        'analysis-cli',
        'node_modules',
        '@codacy',
        'tools-eslint-9',
        'node_modules',
        'eslint',
      ),
    );
  }
  return [...new Set(candidates)];
}

function loadESLint9() {
  for (const candidate of collectPathCandidates()) {
    const loaded = tryLoadESLint9(candidate);
    if (loaded) return loaded;
  }
  throw new Error(
    'ESLint 9 is required for this test suite. Run via '
      + '`npx --yes --package=eslint@9 -- node --test tests/eslint-config.test.mjs` '
      + 'or set ESLINT_MODULE.',
  );
}

const ESLint9 = loadESLint9();
const eslint = new ESLint9({ cwd: REPO_ROOT });

async function lintSnippet(code, filePath) {
  const [result] = await eslint.lintText(code, { filePath });
  return result.messages;
}

function assertHasRule(messages, ruleId, severity) {
  assert.ok(
    messages.some((msg) => msg.ruleId === ruleId && msg.severity === severity),
    `Expected rule ${ruleId} (severity ${severity}) in ${JSON.stringify(messages)}`,
  );
}

function assertHasFatalParseError(messages) {
  assert.ok(
    messages.some((msg) => msg.fatal === true),
    `Expected fatal parse error in ${JSON.stringify(messages)}`,
  );
}

test('loads flat config and parses ECMAScript 2024 syntax', async () => {
  for (const filePath of [
    'scripts/browser-mcp.js',
    'root-script.js',
    'helper.cjs',
    'scripts/kasm-viewer-size.js',
    'eslint.config.mjs',
  ]) {
    const config = await eslint.calculateConfigForFile(path.join(REPO_ROOT, filePath));
    assert.equal(config.languageOptions.ecmaVersion, 2024, `${filePath} should use ecmaVersion 2024`);
  }

  const es2024Snippet = [
    'const asciiLetters = /[\\p{ASCII}--[0-9]]/v;',
    "const grouped = Object.groupBy([{ kind: 'a' }], (item) => item.kind);",
    'const deferred = Promise.withResolvers();',
    'console.log(asciiLetters, grouped, deferred);',
    '',
  ].join('\n');

  for (const filePath of [
    'scripts/es2024.js',
    'root-es2024.js',
    'root-es2024.cjs',
    'scripts/kasm-viewer-size.js',
    'tests/es2024.mjs',
  ]) {
    const messages = await lintSnippet(es2024Snippet, filePath);
    assert.deepEqual(messages, [], `ES2024 syntax should lint cleanly for ${filePath}`);
  }
});

test('CommonJS .js (inside and outside scripts/) and .cjs files use Node CommonJS config', async () => {
  const cjsPaths = [
    'scripts/sample.js',
    'root-sample.js',
    'other/nested/sample.js',
    'root-sample.cjs',
    'scripts/sample.cjs',
  ];

  const validCjs = [
    "const fs = require('node:fs');",
    'const payload = { dir: __dirname, file: __filename, pid: process.pid };',
    "const buf = Buffer.from('ok');",
    'const cloned = structuredClone(payload);',
    "const url = new URL('https://example.test');",
    'console.log(typeof fs.existsSync, typeof fetch, typeof WebSocket, buf.length, cloned, url.href);',
    'exports.ok = true;',
    'module.exports = { ok: exports.ok };',
    '',
  ].join('\n');

  for (const filePath of cjsPaths) {
    const config = await eslint.calculateConfigForFile(path.join(REPO_ROOT, filePath));
    assert.equal(config.languageOptions.sourceType, 'commonjs', `${filePath} should be commonjs`);

    const okMessages = await lintSnippet(validCjs, filePath);
    assert.deepEqual(okMessages, [], `Valid CommonJS should lint cleanly for ${filePath}`);

    for (const globalName of ['window', 'document', 'alert', 'Image']) {
      const undefMessages = await lintSnippet(`console.log(${globalName});\n`, filePath);
      assertHasRule(undefMessages, 'no-undef', 2);
    }

    const esmMessages = await lintSnippet('export const value = 1;\n', filePath);
    assertHasFatalParseError(esmMessages);
  }

  for (const filePath of ['root-sample.js', 'root-sample.cjs']) {
    assertHasRule(await lintSnippet('var legacy = 1;\nconsole.log(legacy);\n', filePath), 'no-var', 2);
    assertHasRule(await lintSnippet('let fixed = 1;\nconsole.log(fixed);\n', filePath), 'prefer-const', 1);
    assertHasRule(await lintSnippet('const n = 1;\nconsole.log(n == 1);\n', filePath), 'eqeqeq', 1);
    assertHasRule(await lintSnippet('const unused = 1;\n', filePath), 'no-unused-vars', 1);
  }
});

test('browser viewer script uses script sourceType and complete browser globals without Node leaks', async () => {
  const viewerPath = 'scripts/kasm-viewer-size.js';
  const config = await eslint.calculateConfigForFile(path.join(REPO_ROOT, viewerPath));
  assert.equal(config.languageOptions.sourceType, 'script');

  const validBrowser = [
    'const file = new File(["ok"], "ok.txt");',
    'const img = new Image();',
    'const xhr = new XMLHttpRequest();',
    'const io = new IntersectionObserver(() => {});',
    'const mo = new MutationObserver(() => {});',
    'const ro = new ResizeObserver(() => {});',
    'const el = document.createElement("div");',
    'const isElem = el instanceof Element && el instanceof HTMLElement && el instanceof Node;',
    'const evt = new MouseEvent("click");',
    'location = "/reloaded";',
    'onload = () => {};',
    'if (window.innerWidth > 0 && navigator.clipboard && localStorage) {',
    '  alert("ok");',
    '  confirm("ok?");',
    '  prompt("val");',
    '}',
    'requestAnimationFrame(() => console.log(file, img, xhr, io, mo, ro, isElem, evt, fetch, WebSocket));',
    '',
  ].join('\n');

  const okMessages = await lintSnippet(validBrowser, viewerPath);
  assert.deepEqual(okMessages, [], 'Standard browser globals should lint cleanly');

  for (const nodeGlobal of [
    'process',
    'require',
    'module',
    'exports',
    'Buffer',
    '__dirname',
    '__filename',
    'setImmediate',
  ]) {
    const undefMessages = await lintSnippet(`console.log(${nodeGlobal});\n`, viewerPath);
    assertHasRule(undefMessages, 'no-undef', 2);
  }

  assertHasFatalParseError(await lintSnippet('export const value = 1;\n', viewerPath));
  assertHasFatalParseError(await lintSnippet('return;\n', viewerPath));
});

test('ESM files (**/*.mjs) use module sourceType and Node built-in globals without CJS or browser leaks', async () => {
  const validEsm = [
    "import path from 'node:path';",
    'const info = { pid: process.pid, size: Buffer.byteLength("ok") };',
    'const cloned = structuredClone(info);',
    "const url = new URL('https://example.test');",
    'export function summary() {',
    '  console.log(path.basename(url.pathname), typeof fetch, typeof WebSocket, cloned);',
    '}',
    '',
  ].join('\n');

  for (const filePath of ['eslint.config.mjs', 'nested/example.mjs']) {
    const config = await eslint.calculateConfigForFile(path.join(REPO_ROOT, filePath));
    assert.equal(config.languageOptions.sourceType, 'module', `${filePath} should be module`);

    const okMessages = await lintSnippet(validEsm, filePath);
    assert.deepEqual(okMessages, [], `Valid ESM should lint cleanly for ${filePath}`);

    for (const leakedGlobal of [
      'require',
      'module',
      'exports',
      '__dirname',
      '__filename',
      'window',
      'document',
      'alert',
      'Image',
    ]) {
      const undefMessages = await lintSnippet(`console.log(${leakedGlobal});\n`, filePath);
      assertHasRule(undefMessages, 'no-undef', 2);
    }
  }
});

test('ignores dock-scour/** and instances/** while keeping active repo paths linted', async () => {
  for (const ignored of [
    'dock-scour/a.js',
    'dock-scour/sub/b.mjs',
    'instances/demo/c.js',
    'instances/demo/sub/d.cjs',
  ]) {
    assert.equal(await eslint.isPathIgnored(path.join(REPO_ROOT, ignored)), true, `${ignored} must be ignored`);
    const result = await eslint.lintText('var bad = unknownGlobal;\n', {
      filePath: ignored,
      warnIgnored: false,
    });
    assert.deepEqual(result, [], `Ignored path ${ignored} should produce no lint results`);
  }

  for (const active of [
    'scripts/browser-mcp.js',
    'scripts/kasm-viewer-size.js',
    'root-file.js',
    'helper.cjs',
    'eslint.config.mjs',
    'tests/eslint-config.test.mjs',
  ]) {
    assert.equal(await eslint.isPathIgnored(path.join(REPO_ROOT, active)), false, `${active} must not be ignored`);
  }
});

test('enforces migrated ESLint 9 recommended rules and project custom rules', async () => {
  assertHasRule(await lintSnippet('console.log(unknownGlobal);\n', 'scripts/rule.js'), 'no-undef', 2);
  assertHasRule(
    await lintSnippet('const x = [] === true;\nconsole.log(x);\n', 'scripts/rule.js'),
    'no-constant-binary-expression',
    2,
  );
  assertHasRule(
    await lintSnippet('class A { static {} }\nconsole.log(A);\n', 'scripts/rule.js'),
    'no-empty-static-block',
    2,
  );
  assertHasRule(
    await lintSnippet('class A { #x = 1; }\nconsole.log(A);\n', 'scripts/rule.js'),
    'no-unused-private-class-members',
    2,
  );
  assertHasRule(
    await lintSnippet('function f() { return 1; console.log(2); }\nf();\n', 'scripts/rule.js'),
    'no-unreachable',
    2,
  );

  assertHasRule(await lintSnippet('var x = 1;\nconsole.log(x);\n', 'scripts/rule.js'), 'no-var', 2);
  assertHasRule(await lintSnippet('let x = 1;\nconsole.log(x);\n', 'scripts/rule.js'), 'prefer-const', 1);

  assertHasRule(
    await lintSnippet('const a = 1;\nconsole.log(a == 1);\n', 'scripts/rule.js'),
    'eqeqeq',
    1,
  );
  assert.deepEqual(
    await lintSnippet('const a = 1;\nconsole.log(a == null);\n', 'scripts/rule.js'),
    [],
    'eqeqeq smart mode should allow == null',
  );

  assertHasRule(await lintSnippet('const unused = 1;\n', 'scripts/rule.js'), 'no-unused-vars', 1);
  assertHasRule(
    await lintSnippet('function f(unusedParam) { return 1; }\nf(1);\n', 'scripts/rule.js'),
    'no-unused-vars',
    1,
  );
  assert.deepEqual(
    await lintSnippet('function f(_ignored) { return 1; }\nf(1);\n', 'scripts/rule.js'),
    [],
    'argsIgnorePattern ^_ should allow unused _ignored parameter',
  );
});

test('repository JS and MJS files lint cleanly with zero errors and zero warnings', async () => {
  const results = await eslint.lintFiles(['eslint.config.mjs', 'scripts/', 'tests/']);
  assert.ok(results.length >= 7, `Expected at least 7 linted files, got ${results.length}`);

  const lintedRelPaths = new Set(results.map((r) => path.relative(REPO_ROOT, r.filePath)));
  for (const expected of [
    'eslint.config.mjs',
    'scripts/browser-mcp.js',
    'scripts/cdp-viewport.js',
    'scripts/kasm-viewer-size.js',
    'scripts/kasm-viewport.js',
    'scripts/mcp-call.js',
    'tests/eslint-config.test.mjs',
  ]) {
    assert.ok(lintedRelPaths.has(expected), `Expected ${expected} to be linted`);
  }

  for (const result of results) {
    assert.equal(result.errorCount, 0, `${result.filePath}: ${JSON.stringify(result.messages)}`);
    assert.equal(result.warningCount, 0, `${result.filePath}: ${JSON.stringify(result.messages)}`);
  }
});
