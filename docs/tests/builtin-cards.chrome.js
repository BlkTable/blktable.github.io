// The built-in forms' questions (Job Applications, Casting) drawn as the same question
// cards every other form uses, clicked in Chrome.
//
// The owner's ask was that editing the job form looks like editing any other form. This
// renders the real markup and CSS, puts one built-in card next to one custom card, and checks
// that a save with nothing touched writes nothing: the boxes start filled with the original
// wording, and a filled box that matches the original must not be saved as a change. That
// save goes straight to the form applicants are filling in.
//
//   ELECTRON_RUN_AS_NODE=1 "…/Code.exe" docs/tests/builtin-cards.chrome.js
//   SHOT=out.png …   also saves a screenshot of the editor
const fs = require('fs'), os = require('os'), path = require('path'), cp = require('child_process');

const CHROMES = [process.env.CHROME,
  'C:/Program Files/Google/Chrome/Application/chrome.exe',
  'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe',
  'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe'].filter(Boolean);
const chrome = CHROMES.filter(p => { try { return fs.statSync(p).isFile(); } catch (e) { return false; } })[0];
if (!chrome) {
  console.log('SKIPPED: no Chrome or Edge found. Set CHROME=<path to chrome.exe> to run this file.');
  process.exit(0);
}

const src = fs.readFileSync('index.html', 'utf8').replace(/\r\n/g, '\n');
const js = [...src.matchAll(/<script(?![^>]*\bsrc=)[^>]*>([\s\S]*?)<\/script>/g)].map(m => m[1]).join('\n');
const style = (src.match(/<style>([\s\S]*?)<\/style>/) || [])[1];
if (!style) throw new Error('no <style> block in index.html');
function grab(name) {
  const multi = js.match(new RegExp('\\n  function ' + name + '\\s*\\([\\s\\S]*?\\n  \\}'));
  if (multi) return multi[0];
  const one = js.match(new RegExp('\\n  function ' + name + '\\s*\\(.*'));
  if (one) return one[0];
  throw new Error('could not find function ' + name);
}
function grabVar(name) {
  const m = js.match(new RegExp('\\n  var ' + name + ' = [\\s\\S]*?;(?=\\n  (//|var|function))'));
  if (!m) throw new Error('could not find var ' + name);
  return m[0];
}
const fns = ['esc', 'bldHost', 'bldGrow', 'wireBldGrow', 'bldDragAfter', 'builtinChoices', 'builtinChoiceLines',
  'builtinReqEditable', 'builtinOrderCols', 'builtinCondOptions', 'builtinAnswerLine', 'builtinFieldsHtml',
  'wireBuiltinFields', 'serializeBuiltinOrder', 'serializeBuiltinQuestions',
  'addBuilderField', 'typeUsesOpts', 'typeUsesAnswers', 'optsPlaceholder', 'syncRowOptsUi', 'addAnswerRow',
  'setAnswerLine', 'ensureTrailingAnswer', 'answersChanged', 'renderAnswers', 'condSelectHtml',
  'afterFieldSelectHtml', 'refreshCondSelect', 'syncCondRow'].map(grab).join('\n');
const vars = [grabVar('FIELD_TYPES'), grabVar('BUILTIN_SCHEMA')].join('\n');

const page = `<!doctype html><html><head><meta charset="utf-8"><style>${style}</style></head>
<body style="padding:20px;max-width:900px;">
<div id="bld-builtin-note"></div>
<div class="bld-fields" id="bld-fields"></div>
<pre id="out"></pre>
<script>
var builderMode = 'builtin', builtinEditKey = 'job_applications', bldRowSeq = 0, bldDragEl = null;
function refreshBuilderTotal() {} function saveDraft() {} function bldScoreVisibility() {}
function parseChoiceList() { return []; } function scoringToInputs() { return {}; }
${fns}
${vars}
var out = [], pass = 0, fail = 0;
function ok(name, cond, extra) {
  if (cond) { pass++; out.push('ok   ' + name); }
  else { fail++; out.push('FAIL ' + name + (extra ? ' -> ' + extra : '')); }
}
var host = document.getElementById('bld-builtin-note');
function open(cfg) {
  host.innerHTML = builtinFieldsHtml('job_applications', cfg.hidden || [], cfg.questions, cfg.order);
  wireBuiltinFields(host);
}
function card(col) { return host.querySelector('.bl-item[data-col="' + col + '"]'); }
try {
  // An extra question, drawn by the editor every form uses, for the look side by side.
  addBuilderField({ id: 'x1', label: 'Do you have a car?', labelAr: 'عندك سيارة؟', type: 'yesno', required: true });

  // 1. Untouched config: nothing is saved.
  open({});
  ok('every built-in question is a card', host.querySelectorAll('.bld-field.bl-item').length === BUILTIN_SCHEMA.job_applications.length);
  ok('the cards are not in the extra questions list the save writes to app_fields',
     !document.getElementById('bld-fields').querySelector('.bl-item'));
  ok('a card shows its wording in the boxes', card('gender').querySelector('.bl-en').value === 'Gender' &&
     card('gender').querySelector('.bl-ar').value === 'الجنس');
  ok('an untouched form saves no question changes', JSON.stringify(serializeBuiltinQuestions()) === '{}',
     JSON.stringify(serializeBuiltinQuestions()));
  ok('an untouched form saves no order', serializeBuiltinOrder() === null);
  ok('a core question has no on-form box and a locked required', !card('phone').querySelector('.bl-cb') &&
     card('phone').querySelector('input[disabled][checked]'));
  ok('locked answers are shown but cannot be changed', card('gender').querySelectorAll('.ans-en[disabled]').length === 2 &&
     !card('gender').querySelector('.ans-add'));
  ok('editable answers show the answers editor', card('work_type').querySelectorAll('.bld-answer .ans-en:not([disabled])').length === 2 &&
     card('work_type').querySelector('.ans-add'));

  // 2. A saved config comes back unchanged when nothing is touched.
  var saved = {
    how_found: { en: 'Where did you hear about us?', choices: [{ v: 'Online', ar: 'اونلاين' }, { v: 'Friend', ar: 'صديق' }] },
    why_join: { required: true },
    favorite_drink: { showIf: { field: 'currently_working', equals: ['Yes'] } }
  };
  var order = BUILTIN_SCHEMA.job_applications.map(function (d) { return d.col; });
  order.splice(order.indexOf('gender'), 1); order.splice(order.indexOf('how_found'), 0, 'gender');
  open({ questions: saved, order: order, hidden: ['favorite_drink'] });
  var back = serializeBuiltinQuestions();
  ok('a saved config round-trips unchanged', Object.keys(back).length === 3 && Object.keys(saved).every(function (k) {
    return JSON.stringify(back[k]) === JSON.stringify(saved[k]); }), JSON.stringify(back));
  ok('a saved order round-trips', JSON.stringify(serializeBuiltinOrder()) === JSON.stringify(order));
  ok('a removed question shows unticked', card('favorite_drink').querySelector('.bl-cb').checked === false);
  ok('a condition shows its answer box', card('favorite_drink').querySelector('.bl-condv').style.display === '' &&
     card('favorite_drink').querySelector('.bl-condf').value === 'currently_working');

  // 3. Changes.
  open({});
  card('gender').querySelector('.bl-en').value = 'Your gender';
  card('work_type').querySelector('.ans-add').click();
  var lines = card('work_type').querySelectorAll('.bld-answer');
  lines[lines.length - 1].querySelector('.ans-en').value = 'Weekends';
  card('work_type').querySelector('.ans-rm').click();   // removes Full-time
  card('why_join').querySelector('.bl-req').checked = true;
  card('currently_working').querySelector('.bl-up').click();
  var q = serializeBuiltinQuestions();
  ok('a reworded question is saved', q.gender && q.gender.en === 'Your gender' && !q.gender.ar, JSON.stringify(q.gender));
  ok('added and removed answers are saved', q.work_type && JSON.stringify(q.work_type.choices) ===
     JSON.stringify([{ v: 'Part-time', ar: 'دوام جزئي' }, { v: 'Weekends', ar: '' }]), JSON.stringify(q.work_type));
  ok('required is saved', q.why_join && q.why_join.required === true);
  var o = serializeBuiltinOrder();
  ok('↑ moves a card one place', o && o.indexOf('currently_working') === o.indexOf('work_type') - 1, JSON.stringify(o));
  var sel = card('favorite_drink').querySelector('.bl-condf');
  sel.value = 'gender'; sel.dispatchEvent(new Event('change', { bubbles: true }));
  ok('picking a condition shows its answer box', card('favorite_drink').querySelector('.bl-condv').style.display === '');
  ok('a condition is saved', JSON.stringify(serializeBuiltinQuestions().favorite_drink) === '{"showIf":{"field":"gender","equals":null}}',
     JSON.stringify(serializeBuiltinQuestions().favorite_drink));
  // a reopened panel does not double the arrows
  open({});
  card('gender').querySelector('.bl-down').click();
  var o2 = serializeBuiltinOrder(), d0 = BUILTIN_SCHEMA.job_applications.map(function (d) { return d.col; });
  ok('after reopening, ↓ still moves one place', o2 && o2.indexOf('gender') === d0.indexOf('gender') + 1, JSON.stringify(o2));
  open({});
  document.activeElement.blur(); window.scrollTo(0, 0);   // the clicks above focused (and scrolled to) a box
} catch (e) { ok('page ran', false, e.message + ' ' + e.stack); }
document.getElementById('out').textContent = out.join('\\n') + '\\n' + pass + ' passed, ' + fail + ' failed';
<\/script></body></html>`;

const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'blk-cards-'));
const file = path.join(dir, 'page.html');
fs.writeFileSync(file, page, 'utf8');
const url = 'file:///' + file.replace(/\\/g, '/');
const dump = path.join(dir, 'dump.txt');
cp.execFileSync(chrome, ['--headless=new', '--disable-gpu', '--no-sandbox',
  '--virtual-time-budget=4000', '--dump-dom', '--window-size=1000,900', url],
  { stdio: ['ignore', fs.openSync(dump, 'w'), 'ignore'] });
if (process.env.SHOT) {
  cp.execFileSync(chrome, ['--headless=new', '--disable-gpu', '--no-sandbox', '--hide-scrollbars',
    '--virtual-time-budget=4000', '--window-size=1000,1500', '--screenshot=' + path.resolve(process.env.SHOT), url],
    { stdio: 'ignore' });
}
const dom = fs.readFileSync(dump, 'utf8');
const m = dom.match(/<pre id="out">([\s\S]*?)<\/pre>/);
try { fs.rmSync(dir, { recursive: true, force: true }); } catch (e) {}
if (!m) { console.log('FAILED: the page did not run — no output block'); process.exit(1); }
const text = m[1].replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"');
const bad = text.split('\n').filter(l => l.indexOf('FAIL') === 0);
bad.forEach(l => console.log(l));
console.log(text.split('\n').filter(l => /passed, /.test(l))[0] + ' (builtin-cards, in Chrome)');
process.exitCode = bad.length ? 1 : 0;
