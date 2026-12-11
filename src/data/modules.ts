/** 顶部模块切换条数据 */
export type ModuleId = 'M1' | 'M2' | 'M3' | 'M4' | 'M5' | 'M6'

export interface ModuleDef {
  id: ModuleId
  name: string
  available: boolean
  /** 可用模块的视图说明 / 规划中模块的路线图说明 */
  note: string
}

export const MODULES: readonly ModuleDef[] = [
  { id: 'M1', name: '静力平衡', available: true, note: '简支梁内力与支座反力' },
  { id: 'M2', name: '轴向拉压', available: true, note: '轴力、应力与变形' },
  { id: 'M3', name: '圆轴扭转', available: true, note: '切应力、扭转角与抗扭刚度' },
  { id: 'M4', name: '梁弯曲', available: true, note: '简支梁挠曲线与位移' },
  { id: 'M5', name: '应力与强度', available: true, note: '拉弯组合正应力叠加与强度比较' },
  { id: 'M6', name: '压杆稳定', available: true, note: '欧拉临界力、柔度与屈曲模态' },
]
