// The job form asks the name in four parts per language plus an email (hiring cycle, 2026-12),
// so a hire is never retyped into the cashier, BlkHR or Odoo. Run: node docs/tests/apply-name-parts.test.js
const fs = require("fs");
const path = require("path");
const assert = require("assert");
const vm = require("vm");

const page = fs.readFileSync(path.join(__dirname, "..", "..", "apply", "index.html"), "utf8").replace(/\r\n/g, "\n");  // Windows checkouts are CRLF
const dash = fs.readFileSync(path.join(__dirname, "..", "..", "index.html"), "utf8");
let n = 0;
function t(name, fn) { fn(); n++; }

const PARTS = ["first_name", "second_name", "third_name", "last_name"];
const IDS = PARTS.map((p) => p + "_en").concat(PARTS.map((p) => p + "_ar"));

t("all eight name boxes and the email are on the form, required", () => {
  IDS.concat(["email"]).forEach((id) => assert.ok(new RegExp('id="' + id + '"[^>]*required').test(page), id));
});
t("full_name stays (the one box outside Jordan), so anchors, drafts and old readers keep working", () => {
  assert.ok(/<div class="field" id="name-single">/.test(page) && /id="full_name"/.test(page));
  assert.strictEqual((page.match(/class="field jo-only"/g) || []).length, 4);
  assert.ok(/ANCHOR_IDS = \{ full_name: "full_name"/.test(page));
});
t("every part and the email are sent to submit_job_application", () => {
  // Jordan only (owner, 2026-12-02): the parts, email and national ID are sent for a Jordanian applicant
  IDS.concat(["email", "national_id"]).forEach((id) =>
    assert.ok(new RegExp(id + ': JO \\? val\\("' + id + '"\\)').test(page), id));
  assert.ok(/full_name: fullName,/.test(page) && /var fullName = JO \? joinedName\(NAME_EN\) : val\("full_name"\);/.test(page));
});

// Run the page's own helpers against a fake DOM.
const helpers = page.match(/  var NAME_EN = [\s\S]*?function joinedName[^\n]*\n/)[0];
const split = page.match(/    if \(nm\) \{\n[\s\S]*?\n    \}\n/)[0];
function sandbox(values) {
  const ctx = { document: { getElementById: (id) => ({ value: values[id] || "" }) } };
  vm.createContext(ctx);
  vm.runInContext("function val(id) { return document.getElementById(id).value.trim(); }\n" + helpers, ctx);
  return ctx;
}

t("an English box refuses Arabic and an Arabic box needs Arabic", () => {
  const c = sandbox({ first_name_en: "محمد", second_name_en: "Ali", first_name_ar: "Mohammad", second_name_ar: "علي" });
  assert.strictEqual(c.nameScriptOk("first_name_en"), false);
  assert.strictEqual(c.nameScriptOk("second_name_en"), true);
  assert.strictEqual(c.nameScriptOk("first_name_ar"), false);
  assert.strictEqual(c.nameScriptOk("second_name_ar"), true);
  assert.strictEqual(c.nameScriptOk("third_name_ar"), true); // empty is the required check's job
});
t("full_name is the English parts joined, the way BlkHR joins them", () => {
  const c = sandbox({ first_name_en: " Omar ", second_name_en: "Ali", third_name_en: "", last_name_en: "Haddad" });
  assert.strictEqual(c.joinedName(c.NAME_EN), "Omar Ali Haddad");
});
t("email check", () => {
  const c = sandbox({});
  assert.ok(c.EMAIL_RE.test("a.b@blk.jo"));
  assert.ok(!c.EMAIL_RE.test("a.b@blk") && !c.EMAIL_RE.test("a b@blk.jo"));
});
t("a name carried from Contact Us lands in the parts of its own language", () => {
  function carry(nm) {
    const c = sandbox({});
    c.nm = nm; c.out = {};
    vm.runInContext(split, c);
    return c.out;
  }
  assert.deepStrictEqual({ ...carry("Omar Ali Saleh Al Haddad") },
    { full_name: "Omar Ali Saleh Al Haddad", first_name_en: "Omar", last_name_en: "Haddad", second_name_en: "Ali", third_name_en: "Saleh Al" });
  assert.deepStrictEqual({ ...carry("عمر حداد") }, { full_name: "عمر حداد", first_name_ar: "عمر", last_name_ar: "حداد" });
  assert.deepStrictEqual({ ...carry("Omar") }, { full_name: "Omar", first_name_en: "Omar" });
});

t("dashboard edits the parts and rebuilds full_name from the English ones", () => {
  assert.ok(/upd\.full_name = JA_NAME_PARTS\.slice\(0, 4\)/.test(dash));
  assert.ok(/edRow\("Email", edText\("ed-email", a\.email\)\)/.test(dash));
  assert.ok(/function jaHasParts\(a\)/.test(dash));
});

console.log(n + " apply-name-parts tests passed");
