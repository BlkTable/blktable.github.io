// The job form driven by what an admin saved in the form editor (2026-12-08): question
// order, "ask only if" on a built-in and on an extra question, a multi-select extra, and
// the thank-you text — on the real page in a real browser. Only supabase-js is stubbed.
//
//   node docs/tests/apply-form-editor.chrome.js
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
  intro: { en: '', ar: '', thanks: 'Shukran! We will call you.' },
  order: ['full_name', 'name_en', 'name_ar', 'email', 'national_id', 'date_of_birth', 'country', 'phone',
    'favorite_drink', 'how_found', 'city', 'is_lebanese', 'living_area', 'gender', 'work_type', 'currently_working',
    'education_level', 'why_join', 'photo'],
  questions: { why_join: { required: true, showIf: { field: 'currently_working', equals: ['Yes'] } } }
};
const EXTRAS = [
  { id: 'x-where', label: 'Where do you work?', type: 'short_text', required: true, after_field: 'currently_working',
    show_if: { field: 'currently_working', equals: ['Yes'] } },
  { id: 'x-skills', label: 'Skills', type: 'multi_select', required: true, after_field: null,
    options: [{ en: 'Latte art', ar: '' }, { en: 'Cash', ar: 'كاش' }] }
];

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
  function submit() { $('submit-btn').disabled = false; $('submit-btn').click(); }
  function last() { var c = window.__calls.filter(function (x) { return x.name === 'submit_job_application'; }); return c[c.length - 1]; }

  // order
  say('saved order: favorite drink now comes before how found', before(wrapOf('favorite_drink'), wrapOf('how_found')));
  say('the rest keeps its place: country before phone', before(wrapOf('country'), wrapOf('phone_local')));
  var where = $('extra-x-where');
  say('an extra question still sits right after the question it was placed after',
      wrapOf('currently_working').nextElementSibling === where.closest('.field'));

  // ask only if
  say('a built-in question waits for its answer', !shown(wrapOf('why_join')));
  say('an extra question waits for a built-in answer', !shown(where));
  set('currently_working', 'Yes');
  say('Yes opens the built-in question', shown(wrapOf('why_join')));
  say('Yes opens the extra question', shown(where));

  set('country', 'Lebanon');
  ['full_name', 'Rami Khoury', 'phone_local', '71234567', 'is_lebanese', 'Yes', 'dob', '2000-01-02',
   'how_found', $('how_found').options[1].value, 'living_area', 'Hamra', 'gender', 'Male',
   'work_type', 'Full-time', 'education_level', 'Diploma', 'favorite_drink', 'Latte'
  ].forEach(function (v, i, a) { if (i % 2 === 0) set(v, a[i + 1]); });
  var dt = new DataTransfer(); dt.items.add(new File(['x'], 'face.jpg', { type: 'image/jpeg' }));
  $('photo').files = dt.files; $('photo').dispatchEvent(new Event('change', { bubbles: true }));

  submit();
  setTimeout(function () {
    say('an opened required question blocks submit', !last() && $('why_join').classList.contains('invalid'));
    set('why_join', 'I like coffee');
    submit();
  setTimeout(function () {
    say('an opened required extra blocks submit', !last() && where.classList.contains('invalid'));
    say('an unticked required multi-select blocks submit', document.querySelector('.checks').classList.contains('invalid'));
    set('extra-x-where', 'Cafe X');
    var cash = [].filter.call(document.querySelectorAll('.checks input'), function (c) { return c.value === 'Cash'; })[0];
    cash.click();
    // changing the answer closes both again: what was typed in them must not be sent
    set('currently_working', 'No');
    say('No closes them again', !shown(wrapOf('why_join')) && !shown(where));
    submit();
    setTimeout(function () {
      var c = last(), d = c && c.args && c.args.p_data;
      say('submitted with the closed questions empty', !!d);
      if (d) {
        say('a closed built-in question is sent empty', d.why_join === null, d.why_join);
        say('a closed extra question is not sent', !('x-where' in d.extra), JSON.stringify(d.extra));
        say('the multi-select answer is sent', d.extra['x-skills'] === 'Cash', JSON.stringify(d.extra));
        say('the other answers are sent', d.currently_working === 'No' && d.favorite_drink === 'Latte');
      }
      say('the saved thank-you text is shown', document.querySelector('#success p').textContent === 'Shukran! We will call you.',
          document.querySelector('#success p').textContent);
      fetch('/result', { method: 'POST', body: JSON.stringify(out) });
    }, 600);
  }, 400);
  }, 400);
}
</script>`;

const src = fs.readFileSync('apply/index.html', 'utf8');
if (!/cdn\.jsdelivr\.net/.test(src)) throw new Error('apply/index.html no longer loads supabase-js from a CDN');
const PAGE = src.replace(/<script src="https:\/\/cdn\.jsdelivr\.net[^>]*><\/script>/, STUB).replace('</body>', DRIVER + '\n</body>');

const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'blk-apply-editor-'));
let kid, timer;
const server = http.createServer((req, res) => {
  if (req.method === 'POST' && req.url === '/result') {
    let body = '';
    req.on('data', c => { body += c; });
    req.on('end', () => { res.writeHead(204).end(); finish(JSON.parse(body)); });
    return;
  }
  if (req.url.split('?')[0] === '/apply/') { res.writeHead(200, { 'content-type': 'text/html; charset=utf-8' }).end(PAGE); return; }
  res.writeHead(404).end();
});
let done = false;
function finish(lines) {
  if (done) return; done = true;
  clearTimeout(timer);
  try { kid.kill(); } catch (e) {}
  let pass = 0, fail = 0;
  (lines || ['FAIL the page never reported']).forEach(l => { if (l.startsWith('ok')) pass++; else { fail++; console.log(l); } });
  console.log(pass + ' passed, ' + fail + ' failed (apply/index.html with a saved form config, in ' + path.basename(chrome) + ')');
  if (fail) process.exitCode = 1;
  server.close();
  try { fs.rmSync(profile, { recursive: true, force: true }); } catch (e) {}
}
server.listen(0, '127.0.0.1', () => {
  kid = cp.spawn(chrome, ['--headless=new', '--disable-gpu', '--no-first-run', '--no-default-browser-check',
    '--user-data-dir=' + profile, 'http://127.0.0.1:' + server.address().port + '/apply/?k=test'], { stdio: 'ignore' });
  timer = setTimeout(() => finish(null), 45000);
});
