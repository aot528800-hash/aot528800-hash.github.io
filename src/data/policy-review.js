/** Public-policy provenance only. No student records. Original policy values live in policies.js. */
export const OFFICIAL_SOURCES = {
  cqRecognition: {
    document: '渝教财发〔2019〕10号', level: '重庆市',
    url: 'https://jw.cq.gov.cn/zwgk/zfxxgkml/zcwj/qtwj/201912/t20191226_3088402_wap.html',
    reviewedOn: '2026-12-27', reviewedScope: '第24、25条：申请、学校认定及全流程期限；结果公示最低时长。不代替本校院级细则。',
  },
  nationalAwards: {
    document: '财教〔2024〕181号', level: '国家',
    url: 'https://jkw.mof.gov.cn/zhengcefabu/202410/t20241029_3946420.htm',
    alternateOfficialUrl: 'https://www.moe.gov.cn/jyb_xxgk/moe_1777/moe_1779/202410/t20241029_1159726.html',
    reviewedOn: '2026-12-27', reviewedScope: '高校本专科国家奖助学金调整文件；校内申请、排序、公示及发放细节待核。',
  },
  cqAwards: {
    document: '渝财教〔2024〕172号', level: '重庆市',
    url: 'https://czj.cq.gov.cn/zwgk_268/zfxxgkml/zcwj/qtwj/202412/t20241205_13865738.html',
    reviewedOn: '2026-12-27', reviewedScope: '高校本专科助学金三档及奖助学金调整。校内执行细节待核。',
  },
  nationalLoan: {
    document: '财教〔2024〕188号', level: '国家',
    url: 'https://nmg.mof.gov.cn/tongzhitonggao/202412/t20241204_3948955.htm',
    alternateOfficialUrl: 'https://www.moe.gov.cn/jyb_xxgk/moe_1777/moe_1779/202411/t20241104_1160686.html',
    reviewedOn: '2026-12-27', reviewedScope: '本专科国家助学贷款及对应服兵役、基层就业补偿代偿年度上限调整；个体资格、校内流程待核。',
  },
  cqFunding: {
    document: '渝财规〔2022〕6号', level: '重庆市',
    url: 'https://czj.cq.gov.cn/zwgk_268/zfxxgkml/zcwj/gfxwj/202209/t20220902_11070427_wap.html',
    reviewedOn: '2026-12-27', reviewedScope: '资助资金管理制度和适用高校范围；数额应结合后续调整，附件和校内执行待逐条核。',
  },
  zhumengContext: {
    document: '教育部2024年筑梦奖学金公开活动说明（背景资料）', level: '国家公开说明',
    url: 'https://www.moe.gov.cn/jyb_zzjg/huodong/202402/t20240201_1113785.html',
    reviewedOn: null, reviewedScope: '定位教育部项目背景入口，本轮HTTP503未能取得正文；非校级评审文件，本校名额、金额、申请条件待核。',
  },
  greenContext: {
    document: '重庆市政府2024年学生资助公开说明（政策解读）', level: '重庆市公开说明',
    url: 'https://www.cq.gov.cn/zwgk/zfxxgkzl/fdzdgknr/zdmsxx/jy/jy_ssqk/202410/t20241012_13702006.html',
    reviewedOn: '2026-12-27', reviewedScope: '绿色通道制度说明，非本校执行细则。',
  },
  nationalFunding: {
    document: '财教〔2021〕310号', level: '国家',
    url: 'https://jkw.mof.gov.cn/zxzyzf/xszzbzjf/202202/t20220223_3789428.htm',
    alternateOfficialUrl: 'https://www.mof.gov.cn/gp/xxgkml/kjs/202202/t20220223_3789426.htm',
    reviewedOn: '2026-12-27', reviewedScope: '正式发布的学生资助资金管理办法通知网页，附件细则尚未逐条核查。',
  },
};
// Each policy ID must be present even when its school-level source is unavailable.
// Empty array means no applicable authoritative original identified this round.
export const POLICY_SOURCE_IDS = {
  'difficulty-assessment':['cqRecognition'],
  'national-scholarship':['nationalAwards','cqAwards','nationalFunding'],
  'encouragement-scholarship':['nationalAwards','cqAwards','nationalFunding'],
  'national-grant':['nationalAwards','cqAwards','nationalFunding'],
  'zhumeng-scholarship':['zhumengContext'],
  'student-loan':['nationalLoan'],
  'military-compensation':['nationalLoan','cqFunding'],
  'military-tuition-waiver':['nationalLoan','cqFunding'],
  'military-grant':['cqAwards','nationalAwards'],
  'green-channel':['greenContext'],
  'grassroots-compensation':['cqFunding','nationalLoan'],
  'president-honor':[],
  'comprehensive-scholarship':[],
  'excellence-scholarship':[],
  'progress-scholarship':[],
  'exchange-scholarship':[],
  'tuition-waiver':[],
  'freshman-subsidy':[],
  'temporary-subsidy':[],
  'holiday-subsidy':[],
  'work-study':[],
};
// Preserve the existing Web display projection without changing the App data or APK.
export const WEB_POLICY_OVERRIDES = {
  'zhumeng-scholarship': { subtitle: '4000元/年 · 中国教育发展基金会项目' },
  'president-honor': { subtitle: '个人 1 万 · 团队 1.5–2 万' },
};
export function webPolicies(policies) {
  return policies.map(p => ({...p,...(WEB_POLICY_OVERRIDES[p.id]||{})}));
}
export function policyReview(p) {
  if (!Object.hasOwn(POLICY_SOURCE_IDS,p.id)) throw Error('缺少核查登记 '+p.id);
  const ids=POLICY_SOURCE_IDS[p.id];
  return {
    id:p.id, title:p.title, category:p.tag, recordedBasis:p.source || null,
    applicableObjectAsRecorded:p.rules?.prerequisites || [],
    amountSummaryAsRecorded:p.subtitle || null,
    descriptionAsRecorded:p.description || null,
    timelineAsRecorded:p.timeline || [],
    procedureLevelsAsRecorded:(p.approvalChain || []).map(l=>({level:l.level,role:l.role,publicity:l.publicity||null})),
    upstreamSources:ids.map(id=>({id,...OFFICIAL_SOURCES[id]})),
    upstreamStatus:ids.length?'已定位上位正式文件或官方说明（仅限各来源注明范围，非整项确认）':'未核实适用权威原文',
    schoolReviewStatus:'待核：未取得本校适用的正式制度原文/当年通知',
    schoolOfficialUrl:null, schoolLastReviewed:null, fullPolicyLastReviewed:null,
  };
}
