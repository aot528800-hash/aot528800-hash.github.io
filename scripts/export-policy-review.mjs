// Run from repo root: node scripts/export-policy-review.mjs [--sources]
import { policyCategories, annualSchedule } from '../src/data/policies.js'
import { webPolicies, policyReview, OFFICIAL_SOURCES } from '../src/data/policy-review.js'
const policies=webPolicies(policyCategories)
const checklist=policies.map(policyReview)
if(checklist.length!==21||new Set(checklist.map(p=>p.id)).size!==21) throw Error('政策清单完整性异常')
const output=process.argv.includes('--sources')?{
  schemaVersion:1, purpose:'仅核查公开官方资料；监控与政策内容分离',
  sources:Object.entries(OFFICIAL_SOURCES).map(([id,s])=>({id,...s,policies:checklist.filter(p=>p.upstreamSources.some(x=>x.id===id)).map(p=>p.id)})),
  missingPolicySources:checklist.filter(p=>p.upstreamSources.length===0).map(p=>p.id),
  pendingSchoolSources:checklist.map(p=>({id:p.id,basis:p.recordedBasis,status:p.schoolReviewStatus,url:p.schoolOfficialUrl})),
}:{
  schemaVersion:1, scope:'仅生成核查清单，不修改政策内容；所有字段为站点现有资料的快照，并非整项事实已核实',
  policies:checklist, annualScheduleAsRecorded:annualSchedule,
}
console.log(JSON.stringify(output,null,2))
