/**
 * 力觉 ForceLab —— 自然语言调参草案的本地校验与展示
 *
 * AI 只负责把自然语言转换成结构化参数；真正能否应用由同源求解器裁决。
 */

import { fixed } from './format'
import { solveBeam } from '../solver/beam'
import { solveAxial } from '../solver/axial'
import { solveTorsion } from '../solver/torsion'
import { isBucklingSupportType, solveBuckling } from '../solver/buckling'
import { solveStress } from '../solver/stress'
import type { BeamInput } from '../types/beam'
import type { AxialInput } from '../types/axial'
import type { TorsionInput } from '../types/torsion'
import type { BucklingInput, BucklingSupportType } from '../types/buckling'
import type { StressInput } from '../types/stress'
import type { ProposedParams, TunableParamKey } from '../types/ai'

export interface ParamChange {
  key: TunableParamKey | 'supportType'
  label: string
  from: number | string
  to: number | string
  fromText: string
  toText: string
}

export type ParamDraftCheck =
  | { ok: true; params: ProposedParams; changes: ParamChange[] }
  | { ok: false; reason: string }

const PARAM_META: Record<TunableParamKey, { label: string; format: (value: number) => string }> = {
  L: { label: '跨长 L', format: (value) => `${fixed(value, 3)} m` },
  E: { label: '弹性模量 E', format: (value) => `${fixed(value / 1e9, 1)} GPa` },
  I: { label: '截面惯性矩 I', format: (value) => `${fixed(value * 1e8, 0)} cm⁴` },
  P: { label: '集中力 P', format: (value) => `${fixed(value / 1e3, 2)} kN` },
  a: { label: '荷载位置 a', format: (value) => `${fixed(value, 3)} m` },
  q: { label: '均布荷载 q', format: (value) => `${fixed(value / 1e3, 2)} kN/m` },
  A: { label: '截面积 A', format: (value) => `${fixed(value * 1e6, 1)} mm²` },
  F: { label: '轴向力 F', format: (value) => `${fixed(value / 1e3, 2)} kN` },
  d: { label: '圆轴直径 d', format: (value) => `${fixed(value * 1e3, 1)} mm` },
  G: { label: '剪切模量 G', format: (value) => `${fixed(value / 1e9, 1)} GPa` },
  T: { label: '外加扭矩 T', format: (value) => `${fixed(value / 1e3, 2)} kN·m` },
  b: { label: '截面宽度 b', format: (value) => `${fixed(value * 1e3, 1)} mm` },
  h: { label: '截面高度 h', format: (value) => `${fixed(value * 1e3, 1)} mm` },
  N: { label: '轴向力 N（拉正压负）', format: (value) => `${fixed(value / 1e3, 2)} kN` },
  M: { label: '弯矩 M', format: (value) => `${fixed(value / 1e3, 2)} kN·m` },
  sigmaAllow: { label: '教学参考许用应力 [σ]', format: (value) => `${fixed(value / 1e6, 1)} MPa` },
}

const BEAM_KEYS: readonly TunableParamKey[] = ['L', 'E', 'I', 'P', 'a', 'q']
const AXIAL_KEYS: readonly TunableParamKey[] = ['L', 'A', 'E', 'F']
const TORSION_KEYS: readonly TunableParamKey[] = ['L', 'd', 'G', 'T']
const STRESS_KEYS: readonly TunableParamKey[] = ['b', 'h', 'N', 'M', 'sigmaAllow']

export function formatParamValue(key: TunableParamKey, value: number): string {
  return PARAM_META[key].format(value)
}

function reallyChanged(from: number, to: number): boolean {
  return Math.abs(to - from) > Math.max(Math.abs(from) * 1e-12, 1e-12)
}

/**
 * 校验草案字段与当前工况的兼容性，并用求解器验证合并后的参数能否计算。
 * 返回真正发生变化的字段列表，供“AI 调参确认卡片”展示。
 */
export function checkProposedParams(input: BeamInput, proposed: ProposedParams): ParamDraftCheck {
  const keys = Object.keys(proposed) as TunableParamKey[]
  if (keys.length === 0) return { ok: false, reason: 'AI 未给出任何可应用的参数变更。' }

  const params: ProposedParams = {}
  for (const key of keys) {
    if (!(key in PARAM_META)) return { ok: false, reason: `不支持的参数字段：${key}` }
    if (!BEAM_KEYS.includes(key)) return { ok: false, reason: `当前为梁模块，不支持字段：${key}` }
    const value = proposed[key]
    if (typeof value !== 'number' || !Number.isFinite(value)) {
      return { ok: false, reason: `字段 ${key} 的数值不合法。` }
    }
    if ((key === 'P' || key === 'a') && input.loadType !== 'point_load') {
      return { ok: false, reason: '当前为均布荷载工况，不能直接修改集中力或荷载位置。' }
    }
    if (key === 'q' && input.loadType !== 'uniform_load') {
      return { ok: false, reason: '当前为集中力工况，不能直接修改均布荷载。' }
    }
    params[key] = value
  }

  const merged: BeamInput = { ...input, ...params }
  const result = solveBeam(merged)
  if (result.status === 'invalid') {
    return { ok: false, reason: result.errors[0] ?? '草案参数无法通过求解器校验。' }
  }

  const changes: ParamChange[] = []
  const source = input as unknown as Record<string, number>
  for (const key of keys) {
    const from = source[key] ?? 0
    const to = params[key] ?? 0
    if (!reallyChanged(from, to)) continue
    changes.push({
      key,
      label: PARAM_META[key].label,
      from,
      to,
      fromText: PARAM_META[key].format(from),
      toText: PARAM_META[key].format(to),
    })
  }

  if (changes.length === 0) return { ok: false, reason: '草案与当前参数一致，无需重算。' }
  return { ok: true, params, changes }
}

/**
 * 圆轴扭转的调参草案校验：字段白名单为 L/d/G/T，
 * 合并后由同源 torsion 求解器判定是否可计算。
 */
export function checkTorsionProposedParams(input: TorsionInput, proposed: ProposedParams): ParamDraftCheck {
  const keys = Object.keys(proposed) as TunableParamKey[]
  if (keys.length === 0) return { ok: false, reason: 'AI 未给出任何可应用的参数变更。' }

  const params: ProposedParams = {}
  for (const key of keys) {
    if (!(key in PARAM_META)) return { ok: false, reason: `不支持的参数字段：${key}` }
    if (!TORSION_KEYS.includes(key)) return { ok: false, reason: `当前为圆轴扭转模块，不支持字段：${key}` }
    const value = proposed[key]
    if (typeof value !== 'number' || !Number.isFinite(value)) {
      return { ok: false, reason: `字段 ${key} 的数值不合法。` }
    }
    params[key] = value
  }

  const merged = { ...input, ...params } as TorsionInput
  const result = solveTorsion(merged)
  if (result.status === 'invalid') {
    return { ok: false, reason: result.errors[0] ?? '草案参数无法通过求解器校验。' }
  }

  const source = input as unknown as Record<string, number>
  const changes: ParamChange[] = []
  for (const key of keys) {
    const from = source[key] ?? 0
    const to = params[key] ?? 0
    if (!reallyChanged(from, to)) continue
    changes.push({
      key,
      label: PARAM_META[key].label,
      from,
      to,
      fromText: PARAM_META[key].format(from),
      toText: PARAM_META[key].format(to),
    })
  }

  if (changes.length === 0) return { ok: false, reason: '草案与当前参数一致，无需重算。' }
  return { ok: true, params, changes }
}

const BUCKLING_NUMERIC_KEYS: readonly TunableParamKey[] = ['L', 'd', 'E', 'P']
const SUPPORT_LABELS: Record<BucklingSupportType, string> = {
  pinned_pinned: '两端铰支（μ = 1.0）',
  fixed_free: '一端固定、一端自由（μ = 2.0）',
  fixed_pinned: '一端固定、一端铰支（μ = 0.7）',
  fixed_fixed: '两端固定（μ = 0.5）',
}

/** M6 调参草案：数值字段与 supportType 经白名单校验后交由同源求解器重算。 */
export function checkBucklingProposedParams(input: BucklingInput, proposed: ProposedParams): ParamDraftCheck {
  const keys = Object.keys(proposed) as (TunableParamKey | 'supportType')[]
  if (keys.length === 0) return { ok: false, reason: 'AI 未给出任何可应用的参数变更。' }

  const params: ProposedParams = {}
  for (const key of keys) {
    if (key === 'supportType') {
      const value = proposed.supportType
      if (!isBucklingSupportType(value)) {
        return { ok: false, reason: '端部约束类型不合法。' }
      }
      params.supportType = value
      continue
    }
    if (!BUCKLING_NUMERIC_KEYS.includes(key)) {
      return { ok: false, reason: `当前为压杆稳定模块，不支持字段：${key}` }
    }
    const value = proposed[key]
    if (typeof value !== 'number' || !Number.isFinite(value)) {
      return { ok: false, reason: `字段 ${key} 的数值不合法。` }
    }
    params[key] = value
  }

  const merged = { ...input, ...params } as BucklingInput
  const result = solveBuckling(merged)
  if (result.status === 'invalid') {
    return { ok: false, reason: result.errors[0] ?? '草案参数无法通过求解器校验。' }
  }

  const changes: ParamChange[] = []
  const source = input as unknown as Record<string, number>
  for (const key of keys) {
    if (key === 'supportType') {
      const from = input.supportType
      const to = params.supportType ?? from
      if (from === to) continue
      changes.push({
        key,
        label: '端部约束',
        from,
        to,
        fromText: SUPPORT_LABELS[from],
        toText: SUPPORT_LABELS[to],
      })
      continue
    }
    const from = source[key]
    const to = params[key]
    if (typeof to !== 'number' || !reallyChanged(from, to)) continue
    const label = key === 'P' ? '轴向压力 P' : key === 'd' ? '圆截面直径 d' : PARAM_META[key].label
    changes.push({
      key,
      label,
      from,
      to,
      fromText: PARAM_META[key].format(from),
      toText: PARAM_META[key].format(to),
    })
  }

  if (changes.length === 0) return { ok: false, reason: '草案与当前参数一致，无需重算。' }
  return { ok: true, params, changes }
}

/**
 * 轴向拉压的调参草案校验：字段白名单为 L/A/E/F，
 * 合并后由同源 axial 求解器判定是否可计算。
 */
export function checkAxialProposedParams(input: AxialInput, proposed: ProposedParams): ParamDraftCheck {
  const keys = Object.keys(proposed) as TunableParamKey[]
  if (keys.length === 0) return { ok: false, reason: 'AI 未给出任何可应用的参数变更。' }

  const params: ProposedParams = {}
  for (const key of keys) {
    if (!(key in PARAM_META)) return { ok: false, reason: `不支持的参数字段：${key}` }
    if (!AXIAL_KEYS.includes(key)) return { ok: false, reason: `当前为轴向拉压模块，不支持字段：${key}` }
    const value = proposed[key]
    if (typeof value !== 'number' || !Number.isFinite(value)) {
      return { ok: false, reason: `字段 ${key} 的数值不合法。` }
    }
    params[key] = value
  }

  const merged = { ...input, ...params } as AxialInput
  const result = solveAxial(merged)
  if (result.status === 'invalid') {
    return { ok: false, reason: result.errors[0] ?? '草案参数无法通过求解器校验。' }
  }

  const source = input as unknown as Record<string, number>
  const changes: ParamChange[] = []
  for (const key of keys) {
    const from = source[key] ?? 0
    const to = params[key] ?? 0
    if (!reallyChanged(from, to)) continue
    changes.push({
      key,
      label: PARAM_META[key].label,
      from,
      to,
      fromText: PARAM_META[key].format(from),
      toText: PARAM_META[key].format(to),
    })
  }

  if (changes.length === 0) return { ok: false, reason: '草案与当前参数一致，无需重算。' }
  return { ok: true, params, changes }
}

/**
 * M5 应力与强度的调参草案校验：字段白名单为 b/h/N/M/sigmaAllow，
 * 合并后由同源 stress 求解器判定是否可计算。
 */
export function checkStressProposedParams(input: StressInput, proposed: ProposedParams): ParamDraftCheck {
  const keys = Object.keys(proposed) as TunableParamKey[]
  if (keys.length === 0) return { ok: false, reason: 'AI 未给出任何可应用的参数变更。' }

  const params: ProposedParams = {}
  for (const key of keys) {
    if (!(key in PARAM_META)) return { ok: false, reason: `不支持的参数字段：${key}` }
    if (!STRESS_KEYS.includes(key)) return { ok: false, reason: `当前为应力与强度模块，不支持字段：${key}` }
    const value = proposed[key]
    if (typeof value !== 'number' || !Number.isFinite(value)) {
      return { ok: false, reason: `字段 ${key} 的数值不合法。` }
    }
    params[key] = value
  }

  const merged = { ...input, ...params } as StressInput
  const result = solveStress(merged)
  if (result.status === 'invalid') {
    return { ok: false, reason: result.errors[0] ?? '草案参数无法通过求解器校验。' }
  }

  const stressSource = input as unknown as Record<string, number>
  const stressChanges: ParamChange[] = []
  for (const key of keys) {
    const from = stressSource[key] ?? 0
    const to = params[key] ?? 0
    if (!reallyChanged(from, to)) continue
    stressChanges.push({
      key,
      label: PARAM_META[key].label,
      from,
      to,
      fromText: PARAM_META[key].format(from),
      toText: PARAM_META[key].format(to),
    })
  }

  if (stressChanges.length === 0) return { ok: false, reason: '草案与当前参数一致，无需重算。' }
  return { ok: true, params, changes: stressChanges }
}
