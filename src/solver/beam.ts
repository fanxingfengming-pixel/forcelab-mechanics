/**
 * 力觉 ForceLab —— 确定性力学求解器（纯函数计算引擎，零第三方依赖）
 *
 * 模型：Euler–Bernoulli 静定简支梁（左端固定铰支座，右端滚动支座）
 * 符号约定：x 自左支座起算 (m)；挠度 δ 向下为正 (m)；弯矩以下缘受拉为正 (N·m)；
 *          剪力以使微段顺时针转动为正 (N)。
 * 单位：内部统一 SI（m / N / Pa / m⁴）。
 * 本模块严禁依赖 React 或任何 UI / AI 库；最大挠度一律用解析求根计算，禁止采样近似。
 */

import type {
  ApplicabilityWarning,
  BeamInput,
  BeamResult,
  BeamSolution,
  CurveSample,
  EquilibriumCheck,
  FactEntry,
  KeyPoint,
  SectionValues,
  ShearJump,
  ValidationStatus,
} from '../types/beam.js'

/** 大变形教学提醒阈值：挠跨比 δ_max / L 上限 */
export const DEFLECTION_RATIO_LIMIT = 0.01

/** 曲线采样段数（集中力工况在 x = a 处额外保留左右极限两点，不受此参数影响） */
const SAMPLE_SEGMENTS = 200

// ---------------------------------------------------------------------------
// 输入校验
// ---------------------------------------------------------------------------

function isFiniteNumber(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value)
}

function collectErrors(input: BeamInput): string[] {
  const errors: string[] = []
  const { loadType, L, E, I } = input

  if (!isFiniteNumber(L) || L <= 0) errors.push('跨长 L 必须为有限正数 (m)。')
  if (!isFiniteNumber(E) || E <= 0) errors.push('弹性模量 E 必须为有限正数 (Pa)。')
  if (!isFiniteNumber(I) || I <= 0) errors.push('截面惯性矩 I 必须为有限正数 (m⁴)。')

  if (loadType === 'point_load') {
    const P = input.P
    const a = input.a
    if (!isFiniteNumber(P)) errors.push('集中力 P 必须为有限数值 (N)。')
    else if (P < 0) errors.push('集中力 P 不得为负值 (N)：本模型仅支持竖直向下荷载。')
    if (!isFiniteNumber(a)) {
      errors.push('荷载位置 a 必须为有限数值 (m)。')
    } else if (isFiniteNumber(L) && (a <= 0 || a >= L)) {
      errors.push(`荷载位置 a 必须位于跨内 (0 < a < L = ${L} m)。`)
    }
  } else if (loadType === 'uniform_load') {
    const q = input.q
    if (!isFiniteNumber(q)) errors.push('均布荷载 q 必须为有限数值 (N/m)。')
    else if (q < 0) errors.push('均布荷载 q 不得为负值 (N/m)：本模型仅支持竖直向下荷载。')
  } else {
    errors.push(`未知荷载工况类型：${String(loadType)}。`)
  }

  return errors
}

// ---------------------------------------------------------------------------
// 工况一：单个跨内集中力（point_load）
// ---------------------------------------------------------------------------

interface PointLoadParams {
  L: number
  E: number
  I: number
  P: number
  a: number
  /** b = L − a */
  b: number
  RA: number
  RB: number
}

function pointLoadParams(L: number, E: number, I: number, P: number, a: number): PointLoadParams {
  const b = L - a
  return { L, E, I, P, a, b, RA: (P * b) / L, RB: (P * a) / L }
}

/** 剪力 V(x) = RA − P·H(x − a)；x = a 处取右极限（跳跃由 shearJump 显式记录） */
function pointLoadV(p: PointLoadParams, x: number): number {
  return x < p.a ? p.RA : p.RA - p.P
}

/** 弯矩 M(x) = RA·x − P·max(x − a, 0) */
function pointLoadM(p: PointLoadParams, x: number): number {
  return p.RA * x - p.P * Math.max(x - p.a, 0)
}

/** 挠度 δ(x)（向下为正，分段解析式） */
function pointLoadDelta(p: PointLoadParams, x: number): number {
  const { L, E, I, P, a, b } = p
  if (x <= a) {
    // δ(x) = P·b·x·(L² − b² − x²) / (6·L·E·I)
    return ((P * b * x) / (6 * L * E * I)) * (L * L - b * b - x * x)
  }
  const u = L - x
  // δ(x) = P·a·(L − x)·(L² − a² − (L − x)²) / (6·L·E·I)
  return ((P * a * u) / (6 * L * E * I)) * (L * L - a * a - u * u)
}

/**
 * 最大挠度位置（解析求根，禁止采样近似）：
 * - a <= L/2：令 dδ/dx = 0 得 x_max = L − sqrt((L² − a²)/3)
 * - a >  L/2：由对称性 x_max = sqrt((L² − b²)/3)
 * P = 0 时位置无意义，约定返回 L/2。
 */
function pointLoadXMax(p: PointLoadParams): number {
  if (p.P === 0) return p.L / 2
  return p.a <= p.L / 2
    ? p.L - Math.sqrt((p.L * p.L - p.a * p.a) / 3)
    : Math.sqrt((p.L * p.L - p.b * p.b) / 3)
}

function samplePointLoad(p: PointLoadParams): CurveSample[] {
  const xs = new Set<number>([0, p.L, p.a])
  for (let i = 1; i < SAMPLE_SEGMENTS; i++) xs.add((p.L * i) / SAMPLE_SEGMENTS)
  const sorted = [...xs].sort((u, w) => u - w)

  const samples: CurveSample[] = []
  for (const x of sorted) {
    const M = pointLoadM(p, x)
    const delta = pointLoadDelta(p, x)
    if (x === p.a) {
      // 保留左右极限两点：绘制剪力垂直阶跃（M 与 δ 在该截面连续）
      samples.push({ x, V: p.RA, M, delta })
      samples.push({ x, V: p.RA - p.P, M, delta })
    } else {
      samples.push({ x, V: pointLoadV(p, x), M, delta })
    }
  }
  return samples
}

function solvePointLoad(L: number, E: number, I: number, P: number, a: number): BeamSolution {
  const p = pointLoadParams(L, E, I, P, a)
  const xMax = pointLoadXMax(p)
  const deltaMax = pointLoadDelta(p, xMax)
  const mMax = p.RA * p.a // = P·a·b/L，跨内最大弯矩位于荷载作用截面
  const shearJump: ShearJump = { x: a, left: p.RA, right: p.RA - P }

  const equilibrium: EquilibriumCheck = {
    forceResidual: p.RA + p.RB - P,
    momentResidual: p.RB * L - P * a,
  }

  const keyPoints: KeyPoint[] = [
    { label: 'M_max（x = a）', x: p.a, value: mMax, unit: 'N·m' },
    { label: 'δ_max', x: xMax, value: deltaMax, unit: 'm' },
    { label: 'V_left（x = a 左极限）', x: p.a, value: shearJump.left, unit: 'N' },
    { label: 'V_right（x = a 右极限）', x: p.a, value: shearJump.right, unit: 'N' },
    { label: 'V(0)', x: 0, value: pointLoadV(p, 0), unit: 'N' },
    { label: 'V(L)', x: L, value: pointLoadV(p, L), unit: 'N' },
  ]

  const facts: FactEntry[] = [
    fact('reaction.RA', '左支座（固定铰）竖向反力 RA = P·b/L', p.RA, 'N'),
    fact('reaction.RB', '右支座（滚动）竖向反力 RB = P·a/L', p.RB, 'N'),
    fact('moment.max', '跨内最大弯矩 M_max = P·a·b/L', mMax, 'N·m'),
    fact('moment.max.x', '最大弯矩位置（荷载作用截面）', p.a, 'm'),
    fact('deflection.max', '最大挠度 δ_max（向下为正，解析解）', deltaMax, 'm'),
    fact('deflection.max.x', '最大挠度位置 x_max（解析求根）', xMax, 'm'),
    fact('deflection.ratio', '挠跨比 δ_max / L', deltaMax / L, '-'),
    fact('shear.jump.left', 'x = a 处剪力左极限 V_left = RA', shearJump.left, 'N'),
    fact('shear.jump.right', 'x = a 处剪力右极限 V_right = RA − P', shearJump.right, 'N'),
    fact('shear.jump.drop', '剪力跳跃量 V_right − V_left = −P', shearJump.right - shearJump.left, 'N'),
    fact('stiffness.EI', '抗弯刚度 EI', E * I, 'N·m²'),
  ]

  return {
    reactions: { RA: p.RA, RB: p.RB },
    shearJump,
    momentMax: { x: p.a, value: mMax },
    deflectionMax: { x: xMax, value: deltaMax },
    deflectionRatio: deltaMax / L,
    keyPoints,
    equilibrium,
    samples: samplePointLoad(p),
    facts,
  }
}

// ---------------------------------------------------------------------------
// 工况二：全跨均布荷载（uniform_load）
// ---------------------------------------------------------------------------

interface UniformLoadParams {
  L: number
  E: number
  I: number
  q: number
}

/** 剪力 V(x) = q·L/2 − q·x */
function uniformLoadV(p: UniformLoadParams, x: number): number {
  return (p.q * p.L) / 2 - p.q * x
}

/** 弯矩 M(x) = q·x·(L − x)/2 */
function uniformLoadM(p: UniformLoadParams, x: number): number {
  return (p.q * x * (p.L - x)) / 2
}

/** 挠度 δ(x) = q·x·(L³ − 2·L·x² + x³) / (24·E·I)（向下为正） */
function uniformLoadDelta(p: UniformLoadParams, x: number): number {
  return ((p.q * x) / (24 * p.E * p.I)) * (p.L ** 3 - 2 * p.L * x * x + x ** 3)
}

function solveUniformLoad(L: number, E: number, I: number, q: number): BeamSolution {
  const p: UniformLoadParams = { L, E, I, q }
  const half = L / 2
  const RA = (q * L) / 2
  const mMax = (q * half * (L - half)) / 2 // = q·L²/8，位于 x = L/2
  const deltaMax = (5 * q * L ** 4) / (384 * E * I) // = 5·q·L⁴/(384·E·I)，位于 x = L/2

  const equilibrium: EquilibriumCheck = {
    forceResidual: 2 * RA - q * L,
    momentResidual: RA * L - q * L * half,
  }

  const samples: CurveSample[] = []
  for (let i = 0; i <= SAMPLE_SEGMENTS; i++) {
    const x = (L * i) / SAMPLE_SEGMENTS
    samples.push({ x, V: uniformLoadV(p, x), M: uniformLoadM(p, x), delta: uniformLoadDelta(p, x) })
  }

  const keyPoints: KeyPoint[] = [
    { label: 'M_max（x = L/2）', x: half, value: mMax, unit: 'N·m' },
    { label: 'δ_max', x: half, value: deltaMax, unit: 'm' },
    { label: 'V(0)', x: 0, value: uniformLoadV(p, 0), unit: 'N' },
    { label: 'V(L)', x: L, value: uniformLoadV(p, L), unit: 'N' },
  ]

  const facts: FactEntry[] = [
    fact('reaction.RA', '左支座（固定铰）竖向反力 RA = q·L/2', RA, 'N'),
    fact('reaction.RB', '右支座（滚动）竖向反力 RB = q·L/2', RA, 'N'),
    fact('moment.max', '跨中最大弯矩 M_max = q·L²/8', mMax, 'N·m'),
    fact('moment.max.x', '最大弯矩位置（跨中）', half, 'm'),
    fact('deflection.max', '最大挠度 δ_max = 5·q·L⁴/(384·E·I)（向下为正）', deltaMax, 'm'),
    fact('deflection.max.x', '最大挠度位置（跨中）', half, 'm'),
    fact('deflection.ratio', '挠跨比 δ_max / L', deltaMax / L, '-'),
    fact('stiffness.EI', '抗弯刚度 EI', E * I, 'N·m²'),
  ]

  return {
    reactions: { RA, RB: RA },
    shearJump: null,
    momentMax: { x: half, value: mMax },
    deflectionMax: { x: half, value: deltaMax },
    deflectionRatio: deltaMax / L,
    keyPoints,
    equilibrium,
    samples,
    facts,
  }
}

// ---------------------------------------------------------------------------
// 对外入口
// ---------------------------------------------------------------------------

function fact(factId: string, statement: string, value: number, unit: string): FactEntry {
  return { factId, statement, value, unit }
}

/**
 * 求解 Euler–Bernoulli 静定简支梁。
 *
 * 返回契约：
 * - invalid            ：输入非法（负值 / NaN / 越界 / 缺失），拒绝计算，solution = null；
 * - out_of_model_range ：输入合法但 δ_max/L > 1%，超出小变形线弹性理论适用范围，
 *                        仍返回数值解并附大变形教学提醒；
 * - valid              ：正常结果。
 */
export function solveBeam(input: BeamInput): BeamResult {
  const errors = collectErrors(input)
  if (errors.length > 0) {
    return { status: 'invalid', errors, warnings: [], solution: null }
  }

  const { L, E, I } = input
  const solution =
    input.loadType === 'point_load'
      ? solvePointLoad(L, E, I, input.P!, input.a!)
      : solveUniformLoad(L, E, I, input.q!)

  const warnings: ApplicabilityWarning[] = []
  const rangeErrors: string[] = []
  let status: ValidationStatus = 'valid'
  if (solution.deflectionRatio > DEFLECTION_RATIO_LIMIT) {
    status = 'out_of_model_range'
    const ratio = solution.deflectionRatio
    rangeErrors.push(
      `挠跨比 δ_max/L = ${ratio.toFixed(4)} 超过适用阈值 ${DEFLECTION_RATIO_LIMIT}，` +
        '超出 Euler–Bernoulli 小变形线弹性理论的适用范围。',
    )
    warnings.push({
      code: 'LARGE_DEFLECTION',
      message:
        `大变形教学提醒：δ_max/L = ${ratio.toFixed(4)} > 1%，` +
        '线弹性小变形理论的挠度结果已不再可靠，仅供定性对比，实际结构需按更精细模型复核。',
    })
  }

  return { status, errors: rangeErrors, warnings, solution }
}

// ---------------------------------------------------------------------------
// 任意截面求值（供联动标尺实时读数，与绘图/极值共用同一组解析式）
// ---------------------------------------------------------------------------

/**
 * 求指定截面 x 处的 V / M / δ。
 *
 * - 输入非法时返回 null；
 * - x 自动钳制到 [0, L]；
 * - 集中力作用截面处同时给出剪力左右极限（V 取右极限）。
 */
export function evaluateBeamAt(input: BeamInput, x: number): SectionValues | null {
  if (collectErrors(input).length > 0) return null

  const { L, E, I } = input
  const xc = Math.min(Math.max(x, 0), L)

  if (input.loadType === 'point_load') {
    const p = pointLoadParams(L, E, I, input.P!, input.a!)
    const atLoad = Math.abs(xc - p.a) <= 1e-9
    return {
      x: xc,
      V: pointLoadV(p, xc),
      VLeft: atLoad ? p.RA : pointLoadV(p, xc),
      VRight: atLoad ? p.RA - p.P : pointLoadV(p, xc),
      M: pointLoadM(p, xc),
      delta: pointLoadDelta(p, xc),
    }
  }

  const p: UniformLoadParams = { L, E, I, q: input.q! }
  const V = uniformLoadV(p, xc)
  return {
    x: xc,
    V,
    VLeft: V,
    VRight: V,
    M: uniformLoadM(p, xc),
    delta: uniformLoadDelta(p, xc),
  }
}
