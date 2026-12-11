/**
 * 可部署的 Serverless Function：POST /api/ai-tutor
 *
 * Vercel 会自动识别 api/ 目录并提供 Node 运行时；环境变量在项目设置中配置：
 * AI_API_BASE_URL / AI_API_KEY / AI_MODEL。
 */

import type { ServerResponse } from 'node:http'
import { createRateLimiter } from '../server/aiTutor.js'
import { handleNodeHttp, type NodeRequest } from '../server/nodeHttp.js'

// 单个 Serverless 实例内的基础频率限制（跨实例不共享）
const limiter = createRateLimiter()

export default async function handler(req: NodeRequest, res: ServerResponse): Promise<void> {
  await handleNodeHttp(
    req,
    res,
    {
      AI_API_BASE_URL: process.env.AI_API_BASE_URL,
      AI_API_KEY: process.env.AI_API_KEY,
      AI_MODEL: process.env.AI_MODEL,
    },
    limiter,
  )
}
