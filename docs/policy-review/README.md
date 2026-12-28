# 政策核查流程（离线维护工具）
- 唯一政策业务正文、金额摘要、对象、材料、时间、审批层级来自 src/data/policies.js；网站既有两个摘要覆盖迁入 src/data/policy-review.js 并保持原值。详情、搜索、日程共用网站投影，日程既有月度执行摘要仍在同一数据源；不能用搜索意图推断资格。
- src/data/policy-review.js 是唯一来源登记。checklist.json 和 official-sources.json 由如下命令生成；校级正式原文/当年通知尚未取得，21项一律单独记待核，不得凭其他高校公告或上位文件断言校内流程。公开说明仅作背景。空链接为明确缺失。
- 每学期开始前及国家/重庆政策正式发布后，在仓库根运行：
  1. node scripts/export-policy-review.mjs > docs/policy-review/checklist.json
  2. node scripts/export-policy-review.mjs --sources > docs/policy-review/official-sources.json
  3. python scripts/check-policy-sources.py --baseline docs/policy-review/source-baseline.json > review-YYYY-MM-DD.json
  4. 对报告的不可访问、位置/正文变化、新来源、HTML差异逐一复核；哈希不变不表示法定效力。新快照不自动覆盖已批准基线。对照通知文号、施行日期、适用层级、对象、金额、期限，留存原文证据（禁止采集个人信息）；如有冲突，列旧值/新值/条款/来源/影响页面，交负责人确认后才改主数据。更新核对日期仅针对实际核对字段，而非整站。
  5. 运行 npm run build:site、npm run test:unit、npm run build、npm run test:static 及浏览器回归；核验链接、导图、日程、详情、搜索一致。经批准才发布。
- 脚本仅从维护环境读取已登记的公开官方URL，不发送学生输入，不改任何政策数据、不部署、不自动认定新旧文件。网站运行期间不调用此脚本或任何外部API。
