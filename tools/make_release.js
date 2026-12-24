// 生成分发包：复制项目文件，排除 .git / runtime / 临时文件。
// 与「设置 → 打包分发 → 一键清空（打包版）」配合使用：
//   1) 先在界面点「一键清空（打包版）」，清空浏览器数据与 data/seed.js（原分类会备份到 data/seed-backup/）
//   2) 再运行本脚本打包，密钥 feishu.config.json 会保留，对方打开后自动上传照常可用
//
// 用法（在项目目录）：
//   node tools/make_release.js                默认：保留密钥与当前 seed.js，不带 .git / runtime
//   node tools/make_release.js --with-runtime 一并带上 runtime\node.exe（对方无需联网下载 Node）
//   node tools/make_release.js --check        只做自检，不生成发布包
'use strict';
const fs = require('fs');
const path = require('path');

const ROOT = path.join(__dirname, '..');
const args = process.argv.slice(2);
const WITH_RUNTIME = args.includes('--with-runtime');
const CHECK_ONLY = args.includes('--check');

const projectName = path.basename(ROOT);
const outDir = path.join(path.dirname(ROOT), projectName + '_发布版');
const pkgDir = path.join(outDir, projectName);

// 白名单：只发布这些文件/目录
const INCLUDE_FILES = [
  'index.html', 'server.js', 'feishu.js', 'feishu.config.json',
  'app.core.js', 'app.pages.js', 'app.drill.js', 'app.ai.js', 'app.notes.js',
  'style.css', '启动.bat', '使用说明.txt'
];
const INCLUDE_DIRS = ['data', 'tools', 'vendor'];

// 目录内的排除项：不留 git、备份、临时文件
const SKIP_DIRS = new Set(['.git', 'seed-backup', 'node_modules', '.codebuddy', '.vscode', '.idea']);
const SKIP_NAMES = new Set(['.gitignore', '.DS_Store', 'Thumbs.db', 'desktop.ini']);
function skipFile(name) {
  if (SKIP_NAMES.has(name)) return true;
  if (/\.(zip|log|tmp|bak)$/i.test(name)) return true;
  if (/备份|backup/i.test(name)) return true;
  if (/^data[\\/]seed-backup/i.test(name)) return true;
  return false;
}

function stat(p) { try { return fs.statSync(p); } catch (e) { return null; } }

/* ---------------- 自检 ---------------- */
function readSeed() {
  try { return fs.readFileSync(path.join(ROOT, 'data', 'seed.js'), 'utf8'); } catch (e) { return ''; }
}
function readFeishu() {
  try { return JSON.parse(fs.readFileSync(path.join(ROOT, 'feishu.config.json'), 'utf8')); } catch (e) { return null; }
}

function runCheck() {
  const seed = readSeed();
  const m = seed.match(/"categories":\{([^}]*)\}/);
  const catCount = m && m[1].trim() ? (m[1].match(/"\d+"/g) || []).length : 0;
  const cfg = readFeishu();
  let backupFiles = [];
  try { backupFiles = fs.readdirSync(path.join(ROOT, 'data', 'seed-backup')).filter(n => /\.js$/.test(n)); }
  catch (e) { /* 无备份目录 */ }

  console.log('自检结果');
  console.log('  data/seed.js 商品分类数：' + catCount + (catCount ? '  ← 还没清空，请先在界面点「一键清空（打包版）」' : '  ✓ 已清空'));
  console.log('  密钥 feishu.config.json：' + (cfg ? ('已配置（appId ' + String(cfg.appId || '').slice(0, 8) + '...）← 会随包发给对方') : '未配置'));
  console.log('  data/seed-backup 备份数：' + backupFiles.length + (backupFiles.length ? '（不会打进发布包）' : ''));
  return { catCount, hasFeishu: !!cfg, backupFiles };
}
const report = runCheck();
if (CHECK_ONLY) process.exit(0);

if (report.catCount > 0) {
  console.log('');
  console.log('[提示] data/seed.js 里还有你的商品分类，打包会一起发出去。');
  console.log('       如果不希望带出去，先打开工具 → 设置 → 打包分发 → 一键清空（打包版），再重新运行本脚本。');
}

/* ---------------- 生成发布包 ---------------- */
fs.mkdirSync(outDir, { recursive: true });
if (stat(pkgDir)) {
  console.log('');
  console.log('清理旧发布包：' + pkgDir);
  fs.rmSync(pkgDir, { recursive: true, force: true });
}
fs.mkdirSync(pkgDir, { recursive: true });

const copied = [];
function copyOne(abs) {
  const rel = path.relative(ROOT, abs);
  if (skipFile(nameOf(rel))) return;
  const dest = path.join(pkgDir, rel);
  fs.mkdirSync(path.dirname(dest), { recursive: true });
  fs.copyFileSync(abs, dest);
  copied.push(rel);
}
function nameOf(rel) { return String(rel).split(/[\\/]/).pop(); }
function copyDir(absDir) {
  const st = stat(absDir);
  if (!st || !st.isDirectory()) return;
  for (const name of fs.readdirSync(absDir)) {
    if (SKIP_DIRS.has(name) || skipFile(name)) continue;
    const abs = path.join(absDir, name);
    const s = stat(abs);
    if (s && s.isDirectory()) copyDir(abs);
    else if (s && s.isFile()) copyOne(abs);
  }
}

for (const f of INCLUDE_FILES) {
  const abs = path.join(ROOT, f);
  if (stat(abs)) copyOne(abs);
  else console.warn('缺少文件（已跳过）：' + f);
}
for (const d of INCLUDE_DIRS) copyDir(path.join(ROOT, d));
if (WITH_RUNTIME) {
  const rt = path.join(ROOT, 'runtime');
  const st = stat(rt);
  if (st && st.isDirectory()) {
    for (const name of fs.readdirSync(rt)) {
      if (skipFile(name)) continue;
      const abs = path.join(rt, name);
      const s = stat(abs);
      if (s && s.isFile()) copyOne(abs);
    }
  } else {
    console.warn('未找到 runtime 目录，本次发布包不含便携 Node.js');
  }
}

/* ---------------- 输出结果 ---------------- */
let files = 0, bytes = 0;
(function walk(dir) {
  for (const name of fs.readdirSync(dir)) {
    const abs = path.join(dir, name);
    const s = stat(abs);
    if (s && s.isDirectory()) walk(abs);
    else if (s) { files++; bytes += s.size; }
  }
})(pkgDir);

console.log('');
console.log('发布包已生成：' + pkgDir);
console.log('文件数：' + files + '，体积：' + (bytes / 1024).toFixed(1) + ' KB');
console.log('报表数据：不含（报表/店铺/记事本都在浏览器本地存储里，不在文件夹中）');
console.log('密钥：' + (report.hasFeishu ? '已保留（对方可自动上传到你配置的云端）' : '未配置'));
console.log('内置分类：' + (report.catCount ? ('已保留 ' + report.catCount + ' 个（含你的商品ID）') : '空白'));
console.log('git 历史 / seed-backup：已排除');
console.log('便携 Node.js：' + (WITH_RUNTIME ? '已附带' : '未附带（对方首次启动自动下载）'));
