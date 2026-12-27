(function () {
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
    var SEARCH_ALIASES = {"突然困难":"临时困难补助","突发困难":"临时困难补助","家里困难":"家庭经济困难学生认定","家庭困难":"家庭经济困难学生认定","国奖":"国家奖学金","国励":"国家励志奖学金","励志":"国家励志奖学金","助学金":"国家助学金","贷款":"生源地信用助学贷款","国开行":"生源地信用助学贷款","当兵":"服兵役","入伍":"服兵役","退役":"退役","勤工":"勤工助学","减免":"学费减免","绿色通道":"绿色通道","认定":"家庭经济困难学生认定"};
    var searchPolicies = function searchPolicies(policies, rawQuery) {
  const q = String(rawQuery || '').trim()
  if (!q) return []

  const lower = q.toLowerCase()
  const expanded = Object.keys(SEARCH_ALIASES)
    .filter((k) => q.includes(k))
    .map((k) => SEARCH_ALIASES[k].toLowerCase())

  const hits = []
  const hit = (text) => text.includes(lower) || expanded.some((t) => text.includes(t))

  for (const p of policies) {
    const title = String(p.title || '').toLowerCase()
    const meta = [p.subtitle, p.tag, p.source].filter(Boolean).join(' ').toLowerCase()
    const body = String(p.description || '').toLowerCase()

    // 标题命中排最前；其次副标题/标签/依据；最后才是简介里顺带提到
    let score = 0
    if (hit(title)) score = 3
    else if (hit(meta)) score = 2
    else if (hit(body)) score = 1

    if (score) hits.push({ p, score })
  }

  hits.sort((a, b) => b.score - a.score)
  return hits.map((h) => h.p)
};

    function run() {
      var v = (q.value || '').trim();
      var matches = new Set(v ? searchPolicies(records, v).map(function (p) { return p.id; }) : records.map(function (p) { return p.id; }));
      clear.hidden = !v;
      var shown = 0;
      cards.forEach(function (c, i) {
        var hit = matches.has(records[i].id);
        c.style.display = hit ? '' : 'none';
        if (hit) shown++;
      });
      groups.forEach(function (g) {
        var all = [].slice.call(g.querySelectorAll('.card'));
        var count = all.filter(function (c) { return c.style.display !== 'none'; }).length;
        g.style.display = count ? '' : 'none';
        g.querySelector('.group-count').textContent = v ? count + ' / ' + all.length + ' 项' : all.length + ' 项';
      });
      none.hidden = shown > 0;
      status.textContent = v ? '找到 ' + shown + ' / ' + cards.length + ' 个资助项目' : '全部 ' + cards.length + ' 个资助项目';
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
})();