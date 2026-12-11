/**
 * 力觉 ForceLab —— Node HTTP 适配层
 *
 * Vite dev / preview middleware 与可部署 Serverless Function 共用同一套逻辑：
 * 读取 JSON、限制请求体大小、按来源做简单限流，再交给 server/aiTutor。
 */

import type { IncomingMessage, ServerResponse } from 'node:http'
import { AI_MAX_BODY_BYTES, isAiConfigured } from '../src/lib/aiContract.js'
import type { AiTutorErrorCode, AiErrorResponse } from '../src/types/ai.js'
import {
  handleAiTutorRequest,
  healthResponse,
  type AiTutorEnv,
  type RateLimiter,
} from './aiTutor.js'

export type NodeRequest = IncomingMessage & { body?: unknown }

export type BodyReadResult =
  | { ok: true; value: unknown }
  | { ok: false; status: number; body: AiErrorResponse }

function failBody(code: AiTutorErrorCode, message: string, configured: boolean): AiErrorResponse {
  return { ok: false, configured, code, message }
}

export function sendJson(res: ServerResponse, status: number, body: unknown): void {
  if (res.headersSent) {
    res.end()
    return
  }
  res.statusCode = status
  res.setHeader('Content-Type', 'application/json; charset=utf-8')
  res.setHeader('Cache-Control', 'no-store')
  res.end(JSON.stringify(body))
}

export function clientKeyFrom(req: IncomingMessage): string {
  const forwarded = req.headers['x-forwarded-for']
  const first = Array.isArray(forwarded) ? forwarded[0] : forwarded
  if (typeof first === 'string' && first.trim().length > 0) return first.split(',')[0].trim()
  return req.socket.remoteAddress ?? 'unknown'
}

async function readBodyText(req: NodeRequest): Promise<string | null> {
  if (req.body !== undefined) {
    return typeof req.body === 'string' ? req.body : JSON.stringify(req.body)
  }

  const chunks: Buffer[] = []
  let size = 0
  for await (const chunk of req) {
    const buffer = typeof chunk === 'string' ? Buffer.from(chunk) : (chunk as Buffer)
    size += buffer.length
    if (size > AI_MAX_BODY_BYTES) {
      req.destroy()
      return null
    }
    chunks.push(buffer)
  }
  return Buffer.concat(chunks).toString('utf8')
}

export async function readJsonBody(req: NodeRequest, maxBytes = AI_MAX_BODY_BYTES): Promise<BodyReadResult> {
  let text: string | null
  try {
    text = await readBodyText(req)
  } catch {
    return {
      ok: false,
      status: 400,
      body: failBody('BAD_REQUEST', '读取请求体失败。', true),
    }
  }

  if (text === null || Buffer.byteLength(text, 'utf8') > maxBytes) {
    return {
      ok: false,
      status: 413,
      body: failBody('PAYLOAD_TOO_LARGE', `请求体超过 ${maxBytes} 字节上限。`, true),
    }
  }
  if (text.trim().length === 0) {
    return { ok: false, status: 400, body: failBody('BAD_REQUEST', '请求体不能为空。', true) }
  }

  try {
    return { ok: true, value: JSON.parse(text) }
  } catch {
    return { ok: false, status: 400, body: failBody('BAD_REQUEST', '请求体不是合法 JSON。', true) }
  }
}

/** 完整处理一次 HTTP 请求（GET 健康检查 / POST 两种 AI 能力） */
export async function handleNodeHttp(
  req: NodeRequest,
  res: ServerResponse,
  env: AiTutorEnv,
  limiter: RateLimiter,
): Promise<void> {
  try {
    if (req.method === 'GET') {
      sendJson(res, 200, healthResponse(env))
      return
    }
    if (req.method !== 'POST') {
      sendJson(res, 405, failBody('METHOD_NOT_ALLOWED', '仅支持 GET 与 POST。', isAiConfigured(env)))
      return
    }

    const body = await readJsonBody(req)
    if (!body.ok) {
      sendJson(res, body.status, body.body)
      return
    }

    const result = await handleAiTutorRequest(body.value, {
      env,
      clientKey: clientKeyFrom(req),
      limiter,
    })
    sendJson(res, result.status, result.body)
  } catch {
    sendJson(res, 500, failBody('AI_UPSTREAM_ERROR', '服务端内部错误。', true))
  }
}
