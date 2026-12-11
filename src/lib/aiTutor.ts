/**
 * 力觉 ForceLab —— AI 教学前端客户端
 *
 * 负责构造只读上下文、调用同源 /api/ai-tutor、以及 15 秒超时与取消。
 * API Key 仅存在于服务端环境变量，前端从不接触。
 */

import {
  AI_MAX_BODY_BYTES,
  AI_TIMEOUT_MS,
} from './aiContract'
import { buildAxialFactTable, buildBucklingFactTable, buildFactTable, buildStressFactTable, buildTorsionFactTable } from './aiFacts'
import { fixed, fmtDeflection, fmtElongation, fmtForce, fmtMoment, fmtRatio, fmtSectionModulus, fmtStress, fmtTwistAngle } from './format'
import { MODEL_INFO } from '../data/model'
import { AXIAL_MODEL_INFO } from '../data/axialModel'
import { TORSION_MODEL_INFO } from '../data/torsionModel'
import { BUCKLING_MODEL_INFO } from '../data/bucklingModel'
import { STRESS_MODEL_INFO } from '../data/stressModel'
import type { AxialInput, AxialSolution } from '../types/axial'
import type { TorsionInput, TorsionSolution } from '../types/torsion'
import type { BucklingInput, BucklingSolution } from '../types/buckling'
import type { StressInput, StressSolution } from '../types/stress'
import type { AxialPredictionQuestion } from '../data/axialPredictions'
import type { TorsionPredictionQuestion } from '../data/torsionPredictions'
import type { BucklingPredictionQuestion } from '../data/bucklingPredictions'
import type { StressPredictionQuestion } from '../data/stressPredictions'
import type {
  AiTutorErrorCode,
  AiTutorRequest,
  AiTutorResponse,
  ExplainAbContext,
  ExplainContext,
  ExplainPredictionContext,
  NlToParamsRequest,
} from '../types/ai'
import type { BeamInput, BeamSolution } from '../types/beam'
import type { PredictionRecord } from '../types/experiment'
import type { PredictionQuestion } from '../data/predictions'

export class AiTutorError extends Error {
  readonly code: AiTutorErrorCode
  /** true 表示应切换到离线规则引导模式 */
  readonly offline: boolean

  constructor(code: AiTutorErrorCode, message: string, offline: boolean) {
    super(message)
    this.name = 'AiTutorError'
    this.code = code
    this.offline = offline
  }
}

const OFFLINE_CODES: readonly AiTutorErrorCode[] = [
  'AI_NOT_CONFIGURED',
  'AI_TIMEOUT',
  'AI_NETWORK_ERROR',
  'AI_UPSTREAM_ERROR',
]

function isOfflineCode(code: AiTutorErrorCode): boolean {
  return OFFLINE_CODES.includes(code)
}

function ratioText(value: number): string {
  return Number.isFinite(value) ? `×${fixed(value, 3)}` : '—'
}

function deltaPercentText(a: number, b: number): string {
  if (!Number.isFinite(a) || !Number.isFinite(b) || Math.abs(a) < 1e-12) return '—'
  const pct = ((b - a) / Math.abs(a)) * 100
  return `${pct > 0 ? '+' : ''}${fixed(pct, 1)} %`
}

/** 构造 A/B 对比摘要（数值全部来自同源求解器） */
export function buildAbSummary(
  baseline: { solution: BeamSolution; savedAt: string } | null,
  solution: BeamSolution,
): ExplainAbContext | null {
  if (!baseline) return null
  const a = baseline.solution
  const rows = [
    { label: 'R_A', a: fmtForce(a.reactions.RA), b: fmtForce(solution.reactions.RA), av: a.reactions.RA, bv: solution.reactions.RA },
    { label: 'R_B', a: fmtForce(a.reactions.RB), b: fmtForce(solution.reactions.RB), av: a.reactions.RB, bv: solution.reactions.RB },
    { label: 'M_max', a: fmtMoment(a.momentMax.value), b: fmtMoment(solution.momentMax.value), av: a.momentMax.value, bv: solution.momentMax.value },
    {
      label: 'δ_max',
      a: fmtDeflection(a.deflectionMax.value),
      b: fmtDeflection(solution.deflectionMax.value),
      av: a.deflectionMax.value,
      bv: solution.deflectionMax.value,
    },
    {
      label: 'δ_max / L',
      a: fmtRatio(a.deflectionRatio),
      b: fmtRatio(solution.deflectionRatio),
      av: a.deflectionRatio,
      bv: solution.deflectionRatio,
    },
  ]

  return {
    description: `方案 A（${new Date(baseline.savedAt).toLocaleTimeString('zh-CN', { hour12: false })} 保存）与当前方案 B 的求解器对比；Δ% 相对方案 A。`,
    delta: rows.map((row) => ({
      label: row.label,
      a: row.a,
      b: row.b,
      deltaPercent: deltaPercentText(row.av, row.bv),
    })),
  }
}

/** 构造“用户预测 vs 实际结果”摘要（仅验证后提供） */
export function buildPredictionContext(
  record: PredictionRecord | null,
  question: PredictionQuestion | null,
): ExplainPredictionContext | null {
  if (!record || !question || record.status !== 'verified') return null
  const choice = question.choices.find((item) => item.id === record.choiceId)
  const actual = record.actualRatios
    ? Object.entries(record.actualRatios)
        .map(([metric, ratio]) => `${metric} ${ratioText(ratio)}`)
        .join('；')
    : null

  return {
    prompt: question.prompt,
    choiceLabel: choice?.label ?? '未选择',
    correct: record.correct,
    actualSummary: actual,
  }
}

export interface ExplainContextArgs {
  input: BeamInput
  solution: BeamSolution
  baseline: { solution: BeamSolution; savedAt: string } | null
  record: PredictionRecord | null
  question: PredictionQuestion | null
  userQuestion: string
}

export const DEFAULT_EXPLAIN_QUESTION = '请讲解当前工况的核心概念，并指出最容易出错的地方。'

/** 构造能力 A 的完整只读请求上下文 */
export function buildExplainContext({
  input,
  solution,
  baseline,
  record,
  question,
  userQuestion,
}: ExplainContextArgs): ExplainContext {
  return {
    moduleType: 'beam',
    input,
    facts: buildFactTable(input, solution),
    assumptions: [...MODEL_INFO.assumptions],
    userQuestion: userQuestion.trim() || DEFAULT_EXPLAIN_QUESTION,
    prediction: buildPredictionContext(record, question),
    ab: buildAbSummary(baseline, solution),
  }
}

export function buildNlToParamsRequest(input: BeamInput, utterance: string): NlToParamsRequest {
  return { mode: 'nl_to_params', moduleType: 'beam', utterance: utterance.trim(), input }
}

/* ------------------------------------------------------------------------- */
/* M2 轴向拉压                                                                */
/* ------------------------------------------------------------------------- */

export function buildAxialAbSummary(
  baseline: { solution: AxialSolution; savedAt: string } | null,
  solution: AxialSolution,
): ExplainAbContext | null {
  if (!baseline) return null
  const a = baseline.solution
  const rows = [
    { label: 'N', a: fmtForce(a.axialForce), b: fmtForce(solution.axialForce), av: a.axialForce, bv: solution.axialForce },
    { label: 'σ', a: fmtStress(a.stress), b: fmtStress(solution.stress), av: a.stress, bv: solution.stress },
    {
      label: 'ΔL',
      a: fmtElongation(a.elongation),
      b: fmtElongation(solution.elongation),
      av: a.elongation,
      bv: solution.elongation,
    },
    { label: 'EA', a: `${fixed(a.stiffnessEA / 1e6, 2)} MN`, b: `${fixed(solution.stiffnessEA / 1e6, 2)} MN`, av: a.stiffnessEA, bv: solution.stiffnessEA },
  ]

  return {
    description: `方案 A（${new Date(baseline.savedAt).toLocaleTimeString('zh-CN', { hour12: false })} 保存）与当前方案 B 的轴向求解器对比；Δ% 相对方案 A。`,
    delta: rows.map((row) => ({
      label: row.label,
      a: row.a,
      b: row.b,
      deltaPercent: deltaPercentText(row.av, row.bv),
    })),
  }
}

export function buildAxialPredictionContext(
  record: PredictionRecord<AxialInput> | null,
  question: AxialPredictionQuestion | null,
): ExplainPredictionContext | null {
  if (!record || !question || record.status !== 'verified') return null
  const choice = question.choices.find((item) => item.id === record.choiceId)
  const actual = record.actualRatios
    ? Object.entries(record.actualRatios)
        .map(([metric, ratio]) => `${metric} ${ratioText(ratio)}`)
        .join('；')
    : null

  return {
    prompt: question.prompt,
    choiceLabel: choice?.label ?? '未选择',
    correct: record.correct,
    actualSummary: actual,
  }
}

export interface AxialExplainContextArgs {
  input: AxialInput
  solution: AxialSolution
  baseline: { solution: AxialSolution; savedAt: string } | null
  record: PredictionRecord<AxialInput> | null
  question: AxialPredictionQuestion | null
  userQuestion: string
}

export const DEFAULT_AXIAL_EXPLAIN_QUESTION = '请讲解当前杆件的轴力、应力与变形，并指出最容易混淆的地方。'

export function buildAxialExplainContext({
  input,
  solution,
  baseline,
  record,
  question,
  userQuestion,
}: AxialExplainContextArgs): ExplainContext {
  return {
    moduleType: 'axial',
    input,
    facts: buildAxialFactTable(input, solution),
    assumptions: [...AXIAL_MODEL_INFO.assumptions],
    userQuestion: userQuestion.trim() || DEFAULT_AXIAL_EXPLAIN_QUESTION,
    prediction: buildAxialPredictionContext(record, question),
    ab: buildAxialAbSummary(baseline, solution),
  }
}

export function buildAxialNlToParamsRequest(input: AxialInput, utterance: string): NlToParamsRequest {
  return { mode: 'nl_to_params', moduleType: 'axial', utterance: utterance.trim(), input }
}

/* ------------------------------------------------------------------------- */
/* M3 圆轴扭转                                                                */
/* ------------------------------------------------------------------------- */

export function buildTorsionAbSummary(
  baseline: { solution: TorsionSolution; savedAt: string } | null,
  solution: TorsionSolution,
): ExplainAbContext | null {
  if (!baseline) return null
  const a = baseline.solution
  const rows = [
    {
      label: 'τ_max',
      a: fmtStress(a.maxShearStress),
      b: fmtStress(solution.maxShearStress),
      av: a.maxShearStress,
      bv: solution.maxShearStress,
    },
    {
      label: 'φ',
      a: fmtTwistAngle(a.twistAngle),
      b: fmtTwistAngle(solution.twistAngle),
      av: a.twistAngle,
      bv: solution.twistAngle,
    },
    {
      label: 'θ',
      a: `${fixed(a.twistRate, 4)} rad/m`,
      b: `${fixed(solution.twistRate, 4)} rad/m`,
      av: a.twistRate,
      bv: solution.twistRate,
    },
    {
      label: 'GJp',
      a: `${fixed(a.torsionalRigidity / 1e3, 2)} kN·m²`,
      b: `${fixed(solution.torsionalRigidity / 1e3, 2)} kN·m²`,
      av: a.torsionalRigidity,
      bv: solution.torsionalRigidity,
    },
  ]

  return {
    description: `方案 A（${new Date(baseline.savedAt).toLocaleTimeString('zh-CN', { hour12: false })} 保存）与当前方案 B 的扭转求解器对比；Δ% 相对方案 A。`,
    delta: rows.map((row) => ({
      label: row.label,
      a: row.a,
      b: row.b,
      deltaPercent: deltaPercentText(row.av, row.bv),
    })),
  }
}

export function buildTorsionPredictionContext(
  record: PredictionRecord<TorsionInput> | null,
  question: TorsionPredictionQuestion | null,
): ExplainPredictionContext | null {
  if (!record || !question || record.status !== 'verified') return null
  const choice = question.choices.find((item) => item.id === record.choiceId)
  const actual = record.actualRatios
    ? Object.entries(record.actualRatios)
        .map(([metric, ratio]) => `${metric} ${ratioText(ratio)}`)
        .join('；')
    : null

  return {
    prompt: question.prompt,
    choiceLabel: choice?.label ?? '未选择',
    correct: record.correct,
    actualSummary: actual,
  }
}

export interface TorsionExplainContextArgs {
  input: TorsionInput
  solution: TorsionSolution
  baseline: { solution: TorsionSolution; savedAt: string } | null
  record: PredictionRecord<TorsionInput> | null
  question: TorsionPredictionQuestion | null
  userQuestion: string
}

export const DEFAULT_TORSION_EXPLAIN_QUESTION =
  '请讲解当前圆轴的切应力分布与扭转角，并指出最容易混淆的地方。'

export function buildTorsionExplainContext({
  input,
  solution,
  baseline,
  record,
  question,
  userQuestion,
}: TorsionExplainContextArgs): ExplainContext {
  return {
    moduleType: 'torsion',
    input,
    facts: buildTorsionFactTable(input, solution),
    assumptions: [...TORSION_MODEL_INFO.assumptions],
    userQuestion: userQuestion.trim() || DEFAULT_TORSION_EXPLAIN_QUESTION,
    prediction: buildTorsionPredictionContext(record, question),
    ab: buildTorsionAbSummary(baseline, solution),
  }
}

export function buildTorsionNlToParamsRequest(input: TorsionInput, utterance: string): NlToParamsRequest {
  return { mode: 'nl_to_params', moduleType: 'torsion', utterance: utterance.trim(), input }
}

/* ------------------------------------------------------------------------- */
/* M6 压杆稳定                                                                */
/* ------------------------------------------------------------------------- */

export function buildBucklingAbSummary(
  baseline: { solution: BucklingSolution; savedAt: string } | null,
  solution: BucklingSolution,
): ExplainAbContext | null {
  if (!baseline) return null
  const a = baseline.solution
  const rows = [
    { label: 'λ', a: fixed(a.slenderness, 3), b: fixed(solution.slenderness, 3), av: a.slenderness, bv: solution.slenderness },
    {
      label: 'P_cr',
      a: fmtForce(a.criticalLoad),
      b: fmtForce(solution.criticalLoad),
      av: a.criticalLoad,
      bv: solution.criticalLoad,
    },
    {
      label: 'σ_cr',
      a: fmtStress(a.criticalStress),
      b: fmtStress(solution.criticalStress),
      av: a.criticalStress,
      bv: solution.criticalStress,
    },
    {
      label: 'σ',
      a: fmtStress(a.actualStress),
      b: fmtStress(solution.actualStress),
      av: a.actualStress,
      bv: solution.actualStress,
    },
  ]
  return {
    description: `方案 A（${new Date(baseline.savedAt).toLocaleTimeString('zh-CN', { hour12: false })} 保存）与当前方案 B 的压杆稳定求解器对比；Δ% 相对方案 A。`,
    delta: rows.map((row) => ({
      label: row.label,
      a: row.a,
      b: row.b,
      deltaPercent: deltaPercentText(row.av, row.bv),
    })),
  }
}

export function buildBucklingPredictionContext(
  record: PredictionRecord<BucklingInput> | null,
  question: BucklingPredictionQuestion | null,
): ExplainPredictionContext | null {
  if (!record || !question || record.status !== 'verified') return null
  const choice = question.choices.find((item) => item.id === record.choiceId)
  const actual = record.actualRatios
    ? Object.entries(record.actualRatios).map(([metric, ratio]) => `${metric} ${ratioText(ratio)}`).join('；')
    : null
  return { prompt: question.prompt, choiceLabel: choice?.label ?? '未选择', correct: record.correct, actualSummary: actual }
}

export interface BucklingExplainContextArgs {
  input: BucklingInput
  solution: BucklingSolution
  baseline: { solution: BucklingSolution; savedAt: string } | null
  record: PredictionRecord<BucklingInput> | null
  question: BucklingPredictionQuestion | null
  userQuestion: string
}

export const DEFAULT_BUCKLING_EXPLAIN_QUESTION =
  '请讲解当前压杆的柔度、欧拉临界力与稳定状态，并指出模型适用边界。'

export function buildBucklingExplainContext({
  input,
  solution,
  baseline,
  record,
  question,
  userQuestion,
}: BucklingExplainContextArgs): ExplainContext {
  return {
    moduleType: 'buckling',
    input,
    facts: buildBucklingFactTable(input, solution),
    assumptions: [...BUCKLING_MODEL_INFO.assumptions],
    userQuestion: userQuestion.trim() || DEFAULT_BUCKLING_EXPLAIN_QUESTION,
    prediction: buildBucklingPredictionContext(record, question),
    ab: buildBucklingAbSummary(baseline, solution),
  }
}

export function buildBucklingNlToParamsRequest(input: BucklingInput, utterance: string): NlToParamsRequest {
  return { mode: 'nl_to_params', moduleType: 'buckling', utterance: utterance.trim(), input }
}

/* ------------------------------------------------------------------------- */
/* M5 应力与强度                                                              */
/* ------------------------------------------------------------------------- */

export function buildStressAbSummary(
  baseline: { solution: StressSolution; savedAt: string } | null,
  solution: StressSolution,
): ExplainAbContext | null {
  if (!baseline) return null
  const a = baseline.solution
  const rows = [
    {
      label: 'σ_N',
      a: fmtStress(a.sigmaN),
      b: fmtStress(solution.sigmaN),
      av: a.sigmaN,
      bv: solution.sigmaN,
    },
    {
      label: 'σ_M',
      a: fmtStress(a.sigmaM),
      b: fmtStress(solution.sigmaM),
      av: a.sigmaM,
      bv: solution.sigmaM,
    },
    {
      label: 'σ_top',
      a: fmtStress(a.sigmaTop),
      b: fmtStress(solution.sigmaTop),
      av: a.sigmaTop,
      bv: solution.sigmaTop,
    },
    {
      label: 'σ_bot',
      a: fmtStress(a.sigmaBot),
      b: fmtStress(solution.sigmaBot),
      av: a.sigmaBot,
      bv: solution.sigmaBot,
    },
    {
      label: 'σ_abs_max',
      a: fmtStress(a.sigmaAbsMax),
      b: fmtStress(solution.sigmaAbsMax),
      av: a.sigmaAbsMax,
      bv: solution.sigmaAbsMax,
    },
    {
      label: 'η',
      a: fmtRatio(a.utilization),
      b: fmtRatio(solution.utilization),
      av: a.utilization,
      bv: solution.utilization,
    },
    {
      label: 'Wz',
      a: fmtSectionModulus(a.sectionModulus),
      b: fmtSectionModulus(solution.sectionModulus),
      av: a.sectionModulus,
      bv: solution.sectionModulus,
    },
  ]
  return {
    description: `方案 A（${new Date(baseline.savedAt).toLocaleTimeString('zh-CN', { hour12: false })} 保存）与当前方案 B 的应力求解器对比；Δ% 相对方案 A。`,
    delta: rows.map((row) => ({
      label: row.label,
      a: row.a,
      b: row.b,
      deltaPercent: deltaPercentText(row.av, row.bv),
    })),
  }
}

export function buildStressPredictionContext(
  record: PredictionRecord<StressInput> | null,
  question: StressPredictionQuestion | null,
): ExplainPredictionContext | null {
  if (!record || !question || record.status !== 'verified') return null
  const choice = question.choices.find((item) => item.id === record.choiceId)
  const actual = record.actualRatios
    ? Object.entries(record.actualRatios).map(([metric, ratio]) => `${metric} ${ratioText(ratio)}`).join('；')
    : null
  return { prompt: question.prompt, choiceLabel: choice?.label ?? '未选择', correct: record.correct, actualSummary: actual }
}

export interface StressExplainContextArgs {
  input: StressInput
  solution: StressSolution
  baseline: { solution: StressSolution; savedAt: string } | null
  record: PredictionRecord<StressInput> | null
  question: StressPredictionQuestion | null
  userQuestion: string
}

export const DEFAULT_STRESS_EXPLAIN_QUESTION =
  '请讲解当前截面的拉弯组合正应力叠加、中性轴位置与强度利用率，并指出最容易混淆的地方。'

export function buildStressExplainContext({
  input,
  solution,
  baseline,
  record,
  question,
  userQuestion,
}: StressExplainContextArgs): ExplainContext {
  return {
    moduleType: 'stress',
    input,
    facts: buildStressFactTable(input, solution),
    assumptions: [...STRESS_MODEL_INFO.assumptions],
    userQuestion: userQuestion.trim() || DEFAULT_STRESS_EXPLAIN_QUESTION,
    prediction: buildStressPredictionContext(record, question),
    ab: buildStressAbSummary(baseline, solution),
  }
}

export function buildStressNlToParamsRequest(input: StressInput, utterance: string): NlToParamsRequest {
  return { mode: 'nl_to_params', moduleType: 'stress', utterance: utterance.trim(), input }
}

export interface RequestOptions {
  signal?: AbortSignal
}

/** 调用同源 AI 接口：客户端同样执行 15 秒超时与外部取消 */
export async function requestAiTutor(
  body: AiTutorRequest,
  options: RequestOptions = {},
): Promise<AiTutorResponse> {
  const payload = JSON.stringify(body)
  if (new TextEncoder().encode(payload).length > AI_MAX_BODY_BYTES) {
    throw new AiTutorError('BAD_REQUEST', '请求内容过长，请缩短问题或减少上下文。', false)
  }

  const controller = new AbortController()
  let timedOut = false
  const timer = setTimeout(() => {
    timedOut = true
    controller.abort()
  }, AI_TIMEOUT_MS)
  const onExternalAbort = () => controller.abort()
  options.signal?.addEventListener('abort', onExternalAbort)

  try {
    const response = await fetch('/api/ai-tutor', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
      body: payload,
      signal: controller.signal,
    })

    const data = (await response.json().catch(() => null)) as AiTutorResponse | null

    if (data && data.ok === false) {
      throw new AiTutorError(data.code, data.message, isOfflineCode(data.code))
    }
    if (!response.ok || !data) {
      throw new AiTutorError(
        'AI_UPSTREAM_ERROR',
        `AI 服务返回异常（HTTP ${response.status}），已切换离线规则引导。`,
        true,
      )
    }
    return data
  } catch (error) {
    if (error instanceof AiTutorError) throw error
    if (timedOut) {
      throw new AiTutorError('AI_TIMEOUT', 'AI 请求超过 15 秒未响应，已切换离线规则引导。', true)
    }
    if (options.signal?.aborted) {
      throw new AiTutorError('CANCELLED', '请求已取消。', false)
    }
    throw new AiTutorError('AI_NETWORK_ERROR', '网络异常或 AI 服务不可用，已切换离线规则引导。', true)
  } finally {
    clearTimeout(timer)
    options.signal?.removeEventListener('abort', onExternalAbort)
  }
}

export interface AiProbeResult {
  configured: boolean
  reason: string | null
}

/** 健康检查：只询问“是否已配置”，不发送任何业务数据 */
export async function probeAiTutor(): Promise<AiProbeResult> {
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), 4_000)
  try {
    const response = await fetch('/api/ai-tutor', {
      method: 'GET',
      headers: { Accept: 'application/json' },
      signal: controller.signal,
    })
    if (!response.ok) {
      return { configured: false, reason: `AI 服务不可用（HTTP ${response.status}）` }
    }
    const data = (await response.json().catch(() => null)) as { configured?: unknown } | null
    if (data?.configured === true) return { configured: true, reason: null }
    return { configured: false, reason: '服务端未配置 AI_API_KEY，已启用离线规则引导。' }
  } catch {
    return { configured: false, reason: '未连接 AI 服务，已启用离线规则引导。' }
  } finally {
    clearTimeout(timer)
  }
}
