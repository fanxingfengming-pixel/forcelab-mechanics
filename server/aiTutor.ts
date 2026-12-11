/**
 * 力觉 ForceLab —— 同源 AI 教学服务核心（Node / Serverless 共用）
 *
 * 设计要点：
 * - API Key 只从服务端环境变量读取，永不回传前端；
 * - 15 秒上游超时、请求体与问题长度上限、简单内存频率限制；
 * - 强制 OpenAI 兼容接口返回 JSON，并在服务端复验 factId 与字段白名单；
 * - 所有失败都有明确错误码，前端据此切换离线规则引导。
 */

import {
  AI_RATE_LIMIT_MAX,
  AI_RATE_LIMIT_WINDOW_MS,
  AI_TIMEOUT_MS,
  isAiConfigured,
  validateAiTutorRequest,
  validateExplainOutput,
  validateNlToParamsOutput,
} from '../src/lib/aiContract.js'
import type {
  AiErrorResponse,
  AiTutorErrorCode,
  AiHealthResponse,
  AiTutorResponse,
} from '../src/types/ai.js'
import type { LabType } from '../src/types/lab.js'

export interface AiTutorEnv {
  AI_API_BASE_URL?: string
  AI_API_KEY?: string
  AI_MODEL?: string
}

export interface RateLimitResult {
  allowed: boolean
  retryAfterMs: number
}

export interface RateLimiter {
  check(key: string): RateLimitResult
}

/** 进程内滑动窗口限流（Serverless 冷启动实例之间不共享，仅作基础保护） */
export function createRateLimiter(
  max: number = AI_RATE_LIMIT_MAX,
  windowMs: number = AI_RATE_LIMIT_WINDOW_MS,
): RateLimiter {
  const hits = new Map<string, number[]>()

  return {
    check(key: string): RateLimitResult {
      const now = Date.now()
      const recent = (hits.get(key) ?? []).filter((time) => now - time < windowMs)
      if (recent.length >= max) {
        hits.set(key, recent)
        return { allowed: false, retryAfterMs: windowMs - (now - recent[0]) }
      }
      recent.push(now)
      hits.set(key, recent)

      if (hits.size > 5_000) {
        for (const [entryKey, times] of hits) {
          if (times.length === 0 || now - times[times.length - 1] > windowMs) hits.delete(entryKey)
        }
      }
      return { allowed: true, retryAfterMs: 0 }
    },
  }
}

export interface HandleOptions {
  env: AiTutorEnv
  clientKey: string
  limiter: RateLimiter
  timeoutMs?: number
  fetchImpl?: typeof fetch
}

export interface HandleResult {
  status: number
  body: AiTutorResponse
}

function fail(code: AiTutorErrorCode, message: string, configured: boolean): AiErrorResponse {
  return { ok: false, configured, code, message }
}

export function healthResponse(env: AiTutorEnv): AiHealthResponse {
  return { configured: isAiConfigured(env) }
}

export function buildExplainSystemPrompt(): string {
  return [
    '你是“力觉 ForceLab”的受控教学助手，只能依据用户提供的只读事实表与上下文作答。',
    '',
    '硬性规则：',
    '1. 严禁自行进行任何数值计算（加减乘除、乘方、开方、比例换算、单位换算等）。',
    '2. 凡涉及具体数值，必须且只能使用 {{factId}} 占位符引用事实表中的条目；不得直接写出数字与单位的组合。',
    '3. 若上下文中用户预测与实际结果不一致，禁止直接公布正确答案；优先提出一个苏格拉底式追问，引导用户观察对应曲线（挠度曲线 / 弯矩图 / 剪力图 / 屈曲模态 / σ_cr–λ 曲线）。',
    '4. 只能引用事实表中存在的 factId；citations 必须完整、精确列出 narration 中使用的全部 factId，不得多列或漏列。',
    '5. nextExperiment 必须是用户能在当前界面完成的具体操作。',
    '6. 仅输出 JSON 对象，不要 Markdown 代码块或额外文字。',
    '',
    'JSON 结构：',
    '{"narration":"讲解正文（含 {{factId}} 占位符）","citations":["factId"],"socraticHint":"一句苏格拉底式追问，可为空字符串","nextExperiment":"下一步实验建议"}',
  ].join('\n')
}

export function buildNlToParamsSystemPrompt(moduleType: LabType = 'beam'): string {
  const fields =
    moduleType === 'axial'
      ? 'L (m)、A (m²)、E (Pa)、F (N，拉正压负)'
      : moduleType === 'torsion'
        ? 'L (m)、d (m，直径)、G (Pa，剪切模量)、T (N·m，正值为正向扭转)'
        : moduleType === 'buckling'
          ? 'L (m)、d (m，圆截面直径)、E (Pa)、P (N，轴向压力，非负)、supportType（ pinned_pinned=两端铰支、fixed_free=一端固定一端自由、fixed_pinned=一端固定一端铰支、fixed_fixed=两端固定 ）'
          : moduleType === 'stress'
            ? 'b (m，矩形截面宽度)、h (m，矩形截面高度)、N (N，轴向力，拉正压负可为 0)、M (N·m，弯矩，正弯矩使下边缘受拉)、sigmaAllow (Pa，教学参考许用应力)'
            : 'L (m)、E (Pa)、I (m⁴)、P (N)、a (m)、q (N/m)'
  const labLabel =
    moduleType === 'axial'
      ? 'M2 轴向拉压'
      : moduleType === 'torsion'
        ? 'M3 圆轴扭转'
        : moduleType === 'buckling'
          ? 'M6 压杆稳定'
          : moduleType === 'stress'
            ? 'M5 应力与强度'
            : '简支梁（M1/M4）'
  return [
    '你是“力觉 ForceLab”的参数草案解析器。把用户的自然语言调参请求转换为结构化草案，只输出 JSON。',
    '',
    `当前实验室：${labLabel}。允许修改字段（均为 SI 单位）：${fields}。`,
    '规则：',
    '1. 只输出 JSON 对象，结构：{"proposedParams":{...},"autoSaveCurrentAsA":boolean,"summary":"中文一句话"}。',
    '2. proposedParams 只能包含上述允许字段；不得包含 loadType、moduleType 或其他字段；数值必须是有限数。',
    '3. 用户表达“和现在对比 / 对比一下 / 看看变化”时 autoSaveCurrentAsA = true，否则 false。',
    '4. 用户说“加倍 / 减半 / 移到四分之一处”等，请你完成必要换算，只写出最终参数值。',
    '5. 无法解析时 proposedParams 输出 {}，并在 summary 中说明原因。',
    '6. 不要执行或复述求解器计算，只输出参数草案。',
  ].join('\n')
}

function explainUserPrompt(context: unknown): string {
  return [
    '当前工况的只读上下文（JSON）：',
    JSON.stringify(context, null, 2),
    '',
    '请只输出约定的 JSON 对象。',
  ].join('\n')
}

function nlUserPrompt(input: unknown, utterance: string): string {
  return [
    `当前参数（SI 单位）：${JSON.stringify(input)}`,
    `用户请求：${utterance}`,
    '',
    '请只输出约定的 JSON 对象。',
  ].join('\n')
}

class TimeoutError extends Error {}
class UpstreamError extends Error {}

interface ChatMessage {
  role: 'system' | 'user'
  content: string
}

async function callChatCompletion(
  options: Required<Pick<HandleOptions, 'env' | 'timeoutMs'>> & { fetchImpl: typeof fetch },
  messages: ChatMessage[],
  maxTokens: number,
): Promise<string> {
  const base = (options.env.AI_API_BASE_URL ?? '').replace(/\/+$/, '')
  const controller = new AbortController()
  let timedOut = false
  const timer = setTimeout(() => {
    timedOut = true
    controller.abort()
  }, options.timeoutMs)

  try {
    const response = await options.fetchImpl(`${base}/chat/completions`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${options.env.AI_API_KEY ?? ''}`,
      },
      body: JSON.stringify({
        model: options.env.AI_MODEL,
        messages,
        temperature: 0.2,
        max_tokens: maxTokens,
        response_format: { type: 'json_object' },
      }),
      signal: controller.signal,
    })

    if (!response.ok) throw new UpstreamError(`upstream_http_${response.status}`)

    const payload = (await response.json()) as {
      choices?: Array<{ message?: { content?: unknown } }>
    }
    const content = payload.choices?.[0]?.message?.content
    if (typeof content !== 'string' || content.trim().length === 0) {
      throw new UpstreamError('empty_content')
    }
    return content
  } catch (error) {
    if (timedOut) throw new TimeoutError('ai_timeout')
    if (error instanceof UpstreamError) throw error
    throw new UpstreamError('upstream_network_error')
  } finally {
    clearTimeout(timer)
  }
}

/** 解析模型输出 JSON（容忍 ```json 代码块包裹） */
export function parseModelJson(content: string): unknown {
  const unfenced = content
    .trim()
    .replace(/^```(?:json)?\s*/i, '')
    .replace(/```$/, '')
    .trim()
  return JSON.parse(unfenced)
}

/** 处理一次 /api/ai-tutor 请求（HTTP 层只负责读参与写响应） */
export async function handleAiTutorRequest(
  raw: unknown,
  options: HandleOptions,
): Promise<HandleResult> {
  if (!isAiConfigured(options.env)) {
    return {
      status: 503,
      body: fail('AI_NOT_CONFIGURED', '服务端未配置 AI 模型，已切换离线规则引导。', false),
    }
  }

  const limited = options.limiter.check(options.clientKey)
  if (!limited.allowed) {
    return {
      status: 429,
      body: fail('AI_RATE_LIMITED', '请求过于频繁，请稍后再试。', true),
    }
  }

  const checked = validateAiTutorRequest(raw)
  if (!checked.ok) {
    return { status: 400, body: fail('BAD_REQUEST', checked.message, true) }
  }

  const request = checked.request
  const timeoutMs = options.timeoutMs ?? AI_TIMEOUT_MS
  const fetchImpl = options.fetchImpl ?? fetch

  try {
    if (request.mode === 'explain') {
      const content = await callChatCompletion(
        { env: options.env, timeoutMs, fetchImpl },
        [
          { role: 'system', content: buildExplainSystemPrompt() },
          { role: 'user', content: explainUserPrompt(request.context) },
        ],
        900,
      )
      const parsed = parseModelJson(content)
      const allowed = new Set(request.context.facts.map((fact) => fact.factId))
      const result = validateExplainOutput(parsed, allowed)
      if (!result.ok) {
        return { status: 200, body: fail('AI_INVALID_OUTPUT', result.reason, true) }
      }
      return {
        status: 200,
        body: { ok: true, mode: 'explain', configured: true, data: result.data },
      }
    }

    const moduleType = request.moduleType ?? 'beam'
    const content = await callChatCompletion(
      { env: options.env, timeoutMs, fetchImpl },
      [
        { role: 'system', content: buildNlToParamsSystemPrompt(moduleType) },
        { role: 'user', content: nlUserPrompt(request.input, request.utterance) },
      ],
      600,
    )
    const parsed = parseModelJson(content)
    const result = validateNlToParamsOutput(parsed, moduleType)
    if (!result.ok) {
      return { status: 200, body: fail('AI_INVALID_OUTPUT', result.reason, true) }
    }
    return {
      status: 200,
      body: { ok: true, mode: 'nl_to_params', configured: true, data: result.data },
    }
  } catch (error) {
    if (error instanceof TimeoutError) {
      return {
        status: 504,
        body: fail('AI_TIMEOUT', 'AI 服务超过 15 秒未响应，已切换离线规则引导。', true),
      }
    }
    return {
      status: 502,
      body: fail('AI_UPSTREAM_ERROR', 'AI 上游服务异常，已切换离线规则引导。', true),
    }
  }
}
