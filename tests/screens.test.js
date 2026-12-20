/* The screens' code: no name is used where it does not exist.
 * (Make receipt once used `clean` in a function that could not see it, so the button stayed grey for ever.)
 * Node's own copy of the acorn parser reads the code, so nothing has to be installed. */
const test = require('node:test');
const assert = require('node:assert/strict');
const { execFileSync } = require('node:child_process');
const fs = require('node:fs');
const path = require('node:path');
const SRC = path.join(__dirname, '..', 'src');

function check(files) {
  const acorn = require('internal/deps/acorn/acorn/dist/acorn');
  const asts = files.map((f) => acorn.parse(f.code, { ecmaVersion: 'latest', locations: true }));
  const out = [];
  const top = new Set(Object.getOwnPropertyNames(globalThis).concat(['window', 'document', 'google', 'localStorage', 'sessionStorage', 'location',
    'navigator', 'Image', 'FileReader', 'Node', 'requestAnimationFrame', 'cancelAnimationFrame', 'matchMedia', 'getComputedStyle', 'history',
    'alert', 'module', 'arguments', 'XMLSerializer', 'DOMParser', 'MutationObserver', 'ResizeObserver', 'IntersectionObserver', 'HTMLElement']));
  const names = (p, set) => {
    if (!p) return;
    if (p.type === 'Identifier') set.add(p.name);
    else if (p.type === 'AssignmentPattern') names(p.left, set);
    else if (p.type === 'RestElement') names(p.argument, set);
    else if (p.type === 'ArrayPattern') p.elements.forEach((e) => names(e, set));
    else if (p.type === 'ObjectPattern') p.properties.forEach((x) => names(x.value || x.argument, set));
  };
  const isFn = (n) => /Function/.test(n.type);
  const kids = (n) => Object.keys(n).filter((k) => k !== 'loc').flatMap((k) => n[k]).filter((x) => x && typeof x.type === 'string');
  // every name declared in a function (var, function, let, const), not inside the functions within it
  const declare = (n, set) => {
    if (n.type === 'VariableDeclaration') n.declarations.forEach((d) => names(d.id, set));
    if ((n.type === 'FunctionDeclaration' || n.type === 'ClassDeclaration') && n.id) set.add(n.id.name);
    if (n.type === 'CatchClause') names(n.param, set);
    kids(n).forEach((c) => { if (isFn(c)) { if (c.type === 'FunctionDeclaration') set.add(c.id.name); } else declare(c, set); });
  };
  const walk = (n, scopes, file) => {
    if (isFn(n)) {
      const set = new Set();
      if (n.id) set.add(n.id.name);
      n.params.forEach((p) => names(p, set));
      declare(n.body, set);
      scopes = scopes.concat(set);
    }
    if (n.type === 'Identifier' && !scopes.some((s) => s.has(n.name))) out.push(file + ':' + n.loc.start.line + ' ' + n.name);
    Object.keys(n).forEach((k) => {
      if (k === 'loc') return;
      if ((n.type === 'MemberExpression' && k === 'property' || n.type === 'Property' && k === 'key') && !n.computed) return;
      if (/^(Labeled|Break|Continue)Statement$/.test(n.type) && k === 'label') return;
      [].concat(n[k]).forEach((c) => { if (c && typeof c.type === 'string') walk(c, scopes, file); });
    });
  };
  asts.forEach((a) => declare(a, top));
  asts.forEach((a, i) => walk(a, [top], files[i].name));
  return out;
}

function run(files) {
  const code = 'process.stdout.write(JSON.stringify((' + check.toString() + ')(JSON.parse(require("fs").readFileSync(0, "utf8")))))';
  return JSON.parse(execFileSync(process.execPath, ['--expose-internals', '-e', code], { input: JSON.stringify(files), encoding: 'utf8' }));
}

test('the check itself finds a name used outside its function', () => {
  assert.deepEqual(run([{ name: 'x', code: 'function a() { var clean = 1; } function b() { return clean; }' }]), ['x:1 clean']);
});

test('every screen uses only names that exist', () => {
  const files = fs.readdirSync(SRC).filter((f) => /\.html$/.test(f)).flatMap((f) => {
    const html = fs.readFileSync(path.join(SRC, f), 'utf8');
    return [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].map((m) => ({ name: f,
      code: '\n'.repeat(html.slice(0, m.index).split('\n').length - 1) + m[1].replace(/<\?[\s\S]*?\?>/g, '0') }));
  });
  assert.ok(files.length >= 5);
  files.push({ name: 'Calc.js', code: fs.readFileSync(path.join(SRC, 'Calc.js'), 'utf8') });
  assert.deepEqual(run(files), []);
});
