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
const divider = `${newline}${newline}---${newline}${newline}`;
const sections = readme.split(/\r?\n\r?\n---\r?\n\r?\n/);
const englishStatusPattern = /^\*\*Active Development\*\* · \*\*Current development version (\d+\.\d+\.\d+)\*\* · \*\*Last updated (\d{4}-\d{2}-\d{2})\*\*$/m;
const chineseStatusPattern = /^\*\*持续开发\*\* · \*\*当前开发版 (\d+\.\d+\.\d+)\*\* · \*\*最新更新 (\d{4}-\d{2}-\d{2})\*\*$/m;
const entryPattern = /^- \*\*(\d+\.\d+\.\d+) · (\d{4}-\d{2}-\d{2})\*\* (\S.*)$/;

if (typeof version !== 'string' || !/^\d+\.\d+\.\d+$/.test(version)) {
  fail('src/manifest.json 的开发版号应采用三段数字。');
}
if (sections.length !== 2) {
  fail('README 应以水平分割线分隔英文版和中文版。');
}
const english = readSection(sections[0], englishStatusPattern, 'Recent updates');
const chinese = readSection(sections[1], chineseStatusPattern, '最近更新');
const { entries, status } = english;
const [, latestVersion, latestDate] = entries[0];
if (status[1] !== latestVersion || status[2] !== latestDate ||
    chinese.status[1] !== latestVersion || chinese.status[2] !== latestDate) {
  fail('两版的持续开发状态应与首条更新的版本和日期一致。');
}
if (entries.some((entry, index) => {
  const corresponding = chinese.entries[index];
  const older = entries[index + 1];
  return entry[1] !== corresponding[1] || entry[2] !== corresponding[2] ||
    (older && (entry[2] < older[2] || !newerVersion(entry[1], older[1])));
})) {
  fail('两版更新记录的版本和日期应一致，并按日期及版本倒序排列。');
}

if (checking) {
  if (version !== latestVersion) fail(`README 开发版 ${latestVersion} 与清单版本 ${version} 不一致。`);
  console.log(`README 两版已核对：开发版 ${version}，最新更新 ${latestDate}，各三条记录。`);
} else {
  if (!validDate(date) || !validSummary(englishSummary) || !validSummary(chineseSummary)) {
    fail('请输入实际更新日期，并分别提供单行英文摘要和中文摘要。');
  }
  const englishEntry = `- **${version} · ${date}** ${englishSummary.trim()}`;
  const chineseEntry = `- **${version} · ${date}** ${chineseSummary.trim()}`;
  if (englishEntry === english.lines[0] && chineseEntry === chinese.lines[0]) {
    console.log(`开发版 ${version} 的记录已存在。`);
  } else {
    if (!newerVersion(version, latestVersion) || date < latestDate) {
      fail('新记录的开发版号应递增，更新日期应等于或晚于当前记录。');
    }
    const englishStatus = `**Active Development** · **Current development version ${version}** · **Last updated ${date}**`;
    const chineseStatus = `**持续开发** · **当前开发版 ${version}** · **最新更新 ${date}**`;
    const updatedEnglish = updateSection(english, englishStatus, englishEntry);
    const updatedChinese = updateSection(chinese, chineseStatus, chineseEntry);
    writeFileSync(readmePath, updatedEnglish + divider + updatedChinese, 'utf8');
    console.log(`README 两版已更新至开发版 ${version}。`);
  }
}

function readSection(body, statusPattern, historyTitle) {
  const historyPattern = new RegExp(`(^### ${historyTitle}\\r?\\n\\r?\\n)([\\s\\S]*?)(?=\\r?\\n\\r?\\n)`, 'm');
  const status = body.match(statusPattern);
  const lines = body.match(historyPattern)?.[2].split(/\r?\n/);
  const entries = lines?.map((line) => line.match(entryPattern));
  if (!status || entries?.length !== 3 || entries.some((entry) => !entry || !validDate(entry[2]) || !validSummary(entry[3]))) {
    fail(`README 的「${historyTitle}」所在版本须有持续开发状态和三条有效的更新。`);
  }
  return { body, statusPattern, historyPattern, status, lines, entries };
}

function updateSection(section, status, entry) {
  const history = [entry, ...section.lines.slice(0, 2)].join(newline);
  return section.body
    .replace(section.statusPattern, () => status)
    .replace(section.historyPattern, (_, heading) => heading + history);
}

function validSummary(value) {
  return value.trim() && !/[\r\n\u2028\u2029]|<\/?(?:sub|sup|small|font)\b|<[^>]*\bstyle\s*=/i.test(value);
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
