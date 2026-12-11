import type { BucklingInput, BucklingSupportType } from '../types/buckling'

/** M6 压杆稳定预设案例（内部 SI 单位：m / m / Pa / N） */
export interface BucklingPresetCase {
  id: string
  title: string
  description: string
  input: BucklingInput
}

/** 公共参数：L = 3 m，d = 40 mm，E = 200 GPa，P = 20 kN */
export const BUCKLING_BASE_PRESET = { L: 3, d: 0.04, E: 200e9, P: 20e3 } as const

export const BUCKLING_SUPPORT_LABELS: Readonly<Record<BucklingSupportType, string>> = {
  pinned_pinned: '两端铰支',
  fixed_free: '一端固定一端自由',
  fixed_pinned: '一端固定一端铰支',
  fixed_fixed: '两端固定',
}

export const BUCKLING_PRESET_CASES: readonly BucklingPresetCase[] = [
  {
    id: 'K01',
    title: '两端铰支标准细长杆',
    description: 'L=3 m，d=40 mm，E=200 GPa，P=20 kN：λ=300，当前轴压力低于欧拉临界力。',
    input: { ...BUCKLING_BASE_PRESET, supportType: 'pinned_pinned' },
  },
  {
    id: 'K02',
    title: '一端固定一端自由',
    description: '保持 K01 参数不变，仅改为悬臂约束：μ=2，欧拉临界力降为 K01 的 1/4。',
    input: { ...BUCKLING_BASE_PRESET, supportType: 'fixed_free' },
  },
  {
    id: 'K03',
    title: '短粗杆适用性警示',
    description: 'L=0.8 m，d=40 mm，E=200 GPa，P=20 kN：λ=80，用于观察欧拉公式适用范围提示。',
    input: { ...BUCKLING_BASE_PRESET, L: 0.8, supportType: 'pinned_pinned' },
  },
]

export const DEFAULT_BUCKLING_INPUT: BucklingInput = BUCKLING_PRESET_CASES[0].input
