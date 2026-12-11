/**
 * 力觉 ForceLab —— 实验快照（JSON）序列化、校验与本地自动保存
 *
 * 导入时执行严格的 schema 与参数合法性校验：
 * - 顶层结构与版本号；
 * - 梁输入参数（复用求解器校验，并附加工程合理区间）；
 * - 单位与模块枚举；
 * - 预测记录（题目 / 选项 / 状态 / 基准输入 / 时间戳）；
 * - 迁移题作答（题号与选项必须存在）。
 * 任一校验失败都会拒绝导入并给出具体原因。
 */

import { MODULES, type ModuleId } from '../data/modules'
import { findPredictionQuestion } from '../data/predictions'
import { findAxialPredictionQuestion } from '../data/axialPredictions'
import { findTorsionPredictionQuestion } from '../data/torsionPredictions'
import { findBucklingPredictionQuestion } from '../data/bucklingPredictions'
import { findStressPredictionQuestion } from '../data/stressPredictions'
import { findQuiz } from '../data/quizzes'
import { findAxialQuiz } from '../data/axialQuizzes'
import { findTorsionQuiz } from '../data/torsionQuizzes'
import { findBucklingQuiz } from '../data/bucklingQuizzes'
import { findStressQuiz } from '../data/stressQuizzes'
import { solveBeam } from '../solver/beam'
import { solveAxial } from '../solver/axial'
import { solveTorsion } from '../solver/torsion'
import { solveBuckling } from '../solver/buckling'
import { solveStress } from '../solver/stress'
import type { BeamInput, LoadType } from '../types/beam'
import type { AxialInput } from '../types/axial'
import type { TorsionInput } from '../types/torsion'
import type { BucklingInput, BucklingSupportType } from '../types/buckling'
import type { StressInput } from '../types/stress'
import type { LabType } from '../types/lab'
import type { DisplayUnits } from '../types/display'
import type { PredictionRecord, PredictionStatus, QuizAnswers } from '../types/experiment'

export const SNAPSHOT_APP = 'forcelab'
export const SNAPSHOT_VERSION = 1
export const STORAGE_KEY = 'forcelab.experiment.v1'

export interface SnapshotBaseline<TInput = BeamInput | AxialInput | TorsionInput | BucklingInput | StressInput> {
  input: TInput
  savedAt: string
}

export interface ExperimentSnapshot {
  app: typeof SNAPSHOT_APP
  schemaVersion: number
  exportedAt: string
  /** 实验室类型；旧快照缺省按 beam 兼容 */
  moduleType?: LabType
  moduleId: ModuleId
  units: DisplayUnits
  input: BeamInput | AxialInput | TorsionInput | BucklingInput | StressInput
  baseline: SnapshotBaseline | null
  predictions: PredictionRecord<BeamInput | AxialInput | TorsionInput | BucklingInput | StressInput>[]
  quizAnswers: QuizAnswers
  aiTeachingLog: string[]
}

export type ParseResult =
  | { ok: true; snapshot: ExperimentSnapshot }
  | { ok: false; error: string }

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function isFiniteNumber(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value)
}

function isDateString(value: unknown): value is string {
  return typeof value === 'string' && value.length > 0 && !Number.isNaN(Date.parse(value))
}

function numberIn(value: unknown, min: number, max: number): number | null {
  return isFiniteNumber(value) && value >= min && value <= max ? value : null
}

/**
 * 解析梁输入：先做类型与工程区间检查，再复用求解器校验，
 * 确保导入参数一定可以被当前模型计算。
 */
export function parseBeamInput(value: unknown): BeamInput | null {
  if (!isRecord(value)) return null

  const loadType = value.loadType
  if (loadType !== 'point_load' && loadType !== 'uniform_load') return null

  const L = numberIn(value.L, 1e-3, 1e3)
  const E = numberIn(value.E, 1e3, 1e15)
  const I = numberIn(value.I, 1e-12, 10)
  if (L == null || E == null || I == null) return null

  const base: BeamInput = { loadType: loadType as LoadType, L, E, I }

  if (loadType === 'point_load') {
    const P = numberIn(value.P, 0, 1e9)
    const a = numberIn(value.a, 0, L)
    if (P == null || a == null || a <= 0 || a >= L) return null
    base.P = P
    base.a = a
  } else {
    const q = numberIn(value.q, 0, 1e9)
    if (q == null) return null
    base.q = q
  }

  return solveBeam(base).status === 'invalid' ? null : base
}

/** 解析轴向拉压输入：类型与工程区间检查后复用轴向求解器校验 */
export function parseAxialInput(value: unknown): AxialInput | null {
  if (!isRecord(value)) return null
  const L = numberIn(value.L, 1e-3, 1e3)
  const A = numberIn(value.A, 1e-12, 10)
  const E = numberIn(value.E, 1e3, 1e15)
  const F = numberIn(value.F, -1e9, 1e9)
  if (L == null || A == null || E == null || F == null) return null
  const input: AxialInput = { L, A, E, F }
  return solveAxial(input).status === 'invalid' ? null : input
}

/** 解析圆轴扭转输入：类型与工程区间检查后复用扭转求解器校验 */
export function parseTorsionInput(value: unknown): TorsionInput | null {
  if (!isRecord(value)) return null
  const L = numberIn(value.L, 1e-3, 1e3)
  const d = numberIn(value.d, 1e-4, 10)
  const G = numberIn(value.G, 1e3, 1e15)
  const T = numberIn(value.T, -1e9, 1e9)
  if (L == null || d == null || G == null || T == null) return null
  const input: TorsionInput = { L, d, G, T }
  return solveTorsion(input).status === 'invalid' ? null : input
}

/** 解析压杆稳定输入：有限数、工程区间与约束枚举检查。 */
export function parseBucklingInput(value: unknown): BucklingInput | null {
  if (!isRecord(value)) return null
  const L = numberIn(value.L, 1e-3, 1e3)
  const d = numberIn(value.d, 1e-4, 10)
  const E = numberIn(value.E, 1e3, 1e15)
  const P = numberIn(value.P, 0, 1e9)
  const supportType = value.supportType
  if (
    L == null ||
    d == null ||
    E == null ||
    P == null ||
    (supportType !== 'pinned_pinned' &&
      supportType !== 'fixed_free' &&
      supportType !== 'fixed_pinned' &&
      supportType !== 'fixed_fixed')
  ) {
    return null
  }
  const input: BucklingInput = { L, d, E, P, supportType: supportType as BucklingSupportType }
  return solveBuckling(input).status === 'invalid' ? null : input
}

/** 解析应力与强度输入：有限数、工程区间检查后复用应力求解器校验 */
export function parseStressInput(value: unknown): StressInput | null {
  if (!isRecord(value)) return null
  const b = numberIn(value.b, 1e-4, 1)
  const h = numberIn(value.h, 1e-4, 1)
  const N = numberIn(value.N, -1e9, 1e9)
  const M = numberIn(value.M, -1e9, 1e9)
  const sigmaAllow = numberIn(value.sigmaAllow, 1e3, 1e15)
  if (b == null || h == null || N == null || M == null || sigmaAllow == null) return null
  const input: StressInput = { b, h, N, M, sigmaAllow }
  return solveStress(input).status === 'invalid' ? null : input
}

function parseUnits(value: unknown): DisplayUnits | null {
  if (!isRecord(value)) return null
  const { force, load, modulus, inertia } = value
  if (force !== 'kN' && force !== 'N') return null
  if (load !== 'kN/m' && load !== 'N/m') return null
  if (modulus !== 'GPa' && modulus !== 'MPa') return null
  if (inertia !== 'cm4' && inertia !== 'm4') return null
  const area = value.area === undefined ? 'mm2' : value.area
  if (area !== 'mm2' && area !== 'cm2') return null
  const torque = value.torque === undefined ? 'kN·m' : value.torque
  if (torque !== 'kN·m' && torque !== 'N·m') return null
  return { force, load, modulus, inertia, area, torque }
}

function parseModuleId(value: unknown): ModuleId | null {
  const hit = MODULES.find((module) => module.id === value)
  return hit ? hit.id : null
}

const STATUSES: readonly PredictionStatus[] = ['open', 'verified', 'skipped']

function parsePrediction(
  value: unknown,
  moduleType: LabType,
): PredictionRecord<BeamInput | AxialInput | TorsionInput | BucklingInput | StressInput> | null {
  if (!isRecord(value)) return null

  const recordId = value.recordId
  if (typeof recordId !== 'string' || recordId.length === 0) return null

  const questionId = value.questionId
  if (typeof questionId !== 'string') return null
  const question =
    moduleType === 'axial'
      ? findAxialPredictionQuestion(questionId)
      : moduleType === 'torsion'
        ? findTorsionPredictionQuestion(questionId)
        : moduleType === 'buckling'
          ? findBucklingPredictionQuestion(questionId)
          : moduleType === 'stress'
            ? findStressPredictionQuestion(questionId)
            : findPredictionQuestion(questionId)
  if (!question) return null

  const choiceId = value.choiceId
  if (choiceId !== null && (typeof choiceId !== 'string' || !question.choices.some((c) => c.id === choiceId))) {
    return null
  }

  const status = value.status
  if (typeof status !== 'string' || !STATUSES.includes(status as PredictionStatus)) return null

  const baselineInput =
    moduleType === 'axial'
      ? parseAxialInput(value.baselineInput)
      : moduleType === 'torsion'
        ? parseTorsionInput(value.baselineInput)
        : moduleType === 'buckling'
          ? parseBucklingInput(value.baselineInput)
          : moduleType === 'stress'
            ? parseStressInput(value.baselineInput)
            : parseBeamInput(value.baselineInput)
  if (!baselineInput) return null

  if (!isDateString(value.lockedAt)) return null

  const verifiedAt = value.verifiedAt
  if (verifiedAt !== null && !isDateString(verifiedAt)) return null

  const correct = value.correct
  if (correct !== null && typeof correct !== 'boolean') return null

  const ratios = value.actualRatios
  let actualRatios: Record<string, number> | null = null
  if (ratios !== null) {
    if (!isRecord(ratios)) return null
    const parsed: Record<string, number> = {}
    for (const [key, entry] of Object.entries(ratios)) {
      if (!isFiniteNumber(entry)) return null
      parsed[key] = entry
    }
    actualRatios = parsed
  }

  // 记录自洽性检查
  if (status === 'skipped' && choiceId !== null) return null
  if (status === 'open' && correct !== null) return null
  if (status === 'verified' && (correct === null || verifiedAt === null)) return null
  if (status !== 'verified' && actualRatios !== null) return null

  return {
    recordId,
    questionId,
    choiceId,
    status: status as PredictionStatus,
    baselineInput,
    lockedAt: value.lockedAt,
    verifiedAt,
    correct,
    actualRatios,
  }
}

function parseQuizAnswers(value: unknown, moduleType: LabType): QuizAnswers | null {
  if (!isRecord(value)) return null
  const answers: QuizAnswers = {}
  for (const [quizId, choiceId] of Object.entries(value)) {
    const quiz =
      moduleType === 'axial'
        ? findAxialQuiz(quizId)
        : moduleType === 'torsion'
          ? findTorsionQuiz(quizId)
          : moduleType === 'buckling'
            ? findBucklingQuiz(quizId)
            : moduleType === 'stress'
              ? findStressQuiz(quizId)
              : findQuiz(quizId)
    if (!quiz || typeof choiceId !== 'string' || !quiz.choices.some((c) => c.id === choiceId)) {
      return null
    }
    answers[quizId] = choiceId
  }
  return answers
}

/** 解析并校验快照对象（不读取文件） */
export function parseSnapshot(value: unknown): ParseResult {
  if (!isRecord(value)) return { ok: false, error: '快照根节点必须是 JSON 对象。' }
  if (value.app !== SNAPSHOT_APP) return { ok: false, error: '不是力觉 ForceLab 实验快照（app 标识不符）。' }
  if (value.schemaVersion !== SNAPSHOT_VERSION) {
    return { ok: false, error: `快照版本不受支持：期望 ${SNAPSHOT_VERSION}，实际 ${String(value.schemaVersion)}。` }
  }
  if (!isDateString(value.exportedAt)) return { ok: false, error: '快照缺少有效的 exportedAt 时间。' }

  const rawModuleType = value.moduleType
  if (
    rawModuleType !== undefined &&
    rawModuleType !== 'beam' &&
    rawModuleType !== 'axial' &&
    rawModuleType !== 'torsion' &&
    rawModuleType !== 'buckling' &&
    rawModuleType !== 'stress'
  ) {
    return { ok: false, error: 'moduleType 必须是 beam、axial、torsion、buckling 或 stress。' }
  }
  const moduleType: LabType =
    rawModuleType === 'axial'
      ? 'axial'
      : rawModuleType === 'torsion'
        ? 'torsion'
        : rawModuleType === 'buckling'
          ? 'buckling'
          : rawModuleType === 'stress'
            ? 'stress'
            : 'beam'

  const moduleId = parseModuleId(value.moduleId)
  if (!moduleId) return { ok: false, error: 'moduleId 不是已支持的模块编号。' }
  if (moduleType === 'axial' && moduleId !== 'M2') {
    return { ok: false, error: '轴向拉压快照的 moduleId 必须为 M2。' }
  }
  if (moduleType === 'torsion' && moduleId !== 'M3') {
    return { ok: false, error: '圆轴扭转快照的 moduleId 必须为 M3。' }
  }
  if (moduleType === 'buckling' && moduleId !== 'M6') {
    return { ok: false, error: '压杆稳定快照的 moduleId 必须为 M6。' }
  }
  if (moduleType === 'stress' && moduleId !== 'M5') {
    return { ok: false, error: '应力与强度快照的 moduleId 必须为 M5。' }
  }
  if (moduleType === 'beam' && (moduleId === 'M2' || moduleId === 'M3' || moduleId === 'M5' || moduleId === 'M6')) {
    return { ok: false, error: '梁快照的 moduleId 不能为 M2、M3、M5 或 M6。' }
  }

  const units = parseUnits(value.units)
  if (!units) return { ok: false, error: '单位设置不合法。' }

  const input =
    moduleType === 'axial'
      ? parseAxialInput(value.input)
      : moduleType === 'torsion'
        ? parseTorsionInput(value.input)
        : moduleType === 'buckling'
          ? parseBucklingInput(value.input)
          : moduleType === 'stress'
            ? parseStressInput(value.input)
            : parseBeamInput(value.input)
  if (!input) {
    return {
      ok: false,
      error:
        moduleType === 'axial'
          ? '轴向输入参数不合法（L/A/E 必须为正，F 必须为有限数值）。'
          : moduleType === 'torsion'
            ? '扭转输入参数不合法（L/d/G 必须为正，T 必须为有限数值）。'
            : moduleType === 'buckling'
              ? '压杆稳定输入不合法（L/d/E 必须为正，P 必须非负，端部约束必须有效）。'
              : moduleType === 'stress'
                ? '应力输入不合法（b/h/[σ] 必须为正，N/M 必须为有限数值）。'
                : '输入参数不合法（L/E/I 必须为正，a 必须位于跨内，P/q 不得为负）。',
    }
  }

  let baseline: SnapshotBaseline | null = null
  if (value.baseline !== null) {
    if (!isRecord(value.baseline)) return { ok: false, error: '对比基准 baseline 结构不合法。' }
    const baselineInput =
      moduleType === 'axial'
        ? parseAxialInput(value.baseline.input)
        : moduleType === 'torsion'
          ? parseTorsionInput(value.baseline.input)
          : moduleType === 'buckling'
            ? parseBucklingInput(value.baseline.input)
            : moduleType === 'stress'
              ? parseStressInput(value.baseline.input)
              : parseBeamInput(value.baseline.input)
    if (!baselineInput) return { ok: false, error: '对比基准的参数不合法。' }
    if (!isDateString(value.baseline.savedAt)) return { ok: false, error: '对比基准缺少有效的保存时间。' }
    baseline = { input: baselineInput, savedAt: value.baseline.savedAt }
  }

  if (!Array.isArray(value.predictions)) return { ok: false, error: 'predictions 必须是数组。' }
  const predictions: PredictionRecord<BeamInput | AxialInput | TorsionInput | BucklingInput | StressInput>[] = []
  for (let i = 0; i < value.predictions.length; i += 1) {
    const parsed = parsePrediction(value.predictions[i], moduleType)
    if (!parsed) return { ok: false, error: `第 ${i + 1} 条预测记录不合法或引用了不存在的题目/选项。` }
    predictions.push(parsed)
  }

  const quizAnswers = parseQuizAnswers(value.quizAnswers, moduleType)
  if (!quizAnswers) return { ok: false, error: '迁移题作答记录不合法（题号或选项不存在）。' }

  let aiTeachingLog: string[] = []
  if (value.aiTeachingLog !== undefined) {
    if (!Array.isArray(value.aiTeachingLog) || value.aiTeachingLog.some((item) => typeof item !== 'string')) {
      return { ok: false, error: 'aiTeachingLog 必须是字符串数组。' }
    }
    aiTeachingLog = value.aiTeachingLog as string[]
  }

  return {
    ok: true,
    snapshot: {
      app: SNAPSHOT_APP,
      schemaVersion: SNAPSHOT_VERSION,
      exportedAt: value.exportedAt,
      moduleType,
      moduleId,
      units,
      input,
      baseline,
      predictions,
      quizAnswers,
      aiTeachingLog,
    },
  }
}

/** 解析 JSON 文本 */
export function parseSnapshotText(text: string): ParseResult {
  let data: unknown
  try {
    data = JSON.parse(text)
  } catch {
    return { ok: false, error: '文件不是合法 JSON。' }
  }
  return parseSnapshot(data)
}

/** 从 localStorage 读取最近一次实验状态；不存在或非法时返回 null */
export function loadStoredSnapshot(): ExperimentSnapshot | null {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY)
    if (!raw) return null
    const result = parseSnapshotText(raw)
    return result.ok ? result.snapshot : null
  } catch {
    return null
  }
}

/** 写入 localStorage（失败时静默，不阻塞交互） */
export function storeSnapshot(snapshot: ExperimentSnapshot): void {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(snapshot))
  } catch {
    // localStorage 不可用（隐私模式 / 配额已满）时忽略
  }
}
