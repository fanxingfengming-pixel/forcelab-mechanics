/**
 * 力觉 ForceLab —— 只读事实表与占位符渲染
 *
 * 事实表由“输入参数 + 同源求解器输出”组成；AI 只能通过 {{factId}} 引用，
 * 具体数值始终由本模块在浏览器内替换，模型无法篡改。
 */

import { fixed, fmtDeflection, fmtForce, fmtLength, fmtMoment, fmtRatio } from './format'
import type { BeamInput, BeamSolution, FactEntry } from '../types/beam'
import type { AxialInput, AxialSolution } from '../types/axial'
import type { TorsionInput, TorsionSolution } from '../types/torsion'
import type { BucklingInput, BucklingSolution } from '../types/buckling'
import type { StressInput, StressSolution } from '../types/stress'

/** 构造当前工况的只读事实表（输入参数在前，求解器事实在后） */
export function buildFactTable(input: BeamInput, solution: BeamSolution): FactEntry[] {
  const facts: FactEntry[] = [
    { factId: 'input.L', statement: '输入参数：跨长 L', value: input.L, unit: 'm' },
    { factId: 'input.E', statement: '输入参数：弹性模量 E', value: input.E, unit: 'Pa' },
    { factId: 'input.I', statement: '输入参数：截面惯性矩 I', value: input.I, unit: 'm⁴' },
  ]

  if (input.loadType === 'point_load') {
    facts.push({ factId: 'input.P', statement: '输入参数：集中力 P', value: input.P ?? 0, unit: 'N' })
    facts.push({ factId: 'input.a', statement: '输入参数：集中力作用位置 a', value: input.a ?? 0, unit: 'm' })
  } else {
    facts.push({ factId: 'input.q', statement: '输入参数：均布荷载 q', value: input.q ?? 0, unit: 'N/m' })
  }

  return [...facts, ...solution.facts]
}

/** 构造 M2 轴向拉压的只读事实表 */
export function buildAxialFactTable(input: AxialInput, solution: AxialSolution): FactEntry[] {
  const facts: FactEntry[] = [
    { factId: 'input.L', statement: '输入参数：杆长 L', value: input.L, unit: 'm' },
    { factId: 'input.A', statement: '输入参数：截面积 A', value: input.A, unit: 'm²' },
    { factId: 'input.E', statement: '输入参数：弹性模量 E', value: input.E, unit: 'Pa' },
    { factId: 'input.F', statement: '输入参数：轴向力 F（拉正压负）', value: input.F, unit: 'N' },
  ]
  return [...facts, ...solution.facts]
}

/** 构造 M3 圆轴扭转的只读事实表 */
export function buildTorsionFactTable(input: TorsionInput, solution: TorsionSolution): FactEntry[] {
  const facts: FactEntry[] = [
    { factId: 'input.L', statement: '输入参数：轴长 L', value: input.L, unit: 'm' },
    { factId: 'input.d', statement: '输入参数：圆轴直径 d', value: input.d, unit: 'diameter' },
    { factId: 'input.G', statement: '输入参数：剪切弹性模量 G', value: input.G, unit: 'Pa' },
    { factId: 'input.T', statement: '输入参数：外加扭矩 T（正值为正向扭转）', value: input.T, unit: 'N·m' },
  ]
  return [...facts, ...solution.facts]
}

/** 构造 M6 压杆稳定的只读事实表 */
export function buildBucklingFactTable(input: BucklingInput, solution: BucklingSolution): FactEntry[] {
  const facts: FactEntry[] = [
    { factId: 'input.L', statement: '输入参数：杆长 L', value: input.L, unit: 'm' },
    { factId: 'input.d', statement: '输入参数：圆截面直径 d', value: input.d, unit: 'diameter' },
    { factId: 'input.E', statement: '输入参数：弹性模量 E', value: input.E, unit: 'Pa' },
    { factId: 'input.P', statement: '输入参数：轴向压力 P', value: input.P, unit: 'N' },
    {
      factId: 'input.mu',
      statement: '输入参数：长度因数 μ（由端部约束决定）',
      value: solution.effectiveLengthFactor,
      unit: '-',
    },
  ]
  return [...facts, ...solution.facts]
}

/** 构造 M5 应力与强度的只读事实表 */
export function buildStressFactTable(input: StressInput, solution: StressSolution): FactEntry[] {
  const facts: FactEntry[] = [
    { factId: 'input.b', statement: '输入参数：截面宽度 b', value: input.b, unit: 'diameter' },
    { factId: 'input.h', statement: '输入参数：截面高度 h', value: input.h, unit: 'diameter' },
    { factId: 'input.N', statement: '输入参数：轴向力 N（拉正压负）', value: input.N, unit: 'N' },
    { factId: 'input.M', statement: '输入参数：弯矩 M（正弯矩使下边缘受拉）', value: input.M, unit: 'N·m' },
    {
      factId: 'input.sigmaAllow',
      statement: '输入参数：教学参考许用应力 [σ]',
      value: input.sigmaAllow,
      unit: 'MPa',
    },
  ]
  return [...facts, ...solution.facts]
}

/** 事实值按工程习惯单位格式化（只用于展示，不参与计算） */
export function formatFactValue(fact: FactEntry): string {
  switch (fact.unit) {
    case 'N':
      return fmtForce(fact.value)
    case 'N·m':
      return fmtMoment(fact.value)
    case 'N·m²':
      return `${fixed(fact.value / 1e3, 1)} kN·m²`
    case 'Pa':
      return `${fixed(fact.value / 1e9, 1)} GPa`
    case 'MPa':
      return `${fixed(fact.value / 1e6, 3)} MPa`
    case 'με':
      return `${fixed(fact.value * 1e6, 3)} με`
    case 'MN':
      return `${fixed(fact.value / 1e6, 2)} MN`
    case 'm²':
      return `${fixed(fact.value * 1e6, 1)} mm²`
    case 'm⁴':
      return `${fixed(fact.value * 1e8, fact.factId.startsWith('T-') || fact.factId.startsWith('S-') ? 3 : 0)} cm⁴`
    case 'm³':
      return `${fixed(fact.value * 1e6, 3)} cm³`
    case 'rad':
      return `${fixed(fact.value, 4)} rad（${fixed((fact.value * 180) / Math.PI, 3)}°）`
    case 'rad/m':
      return `${fixed(fact.value, 4)} rad/m`
    case 'diameter':
      return `${fixed(fact.value * 1e3, 2)} mm`
    case 'N/m':
      return `${fixed(fact.value / 1e3, 2)} kN/m`
    case 'm':
      return fact.factId === 'deflection.max' || fact.factId === 'A-04'
        ? fmtDeflection(fact.value)
        : fmtLength(fact.value)
    case '-':
      return fact.factId === 'deflection.ratio' || fact.factId === 'S-09'
        ? fmtRatio(fact.value)
        : fixed(fact.value, 3)
    default:
      return `${fixed(fact.value, 3)} ${fact.unit}`
  }
}

export type NarrationSegment =
  | { kind: 'text'; text: string }
  | { kind: 'fact'; factId: string; display: string; statement: string }

/** 将 {{factId}} 替换为求解器真实数值，返回可高亮渲染的分段 */
export function renderNarration(text: string, facts: readonly FactEntry[]): NarrationSegment[] {
  const registry = new Map(facts.map((fact) => [fact.factId, fact]))
  const re = /\{\{([A-Za-z0-9_.-]+)\}\}/g
  const segments: NarrationSegment[] = []
  let cursor = 0

  for (const match of text.matchAll(re)) {
    const index = match.index ?? 0
    if (index > cursor) segments.push({ kind: 'text', text: text.slice(cursor, index) })
    const fact = registry.get(match[1])
    if (fact) {
      segments.push({
        kind: 'fact',
        factId: fact.factId,
        display: formatFactValue(fact),
        statement: fact.statement,
      })
    } else {
      // 未注册 factId 已在校验阶段被拒绝；这里保留原文以防渲染层被绕过
      segments.push({ kind: 'text', text: match[0] })
    }
    cursor = index + match[0].length
  }

  if (cursor < text.length) segments.push({ kind: 'text', text: text.slice(cursor) })
  return segments
}

/** 引用 factId 对应的展示文本（citations 徽章使用） */
export function factDisplay(facts: readonly FactEntry[], factId: string): string {
  const fact = facts.find((item) => item.factId === factId)
  return fact ? formatFactValue(fact) : '—'
}
