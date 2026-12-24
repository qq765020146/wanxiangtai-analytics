// 生成 data/seed.js：只包含《产品名称ID对照表》的商品分类映射，不含报表数据。
// 用法：node tools/build_seed.js "E:\path\产品名称ID对照表.xlsx"
const fs = require('fs');
const path = require('path');
const XLSX = require(path.join(__dirname, '..', 'vendor', 'xlsx.full.min.js'));

const src = process.argv[2];
if (!src) {
  console.error('用法：node tools/build_seed.js <产品名称ID对照表.xlsx>');
  process.exit(1);
}
if (!fs.existsSync(src)) {
  console.error('找不到文件：' + src);
  process.exit(1);
}

const OUT = path.join(__dirname, '..', 'data', 'seed.js');
const wb = XLSX.read(fs.readFileSync(src), { type: 'buffer' });
const sheet = wb.Sheets[wb.SheetNames[0]];
const rows = XLSX.utils.sheet_to_json(sheet, { defval: '' });
if (!rows.length) {
  console.error('表格里没有数据行');
  process.exit(1);
}
if (!('主体ID' in rows[0]) || !('商品种类' in rows[0])) {
  console.error('表头需要包含「主体ID」和「商品种类」，当前表头：' + Object.keys(rows[0]).join(', '));
  process.exit(1);
}

const categories = {};
const kinds = new Set();
for (const r of rows) {
  let id = r['主体ID'];
  if (id === undefined || id === null) continue;
  id = String(id).trim().replace(/\.0+$/, '');
  if (!id) continue;
  const kind = String(r['商品种类'] || '').trim() || '未分类';
  categories[id] = kind;
  kinds.add(kind);
}

const seed = {
  v: 1,
  created: new Date().toISOString().slice(0, 10),
  dates: [], scenes: [], subjects: [], plans: [], units: [],
  categories, kinds: [...kinds],
  rows: [], files: [], attachments: []
};

fs.mkdirSync(path.dirname(OUT), { recursive: true });
fs.writeFileSync(OUT, 'window.WXT_SEED=' + JSON.stringify(seed) + ';', 'utf8');
console.log('categories:', Object.keys(categories).length, '| kinds:', kinds.size,
  '| seed size:', (fs.statSync(OUT).size / 1024).toFixed(1) + 'KB');
