// Anan 2026-12-29: the focus ring must show on every button (a box-shadow ring was hidden by
// `.submit { box-shadow: none !important }`), Choose photo is 44px tall, and lime is only for
// done and "you". Each page's real stylesheet is loaded in a real browser and the focused
// element's outline is read back, because the last round passed on paper and showed nothing.
//
//   ELECTRON_RUN_AS_NODE=1 "…/Code.exe" docs/tests/look-ink.chrome.js
const fs = require('fs'), os = require('os'), path = require('path'), cp = require('child_process');

let failed = 0;
function ok(name, cond, extra) { if (!cond) { failed++; console.log('FAIL ' + name + (extra ? ' -> ' + extra : '')); } }

// 1. Source: a lime literal may sit only on a status rule, the active tab's count, a source badge or a comment.
const LIME = /d8f25e|216, ?242, ?94|c8ff00|200, ?255, ?0/i;
const ALLOWED = /\.good|tab-count|--brand-lime|--pass-bg|fill="#D8F25E"|^\s*(\/\*|Light, tinted)/;
const PAGES = ['index.html', 'f/index.html', 'apply/index.html', 'cast/index.html', 'audit/index.html'];
PAGES.forEach(p => fs.readFileSync(p, 'utf8').split(/\r?\n/).forEach((l, i) => {
  if (LIME.test(l)) ok(p + ':' + (i + 1) + ' lime only on status', ALLOWED.test(l), l.trim().slice(0, 90));
}));

// 2. Rendered: read each control's outline in its focused state. A headless window does not hold
// focus reliably, so :focus and :focus-visible are rewritten to a class of the same weight and the
// class is set; the cascade under test (outline against box-shadow resets) is unchanged.
const CHROMES = [process.env.CHROME,
  'C:/Program Files/Google/Chrome/Application/chrome.exe',
  'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe',
  'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe'].filter(Boolean);
const chrome = CHROMES.filter(p => { try { return fs.statSync(p).isFile(); } catch (e) { return false; } })[0];
if (!chrome) { console.log('SKIPPED the browser half: no Chrome or Edge found.'); process.exit(failed ? 1 : 0); }

const FORM = '<div class="card"><input id="i"><div class="file-row"><button type="button" class="file-btn">اختر صورة · Choose photo</button></div>' +
  '<button class="submit">إرسال · Submit</button><a class="form-link" href="#">link</a></div>';
const index = fs.readFileSync('index.html', 'utf8');
const login = (index.match(/<div class="login-wrap" id="login-wrap">[\s\S]*?<!-- (?!KROM)/) || [''])[0].replace(/<!-- $/, '');
if (!/id="krom-btn"/.test(login) || !/id="login-btn"/.test(login)) throw new Error('could not lift the sign-in box from index.html');
const CASES = [
  { page: 'f/index.html', body: FORM, focus: ['.submit', '.file-btn', '.form-link', '#i'], tall: ['.file-btn', '.submit'] },
  { page: 'apply/index.html', body: FORM, focus: ['.submit', '.file-btn', '#i'], tall: ['.file-btn', '.submit'] },
  { page: 'cast/index.html', body: FORM, focus: ['.submit', '.file-btn', '#i'], tall: ['.file-btn', '.submit'] },
  { page: 'index.html', body: login, focus: ['#krom-btn', '#login-btn', '#email', '#password'], tall: ['#krom-btn', '#login-btn'] },
  { page: 'index.html', body: '<div id="app"><aside class="sidebar"><button class="side-item" id="si">Table</button></aside><button class="primary" id="pr">Save</button>' +
    '<input class="ed-in" id="ed"><input class="u-inp" id="ui"><div class="bld-stage"><input class="st-label" id="st"></div><button class="tb-btn" id="tb">Filter</button></div>' +
    '<div class="modal-overlay"><div class="modal"><button class="modal-close" id="mc">x</button><button class="btn-save" id="bs">Save</button></div></div>',
    focus: ['#si', '#pr', '#ed', '#ui', '#st', '#tb', '#mc', '#bs'], tall: [] },
  { page: 'audit/index.html', body: '<div id="gate" class="gate"><button class="btn" id="b">Sign in</button><input id="i"></div>', focus: ['#b', '#i'], tall: [] },
];
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'blk-look-'));
CASES.forEach((c, n) => {
  const style = ((fs.readFileSync(c.page, 'utf8').match(/<style>([\s\S]*?)<\/style>/) || [])[1] || '').replace(/:focus(-visible)?(?![-\w])/g, '.fv');
  if (!style) throw new Error('no <style> block in ' + c.page);
  const html = '<!doctype html><html data-theme="light" dir="rtl"><head><meta charset="utf-8"><meta name="viewport" content="width=375"><style>' + style +
    '</style></head><body>' + c.body + '<pre id="out"></pre><script>var o=[];' +
    JSON.stringify(c.focus) + '.forEach(function(s){var e=document.querySelector(s);e.classList.add("fv");var cs=getComputedStyle(e);' +
    'o.push("F "+s+" "+cs.outlineStyle+" "+cs.outlineWidth+" "+cs.outlineColor+" "+cs.boxShadow.replace(/ /g,""));});' +
    JSON.stringify(c.tall) + '.forEach(function(s){o.push("H "+s+" "+Math.round(document.querySelector(s).getBoundingClientRect().height));});' +
    'document.getElementById("out").textContent=o.join("\\n")+"\\nEND";</script></body></html>';
  const file = path.join(dir, n + '.html');
  fs.writeFileSync(file, html);
  const run = cp.spawnSync(chrome, ['--headless=new', '--disable-gpu', '--window-size=375,800', '--virtual-time-budget=3000', '--dump-dom', 'file:///' + file.replace(/\\/g, '/')],
    { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024, timeout: 40000 });
  const block = ((run.stdout || '').match(/<pre id="out">([\s\S]*?)<\/pre>/) || [])[1] || '';
  ok(c.page + ' rendered', /END/.test(block), (run.stderr || '').slice(0, 300));
  block.split('\n').forEach(l => {
    const f = l.match(/^F (\S+) (\S+) (\S+) (rgb\([^)]*\))/), h = l.match(/^H (\S+) (\d+)/);
    if (f) ok(c.page + ' ' + f[1] + ' has a 2px ink focus ring', f[2] === 'solid' && f[3] === '2px' && /^rgb\((17, 17, 17|10, 10, 10)\)$/.test(f[4]), l);
    if (h) ok(c.page + ' ' + h[1] + ' is at least 44px tall', +h[2] >= 44, l);
  });
});
try { fs.rmSync(dir, { recursive: true, force: true }); } catch (e) {}
console.log(failed ? failed + ' failed' : 'all passed (lime only on status; focus ring and 44px on ' + CASES.length + ' pages, in ' + path.basename(chrome) + ')');
process.exitCode = failed ? 1 : 0;
