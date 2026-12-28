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
    var resultsHeading = document.getElementById('policy-results-heading');
    var resultsIntro = document.getElementById('policy-results-intro');
    var originalHeading = resultsHeading.textContent, originalIntro=resultsIntro.textContent;
    groups.forEach(function(g,i){g.querySelectorAll('.card').forEach(function(c){c.dataset.groupIndex=i;});});
    var SEARCH_INTENTS = [["difficulty-assessment",["困难认定","家庭经济困难","家里困难","家庭困难","建档认定","困难等级","经济困难认定","认定"]],["national-scholarship",["国奖","国家级奖学金"]],["encouragement-scholarship",["国励","励志奖","励志"]],["national-grant",["国助","国家助学金","助学金"]],["zhumeng-scholarship",["筑梦奖","筑梦"]],["student-loan",["生源地贷款","助学贷款","学贷","贷款","国开行","续贷","贷款回执","贷款毕业确认","还款"]],["military-compensation",["入伍补偿","入伍代偿","服兵役补偿","学费补偿","贷款代偿","应征入伍","当兵","参军","入伍"]],["military-tuition-waiver",["退役复学","退伍复学","退役学费","退伍学费","退役免学费"]],["military-grant",["退役助学金","退伍助学金","退役士兵助学金","退役军人助学金","退役士兵","退伍士兵"]],["green-channel",["绿色通道","先入学后缴费","新生缓缴","没钱报到","先报到","缓交学费","缓缴学费"]],["grassroots-compensation",["基层就业","基层服务","基层补偿","乡镇就业"]],["president-honor",["校长奖","校长荣誉","校长奖学金"]],["comprehensive-scholarship",["综合奖","综合奖学金","学习综合"]],["excellence-scholarship",["优胜奖","学习优胜","班级第一","第一名"]],["progress-scholarship",["进步奖","学习进步","排名进步"]],["exchange-scholarship",["交换生奖","交换生","交换学习"]],["tuition-waiver",["学费减免","免学费","学费全免","减免学费","学费免除","学费减","减免"]],["freshman-subsidy",["新生困难补助","新生补助","困难新生","新生困难"]],["temporary-subsidy",["临时困难","突然困难","突发困难","突发变故","家里出事","家里突然出事","家里出变故","家里生病","家人生病","临时补助","应急补助"]],["holiday-subsidy",["节假日慰问","寒暑假慰问","节日慰问","慰问金"]],["work-study",["勤工","勤工俭学","校内兼职","校内岗位","做兼职","勤工助学岗位"]]];
    var searchPolicies = function searchPolicies(policies, rawQuery, withEvidence = false) {
  const norm = value => String(value ?? '').normalize('NFKC').toLowerCase().replace(/[\s\p{P}\p{S}]/gu,'')
  const raw=String(rawQuery ?? '').trim().slice(0,300)
  const q=norm(raw)
  if (!q || q.length<2) return []
  const exact=policies.filter(p=>norm(p.title)===q)
  if (exact.length) return withEvidence ? exact.map(policy=>({policy,kind:"direct"})) : exact
  const terms=[]
  for (const p of policies) terms.push({id:p.id,term:norm(p.title),score:120})
  for (const [id,aliases] of SEARCH_INTENTS) for (const alias of aliases) {
    if (policies.some(p=>p.id===id)) terms.push({id,term:norm(alias),score:90})
  }
  // Broad ambiguous intents deliberately expose multiple relevant policies.
  const broad=[
    ['奖学金',['national-scholarship','encouragement-scholarship','president-honor','comprehensive-scholarship','excellence-scholarship','progress-scholarship','exchange-scholarship','zhumeng-scholarship']],
    ['退役',['military-tuition-waiver','military-grant']], ['退伍',['military-tuition-waiver','military-grant']],
    ['困难补助',['temporary-subsidy','freshman-subsidy']],
    ['学费补偿',['military-compensation','grassroots-compensation']],
    ['贷款代偿',['military-compensation','grassroots-compensation']],
    ['学费交不起',['student-loan','green-channel']], ['交不起学费',['student-loan','green-channel']],
    ['缴不起学费',['student-loan','green-channel']], ['学费缴不起',['student-loan','green-channel']],
    ['没钱交学费',['student-loan','green-channel']],
    ['新生学费交不起',['green-channel','student-loan']], ['新生交不起学费',['green-channel','student-loan']],
    ['新生缴不起学费',['green-channel','student-loan']], ['报到交不起学费',['green-channel','student-loan']],
    ['新生没钱交学费',['green-channel','student-loan']],
  ]
  for (const [term,ids] of broad) for (const id of ids) if(policies.some(p=>p.id===id)) terms.push({id,term:norm(term),score:80})
  const found=[], negated=[]
  for (const t of terms) {
    if(t.term.length<2) continue
    let start=q.indexOf(t.term)
    while(start!==-1) {
      const prefix=q.slice(Math.max(0,start-5),start);
      if(/(?:不是|并非|非|不属于|没有)$/.test(prefix)) negated.push({start,end:start+t.term.length});
      else found.push({...t,start,end:start+t.term.length});
      start=q.indexOf(t.term,start+1)
    }
  }
  found.sort((a,b)=>(b.term.length-a.term.length)||(b.score-a.score)||(a.start-b.start))
  const selected=[]
  for (const hit of found) {
    if(negated.some(x=>hit.start>=x.start&&hit.end<=x.end)) continue
    if(selected.some(x=>hit.start<x.end&&hit.end>x.start&&(x.start!==hit.start||x.end!==hit.end))) continue
    if(!selected.some(x=>x.id===hit.id&&x.start===hit.start&&x.end===hit.end)) selected.push(hit)
  }
  const strong=new Map()
  for(const h of selected) {
    const prev=strong.get(h.id)
    if(!prev||h.score>prev.score||h.score===prev.score&&h.start<prev.start) strong.set(h.id,h)
  }
  const scores=[]
  // Generic question noise is removed only at boundaries; never synthesize a new policy fact.
  const precise=q.replace(/^(请问|我想问|想问|我想知道|请教|老师|您好|你好)+/,'').replace(/(怎么办理|怎么申请|如何申请|怎么弄|怎么办|怎么查|是什么|有哪些|多少钱|多少|吗|啊|呢|呀|谢谢)+$/,'')
  for (const p of policies) {
    const h=strong.get(p.id)
    if(h) { const contextBoost=p.id==='green-channel'&&/(新生|报到)/.test(q)&&/(交不起|缴不起|没钱交学费)/.test(q)?15:0; scores.push({p,score:h.score+contextBoost,position:h.start,kind:h.score>=90?"direct":"related"});continue }
    // When explicit intents exist, do not promote unrelated body mentions.
    if(strong.size) continue
    if(precise.length<3) continue
    const title=norm(p.title),meta=norm([p.subtitle,p.tag,p.source].filter(Boolean).join(' ')),body=norm(p.description)
    let score=0
    if(title.includes(precise)) score=70
    else if(meta.includes(precise)) score=55
    else if(precise.length>=4&&body.includes(precise)) score=40
    if(score) scores.push({p,score,position:0,kind:"related"})
  }
  return scores.sort((a,b)=>b.score-a.score||a.position-b.position).map(x=>withEvidence?{policy:x.p,kind:x.kind}:x.p)
};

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
      if (!/^[\d,.]+(万)?$/.test(t)) return false;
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
})();