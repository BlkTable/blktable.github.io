// Older forms keep both languages in one label. The public form shows them Arabic first
// without changing the stored label (alerts and saved views name questions by it).
const fs = require('fs'), assert = require('assert');
const PUB = fs.readFileSync('f/index.html', 'utf8');
const src = /  function splitLabel\(label\) \{[\s\S]*?\n  \}/.exec(PUB.replace(/\r\n/g, '\n'));
assert(src, 'splitLabel not found in f/index.html');
const splitLabel = eval('(' + src[0].trim() + ')');
const same = (a, b) => assert.deepStrictEqual(a, b);
same(splitLabel('Customer Name - اسم العميل'), { en: 'Customer Name', ar: 'اسم العميل' });
same(splitLabel('What was the order? شو كان الطلب؟'), { en: 'What was the order?', ar: 'شو كان الطلب؟' });
same(splitLabel('Branch - الفرع'), { en: 'Branch', ar: 'الفرع' });
same(splitLabel('الفرع / Branch'), { ar: 'الفرع', en: 'Branch' });
same(splitLabel('Order No. رقم الطلب'), { en: 'Order No.', ar: 'رقم الطلب' });
same(splitLabel('اذا عندك صورة ارفعها'), null);          // one language: nothing to reorder
same(splitLabel('Customer Name'), null);
same(splitLabel('BLK طلب BLK'), null);                    // switches twice: left as written
same(splitLabel(''), null);
console.log('9 label-split tests passed');
