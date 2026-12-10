/**
 * 香港电台第一台 节目重温抓取
 *
 * 在境外服务器（GitHub Actions）上用真实浏览器打开节目页，
 * 反复点"更多"把历史集数翻出来，合并进 data.json，并生成 index.html。
 *
 * 本地也能跑，但本地打不开 rthk.hk，实际请放在 GitHub Actions 里运行。
 */

const { chromium } = require('playwright');
const fs = require('fs');
const path = require('path');

// 想加节目就往这里加
const PROGRAMMES = [
  {
    id: 'healthpedia',
    name: '精灵一点',
    url: 'https://www.rthk.hk/radio/radio1/programme/healthpedia',
  },
  {
    id: 'Free_as_the_wind',
    name: '讲东讲西',
    url: 'https://www.rthk.hk/radio/radio1/programme/Free_as_the_wind',
  },
];

// 翻到这个日期就停（想抓更早的改这里）
const STOP_DATE = new Date('2026-01-01T00:00:00Z');

// 最多点多少次"更多"，防止死循环
const MAX_CLICKS = 90;

const DATA_FILE = path.join(__dirname, 'data.json');
const HTML_FILE = path.join(__dirname, 'index.html');

function parseDate(text) {
  const m = /(\d{2})\/(\d{2})\/(\d{4})/.exec(text || '');
  if (!m) return null;
  return new Date(Date.UTC(Number(m[3]), Number(m[2]) - 1, Number(m[1])));
}

function log(...args) {
  console.log(new Date().toISOString(), ...args);
}

async function collectFromPage(page) {
  return page.evaluate(() => {
    const blocks = Array.from(document.querySelectorAll('div.radCatBlock'));
    return blocks
      .map((el) => {
        const date = (el.querySelector('.catBlockDate') || {}).innerText || '';
        const title = (el.querySelector('.radCatTit') || {}).innerText || '';
        const ep = el.querySelector('[data-episode]');
        return {
          date: date.trim(),
          title: title.trim(),
          episodeId: ep ? ep.getAttribute('data-episode') : '',
        };
      })
      .filter((x) => /\d{2}\/\d{2}\/\d{4}/.test(x.date) && x.title);
  });
}

async function scrapeProgramme(browser, prog) {
  const page = await browser.newPage({
    locale: 'zh-HK',
    userAgent:
      'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
    viewport: { width: 1440, height: 900 },
  });

  log(`打开 ${prog.name}：${prog.url}`);
  await page.goto(prog.url, { waitUntil: 'domcontentloaded', timeout: 90000 });
  await page.waitForTimeout(4000);

  // 关掉可能挡住的浮层（弹窗/评分框）
  try {
    await page.keyboard.press('Escape');
    await page.evaluate(() => {
      document.querySelectorAll('[class*="close"],[class*="popup"]').forEach((el) => {
        try { el.click(); } catch (e) {}
      });
    });
  } catch (e) {}

  let prevCount = 0;
  let stagnant = 0;
  let clicks = 0;

  for (let i = 0; i < MAX_CLICKS; i++) {
    const count = await page.evaluate(
      () => document.querySelectorAll('div.radCatBlock').length
    );

    if (count === prevCount) {
      stagnant++;
      if (stagnant >= 4) {
        log(`  连续 ${stagnant} 次没有新增，停止翻页`);
        break;
      }
    } else {
      stagnant = 0;
      log(`  已加载 ${count} 条`);
    }
    prevCount = count;

    const clicked = await page.evaluate(() => {
      const a = document.querySelector('a[data-nextpage]');
      if (!a) return false;
      a.scrollIntoView({ block: 'center' });
      a.click();
      return true;
    });

    if (!clicked) {
      log('  没有"更多"按钮了，停止');
      break;
    }

    clicks++;
    await page.waitForTimeout(2600);

    const earliestText = await page.evaluate(() => {
      const d = document.querySelectorAll('.catBlockDate');
      return d.length ? d[d.length - 1].innerText.trim() : '';
    });
    const earliest = parseDate(earliestText);
    if (earliest && earliest <= STOP_DATE) {
      log(`  已经翻到 ${earliestText}，够了`);
      break;
    }
  }

  const items = await collectFromPage(page);
  await page.close();

  log(`  ${prog.name} 本次取到 ${items.length} 条（点了 ${clicks} 次更多）`);
  return items;
}

function sortDesc(rows) {
  return rows.sort((a, b) => {
    const da = parseDate(a.date);
    const db = parseDate(b.date);
    return (db ? db.getTime() : 0) - (da ? da.getTime() : 0);
  });
}

async function main() {
  let store = {};
  if (fs.existsSync(DATA_FILE)) {
    try {
      store = JSON.parse(fs.readFileSync(DATA_FILE, 'utf8'));
    } catch (e) {
      log('旧数据读不出来，重新开始', e.message);
      store = {};
    }
  }

  const browser = await chromium.launch({
    args: ['--no-sandbox', '--disable-dev-shm-usage'],
  });

  for (const prog of PROGRAMMES) {
    try {
      const fresh = await scrapeProgramme(browser, prog);
      const old = Array.isArray(store[prog.id]) ? store[prog.id] : [];

      const seen = new Map();
      for (const row of [...old, ...fresh]) {
        const key = `${row.date}|${row.title}`;
        if (!seen.has(key)) {
          seen.set(key, {
            date: row.date,
            title: row.title,
            detail: row.detail || '',
            episodeId: row.episodeId || '',
          });
        }
      }
      const merged = sortDesc(Array.from(seen.values()));
      store[prog.id] = merged;
      log(`  ${prog.name} 合并后累计 ${merged.length} 条`);
    } catch (err) {
      log(`  ${prog.name} 抓取失败：${err.message}`);
    }
  }

  await browser.close();

  fs.writeFileSync(DATA_FILE, JSON.stringify(store, null, 2), 'utf8');

  // 生成网页
  const payload = [];
  for (const prog of PROGRAMMES) {
    const rows = store[prog.id] || [];
    for (const r of rows) {
      payload.push({
        prog: prog.name,
        id: prog.id,
        date: r.date,
        title: r.title,
        detail: r.detail || '',
      });
    }
  }

  const templatePath = path.join(__dirname, 'template.html');
  const template = fs.readFileSync(templatePath, 'utf8');
  const html = template.replace('__DATA__', JSON.stringify(payload));
  fs.writeFileSync(HTML_FILE, html, 'utf8');

  log(`完成：共 ${payload.length} 条`);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});