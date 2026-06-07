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
