/**
 * 政策数据的检索与互链逻辑。
 * 抽成纯函数，便于单元测试，也避免两个视图各写一份。
 */

/** Deterministic phrases and evidence-backed topic IDs; not eligibility rules. */
export const SEARCH_INTENTS = [
  ['difficulty-assessment',['困难认定','家庭经济困难','家里困难','家庭困难','建档认定','困难等级','经济困难认定','认定']],
  ['national-scholarship',['国奖','国家级奖学金']],
  ['encouragement-scholarship',['国励','励志奖','励志']],
  ['national-grant',['国助','国家助学金','助学金']],
  ['zhumeng-scholarship',['筑梦奖','筑梦']],
  ['student-loan',['生源地贷款','助学贷款','学贷','贷款','国开行','续贷','贷款回执','贷款毕业确认','还款']],
  ['military-compensation',['入伍补偿','入伍代偿','服兵役补偿','学费补偿','贷款代偿','应征入伍','当兵','参军','入伍']],
  ['military-tuition-waiver',['退役复学','退伍复学','退役学费','退伍学费','退役免学费']],
  ['military-grant',['退役助学金','退伍助学金','退役士兵助学金','退役军人助学金','退役士兵','退伍士兵']],
  ['green-channel',['绿色通道','先入学后缴费','新生缓缴','没钱报到','先报到','缓交学费','缓缴学费']],
  ['grassroots-compensation',['基层就业','基层服务','基层补偿','乡镇就业']],
  ['president-honor',['校长奖','校长荣誉','校长奖学金']],
  ['comprehensive-scholarship',['综合奖','综合奖学金','学习综合']],
  ['excellence-scholarship',['优胜奖','学习优胜','班级第一','第一名']],
  ['progress-scholarship',['进步奖','学习进步','排名进步']],
  ['exchange-scholarship',['交换生奖','交换生','交换学习']],
  ['tuition-waiver',['学费减免','免学费','学费全免','减免学费','学费免除','学费减','减免']],
  ['freshman-subsidy',['新生困难补助','新生补助','困难新生','新生困难']],
  ['temporary-subsidy',['临时困难','突然困难','突发困难','突发变故','家里出事','家里突然出事','家里出变故','家里生病','家人生病','临时补助','应急补助']],
  ['holiday-subsidy',['节假日慰问','寒暑假慰问','节日慰问','慰问金']],
  ['work-study',['勤工','勤工俭学','校内兼职','校内岗位','做兼职','勤工助学岗位']],
];
/** Historical export retained for callers outside this module. */
export const SEARCH_ALIASES = Object.fromEntries(SEARCH_INTENTS.flatMap(([id,terms])=>terms.map(t=>[t,id])));

/** 正文里出现这些词时，可以跳到对应政策 */
export const ALIAS_LINKS = {
  困难认定: 'difficulty-assessment',
  家庭经济困难: 'difficulty-assessment',
  国开行贷款: 'student-loan',
  校内奖学金: 'president-honor',
  基层就业: 'grassroots-compensation',
  服兵役: 'military-compensation',
  退役士兵: 'military-grant',
}

/** 时间节点类型 → 标签与颜色 */
export const TYPE_META = {
  notice: { label: '公告通知', color: 'var(--blue)' },
  student: { label: '学生行动', color: 'var(--orange)' },
  counselor: { label: '辅导员审核', color: 'var(--green)' },
  center: { label: '资助中心', color: 'var(--purple)' },
  publicity: { label: '公示节点', color: 'var(--red)' },
  leadership: { label: '领导小组', color: 'var(--indigo)' },
  all: { label: '全流程', color: 'var(--gray)' },
}

const FALLBACK_TYPE = { label: '节点', color: 'var(--gray)' }

export function typeMeta(type) {
  return TYPE_META[type] || FALLBACK_TYPE
}

/** 标题 + 别名 → 政策 id */
export function buildLinkMap(policies) {
  const map = {}
  for (const p of policies) map[p.title] = p.id
  Object.assign(map, ALIAS_LINKS)
  return map
}

export function escapeRe(s) {
  return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
}

/** 构造正文互链的正则（长词优先，避免「国家奖学金」截断「国家励志奖学金」） */
export function buildLinkRe(policies) {
  const terms = [...new Set([...policies.map((p) => p.title), ...Object.keys(ALIAS_LINKS)])]
    .filter((t) => t && t.length >= 4)
    .sort((a, b) => b.length - a.length)
    .map(escapeRe)
  return new RegExp('(' + terms.join('|') + ')', 'g')
}

/** 按互链词切分正文，split 带捕获组会把分隔符一起保留 */
export function segments(text, re) {
  return String(text || '').split(re)
}

/** Longest non-overlapping explicit policy mentions first, then precise source/amount/text.
 * No fuzzy guess from arbitrary single characters, no qualification decisions. */
export function searchPolicies(policies, rawQuery, withEvidence = false) {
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
}

/**
 * 相关资助：按「在本政策正文里被提及的次数」排序。
 * 标题权重 2（明确指代），别名权重 1（「困难认定」这类通用词出现频率过高，
 * 权重太大反而会把真正相关的项目挤掉）。
 */
export function relatedPolicies(policy, all, limit = 4) {
  if (!policy) return []

  const corpus = [
    policy.overview,
    policy.description,
    ...(policy.rules?.prerequisites || []),
    ...(policy.rules?.exclusions || []),
    ...(policy.rules?.disqualifiers || []),
    ...(policy.approvalChain || []).flatMap((lvl) => (lvl.steps || []).map((s) => `${s.title} ${s.desc}`)),
    ...(policy.timeline || []).map((t) => `${t.event} ${t.desc || ''}`),
    ...(policy.materials || []).map((m) => `${m.name} ${m.note || ''}`),
  ].join(' ')

  const count = (needle) => {
    let n = 0
    let i = 0
    while ((i = corpus.indexOf(needle, i)) !== -1) {
      n++
      i += needle.length
    }
    return n
  }

  const scored = []
  for (const p of all) {
    if (p.id === policy.id) continue
    let score = count(p.title) * 2
    for (const [alias, id] of Object.entries(ALIAS_LINKS)) {
      if (id === p.id) score += count(alias)
    }
    if (score > 0) scored.push({ p, score })
  }

  const picked = scored.sort((a, b) => b.score - a.score).slice(0, limit).map((s) => s.p)

  // 正文提及太少时，用同类（国家/校内）政策补齐，避免出现只有一条的相关列表
  if (picked.length < 3) {
    for (const p of all) {
      if (p.id === policy.id || picked.includes(p)) continue
      if (p.tag !== policy.tag) continue
      picked.push(p)
      if (picked.length >= 3) break
    }
  }

  return picked
}

/** 把正文拆成句子，用于判断「为什么相关」 */
function sentencesOf(policy) {
  const corpus = [
    policy.overview,
    policy.description,
    ...(policy.rules?.prerequisites || []),
    ...(policy.rules?.exclusions || []),
    ...(policy.rules?.disqualifiers || []),
    ...(policy.approvalChain || []).flatMap((lvl) => (lvl.steps || []).map((s) => `${s.title} ${s.desc}`)),
    ...(policy.timeline || []).map((t) => `${t.event} ${t.desc || ''}`),
    ...(policy.materials || []).map((m) => `${m.name} ${m.note || ''}`),
  ].join('\n')

  return corpus.split(/\n|。|；|;/).map((s) => s.trim()).filter(Boolean)
}

function namesFor(other) {
  const names = [other.title]
  for (const [alias, id] of Object.entries(ALIAS_LINKS)) {
    if (id === other.id) names.push(alias)
  }
  return names
}

/**
 * 相关资助的推荐理由，尽量用原文里已有的关系，而不是泛泛的「相关」。
 * 优先级：前置条件 > 互斥 > 可同时获得 > 流程提及 > 同属一类。
 */
export function relationReason(policy, other) {
  if (!policy || !other) return ''
  const names = namesFor(other)
  const has = (text) => names.some((n) => n && String(text).includes(n))

  if ((policy.rules?.prerequisites || []).some(has)) return '申请前置'

  const negatives = [...(policy.rules?.exclusions || []), ...(policy.rules?.disqualifiers || [])]
  if (negatives.some(has)) return '同年互斥'

  const sentences = sentencesOf(policy)
  const mentioned = sentences.filter(has)

  if (mentioned.some((s) => /同时获得|可同时|不冲突|互不影响/.test(s))) return '可同时获得'
  if (mentioned.some((s) => /不能同时|不得同时|互斥/.test(s))) return '同年互斥'

  const inFlow =
    (policy.approvalChain || []).some((lvl) => (lvl.steps || []).some((st) => has(`${st.title} ${st.desc}`))) ||
    (policy.timeline || []).some((t) => has(`${t.event} ${t.desc || ''}`)) ||
    (policy.materials || []).some((m) => has(`${m.name} ${m.note || ''}`))
  if (inFlow) return '流程涉及'

  if (mentioned.length) return '文中提到'

  return policy.tag === other.tag ? `同属${policy.tag.replace('政策', '')}` : '相关'
}
