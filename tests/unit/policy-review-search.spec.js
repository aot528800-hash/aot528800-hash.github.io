import { describe, expect, it } from 'vitest'
import cases from '../fixtures/synthetic-search-cases.json'
import { policyCategories } from '../../src/data/policies.js'
import { webPolicies, policyReview, POLICY_SOURCE_IDS, OFFICIAL_SOURCES } from '../../src/data/policy-review.js'
import { searchPolicies } from '../../src/lib/policy.js'
const records=webPolicies(policyCategories)
describe('合成学生搜索回归（非真实学生日志）',()=>{
  for(const c of cases.cases) it(c.kind+': '+c.question,()=>{
    const ids=searchPolicies(records,c.question).map(p=>p.id)
    if(c.empty) expect(ids).toEqual([])
    if(c.first) expect(ids[0]).toBe(c.first)
    for(const id of c.includes) expect(ids).toContain(id)
    for(const id of c.excludes) expect(ids).not.toContain(id)
  })
})
describe('核查元数据不冒充完整核实',()=>{
 it('21项目全部登记且无多余ID，校级仍待核',()=>{
  expect(Object.keys(POLICY_SOURCE_IDS).sort()).toEqual(records.map(p=>p.id).sort())
  for(const p of records) {
    const r=policyReview(p)
    expect(r.recordedBasis).toBe(p.source)
    expect(r.amountSummaryAsRecorded).toBe(p.subtitle)
    expect(r.timelineAsRecorded).toEqual(p.timeline)
    expect(r.schoolOfficialUrl).toBeNull()
    expect(r.schoolLastReviewed).toBeNull()
    expect(r.fullPolicyLastReviewed).toBeNull()
    expect(r.schoolReviewStatus).toContain('待核')
  }
 })
 it('官方链接均为 HTTPS，范围明确，未使用其他高校替代',()=>{
  for(const s of Object.values(OFFICIAL_SOURCES)){
    expect(s.url).toMatch(/^https:\/\//)
    expect(s.reviewedScope.length).toBeGreaterThan(8)
  }
 })
})

it('多意图无需唯一主项，模糊学费困难仅提供相关入口',()=>{
 const explicit=searchPolicies(records,'国奖和贷款',true)
 expect(explicit.map(x=>x.kind)).toEqual(['direct','direct'])
 const broad=searchPolicies(records,'学费交不起',true)
 expect(broad.map(x=>x.kind)).toEqual(['related','related'])
})
