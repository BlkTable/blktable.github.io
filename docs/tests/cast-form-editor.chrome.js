// BLK Casting driven by a saved form config (2026-12-08): question order, "ask only if"
// on a built-in question and the thank-you text. Only supabase-js is stubbed.
//
//   node docs/tests/cast-form-editor.chrome.js
//   CHROME="C:/path/to/chrome.exe" …          (if Chrome is somewhere else)
const fs = require('fs'), os = require('os'), path = require('path'), cp = require('child_process'), http = require('http');

const CHROMES = [process.env.CHROME,
  'C:/Program Files/Google/Chrome/Application/chrome.exe',
  'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe',
  'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe'].filter(Boolean);
const chrome = CHROMES.filter(p => { try { return fs.statSync(p).isFile(); } catch (e) { return false; } })[0];
if (!chrome) {
  console.log('SKIPPED: no Chrome or Edge found. Set CHROME=<path to chrome.exe> to run this file.');
  process.exit(0);
}

const CONFIG = {
  intro: { en: '', ar: '', thanks: 'Thanks, see you on set.' },
  order: ['photo', 'full_name', 'date_of_birth', 'phone', 'branch', 'university_student', 'ever_acted'],
  questions: { ever_acted: { showIf: { field: 'university_student', equals: ['Yes'] } } }
};
const EXTRAS = [];

const STUB = `<script>
(function () {
  window.__calls = [];
  window.onerror = function (m, u, l) { fetch('/result', { method: 'POST', body: JSON.stringify(['FAIL page error: ' + m + ' line ' + l]) }); };
  function chain(data) {
    var res = { data: data, error: null }, c = {};
    ['select', 'eq', 'order', 'single', 'limit', 'in', 'is'].forEach(function (m) { c[m] = function () { return c; }; });
    c.then = function (f, r) { return Promise.resolve(res).then(f, r); };
    return c;
  }
  window.supabase = { createClient: function () {
    return {
      from: function () { return chain([]); },
      rpc: function (name, args) {
        window.__calls.push({ name: name, args: args });
        if (name === 'get_form_config') return Promise.resolve({ data: ${JSON.stringify(CONFIG)}, error: null });
        if (name === 'get_extra_fields') return Promise.resolve({ data: ${JSON.stringify(EXTRAS)}, error: null });
        return Promise.resolve({ data: null, error: null });
      }
    };
  } };
  var realFetch = window.fetch;
  window.fetch = function (url, o) {
    if (String(url).indexOf('/r2/upload') !== -1) return Promise.resolve(new Response(JSON.stringify({ path: 'abc_face.jpg' }), { status: 200 }));
    return realFetch.apply(this, arguments);
  };
})();
</script>`;

const DRIVER = `<script>
window.addEventListener('load', function () { setTimeout(function () { try { run(); } catch (e) { fetch('/result', { method: 'POST', body: JSON.stringify(['FAIL driver threw: ' + e.message]) }); } }, 400); });
function run() {
  var out = [];
  function say(name, cond, extra) { out.push((cond ? 'ok   ' : 'FAIL ') + name + (cond || extra == null ? '' : ' -> ' + extra)); }
  function $(id) { return document.getElementById(id); }
  function wrapOf(id) { return $(id).closest('.field'); }
  function set(id, v) { var el = $(id); el.value = v; el.dispatchEvent(new Event('input', { bubbles: true })); el.dispatchEvent(new Event('change', { bubbles: true })); }
  function shown(el) { return !!el && el.offsetParent !== null; }
  function before(a, b) { return !!(a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING); }
  function last() { var c = window.__calls.filter(function (x) { return x.name === 'submit_casting_application'; }); return c[c.length - 1]; }
  say('saved order: photo first', before(wrapOf('photo'), wrapOf('full_name')));
  say('acted waits for university = Yes', !shown(wrapOf('acted')));
  set('university', 'Yes');
  say('Yes opens it', shown(wrapOf('acted')));
  set('acted', 'Yes'); set('university', 'No');
  say('No closes it', !shown(wrapOf('acted')));
  ['full_name', 'Lina', 'dob', '2001-02-03', 'phone_local', '791234567', 'branch', 'Abdoun'].forEach(function (v, i, a) { if (i % 2 === 0) set(v, a[i + 1]); });
  var dt = new DataTransfer(); dt.items.add(new File(['x'], 'face.jpg', { type: 'image/jpeg' }));
  $('photo').files = dt.files; $('photo').dispatchEvent(new Event('change', { bubbles: true }));
  $('submit-btn').click();
  setTimeout(function () {
    var c = last(), d = c && c.args && c.args.p_data;
    say('submitted without the closed question', !!d, document.getElementById('form-msg').textContent);
    if (d) say('the closed question is sent empty', d.ever_acted === null, d.ever_acted);
    say('the saved thank-you text is shown', document.querySelector('#success p').textContent === 'Thanks, see you on set.', document.querySelector('#success p').textContent);
    fetch('/result', { method: 'POST', body: JSON.stringify(out) });
  }, 800);
}
</script>`;

const src = fs.readFileSync('cast/index.html', 'utf8');
if (!/cdn\.jsdelivr\.net/.test(src)) throw new Error('cast/index.html no longer loads supabase-js from a CDN');
const PAGE = src.replace(/<script src="https:\/\/cdn\.jsdelivr\.net[^>]*><\/script>/, STUB).replace('</body>', DRIVER + '\n</body>');

const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'blk-cast-editor-'));
let kid, timer;
const server = http.createServer((req, res) => {
  if (req.method === 'POST' && req.url === '/result') {
    let body = '';
    req.on('data', c => { body += c; });
    req.on('end', () => { res.writeHead(204).end(); finish(JSON.parse(body)); });
    return;
  }
  if (req.url.split('?')[0] === '/cast/') { res.writeHead(200, { 'content-type': 'text/html; charset=utf-8' }).end(PAGE); return; }
  res.writeHead(404).end();
});
let done = false;
function finish(lines) {
  if (done) return; done = true;
  clearTimeout(timer);
  try { kid.kill(); } catch (e) {}
  let pass = 0, fail = 0;
  (lines || ['FAIL the page never reported']).forEach(l => { if (l.startsWith('ok')) pass++; else { fail++; console.log(l); } });
  console.log(pass + ' passed, ' + fail + ' failed (cast/index.html with a saved form config, in ' + path.basename(chrome) + ')');
  if (fail) process.exitCode = 1;
  server.close();
  try { fs.rmSync(profile, { recursive: true, force: true }); } catch (e) {}
}
server.listen(0, '127.0.0.1', () => {
  kid = cp.spawn(chrome, ['--headless=new', '--disable-gpu', '--no-first-run', '--no-default-browser-check',
    '--user-data-dir=' + profile, 'http://127.0.0.1:' + server.address().port + '/cast/?k=test'], { stdio: 'ignore' });
  timer = setTimeout(() => finish(null), 45000);
});
