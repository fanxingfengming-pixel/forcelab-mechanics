# 力觉 ForceLab

工程力学交互实验室（Euler–Bernoulli 静定简支梁）。第四阶段接入同源 AI 教学服务：

- **能力 A / `explain`**：受控教学讲解与苏格拉底式纠偏，数值只能通过 `{{factId}}` 引用求解器事实表；
- **能力 B / `nl_to_params`**：自然语言调参草案，AI 只返回结构化参数，前端确认后由 `src/solver/` 校验并真实重算 A/B；
- **离线降级**：未配置 API Key、15 秒超时或网络异常时，自动切换为“离线规则引导（非实时大模型）”，绝不冒充在线 AI。

## 本地启动

```bash
npm install
# Windows PowerShell
Copy-Item .env.example .env
# macOS / Linux
cp .env.example .env
# 编辑 .env，填入 AI_API_BASE_URL / AI_API_KEY / AI_MODEL
npm run dev
```

打开 Vite 输出的本地地址即可。Vite dev middleware 会在同源提供 `GET/POST /api/ai-tutor`。

`npm run preview` 同样通过 `configurePreviewServer` 挂载该接口，便于本地验证生产构建。

## 环境变量

| 变量 | 必填 | 说明 |
| --- | --- | --- |
| `AI_API_BASE_URL` | 是 | OpenAI 兼容接口根地址，例如 `https://api.openai.com/v1`、`https://api.deepseek.com/v1`，不要以 `/` 结尾 |
| `AI_API_KEY` | 是 | 服务端密钥；留空即进入离线规则引导模式 |
| `AI_MODEL` | 是 | 模型名称，例如 `gpt-4o-mini` |

- 仅服务端读取（Vite dev/preview middleware 或 Serverless Function），**不会**写入前端代码或构建产物；
- 不要使用 `VITE_` 前缀；
- `.env` 已被 `.gitignore` 忽略，只提交 `.env.example`。

## 同源接口

- 开发 / 预览：`vite.config.ts` 中的 `forcelab-ai-tutor` 插件；
- 可部署 Serverless Function：`api/ai-tutor.ts`（Vercel 自动识别 `api/` 目录）；
- 两条路径共用 `server/aiTutor.ts` 与 `server/nodeHttp.ts`。

请求示例：

```http
GET /api/ai-tutor
→ { "configured": true }
```

```http
POST /api/ai-tutor
Content-Type: application/json

{ "mode": "explain", "context": { "input": {}, "facts": [], "assumptions": [], "userQuestion": "…", "prediction": null, "ab": null } }
```

服务端保护：

| 项目 | 限制 |
| --- | --- |
| 上游请求超时 | 15 秒（客户端同样 15 秒） |
| 请求体 | 16 KB |
| 用户问题 | 1200 字符 |
| 自然语言调参语句 | 500 字符 |
| 频率限制 | 20 次 / 分钟 / 来源 IP（进程内滑动窗口，Serverless 实例间不共享） |

## 零幻觉约束

1. 前端发送只读事实表（输入参数 + 求解器输出），每条含唯一 `factId`、数值与单位；
2. System Prompt 禁止模型做数值运算，涉及数值必须写 `{{factId}}`；
3. 服务端与前端双重校验：`factId` 白名单、`citations` 与占位符一致、禁止直接写带单位数值；
4. 校验通过后，前端用本工况求解器事实表替换占位符并高亮；校验失败自动回退本地校核模板；
5. `nl_to_params` 仅接受 `L/E/I/P/a/q` 白名单字段，点击“应用并重算”后仍由 `solveBeam` 校验并重新计算，不采信模型给出的任何结果数值。

## 测试与构建

```bash
npm run test
npm run build
```

## 部署

- 静态站点：`npm run build` 产物在 `dist/`，但静态托管没有 `/api/ai-tutor`，界面会自动显示离线规则引导徽章；
- Vercel：构建命令 `npm run build`、输出目录 `dist`，`api/ai-tutor.ts` 自动作为 Serverless Function；在项目设置中配置上述三个环境变量；
- 其他平台：可复用 `server/nodeHttp.ts` 的 `handleNodeHttp` 适配为对应运行时入口（如 Express：`app.all('/api/ai-tutor', …)`）。

