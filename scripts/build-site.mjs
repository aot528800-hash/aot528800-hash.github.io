/**
 * 静态站点生成器
 * 把 App 里的政策数据渲染成一个可直接托管到 GitHub Pages 的网站。
 *
 * 运行：npm run build:site
 * 输出：site/
 */
import { copyFileSync, existsSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs'
import { dirname } from 'node:path'
import { join } from 'node:path'
import { marked } from 'marked'
import { annualSchedule, policyCategories as originalPolicies } from '../src/data/policies.js'
import { webPolicies, policyReview, OFFICIAL_SOURCES } from '../src/data/policy-review.js'
const policyCategories = webPolicies(originalPolicies)
import { relatedPolicies, relationReason, searchPolicies, SEARCH_INTENTS } from '../src/lib/policy.js'
import { COLUMN_META } from './column-data.mjs'

marked.setOptions({ gfm: true, breaks: true })

// 专栏正文（由 H:\专栏 的 15 份 docx 抽出，见 src/data/column.json）
const COLUMN_DOCS = JSON.parse(readFileSync('src/data/column.json', 'utf8'))

// 资助中心业务数据（由 学生资助管理中心业务全景总表.xlsx 导出）
const CENTER = JSON.parse(readFileSync('src/data/center.json', 'utf8'))
const CENTER_KEYS = Object.keys(CENTER)
const [BIZ_LIST, BIZ_DIST, BIZ_RHYTHM, BIZ_ARCHIVE, BIZ_RISK] = CENTER_KEYS.map((k) => CENTER[k])

const OUT = 'site'
// 社交预览封面：1200×630，微信/微博/Twitter 转发时显示，源文件在 assets/og-cover.png
const OG_COVER = '/assets/og-cover.png'
const SITE = {
  name: 'CQPUE资助政策',
  tagline: '把学生资助政策讲清楚',
  desc: '重庆工程职业技术大学学生资助政策的结构化整理：21 个资助项目，含资格条件、办理流程、时间节点与材料清单。',
  author: '周泽维',
  phone: '',  // 2026-11-16 移除：本人私人手机号不得公开
  updated: '2026 年 10 月 24 日',
  overridesNote: true,
  verified: '2026 年 10 月 24 日',
  verifiedShort: '2026-10-24',
  reviewBy: '2027 年 9 月',
  // 部署到 GitHub Pages 后把这里改成实际地址，例如 https://用户名.github.io/仓库名
  url: 'https://aot528800-hash.github.io',
  wechat: {
    id: '停不下来的独行侠',
    // 把二维码图片放进 assets/wechat/ 即可自动出现在网页上
    // 文件名含 dev / 开发 的标为「加我微信」，含 mp / 公众号 的标为「公众号」
    dir: 'assets/wechat',
  },
  ima: {
    // IMA 知识库二维码：放进 assets/ima/ 即可自动出现在首页「资料库」区块
    dir: 'assets/ima',
    title: '大学生资助数据库',
    // 已收录高校数量：填准确数字后自动显示「已收录 N 所高校」；留 0 则显示「上百所高校」
    schools: '100+',
    hint: '微信扫码加入',
  },
  numcheck: {
    version: '1.3.1',
    size: '43.4 MB',
    platform: 'Windows 10 / 11（64 位）',
    // 2026-11-18 起主通道改为本站同源（downloads/ 由构建脚本从仓库根 downloads/ 复制），
    // 不再依赖 release-assets.githubusercontent.com —— 那个域名在部分网络下连不上，是「下载不了」的主因。
    file: 'numcheck-1.3.1-portable.zip',
    url: 'https://github.com/aot528800-hash/aot528800-hash.github.io/releases/latest/download/numcheck-1.3.1-portable.zip',
    sha256: '4F0EBF473C30B535DC1C3CD91988E3550CBE423E7FD7A42473339A073E3B9A49',
    updated: '2026-11-10',
  },
  apk: {
    version: '0.3.3',
    versionCode: 15,
    size: '3.1 MB',
    platform: 'Android 7.0 及以上',
    file: 'cqpue-aid.apk',
    url: 'https://github.com/aot528800-hash/aot528800-hash.github.io/releases/latest/download/cqpue-aid.apk',
    sha256: '711085978F95CFFB22CA0A78288DF0A600AD8DE9B3785D918EFF259E7E2DD28E',
    contact: '',  // 2026-11-16 移除：同上
  },
}

// 知识库展示用常量
const IMA_NAME = SITE.ima.title
const IMA_SCHOOLS = SITE.ima.schools ? `${SITE.ima.schools}所` : '上百所'
const IMA_STAT = `已收录 ${SITE.ima.schools || '100+'} 所高校`

const esc = (s) =>
  String(s ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')

const byId = (id) => policyCategories.find((p) => p.id === id)

// 学生碰不到的门类：资金与发放管理、监督核查、系统与数据、综合事务
const INTERNAL_CAT = /^[七八九十]、/

// 资助中心全年节奏（业务总表第 3 页）
const RHYTHM_ROWS = BIZ_RHYTHM.slice(2).filter((r) => r[0] && !String(r[0]).startsWith('说明'))

// 学生接触不到的业务数（七八九十 四个门类）
const BIZ_ROWS_ALL = BIZ_LIST.slice(2).filter((r) => r[0] && !String(r[0]).startsWith('说明'))
const INTERNAL_BIZ_COUNT = BIZ_ROWS_ALL.filter((r) => /^[七八九十]、/.test(r[1])).length
const VISIBLE_BIZ_COUNT = BIZ_ROWS_ALL.length - INTERNAL_BIZ_COUNT

// 从「9月-10月」「7月、10月」「暑期」这类标签里取出月份
function monthsOf(label) {
  const text = String(label)
  if (/暑期|暑假/.test(text) && !/\d/.test(text)) return [7, 8]
  return [...new Set([...text.matchAll(/(\d{1,2})/g)].map((m) => Number(m[1])).filter((n) => n >= 1 && n <= 12))]
}

// 学年视图：9 月 → 次年 8 月
const MONTH_ORDER = [9, 10, 11, 12, 1, 2, 3, 4, 5, 6, 7, 8]

// 从 21 条审批链里抽出资助中心自己要做的步骤（学生看不到的那部分）
// 发放方式与时间，依据《重庆工程职业技术学院学生资助政策汇编》原文
const PAYOUT = [
  { name: '国家奖学金', method: '一次性', when: '每年 12 月 31 日前', basis: '教财函〔2019〕105号 第九条' },
  { name: '国家励志奖学金', method: '一次性', when: '每年 12 月 31 日前', basis: '财教〔2024〕181号 第十一条' },
  { name: '国家助学金', method: '按月', when: '一学年按 10 个月计，11 月起发放', basis: '财教〔2024〕181号 第十条' },
  { name: '退役士兵国家助学金', method: '按月', when: '按月发放', basis: '财教〔2021〕310号' },
  { name: '勤工助学', method: '按月', when: '每月底报送考核表，5 个工作日内审核后发放', basis: '勤工助学管理办法' },
  { name: '校长荣誉奖学金', method: '一次性', when: '评审结束后发放', basis: '校长荣誉奖学金管理办法' },
  { name: '学习综合奖学金', method: '一次性', when: '学院上报、学生处复核后发放', basis: '学习综合奖学金管理办法' },
  { name: '学习优胜奖学金', method: '一次性', when: '学院上报、学生处复核后发放', basis: '学习单项奖学金管理办法' },
  { name: '学习进步奖学金', method: '一次性', when: '学院上报、学生处复核后发放', basis: '学习单项奖学金管理办法' },
  { name: '交换生专项奖学金', method: '一次性', when: '完成交流并考核合格后发放', basis: '学习单项奖学金管理办法' },
  { name: '筑梦奖学金', method: '一次性', when: '评审公示后发放', basis: '捐资方协议' },
  { name: '学费减免', method: '减免', when: '缴费时直接减免', basis: '学费减免实施办法' },
  { name: '退役复学学费减免', method: '减免', when: '复学后办理冲缴', basis: '财教〔2021〕310号附7' },
  { name: '应征入伍学费补偿 / 贷款代偿', method: '一次性', when: '11 月集中办理后发放', basis: '财教〔2021〕310号附7' },
  { name: '基层就业学费补偿贷款代偿', method: '一次性', when: '审核通过后发放', basis: '财教〔2021〕310号附8' },
  { name: '新生困难补助', method: '一次性', when: '公示审批后发放', basis: '学费减免及新生困难补助实施办法' },
  { name: '临时困难补助', method: '一次性', when: '受理审核后发放', basis: '临时困难补助管理办法' },
  { name: '绿色通道', method: '缓缴', when: '报到当天办理，先入学后补缴', basis: '绿色通道规定' },
  { name: '生源地信用助学贷款', method: '银行发放', when: '经办银行直接划付学校', basis: '生源地贷款政策' },
]

const CENTER_ROLE = /中心|学生处/
const CENTER_ACTIONS = [] // { month, policy, title, desc }
for (const p of policyCategories) {
  const centerSteps = []
  for (const lvl of p.approvalChain || []) {
    if (!CENTER_ROLE.test(lvl.role || '')) continue
    for (const st of lvl.steps || []) centerSteps.push({ title: st.title, desc: st.desc || '' })
  }
  if (!centerSteps.length) continue
  const months = new Set()
  for (const t of p.timeline || []) for (const m of monthsOf(t.month)) months.add(m)
  for (const m of months) {
    for (const st of centerSteps) CENTER_ACTIONS.push({ month: m, policy: p.title, title: st.title, desc: st.desc })
  }
}
const CENTER_ACTION_TOTAL = CENTER_ACTIONS.length
const CENTER_ACTION_DISTINCT = new Set(CENTER_ACTIONS.map((a) => a.title)).size

function buildYearSchedule() {
  const map = new Map(MONTH_ORDER.map((m) => [m, { month: m, student: [], staff: [], projects: [] }]))
  for (const s of annualSchedule) {
    for (const m of monthsOf(s.month)) {
      map.get(m)?.student.push(
        ...s.events.map((e) => {
          const d = String(e.desc || '').trim()
          // 只有表情符号的说明（如「⚠️」）不单独占一行
          const usable = /[\w\u4e00-\u9fa5]/.test(d) ? d : ''
          return { title: e.title, desc: usable }
        }),
      )
    }
  }
  for (const r of RHYTHM_ROWS) {
    for (const m of monthsOf(r[0])) {
      map.get(m)?.staff.push({ task: r[1], note: r[3] || r[2] || '', kind: 'task' })
    }
  }
  // 本月在办项目（时间线里有该月的项目）
  for (const p of policyCategories) {
    const months = new Set()
    for (const t of p.timeline || []) for (const m of monthsOf(t.month)) months.add(m)
    for (const m of months) {
      const bucket = map.get(m)
      if (!bucket) continue
      bucket.projects = bucket.projects || []
      if (!bucket.projects.includes(p.title)) bucket.projects.push(p.title)
    }
  }
  return MONTH_ORDER.map((m) => {
    const d = map.get(m)
    return { ...d, total: d.student.length + d.staff.length }
  })
}

// 覆盖后重新计算分类，避免首页统计与卡片分组不一致
const CN_COUNT = policyCategories.filter((p) => p.tag === '国家政策').length
const SCH_COUNT = policyCategories.filter((p) => p.tag === '校内政策').length
const SOC_COUNT = policyCategories.filter((p) => p.tag === '社会捐资').length

/* ------------------------------------------------------------------ 信息架构 */

const GROUPS = [
  {
    title: '国家政策',
    desc: '中央与地方财政出资，覆盖奖、助、贷、补、免',
    items: policyCategories.filter((p) => p.tag === '国家政策'),
  },
  {
    title: '校内政策',
    desc: '学校自筹资金设立，按学年与学期评定。其中学习单项奖学金包含学习优胜、学习进步、交换生专项三项，已分别列出。',
    items: policyCategories.filter((p) => p.tag === '校内政策'),
  },
  {
    title: '社会捐资',
    desc: '由企业或基金会捐资设立、学校组织评审，非财政拨款。标准与名额以捐资方当年协议和学校通知为准。',
    items: policyCategories.filter((p) => p.tag === '社会捐资'),
  },
]

const MINDMAP = [
  {
    label: '国家政策',
    color: '#2f6b4f',
    groups: [
      { label: '奖优', ids: ['national-scholarship', 'encouragement-scholarship'] },
      { label: '助困', ids: ['national-grant'] },
      { label: '助学贷款', ids: ['student-loan'] },
      { label: '服兵役', ids: ['military-compensation', 'military-tuition-waiver', 'military-grant'] },
      { label: '基层就业', ids: ['grassroots-compensation'] },
      { label: '入学与认定', ids: ['green-channel', 'difficulty-assessment'] },
    ],
  },
  {
    label: '校内政策',
    color: '#8a6d2f',
    groups: [
      { label: '奖学金', ids: ['president-honor', 'comprehensive-scholarship', 'excellence-scholarship', 'progress-scholarship', 'exchange-scholarship'] },
      { label: '减免与补助', ids: ['tuition-waiver', 'freshman-subsidy', 'temporary-subsidy', 'holiday-subsidy'] },
      { label: '勤工助学', ids: ['work-study'] },
    ],
  },
  {
    label: '社会捐资',
    color: '#b7791f',
    groups: [{ label: '基金会项目', ids: ['zhumeng-scholarship'] }],
  },
]

const FLOW = [
  { t: '学生提交申请', d: '学工系统线上填表，无需开具任何证明' },
  { t: '班级民主评议', d: '评议小组按条件排序，名单班级公示' },
  { t: '学院审核公示', d: '学院资助工作组审核，公示不少于 3 日' },
  { t: '学校审定公示', d: '资助中心复核，全校公示不少于 5 个工作日' },
  { t: '资金发放', d: '按月或一次性转入学生本人银行卡' },
]

/* ------------------------------------------------------------------ 样式 */

const CSS = readFileSync('assets/site.css', 'utf8')

/* ------------------------------------------------------------------ 交互脚本 */

const SITE_JS = `(function () {
  document.addEventListener('click', (e) => {
    const btn = e.target.closest('[data-action="print"]')
    if (btn) { e.preventDefault(); window.print() }
  })
  var reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  /* 搜索：与 App 共用纯函数及别名，数据只来自公开政策。 */
  var q = document.getElementById('q');
  if (q) {
    var clear = document.getElementById('qclear');
    var cards = [].slice.call(document.querySelectorAll('#results .card'));
    var groups = [].slice.call(document.querySelectorAll('#results .group-block'));
    var none = document.getElementById('noresult');
    var records = cards.map(function (c) { return JSON.parse(c.dataset.search); });
    var status = document.getElementById('search-status');
    var resultsHeading = document.getElementById('policy-results-heading');
    var resultsIntro = document.getElementById('policy-results-intro');
    var originalHeading = resultsHeading.textContent, originalIntro=resultsIntro.textContent;
    groups.forEach(function(g,i){g.querySelectorAll('.card').forEach(function(c){c.dataset.groupIndex=i;});});
    var SEARCH_INTENTS = ${JSON.stringify(SEARCH_INTENTS)};
    var searchPolicies = ${searchPolicies.toString()};

    function run() {
      var v = (q.value || '').trim();
      var rankedItems = v ? searchPolicies(records, v, true) : records.map(function(p){return {policy:p,kind:null};});
      var ranked = rankedItems.map(function(x){return x.policy.id;});
      var kinds = new Map(rankedItems.map(function(x){return [x.policy.id,x.kind];}));
      var matches = new Set(ranked);
      var order = new Map(ranked.map(function(id,i){return [id,i];}));
      var results = document.getElementById('results');
      // Flatten the matched cards into one ranked results grid; restore the original groups on reset.
      var rankedBox = document.getElementById('ranked-results');
      if(v) {
        cards.slice().sort(function(a,b){return (order.get(a.dataset.policyId)??999)-(order.get(b.dataset.policyId)??999);}).forEach(function(c){rankedBox.appendChild(c);});
        rankedBox.hidden=false;
      } else {
        cards.forEach(function(c,i){groups[Number(c.dataset.groupIndex)].querySelector('.grid').appendChild(c);});
        rankedBox.hidden=true;
      }
      clear.hidden = !v;
      var shown = 0;
      cards.forEach(function (c, i) {
        var hit = matches.has(records[i].id);
        var label = c.querySelector('.search-match-label');
        label.hidden = !v || !hit;
        label.textContent = kinds.get(records[i].id)==='direct'?'明确匹配':'相关入口';
        c.style.display = hit ? '' : 'none';
        if (hit) shown++;
      });
      groups.forEach(function (g) {
        var all = [].slice.call(g.querySelectorAll('.card'));
        var count = all.filter(function (c) { return c.style.display !== 'none'; }).length;
        g.style.display = !v && count ? '' : 'none';
        g.querySelector('.group-count').textContent = all.length + ' 项';
      });
      none.hidden = shown > 0;
      resultsHeading.textContent = v ? '搜索结果（' + shown + ' 项）' : originalHeading;
      resultsIntro.textContent = v ? '明确匹配优先，相关入口供参考；仅作政策导航，不判断个人资格。' : originalIntro;
      status.textContent = v ? '找到 ' + shown + ' / ' + cards.length + ' 个资助项目（只作政策导航，不判断个人资格）' : '全部 ' + cards.length + ' 个资助项目';
      document.getElementById('search-jump').hidden = !v;
    }

    q.addEventListener('input', run);
    q.addEventListener('keydown', function (e) {
      if (e.key === 'Enter') { document.getElementById('policies').scrollIntoView({ behavior: reduce ? 'auto' : 'smooth' }); }
    });
    clear.addEventListener('click', function () { q.value = ''; run(); q.focus(); });
    run();
  }

  /* 目录：滚动到哪节高亮哪条 */
  var toc = document.querySelector('.toc');
  if (toc && 'IntersectionObserver' in window) {
    var links = [].slice.call(toc.querySelectorAll('a[href^="#"]'));
    var map = {};
    links.forEach(function (a) { map[a.getAttribute('href').slice(1)] = a; });
    var obs = new IntersectionObserver(function (entries) {
      entries.forEach(function (e) {
        if (!e.isIntersecting) return;
        links.forEach(function (a) { a.classList.remove('active'); });
        if (map[e.target.id]) map[e.target.id].classList.add('active');
      });
    }, { rootMargin: '-90px 0px -65% 0px' });
    Object.keys(map).forEach(function (id) {
      var el = document.getElementById(id);
      if (el) obs.observe(el);
    });
  }

  /* 资助中心：按接触范围筛选 */
  var visChips = [].slice.call(document.querySelectorAll('.vis-chip'));
  if (visChips.length) {
    var bizGroups = [].slice.call(document.querySelectorAll('.biz-group'));
    visChips.forEach(function (chip) {
      chip.addEventListener('click', function () {
        var v = chip.getAttribute('data-vis');
        visChips.forEach(function (x) { x.classList.toggle('is-on', x === chip); });
        bizGroups.forEach(function (g) {
          var show = v === 'all' || g.getAttribute('data-vis') === v;
          g.style.display = show ? '' : 'none';
        });
      });
    });
  }

  /* 资助中心：按门类筛选 */
  var catChips = [].slice.call(document.querySelectorAll('.cat-chip'));
  if (catChips.length) {
    var catGroups = [].slice.call(document.querySelectorAll('.biz-group'));
    catChips.forEach(function (chip) {
      chip.addEventListener('click', function () {
        var target = chip.getAttribute('data-cat');
        catChips.forEach(function (x) { x.classList.toggle('is-on', x === chip); });
        catGroups.forEach(function (g) {
          g.style.display = target === 'all' || g.getAttribute('data-cat') === target ? '' : 'none';
        });
      });
    });
  }

  /* 桌面快捷键：/ 聚焦搜索，Esc 清除 */
  var searchInput = document.getElementById('q');
  if (searchInput) {
    document.addEventListener('keydown', function (e) {
      var tag = (e.target && e.target.tagName) || '';
      var typing = /INPUT|TEXTAREA|SELECT/.test(tag) || (e.target && e.target.isContentEditable);
      if (e.key === '/' && !typing) {
        e.preventDefault();
        searchInput.focus();
        searchInput.scrollIntoView({ behavior: 'smooth', block: 'center' });
      } else if (e.key === 'Escape' && document.activeElement === searchInput) {
        searchInput.value = '';
        searchInput.dispatchEvent(new Event('input'));
        searchInput.blur();
      }
    });
  }

  /* 角色：选中后高亮对应环节 */
  var chips = [].slice.call(document.querySelectorAll('.role-chip'));
  if (chips.length) {
    var blocks = [].slice.call(document.querySelectorAll('.role-block'));
    var summary = document.getElementById('roleSummary');

    function apply(i, scroll) {
      chips.forEach(function (c, j) {
        c.classList.toggle('is-on', j === i);
        c.setAttribute('aria-pressed', j === i ? 'true' : 'false');
      });
      blocks.forEach(function (b, j) { b.classList.toggle('is-on', j === i); });

      var b = blocks[i];
      if (b && summary) {
        var pub = b.querySelector('.role-pub');
        var n = b.querySelectorAll('.role-steps li').length;
        summary.textContent = b.querySelector('h3').textContent + ' · ' + n + ' 项任务' +
          (pub ? ' · ' + pub.textContent.replace('📣', '').trim() : '');
      }
      if (scroll && b) b.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }

    chips.forEach(function (c, i) {
      c.addEventListener('click', function () { apply(i, true); });
    });

    // 默认选中「学生本人」：按名称开头匹配，避免命中「财务处 + 学生资助管理中心」
    var student = 0;
    for (var i = 0; i < chips.length; i++) {
      var nm = (chips[i].querySelector('.rc-name') || chips[i]).textContent.trim();
      if (nm.indexOf('学生') === 0) { student = i; break; }
    }
    apply(student, false);
  }

  /* 打印：写入打印时间 */
  function stampPrintDate() {
    var d = new Date();
    var s = d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
    [].slice.call(document.querySelectorAll('.ph-date')).forEach(function (el) { el.textContent = s; });
  }
  stampPrintDate();
  window.addEventListener('beforeprint', stampPrintDate);

  /* 首页导航：滚动时高亮当前区块 */
  var navLinks = [].slice.call(document.querySelectorAll('.nav-links a')).filter(function (a) {
    var h = a.getAttribute('href');
    return h.charAt(0) === '#' && h !== '#top';
  });
  if (navLinks.length && 'IntersectionObserver' in window) {
    var ids = navLinks.map(function (a) { return a.getAttribute('href').slice(1); });
    var targets = ids.map(function (id) { return document.getElementById(id); }).filter(Boolean);
    var spy = new IntersectionObserver(function (entries) {
      entries.forEach(function (e) {
        if (!e.isIntersecting) return;
        [].slice.call(document.querySelectorAll('.nav-links a')).forEach(function (a) { a.removeAttribute('aria-current'); });
        var link = navLinks[ids.indexOf(e.target.id)];
        if (link) link.setAttribute('aria-current', 'page');
      });
    }, { rootMargin: '-45% 0px -50% 0px' });
    targets.forEach(function (t) { spy.observe(t); });
  }

  /* 快捷跳转：右下角一键到顶 / 到底；滚过一屏才出现，减少动效时直接跳。
     到底之后「↓」自动淡出，回顶之后「↑」自动淡出——不让按钮做无用功。 */
  var jump = document.getElementById('jump');
  if (jump) {
    var jumpTop = jump.querySelector('[data-jump="top"]');
    var jumpBottom = jump.querySelector('[data-jump="bottom"]');
    var jumpRaf = 0;
    function syncJump() {
      jumpRaf = 0;
      var y = window.scrollY || window.pageYOffset;
      var max = Math.max(0, document.documentElement.scrollHeight - window.innerHeight);
      jump.classList.toggle('is-on', y > window.innerHeight * 0.9);
      if (jumpTop) jumpTop.classList.toggle('is-off', y < 8);
      if (jumpBottom) jumpBottom.classList.toggle('is-off', y > max - 8);
    }
    function queueJump() {
      if (!jumpRaf) jumpRaf = window.requestAnimationFrame(syncJump);
    }
    window.addEventListener('scroll', queueJump, { passive: true });
    window.addEventListener('resize', queueJump, { passive: true });
    jump.addEventListener('click', function (e) {
      var btn = e.target.closest('[data-jump]');
      if (!btn || btn.classList.contains('is-off')) return;
      var toTop = btn.getAttribute('data-jump') === 'top';
      window.scrollTo({
        top: toTop ? 0 : document.documentElement.scrollHeight,
        behavior: reduce ? 'auto' : 'smooth'
      });
    });
    syncJump();
  }

  /* 手机端导航：≤560px 点「菜单」展开下拉，点链接 / 按 ESC / 点外面收起 */
  var burger = document.getElementById('navBurger');
  var navEl = burger ? burger.closest('.nav') : null;
  if (burger && navEl) {
    function closeMenu() {
      navEl.classList.remove('nav-open');
      burger.setAttribute('aria-expanded', 'false');
      burger.setAttribute('aria-label', '打开导航菜单');
    }
    burger.addEventListener('click', function () {
      var open = navEl.classList.toggle('nav-open');
      burger.setAttribute('aria-expanded', open ? 'true' : 'false');
      burger.setAttribute('aria-label', open ? '收起导航菜单' : '打开导航菜单');
    });
    navEl.addEventListener('click', function (e) {
      if (e.target.closest('.nav-links a')) closeMenu();
    });
    document.addEventListener('keydown', function (e) {
      if (e.key === 'Escape' && navEl.classList.contains('nav-open')) closeMenu();
    });
    document.addEventListener('click', function (e) {
      if (!navEl.contains(e.target)) closeMenu();
    });
    window.addEventListener('resize', function () {
      if (window.innerWidth > 560) closeMenu();
    });
  }

  /* 入场动效 */
  if (!reduce && 'IntersectionObserver' in window) {
    var targets = [].slice.call(document.querySelectorAll('.card, .flow > li, .timeline > li, .author > div'));
    targets.forEach(function (t, i) {
      t.classList.add('reveal');
      t.style.transitionDelay = (Math.min(i % 6, 5) * 40) + 'ms';
    });
    var io = new IntersectionObserver(function (es) {
      es.forEach(function (e) {
        if (e.isIntersecting) { e.target.classList.add('in'); io.unobserve(e.target); }
      });
    }, { rootMargin: '0px 0px -8% 0px' });
    targets.forEach(function (t) { io.observe(t); });
  }

  /* 访问计数（Vercount，不蒜子兼容替代）兜底：接口失败不重试会一直显示“—”。
     4 秒内没填上就重拉一次（防缓存随机参数），最多 2 次。失败只改提示，不影响其它功能。 */
  var pv = document.getElementById('busuanzi_value_site_pv');
  if (pv) {
    var VC_SRC = 'https://events.vercount.one/js';
    var STEP = 250, WAIT = 4000, MAX_TRIES = 2;
    function bzDone() {
      if (pv.getAttribute('data-done')) return true;
      var t = String(pv.textContent).trim();
      if (!/^[\\d,.]+(万)?$/.test(t)) return false;
      pv.setAttribute('data-done', '1');
      return true;
    }
    function bzAttempt(i) {
      var waited = 0;
      var timer = setInterval(function () {
        if (bzDone()) { clearInterval(timer); return; }
        waited += STEP;
        if (waited < WAIT) return;
        clearInterval(timer);
        if (i >= MAX_TRIES) {
          var box = document.getElementById('busuanzi_container_site_pv');
          if (box) box.title = '计数服务暂时没有响应，刷新页面可再试';
          return;
        }
        var s = document.createElement('script');
        s.async = true;
        s.src = VC_SRC + '?r=' + Math.floor(Math.random() * 1000000000);
        document.head.appendChild(s);
        bzAttempt(i + 1);
      }, STEP);
    }
    bzAttempt(0);
  }
})();`

/* ------------------------------------------------------------------ 组件 */

const ICON_SHIELD = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 200" aria-hidden="true">
  <rect width="200" height="200" rx="44" fill="#2f6b4f"/>
  <path d="M100 46 L74 57 L74 88 Q74 104 100 112 Q126 104 126 88 L126 57 Z" fill="#fff" opacity=".97"/>
  <path d="M44 132 Q54 112 76 119 Q88 123 93 135 L93 145 Q80 143 66 147 Q50 152 44 132Z" fill="#f59e0b"/>
  <path d="M156 132 Q146 112 124 119 Q112 123 107 135 L107 145 Q120 143 134 147 Q150 152 156 132Z" fill="#f97316"/>
  <path d="M100 130 Q94 121 94 116 Q94 110 100 110 Q106 110 106 116 Q106 121 100 130Z" fill="#f59e0b"/>
</svg>`

// 精简：政策卡片不再显示 emoji 图标，标题+描述+分类角标已足够识别
const iconSVG = (emoji) => ''

/**
 * 主导航数据源：顶部导航与页脚共用同一套条目，避免两处命名/顺序漂移（防呆）。
 * link key 用于 aria-current 高亮；target=_blank 的外站链接用 ext 标记。
 */
const NAV_ITEMS = (base, jump) => [
  { label: '资助项目', href: jump('policies'), key: 'policies' },
  { label: '全年日程', href: base + 'schedule.html', key: 'schedule' },
  { label: '专栏', href: base + 'column.html', key: 'column' },
  { label: '站点导图', href: base + 'map.html', key: 'mindmap' },
  { label: '资助中心', href: base + 'center.html', key: 'center' },
  { label: '大学生资助数据库', href: base + 'ima.html', key: 'ima' },
  { label: '关于作者', href: base + 'index.html#author', key: 'author' },
  { label: '下载软件', href: jump('download'), key: 'download' },
]

const nav = (base, active, home) => {
  // 首页用页内锚点；其他页面必须回到 index.html 才能滚到对应区块
  const jump = (id) => (home ? '#' + id : base + 'index.html#' + id)
  const link = (href, label, key) =>
    `<a href="${href}"${active === key ? ' aria-current="page"' : ''}>${label}</a>`
  // 顶部导航：下载软件单独作 CTA 按钮，其余从共享数据源渲染
  const navLinks = NAV_ITEMS(base, jump)
    .filter((it) => it.key !== 'download')
    .map((it) => link(it.href, it.label, it.key))
    .join('\n      ')
  return `<a class="skip" href="#main">跳到主要内容</a>
<nav class="nav" aria-label="主导航">
  <div class="wrap">
    <a class="nav-brand" href="${base}index.html"${home ? ' aria-current="page"' : ''}>${ICON_SHIELD}CQPUE资助政策</a>
    <div class="nav-links" id="navLinks">
      ${navLinks}
      <a class="nav-dl" href="${jump('download')}">下载软件</a>
    </div>
    <a class="nav-cta" href="${jump('download')}">下载软件</a>
    <button class="nav-burger" id="navBurger" type="button" aria-expanded="false" aria-controls="navLinks" aria-label="打开导航菜单">
      <span></span><span></span><span></span>
    </button>
  </div>
</nav>`
}

const footer = (base) => {
  // 主链接与顶部导航共用 NAV_ITEMS（首页无 base 时用 'index.html#xxx'），保证命名与顺序一致
  const jump = (id) => base + 'index.html#' + id
  const mainLinks = NAV_ITEMS(base, jump)
    .map((it) => `<a href="${it.href}">${it.label}</a>`)
    .join('\n      ')
  return `<footer>
  <div class="wrap">
    <div class="links">
      ${mainLinks}
      <a href="${base}privacy.html">隐私政策</a>
      <a href="https://aot528800-hash.github.io/me/" target="_blank" rel="noopener">作者个人主页</a>
    </div>
    <div>本站由周泽维个人整理，<strong>公益整理、无广告、无商业用途</strong>，仅用于学习与研究。</div>
        <div>联系作者：微信 <strong>${SITE.wechat.id}</strong></div>
    <div>非重庆工程职业技术大学官方产品，内容仅供参考，具体政策以学校资助管理中心当年通知为准。本站内容仅对应本校执行口径，不适用于其他高校。</div>
    <div class="footer-legal">政策原文版权归原发布单位所有，本站仅作结构化整理；本站整理内容采用 <a href="https://creativecommons.org/licenses/by-nc/4.0/deed.zh" target="_blank" rel="noopener">CC BY-NC 4.0</a> 许可，源码与工具保留所有权利。© 2026 周泽维 · <a href="https://github.com/aot528800-hash/aot528800-hash.github.io/blob/master/LICENSE" target="_blank" rel="noopener">使用条款</a></div>
    <div>数据更新：${SITE.updated} · 21 个资助项目 · 13 份政策依据</div>
    <div class="foot-busuanzi" id="busuanzi_container_site_pv" title="访问计数由 Vercount 提供，只记总数不记个人信息">本站累计访问 <span id="busuanzi_value_site_pv">—</span> 次 · <span id="busuanzi_value_site_uv">—</span> 位访客</div>
  </div>
</footer>`
}

const WECHAT_LABELS = [
  { test: /gongzhonghao|公众号|mp-|account/i, title: '微信公众号', hint: SITE.wechat.id },
  { test: /dev|开发|personal/i, title: '开发者微信', hint: '扫码添加，注明来意' },
]

function contactBlock() {
  if (!wechatFiles.length) {
    return `<div class="contact" id="contact">
      <div class="contact-head">联系开发者</div>
      <p class="contact-id">微信：<strong>${esc(SITE.wechat.id)}</strong></p>
    </div>`
  }
  const cards = wechatFiles
    .map((name) => {
      const hit = WECHAT_LABELS.find((l) => l.test.test(name))
      const title = hit ? hit.title : '微信'
      const hint = hit ? hit.hint : '扫码添加'
      return `<figure class="qr-card">
        <img src="assets/wechat/${encodeURI(name)}" alt="${esc(title)}二维码" width="168" height="168" loading="lazy">
        <figcaption><strong>${esc(title)}</strong><span>${esc(hint)}</span></figcaption>
      </figure>`
    })
    .join('')
  const hasMp = wechatFiles.some((n) => /gongzhonghao|公众号|mp-|account/i.test(n))
  return `<div class="contact" id="contact">
    <div class="contact-head">联系开发者</div>
    <div class="qr-row">${cards}</div>
    ${hasMp ? '' : `<p class="contact-id">微信：<strong>${esc(SITE.wechat.id)}</strong></p>`}
  </div>`
}

// IMA 知识库二维码卡片（首页与独立页共用）
const imaCards = () =>
  imaFiles
    .map(
      (name) => `<figure class="qr-card qr-tall">
        <img src="assets/ima/${encodeURI(name)}" alt="${esc(SITE.ima.title)}二维码" width="240" loading="lazy">
        <figcaption><strong>${esc(SITE.ima.title)}</strong><span>${esc(SITE.ima.hint)}</span></figcaption>
      </figure>`,
    )
    .join('')

// 首页「站点导览」：把独立板块亮出来（资料库已有专属入口带，不在此重复）
const CHANNELS = [
  {
    href: 'center.html',
    title: '资助中心 · 业务全景',
    desc: '10 个门类、' + BIZ_ROWS_ALL.length + ' 项业务，全年节奏与风险防控',
    icon: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 21h16"/><path d="M5 21V9l7-4 7 4v12"/><path d="M9 21v-6h6v6"/></svg>',
  },
  {
    href: 'map.html',
    title: '体系全景 · 全屏',
    desc: '21 个资助项目的完整思维导图，适合投屏讲解与打印',
    icon: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="5" cy="6" r="1.7"/><circle cx="19" cy="6" r="1.7"/><circle cx="12" cy="18" r="1.7"/><path d="M6.4 7.2 10.9 16M17.6 7.2 13.1 16M6.4 7.2h11.2"/></svg>',
  },
  {
    href: 'privacy.html',
    title: '隐私政策',
    desc: '本站不收集任何个人信息，无广告；页脚计数只记总数',
    icon: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 3 5 6v6c0 4 3 7 7 8 4-1 7-4 7-8V6z"/><path d="M9.5 11.5a2.5 2.5 0 0 1 5 0c0 2-2.5 2.7-2.5 2.7S9.5 13.5 9.5 11.5z"/><path d="M12 16.4v.1"/></svg>',
  },
]

function channelsSection() {
  return `<section id="channels" class="chan-section">
  <div class="wrap">
    <h2>首页之外，还有这些完整板块</h2>
    <p class="lede" style="margin-bottom: 36px">首页只放常用查询，完整内容在独立板块里。</p>
    <div class="chan-grid">${CHANNELS.map((c) => `<a class="chan-card" href="${c.href}">${c.icon}<div><h3>${c.title}</h3><p>${c.desc}</p></div><span class="chan-go">进入 →</span></a>`).join('')}</div>
  </div>
</section>`
}

// 首页资料库入口带：放在下载区之后，独立成区块（与导航顺序一致）
function imaSection() {
  if (!imaFiles.length) return ''
  return `<section id="ima" class="ima-section">
  <div class="wrap">
    <div class="ima-band">
      <div class="ima-text">
        <h2>${IMA_NAME}</h2>
        <p class="ima-stat">${IMA_STAT}</p>
        <p>收了全国${IMA_SCHOOLS}高校学生资助类公众号的文章，加上国家、重庆市和学校公开的政策文件原文。想查某个项目怎么写、别的学校怎么表述，可以直接问它。</p>
        <p class="ima-note">微信扫码即可加入，不需要申请，内容持续更新。</p>
        <p class="ima-join"><a class="btn" href="ima.html">加入共享资料库</a><a href="ima.html">查看完整介绍 →</a></p>
      </div>
      <div class="qr-row">${imaCards()}</div>
    </div>
  </div>
</section>`
}

// 独立分享页：/ima.html，适合直接发给别人
function renderIma() {
  const body = `
<div class="wrap ima-page">
  <h1>${IMA_NAME}</h1>
  <p class="ima-stat">${IMA_STAT}</p>
  <p class="lede">一个可以直接提问的资助资料库：全国${IMA_SCHOOLS}高校学生资助类公众号的文章，加上国家、重庆市和学校公开的政策文件原文。想查某个项目怎么写、别的学校怎么表述，可以直接问它。</p>

  <div class="ima-block">
    <div class="ima-text">
      <h2>里面有什么</h2>
      <ul class="ima-list">
        <li><b>全国高校公众号文章</b>：${IMA_SCHOOLS}高校学生资助相关的推文、通知与经验稿</li>
        <li><b>政策文件原文</b>：国家、重庆市与学校公开的资助政策全文</li>
        <li><b>历年通知与整理稿</b>：按项目归档的办理口径、时间节点与材料要求</li>
      </ul>
      <h2>怎么用</h2>
      <ol class="ima-steps">
        <li><span>1</span>用微信扫描右侧二维码</li>
        <li><span>2</span>在 IMA 里确认「加入知识库」</li>
        <li><span>3</span>之后搜「国家励志奖学金」「困难认定」等关键词，或直接提问</li>
      </ol>
      <p class="ima-note">扫码即可加入，不需要申请。资料均来自公开渠道；外校内容只作参考，本校口径以学校当年通知为准。</p>
    </div>
    ${imaFiles.length ? `<div class="qr-row">${imaCards()}</div>` : ''}
  </div>

  <p class="ima-back"><a href="index.html">← 返回资助政策首页</a></p>
</div>`

  const extraHead = [
    `<meta property="og:type" content="website">`,
    `<meta property="og:title" content="${IMA_NAME} · ${esc(SITE.name)}">`,
    `<meta property="og:description" content="收录全国${IMA_SCHOOLS}高校学生资助类公众号文章与公开政策文件原文，微信扫码加入，可按关键词检索或直接提问。">`,
    SITE.url ? `<meta property="og:image" content="${SITE.url}/assets/ima/${encodeURI(imaFiles[0] || '')}">` : '',
  ]
    .filter(Boolean)
    .join('\n')

  return layout({
    title: `${IMA_NAME} · ${SITE.name}`,
    description: `收录全国${IMA_SCHOOLS}高校学生资助类公众号文章与公开政策文件原文的资助资料库，微信扫码加入。`,
    active: 'ima',
    path: 'ima.html',
    body,
    extraHead,
  })
}

const DEPS = `<div class="deps">
  <div class="deps-label">前置关系</div>
  <div class="deps-row">
    <a class="dep-from" href="policies/difficulty-assessment.html">家庭经济困难学生认定</a>
    <span class="dep-arrow">→</span>
    <a href="policies/national-grant.html">国家助学金</a>
    <a href="policies/encouragement-scholarship.html">国家励志奖学金</a>
    <a href="policies/tuition-waiver.html">学费减免</a>
    <a href="policies/freshman-subsidy.html">新生困难补助</a>
  </div>
  <p>这些项目都要求先通过困难认定；认定等级同时决定助学金的档次。</p>
</div>`

const pageUrl = (p) => (SITE.url ? `${SITE.url}/${p}` : '')

const renderLayout = ({ title, description, path = '', base = '', active, home = false, body, extraHead = '', noindex = false, image = '' }) => `<!doctype html>
<html lang="zh-CN">
<head>
<meta charset="utf-8">
<meta http-equiv="Content-Security-Policy" content="default-src 'self'; img-src 'self' data:; style-src 'self' 'unsafe-inline'; script-src 'self' https://events.vercount.one; font-src 'self' data:; connect-src https://events.vercount.one; object-src 'none'; base-uri 'self'; form-action 'none'">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(title)}</title>
<meta name="description" content="${esc(description)}">
<link rel="canonical" href="${pageUrl(path)}">
<meta property="og:type" content="website">
<meta property="og:site_name" content="${esc(SITE.name)}">
<meta property="og:title" content="${esc(title)}">
<meta property="og:description" content="${esc(description)}">
<meta property="og:url" content="${pageUrl(path)}">
${extraHead.includes('og:image')
  ? `<meta property="og:locale" content="zh_CN">

<meta name="twitter:card" content="summary">`
  : `<meta property="og:image" content="${esc(image || SITE.url + OG_COVER)}">
<meta property="og:image:width" content="1200">
<meta property="og:image:height" content="630">
<meta property="og:image:alt" content="${esc(SITE.name + ' · ' + SITE.tagline)}"><meta name="twitter:card" content="summary_large_image"><meta property="og:locale" content="zh_CN">
`}
<meta name="robots" content="${noindex ? 'noindex,follow' : 'index,follow'}">
<meta name="color-scheme" content="light dark">
<meta name="theme-color" media="(prefers-color-scheme: light)" content="#cfe3d1">
<meta name="theme-color" media="(prefers-color-scheme: dark)" content="#000000">
<link rel="icon" href="${base}assets/icon.svg" type="image/svg+xml">
<link rel="stylesheet" href="${base}assets/site.css">
${extraHead}
</head>
<body id="top">
${nav(base, active, home)}
<div class="scope-bar">
  <div class="wrap">
    <span>只面向 <strong>重庆工程职业技术大学</strong></span>
    <span class="dot"></span>
    <span>不适用于其他高校 · 非官方，仅供参考</span>
    <a class="scope-join" href="${base}ima.html">共享资料库 →</a>
    <a href="${home ? '#disclaimer' : base + 'index.html#disclaimer'}">免责声明</a>
  </div>
</div>
<main id="main">
${body}
</main>
${footer(base)}
<div class="jump" id="jump" aria-label="页面快捷跳转">
  <button type="button" data-jump="top" aria-label="回到页面顶部" title="回到顶部">↑</button>
  <button type="button" data-jump="bottom" aria-label="跳到页面底部" title="跳到页面底部">↓</button>
</div>
<script src="${base}assets/site.js" defer></script>
<script async src="https://events.vercount.one/js"></script>
</body>
</html>`

// 与 514914cf 上线分支保持相同的中文引号及警示符号排版；不改变政策数据。
const layout = (options) => renderLayout(options).replaceAll('「','“').replaceAll('」','”').replaceAll('⚠️','').replaceAll('全国100+所高校','全国 100+ 所高校')

const card = (p, base) => `<a class="card" href="${base}policies/${p.id}.html" data-policy-id="${esc(p.id)}" data-search="${esc(JSON.stringify({ id: p.id, title: p.title, subtitle: p.subtitle, tag: p.tag, source: p.source, description: p.description }))}">
  ${iconSVG(p.icon)}
  <div>
    <h3>${esc(p.title)}</h3>
    <span class="search-match-label" hidden></span>
    <p>${esc(p.subtitle)}</p>

  </div>
</a>`

/* ------------------------------------------------------------------ 思维导图 */

/* 帕累托：月份节点降序柱状 + 累计占比曲线 */
function buildPareto(year, total) {
  const sorted = [...year].sort((a, b) => b.total - a.total)
  const W = 760, H = 300, padX = 18, top = 26, bottom = 58
  const bw = (W - padX * 2) / sorted.length
  const plotH = H - top - bottom
  const maxN = sorted[0].total
  let acc = 0
  const pts = []
  const bars = sorted
    .map((m, i) => {
      acc += m.total
      const pct = acc / total
      const x = padX + i * bw
      const bh = (m.total / maxN) * plotH
      const y = top + plotH - bh
      pts.push([x + bw / 2, top + plotH - pct * plotH])
      return (
        `<rect class="pf-bar" x="${(x + bw * 0.18).toFixed(1)}" y="${y.toFixed(1)}" width="${(bw * 0.64).toFixed(1)}" height="${bh.toFixed(1)}" rx="3" opacity="${(0.32 + 0.68 * (m.total / maxN)).toFixed(2)}"/>` +
        `<text class="pf-num" x="${(x + bw / 2).toFixed(1)}" y="${(y - 7).toFixed(1)}" text-anchor="middle">${m.total}</text>` +
        `<text class="pf-month" x="${(x + bw / 2).toFixed(1)}" y="${H - 34}" text-anchor="middle">${m.month}月</text>`
      )
    })
    .join('')

  const line = pts.map((p, i) => `${i ? 'L' : 'M'}${p[0].toFixed(1)} ${p[1].toFixed(1)}`).join(' ')
  const dots = pts
    .map((p, i) => {
      const cum = sorted.slice(0, i + 1).reduce((s, m) => s + m.total, 0)
      const pct = Math.round((cum / total) * 100)
      return `<circle class="pf-dot" cx="${p[0].toFixed(1)}" cy="${p[1].toFixed(1)}" r="2.6"/>` +
        (i === 3 ? `<text class="pf-cum" x="${p[0].toFixed(1)}" y="${(p[1] - 10).toFixed(1)}" text-anchor="middle">${pct}%</text>` : '')
    })
    .join('')

  const y80 = top + plotH - 0.8 * plotH
  return `<svg class="pareto-svg" viewBox="0 0 ${W} ${H}" role="img" aria-label="月份节点数帕累托图：按事项数降序排列，并标注累计占比">
    <line class="pf-guide" x1="${padX}" y1="${y80}" x2="${W - padX}" y2="${y80}"/>
    <text class="pf-guide-label" x="${W - padX}" y="${y80 - 6}" text-anchor="end">累计 80%</text>
    ${bars}
    <path class="pf-line" d="${line}"/>
    ${dots}
    <line class="pf-axis" x1="${padX}" y1="${top + plotH}" x2="${W - padX}" y2="${top + plotH}"/>
  </svg>`
}

// 站点导图：根 = 整站；「资助项目」分支展开为 21 个项目的资助体系
const SITE_BRANCHES = [
  { label: '资助项目', href: '#policies' },
  { label: '办理流程', href: '#flow' },
  { label: '全年日程', href: 'schedule.html' },
  { label: '资助中心 · 业务全景', href: 'center.html' },
  { label: '大学生资助数据库', href: 'ima.html' },
  { label: '隐私政策', href: 'privacy.html' },
  { label: '关于作者', href: '#author' },
]

function buildMindmap(home = true) {
  const ROW = 32
  const PAD_TOP = 40
  const X = { site: 20, branch: 250, cat: 470, grp: 630, leaf: 790 }
  const W = 980
  const branchW = 196
  const siteW = 200

  // 首页用页内锚点；独立页回到 index.html 再滚
  const hrefOf = (h) => (h.startsWith('#') ? (home ? h : 'index.html' + h) : h)

  const leaves = []
  let y = PAD_TOP
  const catNodes = []

  for (const cat of MINDMAP) {
    const catItem = { label: cat.label, color: cat.color, x: X.cat, groups: [] }
    let firstLeafY = null
    let lastLeafY = null
    for (const g of cat.groups) {
      const grpItem = { label: g.label, x: X.grp, ys: [] }
      for (const id of g.ids) {
        const pol = byId(id)
        if (!pol) continue
        leaves.push({ id, title: pol.title, color: cat.color, x: X.leaf, y })
        grpItem.ys.push(y)
        if (firstLeafY === null) firstLeafY = y
        lastLeafY = y
        y += ROW
      }
      grpItem.y = grpItem.ys.reduce((a, b) => a + b, 0) / grpItem.ys.length
      catItem.groups.push(grpItem)
      y += 8
    }
    catItem.y = (firstLeafY + lastLeafY) / 2
    catNodes.push(catItem)
    y += 26
  }

  const H = Math.max(y - 6, 460)
  const rootY = Math.round(H / 2)
  // 资助项目分支的垂直中心 = 两大类的中心
  const policyY = Math.round((catNodes[0].y + catNodes[catNodes.length - 1].y) / 2)

  // 6 个单节点分支沿高度均匀分布，避开正中被「资助项目」占用的位置
  const singles = SITE_BRANCHES.slice(1)
  const usable = H - 2 * PAD_TOP
  const FRAC = [0.04, 0.2, 0.36, 0.64, 0.8, 0.96]
  const singleYs = singles.map((_, i) => Math.round(PAD_TOP + usable * FRAC[i])).map((sy) => {
    // 避让「资助项目」分支节点，避免矩形重叠
    if (Math.abs(sy - policyY) < 66) return sy < policyY ? policyY - 66 : policyY + 66
    return sy
  })

  const curve = (x1, y1, x2, y2) => {
    const mx = (x1 + x2) / 2
    return `M${x1} ${y1} C${mx} ${y1}, ${mx} ${y2}, ${x2} ${y2}`
  }

  let out = `<svg viewBox="0 0 ${W} ${H}" xmlns="http://www.w3.org/2000/svg" role="group" aria-label="站点导图：从站点根出发的完整板块与 21 个资助项目">`
  out += `<style>
    .mm-root-bg{fill:#1d1d1f}
    .mm-root{font:700 17px var(--font,system-ui);fill:#fff}
    .mm-branch-bg{fill:var(--accent,#2f6b4f)}
    .mm-branch{font:700 14.5px var(--font,system-ui);fill:#fff}
    .mm-cat{font:700 15px var(--font,system-ui);fill:#fff}
    .mm-grp{font:600 13px var(--font,system-ui);fill:#86868b}
    .mm-leaf{font:400 13.5px var(--font,system-ui);fill:#1d1d1f}
    .mm-leaf:hover{fill:#2f6b4f}
    .mm-link{fill:none;stroke:#d2d2d7;stroke-width:1.4}
    .mm-link2{fill:none;stroke:#e0e0e5;stroke-width:1.1}
    @media (prefers-color-scheme: dark){
      .mm-root-bg{fill:#f5f5f7}
      .mm-root{fill:#1d1d1f}
      .mm-branch-bg{fill:#4ade80}
      .mm-branch{fill:#0b1120}
      .mm-grp{fill:#86868b}.mm-leaf{fill:#f5f5f7}
      .mm-link{stroke:#3a3a3c}.mm-link2{stroke:#2c2c2e}
    }
  </style>`

  // 站点根
  out += `<a href="${home ? '#top' : 'index.html'}"><rect class="mm-root-bg" x="${X.site}" y="${rootY - 24}" width="${siteW}" height="48" rx="13"/>
  <text class="mm-root" x="${X.site + 20}" y="${rootY + 5}">CQPUE资助政策</text></a>`

  // 一级分支：资助项目（带 21 项体系）
  out += `<path class="mm-link" d="${curve(X.site + siteW, rootY, X.branch, policyY)}"/>`
  out += `<a href="${hrefOf('#policies')}"><rect class="mm-branch-bg" x="${X.branch}" y="${policyY - 22}" width="${branchW}" height="44" rx="11"/>
  <text class="mm-branch" x="${X.branch + 18}" y="${policyY + 5}">资助项目 · 21 项</text></a>`

  // 其余 6 个单节点分支
  singles.forEach((b, i) => {
    const by = singleYs[i]
    out += `<path class="mm-link" d="${curve(X.site + siteW, rootY, X.branch, by)}"/>`
    out += `<a href="${hrefOf(b.href)}"><rect class="mm-branch-bg" x="${X.branch}" y="${by - 22}" width="${branchW}" height="44" rx="11"/>
    <text class="mm-branch" x="${X.branch + 18}" y="${by + 5}">${esc(b.label)}</text></a>`
  })

  // 政策体系：从「资助项目」分支继续延伸
  for (const cat of catNodes) {
    out += `<path class="mm-link" d="${curve(X.branch + branchW, policyY, cat.x, cat.y)}"/>`
    out += `<rect x="${cat.x}" y="${cat.y - 22}" width="138" height="44" rx="11" fill="${cat.color}"/>`
    out += `<text class="mm-cat" x="${cat.x + 16}" y="${cat.y + 5}">${esc(cat.label)}</text>`
    for (const g of cat.groups) {
      out += `<path class="mm-link2" d="${curve(cat.x + 138, cat.y, g.x, g.y)}"/>`
      out += `<text class="mm-grp" x="${g.x}" y="${g.y + 4.5}">${esc(g.label)}</text>`
      for (const ly of g.ys) {
        const leaf = leaves.find((l) => l.y === ly)
        if (!leaf) continue
        out += `<path class="mm-link2" d="${curve(g.x + 86, g.y, X.leaf - 10, ly)}"/>`
        out += `<a href="policies/${leaf.id}.html"><circle cx="${X.leaf - 10}" cy="${ly}" r="2.4" fill="${cat.color}" opacity=".65"/>`
        out += `<text class="mm-leaf" x="${X.leaf}" y="${ly + 4.5}">${esc(leaf.title)}</text></a>`
      }
    }
  }

  out += `</svg>`
  return out
}
/* ------------------------------------------------------------------ 页面 */

function scheduleSection(opts = {}) {
  const year = buildYearSchedule()
  // 与月卡同口径：跨月段（如 2-3 月）在两个月中各计一次
  const STUDENT_TOTAL = year.reduce((n, m) => n + m.student.length, 0)
  const studentPeakMonth = year.reduce((a,b) => b.student.length > a.student.length ? b : a, year[0]);
  const peakStudent = studentPeakMonth.student.length || 1
  const top2Student = year.filter((m) => m.month === 9 || m.month === 10).reduce((n, m) => n + m.student.length, 0)
  const STAFF_TOTAL = year.reduce((n, m) => n + m.staff.length, 0)
  const RATIO = (STAFF_TOTAL / Math.max(1, STUDENT_TOTAL)).toFixed(1)
  const peak = year.reduce((a, b) => (b.total > a.total ? b : a), year[0])
  const totalNodes = year.reduce((n, m) => n + m.total, 0)

  const loadBar = year
    .map((m) => {
      const h = Math.max(8, Math.round((m.total / Math.max(1, peak.total)) * 100))
      const level = m.total >= peak.total * 0.75 ? 'high' : m.total >= peak.total * 0.4 ? 'mid' : 'low'
      return `<div class="lb-col" data-level="${level}">
        <span class="lb-count">${m.total}</span>
        <i style="height:${h}%"></i>
        <span class="lb-month">${m.month}月</span>
      </div>`
    })
    .join('')

  // 集中度指标
  const sortedYear = [...year].sort((a, b) => b.total - a.total)
  const busiest = sortedYear[0]
  const quietest = sortedYear[sortedYear.length - 1]
  const ratio = (busiest.total / Math.max(1, quietest.total)).toFixed(0)
  const top4 = sortedYear.slice(0, 4).reduce((s, m) => s + m.total, 0)
  const top4Pct = ((top4 / totalNodes) * 100).toFixed(0)

  const bizItems = BIZ_LIST.slice(2).filter((r) => r[0] && !String(r[0]).startsWith('说明'))
  const routine = bizItems.filter((r) => /常态|随时|按需|按月|动态|实时/.test(r[4] || ''))
  const routinePct = ((routine.length / bizItems.length) * 100).toFixed(0)

  const distRows2 = BIZ_DIST.slice(2).filter((r) => r[0] && !String(r[1]).startsWith('合计') && !String(r[0]).startsWith('说明'))
  const sortedCats = distRows2.map((d) => ({ name: d[1].replace(/^[一二三四五六七八九十]+、/, ''), n: Number(d[2]) })).sort((a, b) => b.n - a.n)
  const top3n = sortedCats.slice(0, 3).reduce((s, x) => s + x.n, 0)
  const top3Pct = ((top3n / bizItems.length) * 100).toFixed(0)

  const monthCards = year
    .map((m) => {
      const level = m.total >= peak.total * 0.75 ? 'high' : m.total >= peak.total * 0.4 ? 'mid' : 'low'
      const rhythmList = m.staff.length
        ? `<ul>${m.staff
            .map((s) => `<li>${esc(s.task)}${s.note ? `<span>${esc(s.note)}</span>` : ''}</li>`)
            .join('')}</ul>`
        : '<p class="m-empty">常规经办：按月发放、动态认定、随时受理</p>'
      const projects = m.projects || []
      const projectLine = projects.length
        ? `<p class="m-projects">本月在办 ${projects.length} 个项目：${projects.slice(0, 6).map((x) => esc(x)).join('、')}${projects.length > 6 ? ' 等' : ''}</p>`
        : ''
      const st = m.student
      const shown = st
      const studentList = st.length
        ? `<ul>${shown.map((s) => `<li>${esc(s.title)}${s.desc ? `<span>${esc(s.desc)}</span>` : ''}</li>`).join('')}${
            st.length > shown.length ? `<li class="more">另有 ${st.length - shown.length} 项</li>` : ''
          }</ul>`
        : '<p class="m-empty">本月无集中申请节点</p>'
      return `<article class="month-card" data-level="${level}">
        <header>
          <b>${m.month} 月</b>
          <span class="month-total">学生 ${m.student.length} 项 · 在办 ${(m.projects || []).length} 个项目</span>
        </header>
        <div class="m-block">
          <div class="m-label m-label--staff">资助中心经办</div>
          ${rhythmList}
          ${projectLine}
        </div>
        <div class="m-block">
          <div class="m-label m-label--student">学生</div>
          ${studentList}
        </div>
      </article>`
    })
    .join('')

  return `
<section id="schedule">
  <div class="wrap">
    <h2>${BIZ_ROWS_ALL.length} 项业务：${VISIBLE_BIZ_COUNT} 项对接学生，${INTERNAL_BIZ_COUNT} 项支撑运行</h2>
    <p class="lede">学生日历上的申请节点集中在 9 月和 10 月。中心的 ${BIZ_ROWS_ALL.length} 项业务里，${VISIBLE_BIZ_COUNT} 项与学生直接对接，${INTERNAL_BIZ_COUNT} 项用于资金分配、监督检查、系统报送和材料归档。按月计入学生事项与中心经办事项，节点最多的是 <strong>${peak.month} 月（${peak.total} 项）</strong>；学生事项最多的是 ${studentPeakMonth.month} 月（${studentPeakMonth.student.length} 项）。在办项目数是另一统计口径。</p>
    <p class="chart-caption">每月列出的学生事项与中心经办事项合计（跨月事项每月分别计）</p><div class="load-bars" aria-label="每月学生事项与中心经办事项合计">${loadBar}</div>
    <div class="month-grid">${monthCards}</div>
    <div class="payout">
      <h3 class="wl-sub">钱是怎么发到学生手上的</h3>
      <p class="payout-lede">按文件里的规定：只有三项按月发放，国家奖学金和国家励志奖学金是 12 月 31 日前一次性发。</p>
      <div class="payout-table" role="table" aria-label="资助发放方式与时间">
        <div class="pt-row pt-head" role="row"><div role="columnheader">项目</div><div role="columnheader">方式</div><div role="columnheader">时间</div><div role="columnheader">依据</div></div>
        ${PAYOUT.map(
          (p) => `<div class="pt-row" role="row"><div class="pt-name" role="cell">${esc(p.name)}</div><div role="cell"><span class="pt-method pt-${p.method === '按月' ? 'month' : p.method === '一次性' ? 'once' : 'other'}">${esc(p.method)}</span></div><div class="pt-when" role="cell">${esc(p.when)}</div><div class="pt-basis" role="cell">${esc(p.basis)}</div></div>`,
        ).join('')}
      </div>
      <p class="schedule-note">发放方式与时间依据《重庆工程职业技术学院学生资助政策汇编》原文；未写明具体月份的，以学校当年通知为准。</p>
    </div>

    <div class="analysis">
      <h3>两套节奏：学生按通知，中心按年度</h3>
      <p class="an-lede">学生的申请集中在 9 月和 10 月。中心的 18 项常态业务全年每月都在做，另有 24 项业务不对接学生。两类工作不在同一个节奏上。</p>

      <div class="tracks">
        <div class="track-row">
          <span class="tr-label">学生事项</span>
          <div class="tr-cells">
            ${year
              .map((m) => {
                const h = Math.round((m.student.length / Math.max(1, peakStudent)) * 100)
                return `<div class="tr-cell"><i style="height:${Math.max(3, h)}%"></i><em style="bottom:calc(${Math.max(3, h)}% + 4px)">${m.student.length}</em></div>`
              })
              .join('')}
          </div>
        </div>
        <div class="track-row track-flat-row">
          <span class="tr-label">中心常态业务</span>
          <div class="tr-flat"><span>${routine.length} 项，每月都在跑：按月发放、动态认定、随时受理</span></div>
        </div>
        <div class="track-row track-axis">
          <span class="tr-label"></span>
          <div class="tr-cells">
            ${year.map((m) => `<div class="tr-cell"><b>${m.month}</b></div>`).join('')}
          </div>
        </div>
      </div>

      <div class="an-grid an-grid-3">
        <div class="an-card">
          <b>${top2Student} / ${STUDENT_TOTAL}</b>
          <span>9、10 两个月占学生事项的 ${Math.round((top2Student / STUDENT_TOTAL) * 100)}%</span>
          <p>学生事项有淡旺季，${studentPeakMonth.month} 月最多；请按对应月历办理。错过这段时间，多数只能等下一轮。</p>
        </div>
        <div class="an-card">
          <b>${routine.length} 项</b>
          <span>常态业务，不按月份计</span>
          <p>按月发放、动态认定、随时受理、台账登记。这些每月都要做，但不会出现在任何一份申请通知里。</p>
        </div>
        <div class="an-card">
          <b>${INTERNAL_BIZ_COUNT} 项</b>
          <span>不对接学生的业务</span>
          <p>资金分配、监督检查、系统报送、材料归档。占全部业务的 ${Math.round((INTERNAL_BIZ_COUNT / BIZ_ROWS_ALL.length) * 100)}%。</p>
        </div>
      </div>

      <p class="an-close">申请通知只是资助工作的一个侧面。审计、核查、报送和归档不写在通知里，但同样占用时间。<a class="an-link" href="center.html#workload">看完整的工作量说明 →</a></p>
    </div>
  </div>
</section>
`
}

/* ---------------- 软件下载 ----------------
   一个数组决定首页「软件下载」区块里有哪些软件：加一项就在 SOFTWARE 里加一个对象，
   其余（卡片、按钮、备用通道、sitemap 之外的东西）全部自动生成。 */
const SOFTWARE = [
  {
    id: 'cqpue-android',
    name: 'CQPUE资助政策',
    tag: '安卓安装包',
    platform: '安卓手机',
    system: 'Android 7.0+',
    version: `v${SITE.apk.version}（${SITE.apk.versionCode}）`,
    size: SITE.apk.size,
    file: SITE.apk.file,
    sha256: SITE.apk.sha256,
    fallback: '',
    btn: '下载安卓安装包',
    points: [
      { k: 'ok', t: '21 个资助项目、办理流程、材料清单全部内置，断网也能查' },
      { k: 'no', t: '不支持 iPhone / iPad：苹果系统不识别 APK 安装包' },
      { k: 'note', t: '首次安装需在系统设置里允许「安装未知来源应用」' },
    ],
    note: '苹果手机没有对应版本。如需在手机上查看，请直接用浏览器访问本站。',
  },
  {
    id: 'numcheck-win',
    name: '号码校验工具',
    tag: 'Windows 便携包',
    platform: 'Windows',
    system: 'Windows 10/11 64 位',
    version: `v${SITE.numcheck.version}`,
    size: SITE.numcheck.size,
    file: SITE.numcheck.file,
    sha256: SITE.numcheck.sha256,
    fallback: '',
    btn: '下载 Windows 便携版（ZIP）',
    points: [
      { k: 'ok', t: '身份证、银行卡、手机号三类号码离线批量校验，结果可导出 Excel / CSV' },
      { k: 'ok', t: '绿色便携版：下载后解压，双击 exe 即可运行，不写注册表' },
      { k: 'no', t: '不适用于 macOS / Linux；不支持 iPhone / iPad' },
    ],
    note: '本工具由周泽维个人独立开发（numcheck 项目组），非学校官方发布产品。校验结果仅供参考，不构成任何法律效力的认定；纯离线运行，无广告、无内购、不收集个人信息。',
  },
  {
    id: 'conscription-aid-calc',
    name: '入伍资助代偿利息测算',
    tag: 'Windows 桌面版 · 便携包',
    platform: 'Windows',
    system: 'Windows 10/11 64 位',
    version: 'v1.0（2026-11-19 11:32 构建）',
    size: '45.1 MB',
    file: '入伍资助代偿利息测算工具-20261119-1132.zip',
    sha256: '832D3D22E6BF606E65FC61AC607FD275F5E8B0B0BF247400B8A1A0406EA2CB9D',
    fallback: '',
    btn: '下载 Windows 便携版（ZIP）',
    points: [
      { k: 'ok', t: '把一名入伍学生一年度的贷款利息拆成四段，分到财政、学校、学生三方' },
      { k: 'ok', t: '按学历层次自动匹配学制，贷款额按「年度额度 × 学制」封顶，超限填不进去' },
      { k: 'ok', t: '导出 Excel 三张表：代偿与分担、分段计算、参数与说明，合计列用公式' },
      { k: 'no', t: '只适用于生源地信用助学贷款；校园地国家助学贷款不适用' },
      { k: 'note', t: '解压后请保持 exe 与 _internal 同目录，单独拷出 exe 无法运行' },
    ],
    note: '高校学生资助工作人员自行测算用的辅助工具，不替代任何官方系统或政策文件。测算结果仅供内部核对与分摊方案设计参考，不构成拨付依据。',
  },
]

function downloadSection() {
  const cards = SOFTWARE.map(
    (s) => `<article class="sw-card" id="${s.id}">
  <div class="dl-card-head">
    <span class="dl-icon">${ICON_SHIELD}</span>
    <div>
      <strong>${esc(s.name)}</strong>
      <span>${esc(s.tag)}</span>
    </div>
  </div>
  <dl class="dl-meta">
    <div><dt>版本</dt><dd>${esc(s.version)}</dd></div>
    <div><dt>大小</dt><dd>${esc(s.size)}</dd></div>
    <div><dt>系统</dt><dd>${esc(s.system)}</dd></div>
    <div><dt>费用</dt><dd>公益提供</dd></div>
  </dl>
  <ul class="dl-req sw-points">
    ${s.points.map((p) => `<li><span class="${p.k === 'ok' ? 'ok' : p.k === 'no' ? 'no' : 'dot-i'}">${p.k === 'ok' ? '✓' : p.k === 'no' ? '✕' : '·'}</span>${esc(p.t)}</li>`).join('\n    ')}
  </ul>
  <a class="btn dl-btn" href="downloads/${encodeURIComponent(s.file)}" download>
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 3v12"/><path d="m7 11 5 5 5-5"/><path d="M5 21h14"/></svg>
    ${esc(s.btn)}
  </a>
  <p class="dl-hash">SHA256 ${esc(s.sha256.slice(0, 24))}…</p>
  <p class="dl-alt">${esc(s.note)}</p>
</article>`,
  ).join('\n')

  return `<section id="download" class="dl-section">
  <div class="wrap">
    <h2>本站提供的软件：${SOFTWARE.length} 个，都是离线工具</h2>
    <p class="lede">都是公益提供、不联网、不收集信息。下载后能直接用，不需要注册账号。</p>
    <div class="sw-grid">
${cards}
    </div>
  </div>
</section>`
}

/* ---------------- 首页专栏入口 ---------------- */

function columnTeaser() {
  const picks = COLUMN_META.slice(0, 3)
  return `<section id="column-teaser">
  <div class="wrap">
    <h2>${COLUMN_META.length} 篇，写给申请资助的学生和做资助的同行</h2>
    <p class="lede">困难认定、助学贷款、奖学金、勤工助学、还款与财务规划，每篇对着政策原文核过，讲的是能照着做的步骤。</p>
    <div class="col-grid">
${picks.map((c, i) => `      <a class="col-card" href="column/${c.slug}.html">
        <span class="col-card-no">第 ${i + 1} 篇</span>
        <span class="col-card-title">${esc(c.title)}</span>
        <span class="col-card-sub">${esc(c.subtitle)}</span>
        <p class="col-card-sum">${esc(c.summary)}</p>
      </a>`).join('\n')}
    </div>
    <p style="margin:22px 0 0"><a class="btn ghost" href="column.html">查看全部 ${COLUMN_META.length} 篇 →</a></p>
  </div>
</section>`
}

/* ---------------- 专栏 ---------------- */

const COL_BY_SLUG = Object.fromEntries(COLUMN_DOCS.map((d) => [d.slug, d]))

/* 把抽取出来的块序列渲染成 HTML；连续的列表项合成一个 <ul> */
function columnBodyHtml(items) {
  const out = []
  let list = []
  const flush = () => {
    if (!list.length) return
    out.push(`<ul>${list.map((x) => `<li>${esc(x)}</li>`).join('')}</ul>`)
    list = []
  }
  for (const it of items) {
    if (it.t === 'li') { list.push(it.text); continue }
    flush()
    if (it.t === 'h2') out.push(`<h2>${esc(it.text)}</h2>`)
    else if (it.t === 'h3') out.push(`<h3>${esc(it.text)}</h3>`)
    else if (it.t === 'table') {
      const [head, ...rest] = it.rows
      out.push(
        `<table><thead><tr>${head.map((c) => `<th>${esc(c)}</th>`).join('')}</tr></thead><tbody>${
          rest.map((r) => `<tr>${r.map((c) => `<td>${esc(c)}</td>`).join('')}</tr>`).join('')
        }</tbody></table>`,
      )
    } else if (it.t === 'p') out.push(`<p>${esc(it.text)}</p>`)
  }
  flush()
  return out.join('\n')
}

function renderColumnIndex() {
  const cards = COLUMN_META.map((c, i) => `<a class="col-card" href="column/${c.slug}.html">
  <span class="col-card-no">第 ${i + 1} 篇</span>
  <span class="col-card-title">${esc(c.title)}</span>
  <span class="col-card-sub">${esc(c.subtitle)}</span>
  <p class="col-card-sum">${esc(c.summary)}</p>
</a>`).join('\n')

  const body = `
<div class="wrap col-hero">
  <h1>学生资助实务</h1>
  <p class="lede">${COLUMN_META.length} 篇，写给正在申请资助的学生，也写给做资助工作的同行。每篇都对着政策原文核过，讲的是能照着做的步骤，不是口号。</p>
</div>
<div class="wrap">
  <div class="col-grid">
${cards}
  </div>
</div>`

  return layout({
    title: `学生资助实务 · ${SITE.name}`,
    description: `学生资助实务专栏：${COLUMN_META.length} 篇，覆盖困难认定、助学贷款、奖学金、勤工助学、还款与财务规划。`,
    path: 'column.html',
    active: 'column',
    body,
  })
}

function renderColumnArticle(c) {
  const doc = COL_BY_SLUG[c.slug]
  const idx = COLUMN_META.findIndex((x) => x.slug === c.slug)
  const prev = COLUMN_META[idx - 1]
  const next = COLUMN_META[idx + 1]
  const byline = (doc.items.find((it) => it.t === 'byline') || {}).text || ''

  const body = `
<div class="wrap col-head">
  <p class="crumb"><a href="../column.html">专栏</a> / 第 ${idx + 1} 篇</p>
  <h1>${esc(c.title)}</h1>
  ${c.subtitle ? `<p class="col-sub">${esc(c.subtitle)}</p>` : ''}
  <p class="col-byline">${esc(byline)}</p>
</div>
<div class="wrap">
  <figure class="col-art">${c.art}<figcaption>${esc(c.summary)}</figcaption></figure>
</div>
<div class="wrap col-body">
  <div class="prose">
${columnBodyHtml(doc.items)}
  </div>
</div>
<div class="wrap">
  <nav class="col-nav" aria-label="专栏翻页">
    ${prev ? `<a href="${prev.slug}.html">← 上一篇：${esc(prev.title)}</a>` : '<span></span>'}
    ${next ? `<a href="${next.slug}.html">下一篇：${esc(next.title)} →</a>` : '<span></span>'}
  </nav>
</div>`

  return layout({
    title: `${c.title} · 学生资助实务 · ${SITE.name}`,
    description: c.summary,
    path: `column/${c.slug}.html`,
    base: '../',
    active: 'column',
    body,
  })
}

function renderSchedule() {
  const body = `
<div class="wrap" style="padding:40px 0 0">
  <h1 style="font-size:clamp(32px,5vw,52px);letter-spacing:-.03em;margin:0 0 14px">资助工作的一年</h1>
  <p class="lede" style="max-width:64ch;margin:0">学生会遇到的申请节点、中心全年在跑的业务、钱怎么发到手上，按月排开。具体时间以学校当年通知为准。</p>
</div>
${scheduleSection({ bare: true })}`;
  return layout({
    title: `全年日程 · ${SITE.name}`,
    description: '重庆工程职业技术大学学生资助全年日程：按月排开的申请节点、中心业务节奏与发放方式。',
    path: 'schedule.html',
    active: 'schedule',
    body,
  });
}

function renderIndex() {
  const mindmap = buildMindmap()

  const policySections = GROUPS.map(
    (g) => `<div class="group-block">
      <h3 class="group-title">${esc(g.title)} <span class="group-count">${g.items.length} 项</span></h3>
      <p style="color:var(--text-2);font-size:14.5px;margin:0 0 20px">${esc(g.desc)}</p>
      <div class="grid">${g.items.map((p) => card(p, '')).join('')}</div>
    </div>`,
  ).join('')

  const body = `
<header class="hero service-home">
  <div class="wrap">
    <p class="service-kicker">学生资助 · 办事指南</p>
    <h1>学生资助政策查询</h1>
    <p class="service-intro">查申请条件、办理流程、时间节点和材料清单。仅适用于本校，具体以学校当年通知为准。</p>
    <label for="q" class="service-search-label">你想查什么？</label>
    <div class="search-bar">
      <svg class="ic" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><circle cx="11" cy="11" r="7"/><path d="m20 20-3.6-3.6"/></svg>
      <input id="q" type="search" enterkeyhint="search" placeholder="如：临时困难、国奖、贷款" aria-label="搜索资助项目">
      <button class="clr" id="qclear" aria-label="清除" hidden>✕</button>
    </div>
    <div class="search-feedback"><p id="search-status" role="status" class="search-status">全部 ${policyCategories.length} 个资助项目</p><a id="search-jump" href="#policies" hidden>查看结果 ↓</a></div>
    <div class="service-shortcuts" aria-label="常用资助">
      <a href="policies/difficulty-assessment.html">困难认定 <span>→</span></a>
      <a href="policies/national-grant.html">国家助学金 <span>→</span></a>
      <a href="policies/temporary-subsidy.html">临时困难补助 <span>→</span></a>
      <a href="policies/student-loan.html">助学贷款 <span>→</span></a>
    </div>
    <div class="service-links">
      <a href="#policies">全部项目 ↓</a>
      <a href="schedule.html">全年日程</a>
      <a href="#mindmap">站点导图</a>
      <a href="ima.html">${IMA_NAME}</a>
      <a href="center.html">资助工作全景</a>
    </div>
    <p class="service-verified">政策整理：${policyCategories.length} 个项目 · 13 份原列依据 · 原整理日期 ${SITE.verifiedShort} · 建议 ${SITE.reviewBy}前复核</p>
  </div>
</header>



<section id="policies" class="alt">
  <div class="wrap">
    <h2 id="policy-results-heading">按类别找到你要的项目</h2>
    <p class="lede" id="policy-results-intro">国家政策 10 项，覆盖奖、助、贷、补、免。校内政策 10 项，按学年和学期评。社会捐资 1 项。不知道从哪看起，先读「家庭经济困难学生认定」，多数项目要它当前置。</p>



    <div id="results">
      <div id="ranked-results" class="grid" hidden></div>
      ${policySections}
    </div>
    <div id="noresult" class="empty" hidden>没有找到明确匹配的项目。试试“国奖”“贷款”“勤工”或“临时困难”；涉及个人资格、材料或特殊情况，请向辅导员或学校资助中心咨询。</div>
  </div>
</section>

<section id="mindmap">
  <div class="wrap">
    <h2>一张图逛完整个网站</h2>
    <p class="lede">从「CQPUE资助政策」出发：资助项目、办理流程、全年日程、资助中心、大学生资助数据库……点击任意节点，直达对应内容。</p>
    <div class="map-frame">${mindmap}</div>
    <div class="map-hint">
      <span>点击节点直达对应板块与项目</span>
      <a href="map.html">全屏查看 →</a>
    </div>
    ${DEPS}
  </div>
</section>

<section id="flow" class="alt">
  <div class="wrap">
    <h2>一份申请，要过五道关</h2>
    <p class="lede">各项目细节不一样，主线相同：学生申请，班级评议，学院审核，学校审定，然后发放。每一级都要公示。</p>
    <ul class="flow">
      ${FLOW.map((f) => `<li><h3>${esc(f.t)}</h3><p>${esc(f.d)}</p></li>`).join('')}
    </ul>
  </div>
</section>

${scheduleSection()}

${columnTeaser()}

${channelsSection()}

${imaSection()}

${downloadSection()}

<section id="disclaimer">
  <div class="wrap narrow">
    <h2>只适用于重庆工程职业技术大学</h2>
    <p class="lede">这些内容对应重庆工程职业技术大学的执行口径（原重庆工程职业技术学院）。别的学校可以拿体例去改，条件和金额不能照搬。</p>

    <div class="disc-grid">
      <div class="disc-item">
        <h3>非官方资料</h3>
        <p>由周泽维（重庆工程职业技术大学）个人独立整理，不是学校官方发布的产品。</p>
      </div>
      <div class="disc-item">
        <h3>仅供参考</h3>
        <p>全部内容仅供参考，不构成任何政策承诺或法律依据。因使用本站信息产生的后果由使用者自行承担。</p>
      </div>
      <div class="disc-item">
        <h3>以当年通知为准</h3>
        <p>政策随年度调整，具体条件、金额与办理时间以学校学生资助管理中心当年通知为准。</p>
      </div>
      <div class="disc-item">
        <h3>纯公益</h3>
        <p>无广告、无内购、无付费服务，不收集任何个人信息，也不提供付费咨询。</p>
      </div>
    </div>

    <p class="disc-foot">内容整理：周泽维　·　核对日期：${SITE.verified}　·　建议 ${SITE.reviewBy}前复核</p>
  </div>
</section>

<section id="author" class="alt">
  <div class="wrap author">
    <div>
      <h2>周泽维</h2>
      <p>我做这个项目的原因很直接：政策散在十几个文件里，学生找不到，辅导员也记不住全。整理成能查的资料，先做成安卓应用，后来又搬到网页上。</p>
      <p>没有广告，没有内购，也不收集个人信息。21 个项目的条件、流程、材料逐条对照文件核对，资助中心的业务全景来自实地梳理。</p>
      <p>别的学校想做成自己的版本？<strong>联系我</strong>，可以帮你们适配、更新。</p>
      <div class="author-cta">
        <a class="btn" href="https://aot528800-hash.github.io/me/" target="_blank" rel="noopener">看作者个人主页 ↗</a>
        <a class="btn ghost" href="#contact">加微信聊</a>
      </div>
      <p style="font-size:12.5px;color:var(--text-3);margin-top:6px">微信：${SITE.wechat.id}　·　<a href="downloads/${SITE.apk.file}" download>下载安卓版 v${SITE.apk.version}</a>　·　<a href="privacy.html">隐私政策</a></p>
    </div>
    <div>
      <dl>
        <dt>项目</dt><dd>CQPUE资助政策</dd>
        <dt>归属</dt><dd>重庆工程职业技术大学</dd>
        <dt>范围</dt><dd>21 个资助项目 · 10 个月段日程</dd>
        <dt>依据</dt><dd>13 份国家与校内政策文件</dd>
        <dt>形态</dt><dd>安卓应用 ＋ 本网页</dd>
        <dt>主页</dt><dd><a href="https://aot528800-hash.github.io/me/" target="_blank" rel="noopener">aot528800-hash.github.io/me</a></dd>
        <dt>费用</dt><dd>纯公益，无商业用途</dd>
        <dt>更新</dt><dd>${SITE.updated}</dd>
      </dl>
      ${contactBlock()}
    </div>
  </div>
</section>
`

  return layout({
    title: `${SITE.name} · ${SITE.tagline}`,
    description: SITE.desc,
    active: 'home',
    home: true,
    path: 'index.html',
    body,
  })
}

function renderPolicy(p, index) {
  const prev = policyCategories[(index - 1 + policyCategories.length) % policyCategories.length]
  const next = policyCategories[(index + 1) % policyCategories.length]

  const rules = p.rules || {}
  const positives = rules.prerequisites || []
  const negatives = [...(rules.exclusions || []), ...(rules.disqualifiers || [])]

  const cond = positives.length
    ? `<ul>${positives.map((r) => `<li><span class="mark y">✓</span><span>${esc(r)}</span></li>`).join('')}</ul>`
    : ''
  const neg = negatives.length
    ? `<div style="margin-top:16px"><h3 style="font-size:14px;color:var(--text-2);margin:0 0 10px">不能申请或会被取消资格</h3>
       <ul>${negatives.map((r) => `<li><span class="mark n">✕</span><span>${esc(r)}</span></li>`).join('')}</ul></div>`
    : ''

  const roles = p.approvalChain || []

  const chain = roles
    .map(
      (lvl, i) => `<article class="role-block" id="role-${i}" data-role="${i}">
      <header class="role-head">
        <span class="role-step">第 ${lvl.level} 级</span>
        <h3>${esc(lvl.role)}</h3>
        <span class="role-count">${lvl.steps.length} 项任务</span>
      </header>
      <ol class="role-steps">${lvl.steps
        .map((s, j) => `<li><span class="n">${j + 1}</span><div><h4>${esc(s.title)}</h4><p>${esc(s.desc)}</p></div></li>`)
        .join('')}</ol>
      ${lvl.publicity ? `<p class="role-pub">${esc(lvl.publicity)}</p>` : ''}
    </article>`,
    )
    .join('')

  const roleChips = roles
    .map(
      (lvl, i) => `<button class="role-chip" type="button" data-role="${i}">
        <span class="rc-name" title="${esc(lvl.role)}">${esc(lvl.role)}</span><span class="rc-lv">L${lvl.level}</span>
      </button>`,
    )
    .join('')

  const mats = (p.materials || [])
    .map(
      (m) => `<div><div><div class="nm">${esc(m.name)}</div>${m.note ? `<div class="nt">${esc(m.note)}</div>` : ''}</div>
      <span class="tag ${m.required ? 'r' : 'o'}">${m.required ? '必需' : '选交'}</span></div>`,
    )
    .join('')

  const tl = (p.timeline || [])
    .map((t) => `<li><div class="m">${esc(t.month)}</div><div class="e"><div>${esc(t.event)}</div></div></li>`)
    .join('')

  const related = relatedPolicies(p, policyCategories, 4).map((r) => ({
    id: r.id,
    title: r.title,
    subtitle: r.subtitle,
    reason: relationReason(p, r),
  }))

  const rel = related
    .map(
      (r) => `<a href="${r.id}.html"><div><div class="t">${esc(r.title)}</div><div class="s">${esc(r.subtitle)}</div></div><span class="why">${esc(r.reason)}</span></a>`,
    )
    .join('')

  const body = `
<div class="wrap">
  <div class="print-head">
    <div class="ph-title">${esc(p.title)} · ${SITE.name}</div>
    <div class="ph-meta">${SITE.url}/policies/${p.id}.html　·　原整理日期 ${SITE.verified}；校级原文待核　·　打印时间 <span class="ph-date"></span></div>
  </div>

  <div class="page-head">
    <div class="crumb"><a href="../index.html">首页</a> / ${esc(p.tag)}</div>
    <div class="head-row">
      <div class="head-text">
        <h1>${esc(p.title)}</h1>
        <p class="sub">${esc(p.subtitle)}</p>
      </div>
      <button class="print-btn" type="button" data-action="print">
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M7 8V4h10v4"/><rect x="4" y="8" width="16" height="8" rx="2"/><path d="M7 16h10v4H7z"/></svg>
        打印
      </button>
    </div>
    <p class="scope-inline">仅适用于重庆工程职业技术大学 · 仅供参考，非官方</p>
    <div class="meta">
      <span>${esc(p.tag)}</span>
      ${p.source ? `<span>依据 ${esc(p.source)}</span>` : ''}
      <span class="fresh">内容整理：${SITE.verified}；校级原文待核</span>
${policyReview(p).upstreamSources.filter(src=>src.id!=='cqRecognition').map(src=>`<a href="${esc(src.url)}" target="_blank" rel="noopener noreferrer">${esc(src.document)}（${src.level.includes('说明')?'官方说明':'上位文件'}）</a>`).join('')}
${p.id === "difficulty-assessment" ? `<a href="https://jw.cq.gov.cn/zwgk/zfxxgkml/zcwj/qtwj/201912/t20191226_3088402_wap.html" target="_blank" rel="noopener noreferrer">查看重庆市认定办法原文</a>` : ""}
    </div>
  </div>

  <div class="role-bar" id="roles">
    <div class="role-bar-head">
      <span class="rb-label">你是这个流程里的哪一环</span>
      <span class="rb-hint">点一下，看这一级要做什么</span>
    </div>
    <div class="role-chips">${roleChips}</div>
    <div class="role-summary" id="roleSummary" aria-live="polite"></div>
  </div>

  <div class="layout">
    <div class="content">
      <div class="block" id="s1">
        <h2><span class="num">01</span>资格条件</h2>
        <div class="cond">${cond}${neg}</div>
      </div>

      <div class="block" id="s2">
        <h2><span class="num">02</span>政策要点</h2>
        <div class="prose">${marked.parse(p.overview || '')}</div>
      </div>

      <div class="block" id="s3">
        <h2><span class="num">03</span>办理流程 <span class="h2-note">共 ${roles.length} 级，从学生到学校</span></h2>
        <div class="roles">${chain}</div>
      </div>

      <div class="block" id="s4">
        <h2><span class="num">04</span>时间节点</h2>
        <ul class="timeline">${tl}</ul>
      </div>

      <div class="block" id="s5">
        <h2><span class="num">05</span>材料清单</h2>
        <div class="mats">${mats}</div>
      </div>

      ${rel ? `<div class="block" id="s6"><h2><span class="num">06</span>相关资助</h2><div class="rel">${rel}</div></div>` : ''}

      <p class="ima-cta-line">想查全国 100+ 所高校的同类资料？<a href="../ima.html">加入共享资料库 →</a></p>
      <div class="pager">
        <a href="${prev.id}.html">← ${esc(prev.title)}</a>
        <a href="${next.id}.html">${esc(next.title)} →</a>
      </div>
    </div>

    <aside class="toc">
      <strong>本页目录</strong>
      <a href="#s1">资格条件</a>
      <a href="#s2">政策要点</a>
      <a href="#s3">办理流程</a>
      <a href="#s4">时间节点</a>
      <a href="#s5">材料清单</a>
      ${rel ? '<a href="#s6">相关资助</a>' : ''}
    </aside>
  </div>
</div>`

  return layout({
    title: `${p.title} · ${SITE.name}`,
    description: `${p.title}：${p.subtitle}。${(p.description || '').slice(0, 80)}`,
    path: `policies/${p.id}.html`,
    base: '../',
    active: 'policies',
    body,
  })
}

function renderMapPage(mindmap) {
  const body = `
<div class="wrap" style="padding:48px 0 80px">
  <h1 style="margin-bottom:28px">一张图逛完整个网站</h1>
  <div class="map-frame">${mindmap}</div>
  <p style="margin-top:18px;font-size:13px;color:var(--text-3)">点击任意节点直达对应页面；「资助项目」分支展开为 21 个项目的资助体系。</p>
</div>`
  return layout({
    title: `站点导图 · ${SITE.name}`,
    description: 'CQPUE资助政策全站导图：资助项目、办理流程、全年日程、资助中心、大学生资助数据库与隐私政策，点击节点直达。',
    active: 'mindmap',
    path: 'map.html',
    body,
  })
}

function renderCenter() {
  const bizRows = BIZ_LIST.slice(2).filter((r) => r[0] && !String(r[0]).startsWith('说明'))
  const distRows = BIZ_DIST.slice(2).filter((r) => r[0] && !String(r[1]).startsWith('合计') && !String(r[0]).startsWith('说明'))
  const rhythmRows = RHYTHM_ROWS
  const riskRows = BIZ_RISK.slice(2).filter((r) => r[0] && !String(r[0]).startsWith('说明'))
  const archiveRows = BIZ_ARCHIVE.slice(2).filter((r) => r[0] && !String(r[0]).startsWith('说明'))

  // 按门类归并业务
  const groups = []
  for (const r of bizRows) {
    let g = groups.find((x) => x.name === r[1])
    if (!g) { g = { name: r[1], items: [] }; groups.push(g) }
    const item = { no: r[0], title: r[2], desc: r[3], freq: r[4], basis: r[5], store: r[6] }
    // 学习单项奖学金是一个总称，含三项子奖，原文单列容易误解为一种
    if (String(r[2]).includes('学习单项奖学金')) {
      item.title = '学习单项奖学金（含三个子项）'
      item.desc =
        '学习优胜：每学期一次，每人 1000 元，班级加权平均分第一名（含并列，无补考）；' +
        '学习进步：每学期一次，每人 600 元，每班排名进步最多的 2 名且进步 10 名及以上；' +
        '交换生专项：从本人缴纳学费中提取，按交流学习时间对应本学年学费按月计算'
    }
    g.items.push(item)
  }
  const distMap = {}
  for (const d of distRows) distMap[d[1]] = { count: d[2], share: Number(d[3]) }

  const chips =
    `<button class="cat-chip is-on" type="button" data-cat="all">全部门类<span>${bizRows.length}</span></button>` +
    groups
      .map((g, i) => `<button class="cat-chip" type="button" data-cat="${i}">${esc(g.name.replace(/^[一二三四五六七八九十]+、/, ''))}<span>${g.items.length}</span></button>`)
      .join('')

  let internalCount = 0
  let visibleCount = 0
  for (const g of groups) {
    g.internal = INTERNAL_CAT.test(g.name)
    if (g.internal) internalCount += g.items.length
    else visibleCount += g.items.length
  }

  const groupHtml = groups
    .map(
      (g, i) => `<div class="biz-group" id="cat-${i}" data-cat="${i}" data-vis="${g.internal ? 'internal' : 'visible'}">
      <h3 class="biz-group-head">${esc(g.name)}
        <span>${g.items.length} 项 · ${g.items.reduce((n, it) => n + String(it.desc || '').split(/→|;|；/).filter((x) => x.trim()).length, 0)} 个环节</span>
        <em class="vis-tag ${g.internal ? 'is-internal' : 'is-visible'}">${g.internal ? '不对接学生' : '对接学生'}</em>
      </h3>
      ${g.items
        .map((it) => {
          const segments = String(it.desc || '').split(/→|;|；/).filter((x) => x.trim()).length
          const TAG_RULES = [
            [/审核|复核|评审|审查/, '审核'],
            [/公示/, '公示'],
            [/发放|拨付/, '发放'],
            [/系统|录入|上报|报送|导入/, '系统'],
            [/归档|存档|台账/, '归档'],
            [/核查|检查|审计|巡查|自查|追回/, '核查'],
            [/认定/, '认定'],
            [/宣传|培训|解答/, '宣传'],
          ]
          const tags = TAG_RULES.filter(([re]) => re.test(`${it.desc || ''} ${it.freq || ''}`)).map(([, t]) => t).slice(0, 4)
          return `<article class="biz-row">
          <div class="biz-no">${esc(it.no)}</div>
          <div class="biz-body">
            <div class="biz-head">
              <h4 class="biz-title">${esc(it.title.replace(/^\d+\s*/, ''))}</h4>
              ${segments > 1 ? `<span class="biz-seg">${segments} 个环节</span>` : ''}
            </div>
            <p class="biz-desc">${esc(it.desc)}</p>
            ${tags.length ? `<div class="biz-tags">${tags.map((t) => `<span class="btag">${esc(t)}</span>`).join('')}</div>` : ''}
            <div class="biz-meta">
              <span class="biz-freq">${esc(it.freq)}</span>
              ${it.basis ? `<span class="biz-basis">依据 ${esc(it.basis)}</span>` : ''}
              ${it.store ? `<span class="biz-store">归档 ${esc(it.store)}</span>` : ''}
            </div>
          </div>
        </article>`
        })
        .join('')}
    </div>`,
    )
    .join('')

  const distHtml = distRows
    .map((d, i) => {
      const name = d[1].replace(/^[一二三四五六七八九十]+、/, '')
      const share = (Number(d[3]) * 100).toFixed(1)
      return `<a class="cat-card" href="#cat-${i}">
      <div class="cat-name">${esc(name)}</div>
      <div class="cat-num"><strong>${esc(d[2])}</strong> 项<span>${share}%</span></div>
      <div class="cat-bar"><i style="width:${share}%"></i></div>
    </a>`
    })
    .join('')

  const rhythmHtml = rhythmRows
    .map((r) => `<li><div class="m">${esc(r[0])}</div><div class="e"><div>${esc(r[1])}</div><span class="rhythm-cat">${esc(r[2])}</span>${r[3] ? `<span class="rhythm-note">${esc(r[3])}</span>` : ''}</div></li>`)
    .join('')

  const riskHtml = riskRows
    .map((r) => `<div class="risk-item">
      <div class="risk-cat">${esc(r[0])}</div>
      <p class="risk-desc">${esc(r[1])}</p>
      <div class="risk-fix"><span>防控</span>${esc(r[2])}</div>
    </div>`)
    .join('')

  // 工作量指标
  const COMPLIANCE = /审核|复核|核对|公示|归档|上报|录入|统计|核查|自查|报送|留痕|追回|校验/
  const complianceCount = bizRows.filter((r) => COMPLIANCE.test(r[3] || '')).length
  const compliancePct = ((complianceCount / bizRows.length) * 100).toFixed(0)
  const routineCount = bizRows.filter((r) => /常态|随时|按需|按月|动态|实时/.test(r[4] || '')).length
  const routinePct = ((routineCount / bizRows.length) * 100).toFixed(0)

  const body = `
<div class="wrap">
  <div class="page-head">
    <div class="crumb"><a href="index.html">首页</a> / 资助中心</div>
    <h1>学生资助管理中心 · 业务全景</h1>
    <p class="sub">10 个门类、${bizRows.length} 项业务，以及全年工作节奏与风险防控要点</p>
    <p class="scope-inline">本页只适用于重庆工程职业技术大学，不适用于其他高校</p>
    <div class="meta">
      <span>校内业务梳理</span>
      <span>数据截至 2026-10-14</span>
      <span>面向资助工作者</span>
    </div>
  </div>

  <div class="center-stats">
    <div><b>${distRows.length}</b><span>业务门类</span></div>
    <div><b>${bizRows.length}</b><span>业务事项</span></div>
    <div><b>${rhythmRows.length}</b><span>全年节点</span></div>
    <div><b>${riskRows.length}</b><span>风险防控点</span></div>
  </div>

  <section class="workload" id="workload">
    <h2>资助工作不只是"收表、发钱"</h2>
    <p class="lede">把 ${bizRows.length} 项业务的流程拆开看：${complianceCount} 项（${compliancePct}%）的日常就是审核、公示、核对、归档。下面这些数字，都是可以逐项核对的。</p>

    <div class="wl-grid">
      <div class="wl-card"><b>211</b><span>审批步骤</span><p>21 条审批链合计 211 步，平均每个项目 10 步，每一步都要会议记录、签字与留痕。</p></div>
      <div class="wl-card"><b>80</b><span>处公示要求</span><p>21 个政策共 80 处公示，累计 278 个公示日；班级 2 个工作日、学院 3 个、全校 5 个，逐级公示并拍照归档。</p></div>
      <div class="wl-card"><b>4</b><span>个系统</span><p>全国学生资助管理信息系统、重庆统发系统、智慧职教平台、全国征兵网，同一批数据要重复录入与双向核对。</p></div>
      <div class="wl-card"><b>53</b><span>个归档文件夹</span><p>评审材料、发放清册、公示影像、会议记录分册归档，纸质与电子双套留存，检查时以归档材料为佐证。</p></div>
      <div class="wl-card"><b>${routineCount}</b><span>项常态业务（${routinePct}%）</span><p>按月发放、动态认定、随时受理投诉举报——每月都在跑，却从不出现在"重要节点"里。</p></div>
      <div class="wl-card"><b>10</b><span>条风险防控点</span><p>资格审核、重复资助、学籍异动、信息安全、资金安全……每条背后都是一套核验动作，漏一项就要追回。</p></div>
    </div>

    <h3 class="wl-sub">一件奖助学金，从交表到到账要过多少手</h3>
    <div class="wl-flow">
      <span>学生提交</span><i>→</i><span>班级评议</span><i>→</i><span>辅导员核实</span><i>→</i><span>学院审核</span><i>→</i><span>学院公示</span><i>→</i><span>中心复核</span><i>→</i><span>领导小组审定</span><i>→</i><span>校长办公会</span><i>→</i><span>全校公示</span><i>→</i><span>财务发放</span><i>→</i><span>系统录入</span><i>→</i><span>材料归档</span>
    </div>

    <h3 class="wl-sub">被看见的，和实际发生的</h3>
    <div class="wl-compare">
      <div class="wl-row wl-head"><div>外面看到的</div><div>实际要做的</div></div>
      <div class="wl-row"><div>收一张申请表</div><div>核验困难认定等级、成绩排名、贷款记录、学籍状态、处分情况，任一项不符都要退回重来</div></div>
      <div class="wl-row"><div>盖章走流程</div><div>平均 10 个审批步骤，每一级都要有会议记录、签字和留痕，任何一环缺失都算程序瑕疵</div></div>
      <div class="wl-row"><div>公示 5 天</div><div>21 个政策共 80 处公示要求，三级公示天数分别累计，公示照片、异议处理记录全部归档</div></div>
      <div class="wl-row"><div>发一笔钱</div><div>全国系统与重庆统发系统双录入，银行流水逐笔核对，重复发放、学籍异动当月就要停发或追回</div></div>
      <div class="wl-row"><div>年底交个表</div><div>53 个归档文件夹、纸质电子双套、10 条风险防控点逐项自查，巡视审计时逐条对账</div></div>
    </div>

    <div class="wl-close">
      <p>少一级公示算程序违规。晚一天上报要写情况说明。名单错了，钱要追回来。</p>
      <p>这些事做对了没人提，做错了要有人担责。所以很多人只看见"收表发钱"那一步。</p>
      <p>把流程摊开写，是想让"资助工作"这四个字有个具体的分量。不是诉苦。</p>
      <p class="wl-note">数字来自本校业务梳理，数据截至 2026-10-14。用于说明工作量结构，不针对任何部门或个人。有出入以学校当年文件为准。</p>
    </div>
  </section>

  <div class="block" id="c1">
    <h2><span class="num">01</span>十个门类</h2>
    <div class="cat-grid">${distHtml}</div>
  </div>

  <div class="block" id="c2">
    <h2><span class="num">02</span>${bizRows.length} 项业务清单</h2>
    <p class="block-lede">${visibleCount} 项与学生直接对接：申请、领取、认定。另外 ${internalCount} 项不对接学生，用于资金分配、监督检查、系统报送和材料归档。这些不出现在学生日历上，但同样占用时间。</p>
    <div class="vis-chips" role="group" aria-label="按接触范围筛选">
      <button class="vis-chip is-on" data-vis="all">全部 <span>${bizRows.length}</span></button>
      <button class="vis-chip" data-vis="visible">对接学生 <span>${visibleCount}</span></button>
      <button class="vis-chip" data-vis="internal">不对接学生 <span>${internalCount}</span></button>
    </div>
    <div class="cat-chips">${chips}</div>
    <div class="biz-wrap">${groupHtml}</div>
  </div>

  <div class="block" id="c3">
    <h2><span class="num">03</span>全年工作节奏</h2>
    <p class="block-lede">按学年周期梳理的常规节奏，供年度计划编制与任务提醒参考；具体时间以当年上级通知和校内便笺为准。</p>
    <ul class="timeline rhythm">${rhythmHtml}</ul>
  </div>

  <div class="block" id="c4">
    <h2><span class="num">04</span>风险与防控</h2>
    <p class="block-lede">来自历年巡视审计、清退统计与重复发放追回记录，评审与发放前应逐项对照。</p>
    <div class="risk-grid">${riskHtml}</div>
  </div>

  <div class="block" id="c5">
    <h2><span class="num">05</span>材料归档</h2>
    <p class="block-lede">业务材料按门类分册归档，纸质与电子双套留存。当前工作区共 ${archiveRows.length} 个已编号业务文件夹，另有历史备份目录单独存放。</p>
    <div class="archive-note">
      评审材料、发放清册、公示影像、会议记录均需留痕，检查时以归档材料为佐证。
    </div>
  </div>

  <p class="center-foot">数据来源：学生资助管理中心业务全景总表（G 盘全目录结构实地扫描，2026-10-14）。业务依据：财教〔2021〕310号、渝财规〔2022〕6号、渝财教〔2024〕172号及校本级制度。</p>
</div>`

  return layout({
    title: `资助中心业务全景 · ${SITE.name}`,
    description: '重庆工程职业技术大学学生资助管理中心 10 大门类、47 项业务的全景梳理，含全年工作节奏与风险防控要点。',
    path: 'center.html',
    active: 'center',
    body,
  })
}

function renderPrivacy() {
  const md = `本站页面本身不设置账号、个人信息提交表单或广告服务。所有页面均为静态文件，由 GitHub Pages 托管；托管及网络传输所涉及的访问日志等数据以对应服务商的隐私政策为准。

**关于访问计数**：页脚显示的“本站累计访问”由第三方计数服务 Vercount（events.vercount.one，开源计数项目）提供，只统计访问次数与访客总数；为区分访客总数，它会在本站域名下设置一个值为 1 的功能性 Cookie，不读取、不存储任何个人身份信息；该服务本身的隐私政策以其官网为准。除此之外，本站不接入任何其他统计、推送、广告或追踪服务。

开发者：周泽维（个人开发者，非学校官方）

本站内容依据学校及国家、重庆市公开的资助政策文件整理，**非学校官方发布**。政策可能随年度调整，具体条件、金额与办理时间**以学校学生资助管理中心当年通知为准**。本站不构成任何政策承诺或法律依据。

完整隐私政策（含安卓应用端说明）见应用内「关于 → 隐私政策」页面，要点如下：

- 不收集、不上传、不存储任何个人信息
- 无账号、无登录、无支付、无广告、无内购
- 除页脚 Vercount 计数为区分访客总数而设的一个第一方功能性 Cookie（值为 1，不含任何身份信息）外，不使用其他 Cookie 与追踪技术
- 除页脚 Vercount 计数（只记总数）外，不接入第三方统计、推送、广告或崩溃上报 SDK
- 安卓应用不申请相机、麦克风、通讯录、位置、短信、存储等敏感权限

生效日期：2026 年 12 月 28 日`

  const body = `
<div class="wrap" style="padding:48px 0 96px;max-width:760px">
  <h1>隐私政策</h1>
  <div class="prose" style="margin-top:24px">${marked.parse(md)}</div>
</div>`
  return layout({ title: `隐私政策 · ${SITE.name}`, description: '本站不收集个人信息，无广告；页脚访问计数由 Vercount 提供，只记总数。', path: 'privacy.html', body })
}

function render404() {
  const body = `
<div class="wrap" style="padding:120px 0;text-align:center">
  <h1 style="font-size:clamp(40px,7vw,72px);letter-spacing:-.03em;margin:0 0 12px">页面走丢了</h1>
  <p style="color:var(--text-2);margin:0 0 28px">这个地址没有对应的内容，可能是链接过期了。</p>
  <a class="btn" href="index.html">返回首页</a>
</div>`
  return layout({ title: '页面未找到 · CQPUE资助政策', description: '页面不存在或已迁移：请从站点首页重新进入，或用站点导图与搜索找到目标政策页面。', path: '404.html', noindex: true, body })
}

/* ------------------------------------------------------------------ 输出 */

rmSync(OUT, { recursive: true, force: true })
mkdirSync(join(OUT, 'assets'), { recursive: true })
mkdirSync(join(OUT, 'policies'), { recursive: true })

// 二维码图片：有就复制，没有就跳过（绝不渲染占位图或假二维码）
const wechatSrc = SITE.wechat.dir
const wechatFiles = []
if (existsSync(wechatSrc)) {
  for (const name of readdirSync(wechatSrc)) {
    if (!/\.(png|jpe?g|webp|svg)$/i.test(name)) continue
    const from = join(wechatSrc, name)
    const to = join(OUT, 'assets/wechat', name)
    mkdirSync(dirname(to), { recursive: true })
    copyFileSync(from, to)
    wechatFiles.push(name)
  }
}
wechatFiles.sort()

// IMA 知识库二维码：同样有就复制，没有就跳过
const imaSrc = SITE.ima.dir
const imaFiles = []
if (existsSync(imaSrc)) {
  for (const name of readdirSync(imaSrc)) {
    if (!/\.(png|jpe?g|webp|svg)$/i.test(name)) continue
    const from = join(imaSrc, name)
    const to = join(OUT, 'assets/ima', name)
    mkdirSync(dirname(to), { recursive: true })
    copyFileSync(from, to)
    imaFiles.push(name)
  }
}
imaFiles.sort()

// 安装包：仓库根 downloads/ → site/downloads/。
// 2026-11-18 起下载走本站同源，不再依赖 release-assets.githubusercontent.com。
// 文件缺失时不生成占位按钮，只在构建日志里提示，避免线上出现 404 的下载键。
const dlSrc = 'downloads'
const MISSING_DL = []
for (const name of SOFTWARE.map((sw) => sw.file)) {
  const from = join(dlSrc, name)
  if (!existsSync(from)) { MISSING_DL.push(name); continue }
  const to = join(OUT, 'downloads', name)
  mkdirSync(dirname(to), { recursive: true })
  copyFileSync(from, to)
}
if (MISSING_DL.length) console.warn('⚠ 缺少安装包，下载按钮会 404：' + MISSING_DL.join('、'))

writeFileSync(join(OUT, 'assets/site.css'), CSS, 'utf8')
writeFileSync(join(OUT, 'assets/icon.svg'), ICON_SHIELD, 'utf8')
writeFileSync(join(OUT, 'assets/site.js'), SITE_JS, 'utf8')

// 社交预览封面：源文件在 assets/og-cover.png，有就复制，没有就提示（不生成占位图）
if (existsSync('assets/og-cover.png')) {
  copyFileSync('assets/og-cover.png', join(OUT, 'assets/og-cover.png'))
} else {
  console.warn('⚠ 缺少 assets/og-cover.png，社交转发会退化成文字卡')
}

// 设计令牌说明随站发布（两站共用一份，源自 assets/DESIGN.md）
if (existsSync('assets/DESIGN.md')) {
  copyFileSync('assets/DESIGN.md', join(OUT, 'DESIGN.md'))
}
writeFileSync(join(OUT, '.nojekyll'), '', 'utf8')
writeFileSync(join(OUT, 'index.html'), renderIndex(), 'utf8')
writeFileSync(join(OUT, '404.html'), render404(), 'utf8')
writeFileSync(join(OUT, 'privacy.html'), renderPrivacy(), 'utf8')
writeFileSync(join(OUT, 'map.html'), renderMapPage(buildMindmap(false)), 'utf8')
writeFileSync(join(OUT, 'center.html'), renderCenter(), 'utf8')
writeFileSync(join(OUT, 'ima.html'), renderIma(), 'utf8')
writeFileSync(join(OUT, 'schedule.html'), renderSchedule(), 'utf8')

// 专栏：索引页 + 15 篇文章页
mkdirSync(join(OUT, 'column'), { recursive: true })
writeFileSync(join(OUT, 'column.html'), renderColumnIndex(), 'utf8')
COLUMN_META.forEach((c) => {
  writeFileSync(join(OUT, 'column', `${c.slug}.html`), renderColumnArticle(c), 'utf8')
})

policyCategories.forEach((p, i) => {
  writeFileSync(join(OUT, 'policies', `${p.id}.html`), renderPolicy(p, i), 'utf8')
})

const pages = ['', 'map.html', 'center.html', 'ima.html', 'privacy.html', 'schedule.html', 'column.html']
  .concat(COLUMN_META.map((c) => `column/${c.slug}.html`))
  .concat(policyCategories.map((p) => `policies/${p.id}.html`))

writeFileSync(
  join(OUT, 'robots.txt'),
  SITE.url ? `User-agent: *\nAllow: /\nSitemap: ${SITE.url}/sitemap.xml\n` : 'User-agent: *\nAllow: /\n',
  'utf8',
)

if (SITE.url) {
  writeFileSync(
    join(OUT, 'sitemap.xml'),
    `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${pages.map((u) => `  <url><loc>${SITE.url}/${u}</loc><lastmod>${SITE.verifiedShort}</lastmod></url>`).join('\n')}
</urlset>`,
    'utf8',
  )
}

console.log(`站点已生成：${OUT}/`)
console.log(`  首页 1 · 政策页 ${policyCategories.length} · 导图页 1 · 资助中心 1 · 资料库 1 · 隐私 1 · 404 1`)
