# LocalDone Agent

LocalDone Agent 是一个面向「本地探索：周末闲时活动规划」赛题的全栈 Hackathon 项目骨架。它不是普通推荐系统，而是一个本地生活规划与执行 Agent：用户输入一句自然语言需求后，系统后续会识别人群、偏好、时间、预算和场景，并结合城市沙盒、评价洞察、攻略信息、交通状态、拥挤程度和可预约状态，生成多套有趣且可执行的出行方案。

## 技术栈

- Next.js App Router
- TypeScript
- Tailwind CSS
- Vercel 友好部署结构

## 运行命令

```bash
npm install
npm run dev
```

本地启动后访问 `http://localhost:3000`。

## 当前已实现

- 首页展示项目名 `LocalDone Agent`
- 自然语言需求输入框
- `生成方案` 按钮占位
- 项目说明区：城市沙盒、用户评价洞察、多 Agent 规划、一键执行
- API 占位路由：`sandbox`、`pois`、`reviews`、`guides`、`availability`、`plan`、`execute`
- 模块化目录：`lib/sandbox`、`lib/agents`、`lib/tools`、`lib/scoring`、`lib/types`

## LLM-ready 配置

默认不需要真实 LLM。项目会使用 `mockProvider` 和规则版多 Agent 链路，本地 demo 可以直接运行。

如需接入 OpenAI-compatible Chat Completions 服务，创建 `.env.local` 并填写：

```bash
LLM_PROVIDER=openai-compatible
LLM_BASE_URL=https://your-compatible-host
LLM_CHAT_COMPLETIONS_PATH=/v1/chat/completions
LLM_API_KEY=your_api_key
LLM_MODEL=your_model_name
```

LongCat 本地配置示例：

```bash
LLM_PROVIDER=openai-compatible
LLM_BASE_URL=https://api.longcat.chat/openai
LLM_CHAT_COMPLETIONS_PATH=/v1/chat/completions
LLM_API_KEY=your_longcat_api_key
LLM_MODEL=LongCat-Flash-Chat
```

以上配置会请求 `https://api.longcat.chat/openai/v1/chat/completions`。API Key 只放在 `.env.local` 或 Vercel 等部署平台的环境变量里，不要写进代码或提交到仓库；前端页面不会读取或暴露 API Key。

如果 `LLM_API_KEY`、`LLM_BASE_URL` 或 `LLM_MODEL` 任意一项缺失，系统会自动回退到 `mockProvider` 和规则逻辑，`POST /api/plan` 不会因为没有 Key 而崩溃。

当前 LLM 只做两件事：

- 意图理解增强：基于规则解析结果补充或修正 intent，不允许返回任意结构。
- 方案审查文案增强：只基于已经选出的 POI、reviews、traffic、availability 输出判断，不允许编造店铺、价格、地址或评价。

事实依据仍然来自本地城市沙盒数据：`data/generated/*.json`。

可以用下面的命令做最小服务端连通测试。没有 API Key 时会走 mockProvider；配置了 OpenAI-compatible 服务后会测试真实 provider 的 `generateJson` 解析能力。

```bash
npm run test:llm
```

## Execution Adapter Demo

`POST /api/execute` 是 execution-ready demo adapter。它只会把选中的方案整理成可确认的动作清单和草稿，不会真实订座、购票、发送消息、写入日历或调用外部商户服务。

当前 adapter 会生成：

- 订座/预约确认草稿
- 票务/场次确认草稿
- 同行消息草稿
- 出发提醒草稿
- 导航顺序
- 日历占位草稿
- 备用点切换策略

未来可以把这些 demo adapter 替换为真实服务适配层，例如美团/商户预约、票务平台、地图导航、系统日历、短信或 IM 消息服务。替换时应保持同一套 `ExecutionPlan` 结构，让前端继续展示“待用户确认 / Adapter ready / 待接入真实服务”等状态，避免把草稿误展示成真实完成。

## Context Adapter Layer

当前项目没有依赖任何真实外部 API。地图、天气、预约和执行能力全部通过 Mock Adapter 实现，用来验证真实产品架构，而不是让 LLM 随机编造事实。

已实现的上下文适配层：

- Mock Map API：`GET/POST /api/maps/route`
  - 来源：`mock_weighted_topology.json`、`mock_route_matrix.json`、POI 环境字段。
  - 输出：路线耗时、步行距离、换乘、拥堵、停车压力、天气风险。
  - 未来可替换：`amapAdapter`、`googleMapsAdapter`、`meituanMapAdapter`。

- Mock Weather API：`GET /api/weather/forecast`
  - 输入：`currentDay`、`timeWindow`、`districtId` / `district`。
  - 输出：天气类型、温度、降雨概率、热风险、户外舒适度和天气风险提示。
  - 未来可替换：真实天气服务。

- Mock Availability Service
  - 来源：`mock_availability.json` 和 POI 的 `agentOperationalRules`。
  - 输出：是否需要预约、是否高峰、排队风险、票务/座位风险、备用点。
  - 未来可替换：美团商户、票务平台、预约系统。

`PlanEvaluatorAgent` 会调用这些 service 计算 mobility、comfort、risk、execution readiness 和 route coherence。前端展示的是自然语言依据，例如“短步行”“降雨风险”“建议提前确认预约”，底部 Inspect 区才展示 raw mock payload。

## 后续模块规划

1. City Sandbox Simulator
   - 生成城市 POI、营业状态、交通状态、拥挤度、天气和预约状态。

2. Mock API Layer
   - 为 POI、评价、攻略、可预约状态和执行动作提供稳定 mock 数据。

3. Multi-Agent Planning
   - 拆分需求理解 Agent、城市检索 Agent、方案规划 Agent、预算与风险评估 Agent、执行 Agent。

4. Scoring Engine
   - 根据兴趣匹配、距离、预算、拥挤度、可预约状态和时间窗口对方案打分。

5. Execution Simulator
   - 模拟订座、购票、下单、发消息、设置提醒等动作，形成可展示的执行链路。

6. Frontend Visualization
   - 展示多套方案、地图/时间线、预算拆解、拥挤度、预约状态和执行进度。

## LocalDone Agent设计文档
一、项目概述

LocalDone Agent 是一个面向本地生活场景的短时活动规划与执行型 Agent。用户只需要输入一句自然语言需求，例如“今天想和朋友出去玩，别太贵”或“下午带 5 岁小朋友出去 4 小时，别太累”，系统即可自动理解用户意图，并结合城市 POI、天气、交通、预算、同行人、预约风险、排队风险等因素，生成几套可执行的本地生活方案。

本项目的核心目标不是简单推荐地点，而是模拟一个真实本地生活产品中的“规划 + 决策 + 执行准备”闭环：系统不仅告诉用户去哪，还会判断什么时候去、怎么转场、是否适合同行人、是否需要预约，以及出发前需要准备哪些动作。

由于比赛环境没有提供真实地图、商户、天气、票务或预约数据，项目构建了一个虚构城市沙盒 Asteria City，通过 Mock API 模拟真实产品未来可接入的地图、天气、POI、评价、预约与执行服务。

二、系统架构

LocalDone Agent 采用 Next.js + TypeScript 构建 Web UI 与后端 API，整体架构分为四层：

第一层是用户交互层。用户在 Web 页面输入自然语言需求，也可以补充预算、饮食偏好、同行年龄、出行方式等偏好。前端负责展示生成状态、方案卡片、Ready Pack 执行清单以及 Inspect 技术调试区。

第二层是多 Agent 规划层。系统通过多个 Agent 协作完成从意图识别到方案生成的过程，包括 MoodIntentAgent、Candidate Retrieval、PlanEvaluatorAgent、PlanComposerAgent、PlanSupervisor 和 ExecutionAgent。

第三层是城市沙盒与 Mock API 层。Asteria City 中包含多个区域、交通节点、POI 类型与风险信号。系统通过 Mock Map、Weather、Availability、Review 等 Adapter 模拟真实外部 API 调用，使 Agent 能够基于路线、天气、排队、预约和评价风险做判断。

第四层是执行准备层。用户选择某套方案后，ExecutionAgent 会生成 Ready Pack，包括路线整理、天气检查、风险提醒、预约准备、群消息草稿、提醒事项和真实服务接入状态。当前版本为 Demo 执行闭环，不会真实订座、购票、下单或发送消息，但保留了未来接入真实服务的接口设计。

三、Agent Pipeline 设计

LocalDone Agent 的主流程如下：

MoodIntentAgent：意图识别
解析用户输入中的场景、时间、预算、同行人、活动偏好和限制条件。例如识别“带小朋友”“雨天”“想游泳”“看牙医”“带宠物”等显性或隐性意图。对于明确活动，如游泳、羽毛球、电影、麻将、牙医等，系统会触发 explicitActivityIntent，要求方案必须包含对应类型的 POI，避免用无关地点替代。
Candidate Retrieval：候选地点筛选
从 Asteria City 沙盒中检索候选 POI。POI 按 playGroups、subCategory、scenarioTags、audienceTags 和 contextTags 组织，覆盖社交娱乐、文化娱乐、放松疗愈、运动活力、亲子家庭、户外自然、商场稳妥、服务增强和必要本地生活服务等场景。
PlanEvaluatorAgent：评分与风险判断
对候选地点进行综合评分，考虑意图匹配度、预算、时间窗口、天气、交通、同行人适配、活动时长、预约需求、排队风险和安全限制。系统区分 hard guard 与 soft penalty：未成年人不适合的活动、服务支持点不能作为主玩法、强意图不允许被替代等属于硬约束；路程稍远、价格略高、需要预约等则降分并进入风险提醒。
PlanComposerAgent：路线编排
将地点组合成可执行路线。系统会考虑活动最小时长、饭点规则、转场时间和缓冲时间。例如电影至少预留约 150 分钟，剧本杀和密室通常需要 3 小时以上；非饭点不默认安排正餐；路线之间需要计算交通与步行时间，避免时间轴冲突。
PlanSupervisor：方案复核
对生成结果进行二次审查，检查是否出现意图偏离、亲子误入成人场景、单人推荐强多人活动、时间倒序、活动时长不足、路线过度压缩等问题。若发现风险，会在方案中加入提醒或触发 fallback 策略。
ExecutionAgent：执行准备
在用户选择方案后生成 Ready Pack。Ready Pack 不直接宣称“已预约”或“已发送”，而是展示“已整理”“需确认”“待接入真实服务”等状态，体现从生成式规划向确定性执行的过渡。
四、工具调用链路与 Mock API

系统设计了多类 Mock Adapter，用于模拟真实产品中必须接入的外部服务：

Mock Map API：返回路线耗时、步行距离、换乘次数、交通方式和交通风险。支持地铁、打车、步行、自驾和公交等模式。带宠物场景下，公共交通会被降权或提示限制。
Mock Weather API：返回天气、温度、降雨概率、户外舒适度等信息。户外自然类 POI 会与天气强绑定，下雨或高温时降权。
Mock Availability API：模拟预约状态、余位、排队风险和热门时段。
Mock Review Signals：模拟评价中的噪音、座位舒适度、排队、价格不透明、停车困难等体感风险。
Execution Adapter：模拟预约、提醒、群消息、路线准备等执行动作的结构化输出。

通过这些 Mock API，系统可以在没有真实外部数据的比赛环境中展示完整的产品架构。未来若接入真实地图、天气、美团/大众点评、票务、订座、日历和消息服务，只需替换对应 Adapter，而不需要重写 Agent 流程。

五、异常处理与兜底机制

LocalDone Agent 设置了多层异常处理机制，以保证普通请求不会直接失败或空结果：

No Empty Plan Guarantee
对普通本地生活需求，系统至少应返回一套可出发方案。若严格筛选后没有结果，会启动 fallback planner，根据用户意图提供保守可执行方案，而不是直接显示空白。
Fallback Planning
当 LLM 不可用、超时或候选不足时，系统使用规则与 Mock 数据生成兜底方案。例如用户说“户外运动”，即使天气不佳，也会给出室内运动馆或商场稳妥方案作为替代。
LLM Timeout 与 Demo Safe Mode
LLM 调用不会无限阻塞主流程。若 LongCat 请求失败或超时，系统会自动切换到规则规划或 mock provider，保证线上 Demo 可用。
风险提示优先于静默失败
对预算偏高、排队、预约、天气、交通、装备、未成年人限制等问题，系统会优先在 riskWarnings 中说明，而不是直接过滤掉所有方案。
测试回归机制
项目设置 smoke planner cases，用于检查典型场景是否跑偏，例如“想游泳必须推荐体育场馆”“看牙医不能推荐餐厅电影”“带宠物出行要考虑公共交通限制”“单人场景不应强推烧烤、KTV、麻将”等。

六、项目亮点与未来扩展

本项目的亮点在于将本地生活推荐从“地点列表”升级为“可执行路线 + 风险判断 + 出发准备”。它不仅考虑用户想去哪，还考虑是否适合当前时间、天气、同行人、预算与交通条件。

未来可以进一步接入真实地图 API、天气 API、商户 POI API、预约/票务 API、日历与消息提醒服务，使 Ready Pack 中的动作从 demo 状态升级为真实执行。同时，Planner Memory 可以基于用户反馈持续沉淀偏好与失败案例，使系统在多次使用后更懂用户。
