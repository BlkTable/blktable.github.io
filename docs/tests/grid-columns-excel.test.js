// Grid columns (every column can be hidden, columns can be dragged into an order) and the Excel
// export. The functions are pulled out of index.html by name, so a rename fails loudly.
//
//   ELECTRON_RUN_AS_NODE=1 "…/Code.exe" docs/tests/grid-columns-excel.test.js [out.xlsx]
const fs = require('fs'), assert = require('assert'), zlib = require('zlib');
const src = fs.readFileSync('index.html', 'utf8');
const js = [...src.matchAll(/<script(?![^>]*\bsrc=)[^>]*>([\s\S]*?)<\/script>/g)].map(m => m[1]).join('\n');
function grab(name) {
  const m = js.match(new RegExp('\\n  function ' + name + '\\s*\\([\\s\\S]*?\\n  \\}'));
  if (!m) throw new Error('could not find function ' + name);
  return m[0];
}
const store = {};
const localStorage = { getItem: k => (k in store ? store[k] : null), setItem: (k, v) => { store[k] = String(v); } };
let spans = false;
const tableSpansCountries = () => spans;
const NAMES = ['exportMatrix', 'colsKey', 'customCols', 'isPseudoCol', 'gridAvail', 'gridCols', 'saveGridCols', 'moveCol', 'showCol',
  'crc32', 'zipStore', 'xmlEsc', 'xlsxColName', 'xlsxParts', 'csvCell'];
const api = new Function('localStorage', 'tableSpansCountries',
  'var currentCustom = null; function customCellText(c, d) { return d[c.id]; } function fmtDate(v) { return v; } function recordCountryText() { return ""; }' +
  'var GRID_V2 = "__v2", CRC_T = null;' + NAMES.map(grab).join('\n') + '\nreturn {' + NAMES.join(',') + '};')(localStorage, () => spans);
let n = 0;
function t(name, fn) { fn(); n++; }
const F = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h', 'i', 'j'].map(id => ({ id, label: id.toUpperCase(), type: 'short_text' }));
const ids = cols => cols.map(c => c.id);

t('with nothing saved the grid is Branch, the first eight questions, Submitted', () => {
  assert.deepStrictEqual(ids(api.gridCols({ id: 't1' }, F)), ['__branch', 'a', 'b', 'c', 'd', 'e', 'f', 'g', 'h', '__created']);
});
t('Hide fields offers every column: Branch, Country when the table spans countries, every question, Submitted', () => {
  assert.deepStrictEqual(ids(api.gridAvail({ id: 't1' }, F)), ['__branch'].concat(F.map(f => f.id), ['__created']));
  spans = true;
  assert.deepStrictEqual(ids(api.gridAvail({ id: 't1' }, F)).slice(0, 2), ['__branch', '__country']);
  spans = false;
});
t('a list saved before this change keeps its shape', () => {
  store['blk_cols_t2'] = JSON.stringify(['c', 'a']);
  assert.deepStrictEqual(ids(api.gridCols({ id: 't2' }, F)), ['__branch', 'c', 'a', '__created']);
  assert.deepStrictEqual(ids(api.gridCols({ id: 't3', config: { table_columns: ['b'] } }, F)), ['__branch', 'b', '__created']);
});
t('a new list is shown exactly as saved: Branch and Submitted can be hidden or moved', () => {
  api.saveGridCols({ id: 't4' }, ['b', '__created', 'a']);
  assert.deepStrictEqual(ids(api.gridCols({ id: 't4' }, F)), ['b', '__created', 'a']);
  assert.deepStrictEqual(ids(api.customCols({ id: 't4' }, F)), ['b', 'a']);       // older readers still get the questions
  assert.deepStrictEqual(ids(api.gridCols({ id: 't5', config: { table_columns: ['__v2', '__branch', 'j'] } }, F)), ['__branch', 'j']);
});
t('a question deleted since the list was saved is dropped, not shown blank', () => {
  api.saveGridCols({ id: 't6' }, ['a', 'gone', 'b']);
  assert.deepStrictEqual(ids(api.gridCols({ id: 't6' }, F)), ['a', 'b']);
});
t('moving a column', () => {
  assert.deepStrictEqual(api.moveCol(['a', 'b', 'c', 'd'], 'd', 'b'), ['a', 'd', 'b', 'c']);
  assert.deepStrictEqual(api.moveCol(['a', 'b', 'c', 'd'], 'a', null), ['b', 'c', 'd', 'a']);
  assert.deepStrictEqual(api.moveCol(['a', 'b', 'c'], 'b', 'b'), ['a', 'c', 'b']);   // onto itself: nothing lost
});
t('ticking a column back on puts it where it belongs, not after Submitted', () => {
  assert.deepStrictEqual(api.showCol(['__created', 'a', 'b'], 'c', ['__branch', 'a', 'b', 'c', '__created']), ['__created', 'a', 'b', 'c']);   // Submitted was dragged to the front
  const avail = ['__branch', 'a', 'b', 'c', '__created'];
  assert.deepStrictEqual(api.showCol(['__branch', 'a', 'c', '__created'], 'b', avail), ['__branch', 'a', 'b', 'c', '__created']);
  assert.deepStrictEqual(api.showCol(['a'], '__created', avail), ['a', '__created']);
  assert.deepStrictEqual(api.showCol(['c', 'a'], '__branch', avail), ['__branch', 'c', 'a']);
});
t('crc32 and column letters', () => {
  assert.strictEqual(api.crc32(Buffer.from('123456789')), 0xCBF43926);
  assert.deepStrictEqual([0, 25, 26, 27, 701, 702].map(api.xlsxColName), ['A', 'Z', 'AA', 'AB', 'ZZ', 'AAA']);
});
t('the Excel file is a zip any reader opens, and holds the text and the numbers', () => {
  const matrix = [['Name', 'الفرع', 'Score'], ['Ali & <Co> "x"', 'عبدون', 4.5], ['', 'line1\nline2', 7], ['\u0001bad', null, '007']];
  const buf = Buffer.concat(api.xlsxParts(matrix, 'Customer [Complaints]: 2026/12 and a very long name').map(p => Buffer.from(p.buffer || p, p.byteOffset || 0, p.byteLength)));
  if (process.argv[2]) fs.writeFileSync(process.argv[2], buf);
  // read it back the way an unzipper does: from the end record, through the central directory
  const eocd = buf.length - 22;
  assert.strictEqual(buf.readUInt32LE(eocd), 0x06054b50);
  const count = buf.readUInt16LE(eocd + 10); let p = buf.readUInt32LE(eocd + 16); const files = {};
  assert.strictEqual(count, 5);
  for (let i = 0; i < count; i++) {
    assert.strictEqual(buf.readUInt32LE(p), 0x02014b50);
    const size = buf.readUInt32LE(p + 20), nl = buf.readUInt16LE(p + 28), off = buf.readUInt32LE(p + 42);
    const name = buf.slice(p + 46, p + 46 + nl).toString('utf8');
    assert.strictEqual(buf.readUInt32LE(off), 0x04034b50);
    const data = buf.slice(off + 30 + nl, off + 30 + nl + size);
    assert.strictEqual(zlib.crc32 ? zlib.crc32(data) : api.crc32(data), buf.readUInt32LE(p + 16), 'crc of ' + name);
    files[name] = data.toString('utf8'); p += 46 + nl;
  }
  const sheet = files['xl/worksheets/sheet1.xml'];
  assert.ok(sheet.includes('<c r="A2" t="inlineStr"><is><t xml:space="preserve">Ali &amp; &lt;Co&gt; &quot;x&quot;</t></is></c>'));
  assert.ok(sheet.includes('عبدون') && sheet.includes('<c r="C2"><v>4.5</v></c>'));
  assert.ok(!sheet.includes('r="A3"') && !sheet.includes('\u0001'));           // empty cell left out, control character removed
  assert.ok(sheet.includes('<c r="C4" t="inlineStr"><is><t xml:space="preserve">007</t></is></c>'));   // text that looks like a number stays text
  assert.ok(files['xl/workbook.xml'].includes('<sheet name="Customer  Complaints   2026 12"'), files['xl/workbook.xml']);   // 31 at most, none of [ ] : * ? / \\
});
t('a number column gives Excel a number only when that is safe', () => {
  const col = [{ id: 'n', label: 'N', type: 'number' }, { id: 's', label: 'S', type: 'short_text' }];
  const cell = v => api.exportMatrix([{ data: { n: v, s: v } }], col)[1];
  assert.deepStrictEqual(cell('12.5'), [12.5, '12.5']);          // a text column never becomes a number
  assert.deepStrictEqual(cell('-3'), [-3, '-3']);
  assert.deepStrictEqual(cell('0'), [0, '0']);
  assert.deepStrictEqual(cell('0.75'), [0.75, '0.75']);
  assert.deepStrictEqual(cell('007')[0], '007');                 // leading zero: an ID
  assert.deepStrictEqual(cell('1234567890123456')[0], '1234567890123456');   // 16 digits: Excel would round it
  assert.deepStrictEqual(cell('12 JD')[0], '12 JD');
  assert.deepStrictEqual(cell(undefined), ['', '']);
});
t('the page offers both files and exports what the grid shows', () => {
  assert.ok(/label: "Excel \(\.xlsx\)"/.test(js) && /label: "CSV"/.test(js));
  assert.ok(!/exportCustomCsv/.test(js));
  assert.ok(/compareRows\(a, b, anyCol\)/.test(js) && /anyCol\.filter\(function \(c\) \{ return c\.id === customGroup\.id/.test(js));   // a hidden column still sorts and groups
  assert.strictEqual((js.match(/exportMenu\(/g) || []).length, 3);                // the function, Export, Export selected
});
console.log(n + ' grid column and Excel export tests passed');
