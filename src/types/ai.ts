/**
 * 力觉 ForceLab —— AI 教学服务数据契约（前后端共享）
 *
 * 安全边界：
 * - 前端只发送只读事实表与工况上下文，不发送 API Key；
 * - 模型输出必须为结构化 JSON，具体数值只能通过 {{factId}} 占位符引用；
 * - 真实数值替换与最终校验由前端使用同源求解器事实表完成。
 */

import type { BeamInput, FactEntry } from './beam.js'
import type { AxialInput } from './axial.js'
import type { TorsionInput } from './torsion.js'
import type { BucklingInput, BucklingSupportType } from './buckling.js'
import type { StressInput } from './stress.js'
import type { LabType } from './lab.js'

/** AI 能力模式 */
export type AiTutorMode = 'explain' | 'nl_to_params'

/** 界面上的 AI 服务状态 */
export type AiServiceStatus = 'checking' | 'online' | 'offline'

/** 允许由自然语言草案修改的数值字段（各模块按白名单取用） */
export type TunableParamKey =
  | 'L'
  | 'E'
  | 'I'
  | 'P'
  | 'a'
  | 'q'
  | 'A'
  | 'F'
  | 'd'
  | 'G'
  | 'T'
  | 'b'
  | 'h'
  | 'N'
  | 'M'
  | 'sigmaAllow'

export type ProposedParams = Partial<Record<TunableParamKey, number>> & {
  /** M6 压杆稳定的端部约束；其他模块不得修改 */
  supportType?: BucklingSupportType
}

/** 讲解上下文：用户预测与实际结果的差异 */
export interface ExplainPredictionContext {
  prompt: string
  choiceLabel: string
  correct: boolean | null
  /** 由前端根据求解器结果生成的差异摘要（模型不得改写其中的数值） */
  actualSummary: string | null
}

export interface ExplainAbRow {
  label: string
  a: string
  b: string
  deltaPercent: string
}

/** A/B 对比摘要（只读） */
export interface ExplainAbContext {
  description: string
  delta: ExplainAbRow[]
}

/** 能力 A：受控教学讲解 */
export interface ExplainContext {
  /** 实验室类型；缺省按 beam 兼容旧版本 */
  moduleType?: LabType
  input: BeamInput | AxialInput | TorsionInput | BucklingInput | StressInput
  /** 只读事实表，factId 唯一 */
  facts: FactEntry[]
  /** 模型假设（来自 src/data/model.ts 或 src/data/axialModel.ts） */
  assumptions: string[]
  userQuestion: string
  prediction: ExplainPredictionContext | null
  ab: ExplainAbContext | null
}

export interface ExplainRequest {
  mode: 'explain'
  context: ExplainContext
}

/** 能力 B：自然语言调参草案 */
export interface NlToParamsRequest {
  mode: 'nl_to_params'
  /** 实验室类型；缺省按 beam 兼容旧版本 */
  moduleType?: LabType
  utterance: string
  input: BeamInput | AxialInput | TorsionInput | BucklingInput | StressInput
}

export type AiTutorRequest = ExplainRequest | NlToParamsRequest

/** 模型返回的讲解 JSON（未替换占位符） */
export interface ExplainData {
  /** 含 {{factId}} 占位符的讲解正文 */
  narration: string
  /** 正文中引用的 factId 列表（必须与占位符集合一致） */
  citations: string[]
  /** 苏格拉底式追问（可为空字符串） */
  socraticHint: string
  /** 下一步实验建议 */
  nextExperiment: string
}

/** 模型返回的调参草案 JSON */
export interface NlToParamsData {
  proposedParams: ProposedParams
  autoSaveCurrentAsA: boolean
  summary: string
}

export type AiTutorErrorCode =
  | 'AI_NOT_CONFIGURED'
  | 'AI_TIMEOUT'
  | 'AI_UPSTREAM_ERROR'
  | 'AI_INVALID_OUTPUT'
  | 'AI_RATE_LIMITED'
  | 'AI_NETWORK_ERROR'
  | 'BAD_REQUEST'
  | 'PAYLOAD_TOO_LARGE'
  | 'METHOD_NOT_ALLOWED'
  | 'CANCELLED'

export interface AiExplainResponse {
  ok: true
  mode: 'explain'
  configured: true
  data: ExplainData
}

export interface AiNlToParamsResponse {
  ok: true
  mode: 'nl_to_params'
  configured: true
  data: NlToParamsData
}

export interface AiErrorResponse {
  ok: false
  configured: boolean
  code: AiTutorErrorCode
  message: string
}

export type AiTutorResponse = AiExplainResponse | AiNlToParamsResponse | AiErrorResponse

/** 健康检查响应（不暴露模型地址与密钥） */
export interface AiHealthResponse {
  configured: boolean
}
