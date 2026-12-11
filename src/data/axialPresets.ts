import type { AxialInput } from '../types/axial'

/** M2 轴向拉压预设案例（内部 SI 单位） */
export interface AxialPresetCase {
  id: string
  title: string
  description: string
  input: AxialInput
}

/** 公共参数：L = 2 m, A = 400 mm² */
export const AXIAL_BASE_PRESET = { L: 2, A: 400e-6 } as const

export const AXIAL_PRESET_CASES: readonly AxialPresetCase[] = [
  {
    id: 'A01',
    title: '钢杆受拉',
    description: 'L=2 m，A=400 mm²，E=200 GPa，F=+40 kN 轴向拉力。',
    input: { ...AXIAL_BASE_PRESET, E: 200e9, F: 40e3 },
  },
  {
    id: 'A02',
    title: '钢杆受压',
    description: 'L=2 m，A=400 mm²，E=200 GPa，F=−40 kN 轴向压力。',
    input: { ...AXIAL_BASE_PRESET, E: 200e9, F: -40e3 },
  },
  {
    id: 'A03',
    title: '铝杆大变形提醒',
    description: 'L=2 m，A=400 mm²，E=70 GPa，F=+60 kN：|ε| 超过 0.2% 教学阈值。',
    input: { ...AXIAL_BASE_PRESET, E: 70e9, F: 60e3 },
  },
]

export const DEFAULT_AXIAL_INPUT: AxialInput = AXIAL_PRESET_CASES[0].input
