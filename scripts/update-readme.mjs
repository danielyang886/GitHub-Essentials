import { readFileSync, writeFileSync } from 'node:fs';

const [mode, date, englishSummary, chineseSummary, ...extra] = process.argv.slice(2);
const checking = mode === '--check' && date === undefined;
const updating = mode === '--update' && date && englishSummary?.trim() && chineseSummary?.trim() && !extra.length;
if (!checking && !updating) {
  fail('用法：node scripts/update-readme.mjs --check 或 --update YYYY-MM-DD "英文摘要" "中文翻译"');
}

const readmePath = new URL('../README.md', import.meta.url);
const manifestPath = new URL('../src/manifest.json', import.meta.url);
const { version } = JSON.parse(readFileSync(manifestPath, 'utf8'));
const readme = readFileSync(readmePath, 'utf8');
const newline = readme.includes('\r\n') ? '\r\n' : '\n';
const statusPattern = /^\*\*Active Development\*\* · \*\*Current development version (\d+\.\d+\.\d+)\*\* · \*\*Last updated (\d{4}-\d{2}-\d{2})\*\* <sub>持续开发 · 当前开发版 \1 · 最新更新 \2<\/sub>$/m;
const historyPattern = /(^### Recent updates <sub>最近更新<\/sub>\r?\n\r?\n)([\s\S]*?)(?=\r?\n\r?\n\[View commit history\])/m;
const entryPattern = /^- \*\*(\d+\.\d+\.\d+) · (\d{4}-\d{2}-\d{2})\*\* (\S.*?) <sub>(\S.*?)<\/sub>$/;
const status = readme.match(statusPattern);
const lines = readme.match(historyPattern)?.[2].split(/\r?\n/);
const entries = lines?.map((line) => line.match(entryPattern));

if (typeof version !== 'string' || !/^\d+\.\d+\.\d+$/.test(version)) {
  fail('src/manifest.json 的开发版号应采用三段数字。');
}
if (!status || entries?.length !== 3 || entries.some((entry) => !entry || !validDate(entry[2]) || !validSummary(entry[3]) || !validSummary(entry[4]))) {
  fail('README 必须包含双语持续开发状态和三条有效的双语更新。');
}
const [, latestVersion, latestDate] = entries[0];
if (status[1] !== latestVersion || status[2] !== latestDate || entries.some((entry, index) => {
  const older = entries[index + 1];
  return older && (entry[2] < older[2] || !newerVersion(entry[1], older[1]));
})) {
  fail('README 首屏应和首条更新一致，更新记录应按日期及版本倒序排列。');
}

if (checking) {
  if (version !== latestVersion) fail(`README 开发版 ${latestVersion} 与清单版本 ${version} 不一致。`);
  console.log(`README 已核对：开发版 ${version}，最新更新 ${latestDate}，共三条记录。`);
} else {
  if (!validDate(date) || !validSummary(englishSummary) || !validSummary(chineseSummary)) {
    fail('请输入实际更新日期和单行英中摘要，摘要内无需添加 <sub> 标签。');
  }
  const newEntry = `- **${version} · ${date}** ${englishSummary.trim()} <sub>${chineseSummary.trim()}</sub>`;
  if (newEntry === lines[0]) {
    console.log(`开发版 ${version} 的记录已存在。`);
  } else {
    if (!newerVersion(version, latestVersion) || date < latestDate) {
      fail('新记录的开发版号应递增，更新日期应等于或晚于当前记录。');
    }
    const newStatus = `**Active Development** · **Current development version ${version}** · **Last updated ${date}** <sub>持续开发 · 当前开发版 ${version} · 最新更新 ${date}</sub>`;
    const newHistory = [newEntry, ...lines.slice(0, 2)].join(newline);
    const updatedReadme = readme
      .replace(statusPattern, () => newStatus)
      .replace(historyPattern, (_, heading) => heading + newHistory);
    writeFileSync(readmePath, updatedReadme, 'utf8');
    console.log(`README 已更新至开发版 ${version}。`);
  }
}

function validSummary(value) {
  return value.trim() && !/[\r\n\u2028\u2029]|<\/?sub\b/i.test(value);
}

function validDate(value) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const utcDate = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(utcDate.getTime()) && utcDate.toISOString().startsWith(value);
}

function newerVersion(candidate, previous) {
  const previousParts = previous.split('.').map(Number);
  const firstDifference = candidate.split('.').map((part, index) => Number(part) - previousParts[index]).find(Boolean);
  return firstDifference > 0;
}

function fail(message) {
  console.error(message);
  process.exit(1);
}
