import { describe, expect, it, vi } from 'vitest'
import {
  buildExplainSystemPrompt,
  buildNlToParamsSystemPrompt,
  createRateLimiter,
  handleAiTutorRequest,
  parseModelJson,
} from '../../server/aiTutor'

const ENV = {
  AI_API_BASE_URL: 'https://example.com/v1',
  AI_API_KEY: 'test-key',
  AI_MODEL: 'test-model',
}

const INPUT = { loadType: 'point_load' as const, L: 4, E: 200e9, I: 8e-6, P: 10e3, a: 2 }

function explainRequest() {
  return {
    mode: 'explain' as const,
    context: {
      input: INPUT,
      facts: [{ factId: 'reaction.RA', statement: '左支座反力', value: 5e3, unit: 'N' }],
      assumptions: ['线弹性'],
      userQuestion: '为什么反力不变？',
      prediction: null,
      ab: null,
    },
  }
}

function mockFetchWith(content: unknown): typeof fetch {
  return (async () =>
    new Response(JSON.stringify({ choices: [{ message: { content: JSON.stringify(content) } }] }), {
      status: 200,
      headers: { 'Content-Type': 'application/json' },
    })) as unknown as typeof fetch
}

describe('同源 AI 服务核心', () => {
  it('频率限制：超过窗口上限后拒绝', () => {
    const limiter = createRateLimiter(2, 60_000)
    expect(limiter.check('ip').allowed).toBe(true)
    expect(limiter.check('ip').allowed).toBe(true)
    expect(limiter.check('ip').allowed).toBe(false)
    expect(limiter.check('other').allowed).toBe(true)
  })

  it('未配置密钥时返回 AI_NOT_CONFIGURED，绝不调用上游', async () => {
    const fetchImpl = vi.fn()
    const result = await handleAiTutorRequest(
      { mode: 'explain', context: {} },
      {
        env: { AI_API_BASE_URL: '', AI_API_KEY: '', AI_MODEL: '' },
        clientKey: 'ip',
        limiter: createRateLimiter(5, 60_000),
        fetchImpl: fetchImpl as unknown as typeof fetch,
      },
    )
    expect(result.status).toBe(503)
    expect(result.body.ok).toBe(false)
    if (!result.body.ok) expect(result.body.code).toBe('AI_NOT_CONFIGURED')
    expect(fetchImpl).not.toHaveBeenCalled()
  })

  it('稳定解析 ```json 包裹的输出', () => {
    expect(parseModelJson('```json\n{"a":1}\n```')).toEqual({ a: 1 })
  })

  it('System Prompt 明确禁止数值运算并要求占位符', () => {
    expect(buildExplainSystemPrompt()).toContain('严禁')
    expect(buildExplainSystemPrompt()).toContain('{{factId}}')
    expect(buildNlToParamsSystemPrompt()).toContain('proposedParams')
    expect(buildNlToParamsSystemPrompt('buckling')).toContain('supportType')
    expect(buildNlToParamsSystemPrompt('buckling')).toContain('两端固定')
  })

  it('上游返回合法 JSON 时透出结构化讲解', async () => {
    const result = await handleAiTutorRequest(explainRequest(), {
      env: ENV,
      clientKey: 'ip-ok',
      limiter: createRateLimiter(5, 60_000),
      fetchImpl: mockFetchWith({
        narration: '左支座反力为 {{reaction.RA}}。',
        citations: ['reaction.RA'],
        socraticHint: '请观察挠度曲线。',
        nextExperiment: '把 E 加倍后再观察。',
      }),
    })
    expect(result.status).toBe(200)
    expect(result.body.ok).toBe(true)
    if (result.body.ok && result.body.mode === 'explain') {
      expect(result.body.data.citations).toEqual(['reaction.RA'])
    }
  })

  it('M6 自然语言草案支持 supportType，并经服务端白名单复验', async () => {
    const result = await handleAiTutorRequest(
      {
        mode: 'nl_to_params',
        moduleType: 'buckling',
        utterance: '把约束改成两端固定，杆长改成 4 米和现在对比',
        input: { L: 3, d: 0.04, E: 200e9, P: 20e3, supportType: 'pinned_pinned' },
      },
      {
        env: ENV,
        clientKey: 'ip-buckling',
        limiter: createRateLimiter(5, 60_000),
        fetchImpl: mockFetchWith({
          proposedParams: { supportType: 'fixed_fixed', L: 4 },
          autoSaveCurrentAsA: true,
          summary: '切换为两端固定并将杆长改为 4 m，与当前工况对比',
        }),
      },
    )
    expect(result.status).toBe(200)
    expect(result.body.ok).toBe(true)
    if (result.body.ok && result.body.mode === 'nl_to_params') {
      expect(result.body.data.proposedParams).toEqual({ supportType: 'fixed_fixed', L: 4 })
      expect(result.body.data.autoSaveCurrentAsA).toBe(true)
    }
  })

  it('上游编造 factId 时返回 AI_INVALID_OUTPUT，交由前端回退', async () => {
    const result = await handleAiTutorRequest(explainRequest(), {
      env: ENV,
      clientKey: 'ip-invalid',
      limiter: createRateLimiter(5, 60_000),
      fetchImpl: mockFetchWith({
        narration: '反力为 {{reaction.RC}}。',
        citations: ['reaction.RC'],
        socraticHint: '',
        nextExperiment: '再试一次。',
      }),
    })
    expect(result.status).toBe(200)
    expect(result.body.ok).toBe(false)
    if (!result.body.ok) expect(result.body.code).toBe('AI_INVALID_OUTPUT')
  })

  it('上游超时返回 AI_TIMEOUT', async () => {
    const hangingFetch = ((_: unknown, init?: RequestInit) =>
      new Promise((_resolve, reject) => {
        init?.signal?.addEventListener('abort', () => reject(new Error('aborted')))
      })) as unknown as typeof fetch

    const result = await handleAiTutorRequest(explainRequest(), {
      env: ENV,
      clientKey: 'ip-timeout',
      limiter: createRateLimiter(5, 60_000),
      timeoutMs: 20,
      fetchImpl: hangingFetch,
    })
    expect(result.status).toBe(504)
    expect(result.body.ok).toBe(false)
    if (!result.body.ok) expect(result.body.code).toBe('AI_TIMEOUT')
  })
})
