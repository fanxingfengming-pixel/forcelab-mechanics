/**
 * 力觉 ForceLab —— AI 输入 / 输出共享校验（前端与同源服务端复用）
 *
 * 这里只做纯函数校验，不依赖网络、Node 或 React：
 * - 请求体结构与长度上限；
 * - 模型 JSON 结构、factId 白名单、占位符与 citations 一致性；
 * - 数值直写检测（模型不得自行输出带单位的计算结果）；
 * - 自然语言调参草案的字段白名单与工程区间。
 */

import { solveBeam } from '../solver/beam.js'
import { solveAxial } from '../solver/axial.js'
import { solveTorsion } from '../solver/torsion.js'
import { isBucklingSupportType, solveBuckling } from '../solver/buckling.js'
import { solveStress } from '../solver/stress.js'
import type { BeamInput, FactEntry } from '../types/beam.js'
import type { AxialInput } from '../types/axial.js'
import type { TorsionInput } from '../types/torsion.js'
import type { BucklingInput } from '../types/buckling.js'
import type { StressInput } from '../types/stress.js'
import type { LabType } from '../types/lab.js'
import type {
  AiTutorRequest,
  ExplainAbRow,
  ExplainContext,
  ExplainData,
  ExplainPredictionContext,
  NlToParamsData,
  ProposedParams,
  TunableParamKey,
} from '../types/ai.js'

/** 服务端 / 客户端统一的请求超时（15 秒） */
export const AI_TIMEOUT_MS = 15_000
/** 请求体最大字节数 */
export const AI_MAX_BODY_BYTES = 16 * 1024
/** 用户问题最大字符数 */
export const AI_MAX_QUESTION_CHARS = 1_200
/** 自然语言调参语句最大字符数 */
export const AI_MAX_UTTERANCE_CHARS = 500
/** 简单频率限制：窗口内最大请求次数 */
export const AI_RATE_LIMIT_MAX = 20
/** 频率限制窗口（毫秒） */
export const AI_RATE_LIMIT_WINDOW_MS = 60_000

const MAX_FACTS = 64
const MAX_ASSUMPTIONS = 12
const MAX_NARRATION_CHARS = 4_000
const MAX_SUMMARY_CHARS = 500
const MAX_CITATIONS = 64

export const TUNABLE_KEYS: readonly TunableParamKey[] = ['L', 'E', 'I', 'P', 'a', 'q']
/** 轴向拉压允许由自然语言草案修改的字段 */
export const AXIAL_TUNABLE_KEYS: readonly TunableParamKey[] = ['L', 'A', 'E', 'F']
/** 圆轴扭转允许由自然语言草案修改的字段 */
export const TORSION_TUNABLE_KEYS: readonly TunableParamKey[] = ['L', 'd', 'G', 'T']
/** 压杆稳定允许修改的数值字段与约束字段 */
export const BUCKLING_TUNABLE_KEYS: readonly string[] = ['L', 'd', 'E', 'P', 'supportType']
/** 应力与强度允许由自然语言草案修改的字段 */
export const STRESS_TUNABLE_KEYS: readonly TunableParamKey[] = ['b', 'h', 'N', 'M', 'sigmaAllow']

export type Check<T> = { ok: true; data: T } | { ok: false; reason: string }
export type RequestCheck = { ok: true; request: AiTutorRequest } | { ok: false; message: string }

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function isFiniteNumber(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value)
}

function isShortString(value: unknown, min: number, max: number): value is string {
  return typeof value === 'string' && value.trim().length >= min && value.trim().length <= max
}

const PLACEHOLDER_PATTERN = '\\{\\{([A-Za-z0-9_.-]+)\\}\\}'

/** 提取文本中的全部 factId 占位符（去重、保持出现顺序） */
export function extractFactIds(text: string): string[] {
  const found: string[] = []
  const re = new RegExp(PLACEHOLDER_PATTERN, 'g')
  for (const match of text.matchAll(re)) {
    const factId = match[1]
    if (!found.includes(factId)) found.push(factId)
  }
  return found
}

const UNIT_TOKENS = [
  'kN·m²',
  'kN·m',
  'kN/m',
  'GPa',
  'MPa',
  'N·m²',
  'N·m',
  'N/m',
  'kN',
  'MN',
  'Pa',
  'mm²',
  'cm²',
  'm²',
  'cm³',
  'm³',
  'με',
  'rad/m',
  'rad',
  'mm',
  'cm⁴',
  'm⁴',
  'm',
  '%',
  '°',
  '千牛',
  '兆帕',
  '千帕',
  '牛',
  '毫米',
  '米',
]

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
}

const QUANTITY_PATTERN = `\\d+(?:[.,]\\d+)?\\s*(?:${UNIT_TOKENS.map(escapeRegExp).join('|')})`

/**
 * 检测模型中“直接写出的带单位数值”。
 * 占位符内容会先被剔除，因此 {{deflection.max}} 不会被误判。
 */
export function findUnguardedQuantities(text: string): string[] {
  const stripped = text.replace(new RegExp(PLACEHOLDER_PATTERN, 'g'), ' ')
  return stripped.match(new RegExp(QUANTITY_PATTERN, 'g')) ?? []
}

/** 将未知值收敛为可被同源求解器接受的 BeamInput */
export function coerceBeamInput(value: unknown): BeamInput | null {
  if (!isRecord(value)) return null
  const loadType = value.loadType
  if (loadType !== 'point_load' && loadType !== 'uniform_load') return null

  const L = value.L
  const E = value.E
  const I = value.I
  if (!isFiniteNumber(L) || L < 1e-3 || L > 1e3) return null
  if (!isFiniteNumber(E) || E < 1e3 || E > 1e15) return null
  if (!isFiniteNumber(I) || I < 1e-12 || I > 10) return null

  const base: BeamInput = { loadType, L, E, I }
  if (loadType === 'point_load') {
    const P = value.P
    const a = value.a
    if (!isFiniteNumber(P) || P < 0 || P > 1e9) return null
    if (!isFiniteNumber(a) || a <= 0 || a >= L) return null
    base.P = P
    base.a = a
  } else {
    const q = value.q
    if (!isFiniteNumber(q) || q < 0 || q > 1e9) return null
    base.q = q
  }

  return solveBeam(base).status === 'invalid' ? null : base
}

/** 将未知值收敛为可被轴向求解器接受的 AxialInput */
export function coerceAxialInput(value: unknown): AxialInput | null {
  if (!isRecord(value)) return null
  const L = value.L
  const A = value.A
  const E = value.E
  const F = value.F
  if (!isFiniteNumber(L) || L < 1e-3 || L > 1e3) return null
  if (!isFiniteNumber(A) || A < 1e-12 || A > 10) return null
  if (!isFiniteNumber(E) || E < 1e3 || E > 1e15) return null
  if (!isFiniteNumber(F) || F < -1e9 || F > 1e9) return null
  const input: AxialInput = { L, A, E, F }
  return solveAxial(input).status === 'invalid' ? null : input
}

/** 将未知值收敛为可被扭转求解器接受的 TorsionInput */
export function coerceTorsionInput(value: unknown): TorsionInput | null {
  if (!isRecord(value)) return null
  const L = value.L
  const d = value.d
  const G = value.G
  const T = value.T
  if (!isFiniteNumber(L) || L < 1e-3 || L > 1e3) return null
  if (!isFiniteNumber(d) || d < 1e-4 || d > 10) return null
  if (!isFiniteNumber(G) || G < 1e3 || G > 1e15) return null
  if (!isFiniteNumber(T) || T < -1e9 || T > 1e9) return null
  const input: TorsionInput = { L, d, G, T }
  return solveTorsion(input).status === 'invalid' ? null : input
}

/** 将未知值收敛为可被压杆稳定求解器接受的 BucklingInput */
export function coerceBucklingInput(value: unknown): BucklingInput | null {
  if (!isRecord(value)) return null
  const { L, d, E, P, supportType } = value
  if (!isFiniteNumber(L) || L < 1e-3 || L > 1e3) return null
  if (!isFiniteNumber(d) || d < 1e-4 || d > 10) return null
  if (!isFiniteNumber(E) || E < 1e3 || E > 1e15) return null
  if (!isFiniteNumber(P) || P < 0 || P > 1e9) return null
  if (!isBucklingSupportType(supportType)) return null
  const input: BucklingInput = { L, d, E, P, supportType }
  return solveBuckling(input).status === 'invalid' ? null : input
}

/** 将未知值收敛为可被应力与强度求解器接受的 StressInput */
export function coerceStressInput(value: unknown): StressInput | null {
  if (!isRecord(value)) return null
  const { b, h, N, M, sigmaAllow } = value
  if (!isFiniteNumber(b) || b < 1e-4 || b > 1) return null
  if (!isFiniteNumber(h) || h < 1e-4 || h > 1) return null
  if (!isFiniteNumber(N) || N < -1e9 || N > 1e9) return null
  if (!isFiniteNumber(M) || M < -1e9 || M > 1e9) return null
  if (!isFiniteNumber(sigmaAllow) || sigmaAllow < 1e3 || sigmaAllow > 1e15) return null
  const input: StressInput = { b, h, N, M, sigmaAllow }
  return solveStress(input).status === 'invalid' ? null : input
}

function labTypeOf(value: unknown): LabType {
  if (value === 'axial') return 'axial'
  if (value === 'torsion') return 'torsion'
  if (value === 'buckling') return 'buckling'
  if (value === 'stress') return 'stress'
  return 'beam'
}

/** 按实验室类型收敛输入参数 */
function coerceLabInput(
  moduleType: LabType,
  value: unknown,
): BeamInput | AxialInput | TorsionInput | BucklingInput | StressInput | null {
  if (moduleType === 'axial') return coerceAxialInput(value)
  if (moduleType === 'torsion') return coerceTorsionInput(value)
  if (moduleType === 'buckling') return coerceBucklingInput(value)
  if (moduleType === 'stress') return coerceStressInput(value)
  return coerceBeamInput(value)
}

function parseFacts(value: unknown): FactEntry[] | null {
  if (!Array.isArray(value) || value.length === 0 || value.length > MAX_FACTS) return null
  const facts: FactEntry[] = []
  const ids = new Set<string>()
  for (const item of value) {
    if (!isRecord(item)) return null
    const factId = item.factId
    const statement = item.statement
    const unit = item.unit
    if (!isShortString(factId, 1, 64) || !isShortString(statement, 1, 300)) return null
    if (typeof unit !== 'string' || unit.length > 16 || !isFiniteNumber(item.value)) return null
    if (ids.has(factId)) return null
    ids.add(factId)
    facts.push({ factId, statement, value: item.value, unit })
  }
  return facts
}

function parseAssumptions(value: unknown): string[] | null {
  if (!Array.isArray(value) || value.length > MAX_ASSUMPTIONS) return null
  const assumptions: string[] = []
  for (const item of value) {
    if (!isShortString(item, 1, 300)) return null
    assumptions.push(item)
  }
  return assumptions
}

function parsePrediction(value: unknown): ExplainPredictionContext | null | undefined {
  if (value === null || value === undefined) return null
  if (!isRecord(value)) return undefined
  const prompt = value.prompt
  const choiceLabel = value.choiceLabel
  if (!isShortString(prompt, 1, 500)) return undefined
  if (!isShortString(choiceLabel, 1, 300)) return undefined
  const correct = value.correct
  if (correct !== null && typeof correct !== 'boolean') return undefined
  const actualSummary = value.actualSummary
  if (actualSummary !== null && !isShortString(actualSummary, 1, 500)) return undefined
  return { prompt, choiceLabel, correct, actualSummary }
}

function parseAb(value: unknown): ExplainContext['ab'] | undefined {
  if (value === null || value === undefined) return null
  if (!isRecord(value)) return undefined
  if (!isShortString(value.description, 1, 300)) return undefined
  if (!Array.isArray(value.delta) || value.delta.length > 12) return undefined
  const delta: ExplainAbRow[] = []
  for (const row of value.delta) {
    if (!isRecord(row)) return undefined
    if (!isShortString(row.label, 1, 80)) return undefined
    if (!isShortString(row.a, 0, 80) || !isShortString(row.b, 0, 80)) return undefined
    if (!isShortString(row.deltaPercent, 0, 80)) return undefined
    delta.push({ label: row.label, a: row.a, b: row.b, deltaPercent: row.deltaPercent })
  }
  return { description: value.description, delta }
}

/** 服务端请求校验：只接受 explain / nl_to_params 两种模式 */
export function validateAiTutorRequest(raw: unknown): RequestCheck {
  if (!isRecord(raw)) return { ok: false, message: '请求体必须是 JSON 对象。' }

  if (raw.mode === 'explain') {
    if (!isRecord(raw.context)) return { ok: false, message: 'context 必须是对象。' }
    const context = raw.context
    const moduleType = labTypeOf(context.moduleType)
    const input = coerceLabInput(moduleType, context.input)
    if (!input) return { ok: false, message: '工况参数不合法。' }
    const facts = parseFacts(context.facts)
    if (!facts) return { ok: false, message: '事实表不合法（factId 必须唯一且字段完整）。' }
    const assumptions = parseAssumptions(context.assumptions)
    if (!assumptions) return { ok: false, message: '模型假设列表不合法。' }
    const userQuestion = context.userQuestion
    if (!isShortString(userQuestion, 0, AI_MAX_QUESTION_CHARS)) {
      return { ok: false, message: `问题长度必须在 ${AI_MAX_QUESTION_CHARS} 字符以内。` }
    }
    const prediction = parsePrediction(context.prediction)
    if (prediction === undefined) return { ok: false, message: 'prediction 结构不合法。' }
    const ab = parseAb(context.ab)
    if (ab === undefined) return { ok: false, message: 'A/B 对比摘要结构不合法。' }

    return {
      ok: true,
      request: {
        mode: 'explain',
        context: {
          moduleType,
          input,
          facts,
          assumptions,
          userQuestion: userQuestion.trim(),
          prediction,
          ab,
        },
      },
    }
  }

  if (raw.mode === 'nl_to_params') {
    const moduleType = labTypeOf(raw.moduleType)
    const input = coerceLabInput(moduleType, raw.input)
    if (!input) return { ok: false, message: '工况参数不合法。' }
    const utterance = raw.utterance
    if (!isShortString(utterance, 1, AI_MAX_UTTERANCE_CHARS)) {
      return { ok: false, message: `调参描述长度必须在 1 – ${AI_MAX_UTTERANCE_CHARS} 字符之间。` }
    }
    return { ok: true, request: { mode: 'nl_to_params', moduleType, utterance: utterance.trim(), input } }
  }

  return { ok: false, message: 'mode 必须是 explain 或 nl_to_params。' }
}

/** 校验讲解 JSON：factId 白名单、citations 一致性、禁止直写带单位数值 */
export function validateExplainOutput(raw: unknown, allowedFactIds: ReadonlySet<string>): Check<ExplainData> {
  if (!isRecord(raw)) return { ok: false, reason: 'AI 输出不是 JSON 对象。' }

  if (!isShortString(raw.narration, 1, MAX_NARRATION_CHARS)) {
    return { ok: false, reason: 'narration 缺失或超长。' }
  }
  const narration = raw.narration.trim()

  let socraticHint = ''
  if (raw.socraticHint !== undefined && raw.socraticHint !== null) {
    if (typeof raw.socraticHint !== 'string' || raw.socraticHint.length > MAX_SUMMARY_CHARS) {
      return { ok: false, reason: 'socraticHint 格式不合法。' }
    }
    socraticHint = raw.socraticHint.trim()
  }

  const nextExperiment = raw.nextExperiment
  if (!isShortString(nextExperiment, 1, MAX_SUMMARY_CHARS)) {
    return { ok: false, reason: '缺少下一步实验建议。' }
  }

  if (!Array.isArray(raw.citations) || raw.citations.length > MAX_CITATIONS) {
    return { ok: false, reason: 'citations 必须是数组。' }
  }
  const citations: string[] = []
  for (const item of raw.citations) {
    if (typeof item !== 'string' || !allowedFactIds.has(item)) {
      return { ok: false, reason: `citations 引用了未注册的 factId：${String(item)}` }
    }
    if (!citations.includes(item)) citations.push(item)
  }

  const placeholderIds = extractFactIds(narration)
  for (const factId of placeholderIds) {
    if (!allowedFactIds.has(factId)) {
      return { ok: false, reason: `正文引用了未注册的 factId：${factId}` }
    }
  }

  const missing = placeholderIds.filter((factId) => !citations.includes(factId))
  const extra = citations.filter((factId) => !placeholderIds.includes(factId))
  if (missing.length > 0) {
    return { ok: false, reason: `citations 漏列 factId：${missing.join('、')}` }
  }
  if (extra.length > 0) {
    return { ok: false, reason: `citations 多列了未使用的 factId：${extra.join('、')}` }
  }

  const rawQuantities = findUnguardedQuantities(narration)
  if (rawQuantities.length > 0) {
    return { ok: false, reason: `讲解中直接写出了数值与单位（必须使用 {{factId}}）：${rawQuantities.join('、')}` }
  }

  return { ok: true, data: { narration, citations, socraticHint, nextExperiment: nextExperiment.trim() } }
}

const PARAM_BOUNDS: Record<TunableParamKey, { min: number; max: number }> = {
  L: { min: 1e-3, max: 1e3 },
  E: { min: 1e3, max: 1e15 },
  I: { min: 1e-12, max: 10 },
  P: { min: 0, max: 1e9 },
  a: { min: 0, max: 1e3 },
  q: { min: 0, max: 1e9 },
  A: { min: 1e-12, max: 10 },
  F: { min: -1e9, max: 1e9 },
  d: { min: 1e-4, max: 10 },
  G: { min: 1e3, max: 1e15 },
  T: { min: -1e9, max: 1e9 },
  b: { min: 1e-4, max: 1 },
  h: { min: 1e-4, max: 1 },
  N: { min: -1e9, max: 1e9 },
  M: { min: -1e9, max: 1e9 },
  sigmaAllow: { min: 1e3, max: 1e15 },
}

/** 校验自然语言调参草案：字段白名单 + 数值区间（按实验室类型选择字段集） */
export function validateNlToParamsOutput(
  raw: unknown,
  moduleType: LabType = 'beam',
): Check<NlToParamsData> {
  if (!isRecord(raw)) return { ok: false, reason: 'AI 输出不是 JSON 对象。' }
  const rawParams = raw.proposedParams
  if (!isRecord(rawParams)) return { ok: false, reason: 'proposedParams 必须是对象。' }
  if (typeof raw.autoSaveCurrentAsA !== 'boolean') {
    return { ok: false, reason: 'autoSaveCurrentAsA 必须是布尔值。' }
  }
  if (!isShortString(raw.summary, 1, MAX_SUMMARY_CHARS)) {
    return { ok: false, reason: 'summary 缺失或超长。' }
  }

  const allowedKeys: readonly string[] =
    moduleType === 'axial'
      ? AXIAL_TUNABLE_KEYS
      : moduleType === 'torsion'
        ? TORSION_TUNABLE_KEYS
        : moduleType === 'buckling'
          ? BUCKLING_TUNABLE_KEYS
          : moduleType === 'stress'
            ? STRESS_TUNABLE_KEYS
            : TUNABLE_KEYS
  const proposedParams: ProposedParams = {}
  const keys = Object.keys(rawParams)
  if (keys.length === 0) return { ok: false, reason: 'AI 未给出任何可应用的参数变更。' }
  for (const key of keys) {
    if (!allowedKeys.includes(key)) {
      return { ok: false, reason: `AI 试图修改不支持的字段：${key}` }
    }
    const value = rawParams[key]
    if (key === 'supportType') {
      if (!isBucklingSupportType(value)) {
        return { ok: false, reason: '字段 supportType 的约束类型不合法。' }
      }
      proposedParams.supportType = value
      continue
    }
    const paramKey = key as TunableParamKey
    const bounds = PARAM_BOUNDS[paramKey]
    if (!isFiniteNumber(value) || value < bounds.min || value > bounds.max) {
      return { ok: false, reason: `字段 ${paramKey} 的数值不合法。` }
    }
    proposedParams[paramKey] = value
  }

  return {
    ok: true,
    data: {
      proposedParams,
      autoSaveCurrentAsA: raw.autoSaveCurrentAsA,
      summary: raw.summary.trim(),
    },
  }
}

/** 供服务端快速判断是否完整配置（缺一项即视为离线） */
export function isAiConfigured(env: {
  AI_API_BASE_URL?: string
  AI_API_KEY?: string
  AI_MODEL?: string
}): boolean {
  return Boolean(env.AI_API_BASE_URL?.trim() && env.AI_API_KEY?.trim() && env.AI_MODEL?.trim())
}
