import type { StressInput } from '../types/stress'

/** M5 应力与强度预设案例（内部 SI 单位：m / m / N / N·m / Pa） */
export interface StressPresetCase {
  id: string
  title: string
  description: string
  input: StressInput
}

/** 教学参考材料许用应力（仅作教学参考值，不构成工程规范验算或合格证） */
export const STRESS_MATERIALS: readonly { id: string; name: string; sigmaAllow: number }[] = [
  { id: 'q235', name: 'Q235 钢（教学参考 160 MPa）', sigmaAllow: 160e6 },
  { id: 'al6061', name: '6061 铝合金（教学参考 110 MPa）', sigmaAllow: 110e6 },
  { id: 'steel45', name: '45# 钢（教学参考 220 MPa）', sigmaAllow: 220e6 },
]

/** 公共截面：b = 60 mm，h = 120 mm，[σ] = 160 MPa */
export const STRESS_BASE_PRESET = { b: 0.06, h: 0.12, sigmaAllow: 160e6 } as const

export const STRESS_PRESET_CASES: readonly StressPresetCase[] = [
  {
    id: 'S01',
    title: '纯弯曲基准',
    description:
      'b=60 mm，h=120 mm，N=0，M=14.4 kN·m：σ_top=−100 MPa，σ_bot=+100 MPa，η=0.625（相对 [σ]=160 MPa）。',
    input: { ...STRESS_BASE_PRESET, N: 0, M: 14.4e3 },
  },
  {
    id: 'S02',
    title: '拉弯组合',
    description:
      '保持截面与弯矩不变，叠加轴拉 N=+144 kN：σ_N=+20 MPa，σ_top=−80 MPa，σ_bot=+120 MPa，η=0.75。',
    input: { ...STRESS_BASE_PRESET, N: 144e3, M: 14.4e3 },
  },
  {
    id: 'S03',
    title: '超限警示',
    description:
      'N=+288 kN，M=21.6 kN·m：σ_top=−110 MPa，σ_bot=+190 MPa，η=1.1875 > 1.0，触发教学超限提示。',
    input: { ...STRESS_BASE_PRESET, N: 288e3, M: 21.6e3 },
  },
]

export const DEFAULT_STRESS_INPUT: StressInput = STRESS_PRESET_CASES[0].input
