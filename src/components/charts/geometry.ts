/**
 * 四图共享的 SVG 坐标系常量与标尺换算。
 * 所有图表使用同一 viewBox 宽度与左右边距，因此 X 方向严格同轴。
 */
import { clamp } from '../../lib/num'

export const VB_W = 760
export const PAD_L = 64
export const PAD_R = 24
export const PLOT_W = VB_W - PAD_L - PAD_R

export const xToPx = (x: number, L: number): number => PAD_L + (x / L) * PLOT_W
export const pxToX = (px: number, L: number): number => ((px - PAD_L) / PLOT_W) * L

/** 将指针事件换算为跨内坐标 x (m)，自动钳制到 [0, L] */
export function pointerToDomainX(clientX: number, svg: SVGSVGElement, L: number): number {
  const rect = svg.getBoundingClientRect()
  if (!(rect.width > 0)) return 0
  const px = ((clientX - rect.left) / rect.width) * VB_W
  return clamp(pxToX(px, L), 0, L)
}

/** 内部竖向网格线位置（跨长比例） */
export const GRID_FRACTIONS = [0.25, 0.5, 0.75]

/** 纵轴数据范围：强制包含 0，并按比例留白 */
export function includeZero(min: number, max: number, pad = 0.14): [number, number] {
  let lo = Math.min(min, 0)
  let hi = Math.max(max, 0)
  if (hi - lo < 1e-9) {
    lo = -1
    hi = 1
  }
  const span = hi - lo
  return [lo - span * pad, hi + span * pad]
}

/** 纵轴刻度值（含 0 与极值，等分） */
export function dataTicks(min: number, max: number, steps = 4): number[] {
  const lo = Math.min(min, 0)
  const hi = Math.max(max, 0)
  if (hi - lo < 1e-9) return [0]
  const ticks: number[] = []
  for (let i = 0; i <= steps; i += 1) {
    const value = lo + ((hi - lo) * i) / steps
    ticks.push(Math.abs(value) < 1e-12 ? 0 : value)
  }
  return ticks
}
