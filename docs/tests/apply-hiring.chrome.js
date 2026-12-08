// The job form's hiring-cycle questions, on the real page in a real browser (2026-12).
//
// apply-name-parts.test.js checks the helpers from node. This fills apply/index.html in the way
// an applicant does and reads back exactly what the page hands submit_job_application: the
// name in four parts per language, the email, the national ID, and a Jordanian city -> area
// picked from the list. Only supabase-js and the photo upload are stubbed.
//
//   ELECTRON_RUN_AS_NODE=1 "…/Code.exe" docs/tests/apply-hiring.chrome.js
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

const STUB = `<script>
(function () {
  window.__calls = [];
  // a draft whose answer only exists on the saved list, restored before the config arrives
  localStorage.setItem('blk_draft_job_applications', JSON.stringify({ v: 1, at: Date.now(), a: { how_found: 'Friend' } }));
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
        // what an admin saved in the form editor: How found reworded with new answers, Education optional
        if (name === 'get_form_config') return Promise.resolve({ data: { questions: {
          how_found: { en: 'Where did you hear about us?', ar: 'من وين سمعت عنا؟', choices: [{ v: 'Instagram', ar: 'انستغرام' }, { v: 'Friend', ar: '' }] },
          education_level: { required: false } } }, error: null });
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
window.addEventListener('load', function () { setTimeout(function () { try { run(); } catch (e) { fetch('/result', { method: 'POST', body: JSON.stringify(['FAIL driver threw: ' + e.message]) }); } }, 300); });
function run() {
  var out = [];
  function say(name, cond, extra) { out.push((cond ? 'ok   ' : 'FAIL ') + name + (cond || extra == null ? '' : ' -> ' + extra)); }
  function $(id) { return document.getElementById(id); }
  function set(id, v) { var el = $(id); el.value = v; el.dispatchEvent(new Event('input', { bubbles: true })); el.dispatchEvent(new Event('change', { bubbles: true })); }
  function submit() { $('submit-btn').click(); }
  function last() { var c = window.__calls.filter(function (x) { return x.name === 'submit_job_application'; }); return c[c.length - 1]; }

  var hl = $('how_found').closest('.field').querySelector('label');
  say('saved wording replaces the question', hl.textContent.trim().indexOf('Where did you hear about us? / من وين سمعت عنا؟') === 0, hl.textContent);
  say('saved answers replace the dropdown', [].map.call($('how_found').options, function (o) { return o.value; }).join('|') === '|Instagram|Friend',
      [].map.call($('how_found').options, function (o) { return o.value; }).join('|'));
  say('a draft answer from the saved list survives the reload', $('how_found').value === 'Friend', $('how_found').value);
  say('optional question loses its star', $('education_level').closest('.field').querySelector('.req').style.display === 'none');

  // Jordan: the city list is the 12 governorates, the area list follows the city
  set('country', 'Jordan');
  say('city offers Balqa', [].some.call($('city').options, function (o) { return o.value === 'Balqa'; }));
  say('area list hidden before a city', $('area_pick').style.display === 'none');
  set('city', 'Amman');
  say('area list shown for Amman', $('area_pick').style.display !== 'none');
  say('typed area hidden while the list is in use', $('living_area').style.display === 'none');
  set('area_pick', '__other');
  say('Other opens the typed area', $('living_area').style.display !== 'none');
  set('living_area', 'Hay Al Salam');
  set('area_pick', 'Khalda');
  say('picking an area fills living_area', $('living_area').value === 'Khalda', $('living_area').value);

  ['first_name_en', 'Omar', 'second_name_en', 'Ali', 'third_name_en', 'Saleh', 'last_name_en', 'محمد',
   'first_name_ar', 'عمر', 'second_name_ar', 'علي', 'third_name_ar', 'صالح', 'last_name_ar', 'حداد',
   'email', 'omar@example', 'national_id', '9991234567', 'dob', '2000-01-02', 'phone_local', '791234567',
   'how_found', $('how_found').options[1].value, 'gender', $('gender').options[1].value,
   'work_type', $('work_type').options[1].value, 'currently_working', $('currently_working').options[1].value,
   'education_level', '', 'favorite_drink', 'Latte'
  ].forEach(function (v, i, a) { if (i % 2 === 0) set(v, a[i + 1]); });
  var dt = new DataTransfer(); dt.items.add(new File(['x'], 'face.jpg', { type: 'image/jpeg' }));
  $('photo').files = dt.files; $('photo').dispatchEvent(new Event('change', { bubbles: true }));

  submit();
  setTimeout(function () {
    say('Arabic in an English name box blocks submit', !last() && $('last_name_en').classList.contains('invalid'));
    say('a bad email blocks submit', $('email').classList.contains('invalid'));
    set('last_name_en', 'Haddad'); set('email', 'Omar.H@Example.com');
    set('national_id', '12');
    submit();
    setTimeout(function () {
      say('a too-short national ID blocks submit', !last() && $('national_id').classList.contains('invalid'));
      set('national_id', '9991234567');
      submit();
      setTimeout(function () {
        var c = last(), d = c && c.args && c.args.p_data;
        say('submitted', !!d);
        if (d) {
          say('full_name is the English parts joined', d.full_name === 'Omar Ali Saleh Haddad', d.full_name);
          say('Arabic parts sent', d.first_name_ar === 'عمر' && d.last_name_ar === 'حداد');
          say('email sent lower-cased', d.email === 'omar.h@example.com', d.email);
          say('national ID sent', d.national_id === '9991234567', d.national_id);
          say('city and area sent', d.city === 'Amman' && d.living_area === 'Khalda', d.city + '/' + d.living_area);
          say('photo path sent', d.photo_path === 'abc_face.jpg', d.photo_path);
          say('a new answer is what gets stored', d.how_found === 'Instagram', d.how_found);
          say('an optional question left empty does not block submit', d.education_level === null, d.education_level);
        }
        // Outside Jordan (owner: Jordan only for now) the one name box comes back and nothing new is asked
        $('card').style.display = '';  // the success panel hid the form; bring it back for a second applicant
        set('country', 'Lebanon');
        say('one name box outside Jordan', $('name-single').style.display !== 'none');
        say('new questions hidden outside Jordan',
            [].every.call(document.querySelectorAll('.jo-only'), function (f) { return f.style.display === 'none'; }));
        set('full_name', 'Rami Khoury'); set('phone_local', '71234567'); set('is_lebanese', 'Yes');
        set('national_id', ''); set('email', '');
        var before = window.__calls.length;
        $('submit-btn').disabled = false;
        submit();
        setTimeout(function () {
          var c2 = window.__calls.slice(before).filter(function (x) { return x.name === 'submit_job_application'; })[0];
          var d2 = c2 && c2.args && c2.args.p_data;
          say('submitted outside Jordan without the Jordan questions', !!d2);
          if (d2) say('only the one name is sent', d2.full_name === 'Rami Khoury' && d2.first_name_en === null &&
                      d2.email === null && d2.national_id === null && d2.country === 'Lebanon', JSON.stringify(d2).slice(0, 200));
          fetch('/result', { method: 'POST', body: JSON.stringify(out) });
        }, 600);
      }, 600);
    }, 300);
  }, 300);
}
</script>`;

const src = fs.readFileSync('apply/index.html', 'utf8');
if (!/cdn\.jsdelivr\.net/.test(src)) throw new Error('apply/index.html no longer loads supabase-js from a CDN');
const PAGE = src.replace(/<script src="https:\/\/cdn\.jsdelivr\.net[^>]*><\/script>/, STUB).replace('</body>', DRIVER + '\n</body>');

const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'blk-apply-hiring-'));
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
function finish(lines) {
  clearTimeout(timer);
  try { kid.kill(); } catch (e) {}
  let pass = 0, fail = 0;
  (lines || ['FAIL the page never reported']).forEach(l => { if (l.startsWith('ok')) pass++; else { fail++; console.log(l); } });
  console.log(pass + ' passed, ' + fail + ' failed (apply/index.html in ' + path.basename(chrome) + ')');
  if (fail) process.exitCode = 1;
  server.close();
  try { fs.rmSync(profile, { recursive: true, force: true }); } catch (e) {}
}
server.listen(0, '127.0.0.1', () => {
  kid = cp.spawn(chrome, ['--headless=new', '--disable-gpu', '--no-first-run', '--no-default-browser-check',
    '--user-data-dir=' + profile, 'http://127.0.0.1:' + server.address().port + '/apply/?k=test'], { stdio: 'ignore' });
  timer = setTimeout(() => finish(null), 45000);
});
