/// <reference types="vitest/config" />
import { defineConfig, loadEnv, type Plugin } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { createRateLimiter, type AiTutorEnv } from './server/aiTutor'
import { handleNodeHttp } from './server/nodeHttp'

/**
 * 开发 / 预览服务器上的同源 AI 接口。
 * 环境变量只在此 Node 侧读取，不会进入客户端构建产物。
 */
function aiTutorPlugin(env: Record<string, string>): Plugin {
  const limiter = createRateLimiter()
  const aiEnv: AiTutorEnv = {
    AI_API_BASE_URL: env.AI_API_BASE_URL,
    AI_API_KEY: env.AI_API_KEY,
    AI_MODEL: env.AI_MODEL,
  }

  return {
    name: 'forcelab-ai-tutor',
    configureServer(server) {
      server.middlewares.use('/api/ai-tutor', (req, res) => {
        void handleNodeHttp(req, res, aiEnv, limiter)
      })
    },
    configurePreviewServer(server) {
      server.middlewares.use('/api/ai-tutor', (req, res) => {
        void handleNodeHttp(req, res, aiEnv, limiter)
      })
    },
  }
}

// https://vite.dev/config/
export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, '.', '')

  return {
    plugins: [react(), tailwindcss(), aiTutorPlugin(env)],
    test: {
      environment: 'node',
      include: ['src/**/*.test.ts'],
    },
  }
})
