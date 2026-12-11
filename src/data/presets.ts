import type { BeamInput } from '../types/beam'

/** 预设案例（与单元测试基准一致，内部 SI 单位） */
export interface PresetCase {
  id: string
  title: string
  description: string
  input: BeamInput
}

/** 公共参数：L = 4 m, E = 200 GPa, I = 8e-6 m⁴ */
export const BASE_PRESET = { L: 4, E: 200e9, I: 8e-6 } as const

export const PRESET_CASES: readonly PresetCase[] = [
  {
    id: 'B01',
    title: '跨中集中力',
    description: 'L=4 m，E=200 GPa，I=8e-6 m⁴，P=10 kN 作用于跨中 a=2 m。',
    input: { ...BASE_PRESET, loadType: 'point_load', P: 10e3, a: 2 },
  },
  {
    id: 'B02',
    title: '偏心集中力',
    description: 'L=4 m，E=200 GPa，I=8e-6 m⁴，P=10 kN 作用于 a=1 m。',
    input: { ...BASE_PRESET, loadType: 'point_load', P: 10e3, a: 1 },
  },
  {
    id: 'B03',
    title: '全跨均布荷载',
    description: 'L=4 m，E=200 GPa，I=8e-6 m⁴，q=2 kN/m。',
    input: { ...BASE_PRESET, loadType: 'uniform_load', q: 2e3 },
  },
]

// 概念卡与迁移题将在后续交互界面阶段补充（src/data/concepts.ts、src/data/transfer.ts）。
