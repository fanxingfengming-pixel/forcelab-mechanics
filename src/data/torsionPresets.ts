import type { TorsionInput } from '../types/torsion'

/** M3 圆轴扭转预设案例（内部 SI 单位：m / m / Pa / N·m） */
export interface TorsionPresetCase {
  id: string
  title: string
  description: string
  input: TorsionInput
}

/** 公共参数：L = 2 m, G = 80 GPa（钢） */
export const TORSION_BASE_PRESET = { L: 2, G: 80e9 } as const

export const TORSION_PRESET_CASES: readonly TorsionPresetCase[] = [
  {
    id: 'T01',
    title: '标准钢轴',
    description: 'L=2 m，d=40 mm，G=80 GPa，T=+1 kN·m：典型钢质传动轴工况。',
    input: { ...TORSION_BASE_PRESET, d: 0.04, T: 1000 },
  },
  {
    id: 'T02',
    title: '粗轴对比',
    description: 'L=2 m，d=60 mm，G=80 GPa，T=+1 kN·m：直径加大后切应力与扭转角显著下降。',
    input: { ...TORSION_BASE_PRESET, d: 0.06, T: 1000 },
  },
  {
    id: 'T03',
    title: '铝轴大扭转',
    description: 'L=2 m，d=40 mm，G=27 GPa，T=+1.2 kN·m：低剪切模量使扭转角明显增大。',
    input: { ...TORSION_BASE_PRESET, G: 27e9, d: 0.04, T: 1200 },
  },
]

export const DEFAULT_TORSION_INPUT: TorsionInput = TORSION_PRESET_CASES[0].input
