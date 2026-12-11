import type { StressInput, StressSolution } from '../../types/stress'
import { fixed } from '../../lib/format'

const VB_W = 860
const VB_H = 330
const TOP = 66
const BOTTOM = 296
const COL_H = BOTTOM - TOP

/** 受拉（+σ）珊瑚红，受压（−σ）青蓝 */
const TENSION = '#FB7185'
const COMPRESSION = '#38BDF8'
const NEUTRAL = '#F97316'
const CENTROID = '#94A3B8'
const OUTLINE = '#CBD5E1'

interface Column {
  x: number
  width: number
  header: string
  badge: string
  operator: string | null
}

/** 四列：截面 + σ_N + σ_M(y) = σ(y)；列间距中放置运算符 */
const COLUMNS: readonly Column[] = [
  { x: 30, width: 168, header: '矩形截面', badge: 'b × h', operator: '+' },
  { x: 246, width: 168, header: '轴向均匀应力', badge: 'σ_N', operator: '+' },
  { x: 462, width: 168, header: '弯曲线性应力', badge: 'σ_M(y)', operator: '=' },
  { x: 678, width: 168, header: '叠加总应力', badge: 'σ(y)', operator: null },
]

/** 应力幅值 → 半列宽像素的换算（四列共用同一比例） */
const PROFILE_HALF_WIDTH = 60

interface Props {
  input: StressInput
  solution: StressSolution
}

/** 把采样点按符号切成连续区段，每个区段生成一个填充多边形（教材式应力分布） */
function signRunPolygons(
  samples: readonly { y: number; sigma: number }[],
  centerX: number,
  scale: number,
  yOf: (y: number) => number,
): Array<{ sign: number; points: string }> {
  const EPS = 1e-9
  const polygons: Array<{ sign: number; points: string }> = []
  let run: Array<{ py: number; w: number; sign: number }> = []

  const flush = () => {
    if (run.length === 0) return
    const sign = run[0].sign
    const points = [
      `${centerX},${run[0].py}`,
      ...run.map((point) => `${(centerX + point.w).toFixed(2)},${point.py.toFixed(2)}`),
      `${centerX},${run[run.length - 1].py}`,
    ].join(' ')
    polygons.push({ sign, points })
    run = []
  }

  for (const sample of samples) {
    const sigma = sample.sigma
    const sign = sigma > EPS ? 1 : sigma < -EPS ? -1 : 0
    const py = yOf(sample.y)
    if (sign === 0) {
      flush()
      continue
    }
    if (run.length > 0 && run[0].sign !== sign) flush()
    run.push({ py, w: Math.abs(sigma) * scale, sign })
  }
  flush()
  return polygons
}

export default function StressDiagram({ input, solution }: Props) {
  const yOf = (y: number): number => TOP + ((y + input.h / 2) / input.h) * COL_H

  const sigmaScaleMax = Math.max(
    Math.abs(solution.sigmaN),
    solution.sigmaM,
    Math.abs(solution.sigmaTop),
    Math.abs(solution.sigmaBot),
    1,
  )
  const scale = PROFILE_HALF_WIDTH / sigmaScaleMax

  const uniformSamples = solution.samples.map((sample) => ({ y: sample.y, sigma: solution.sigmaN }))
  const bendingSamples = solution.samples.map((sample) => ({ y: sample.y, sigma: sample.sigmaM }))
  const totalSamples = solution.samples.map((sample) => ({ y: sample.y, sigma: sample.sigmaTotal }))

  // 截面视图：按 b/h 真实比例绘制矩形
  const aspect = input.b / input.h
  const sectionW = Math.min(150, Math.max(26, aspect * COL_H))
  const sectionX = COLUMNS[0].x + (COLUMNS[0].width - sectionW) / 2

  const neutralY = solution.neutralAxisOffset === null ? null : yOf(solution.neutralAxisOffset)
  const neutralInside = solution.neutralAxisInside === true
  const centroidY = yOf(0)
  const sectionCenterX = COLUMNS[0].x + COLUMNS[0].width / 2

  const fmtMPa = (pascal: number) => `${fixed(pascal / 1e6, 1)}`

  return (
    <div className="relative border-t border-hairline">
      <div className="flex items-start justify-between gap-3 px-4 pt-3">
        <div className="flex items-center gap-2">
          <span
            className="grid h-5 w-5 place-items-center rounded text-[10px] font-semibold text-white"
            style={{ backgroundColor: NEUTRAL }}
          >
            ①
          </span>
          <div>
            <div className="flex items-center gap-1.5">
              <span className="text-[12.5px] font-semibold text-ink">矩形截面正应力叠加分解</span>
              <span className="rounded bg-slate-100 px-1 py-0.5 text-[9.5px] text-slate-500">σ_N + σ_M(y)</span>
              <span className="rounded border border-brand/20 bg-brand/[0.05] px-1 py-0.5 text-[9.5px] font-medium text-brand">
                M5
              </span>
            </div>
            <div className="text-[10.5px] text-slate-400">
              截面 + 轴向均匀 + 弯曲线性 = 叠加总应力 · 同一比例尺 · 珊瑚红受拉 / 青蓝受压
            </div>
          </div>
        </div>
        <div className="shrink-0 text-right text-[10.5px] tabular-nums text-slate-500">
          <div>
            σ_top = {fmtMPa(solution.sigmaTop)} MPa · σ_bot = {fmtMPa(solution.sigmaBot)} MPa
          </div>
          <div className="text-[9.5px] text-slate-400">
            {solution.neutralAxisOffset === null
              ? 'M = 0：无弯曲应力梯度'
              : neutralInside
                ? `中性轴偏移 y₀ = ${fixed(solution.neutralAxisOffset * 1e3, 2)} mm（形心轴向下为正）`
                : `|y₀| = ${fixed(Math.abs(solution.neutralAxisOffset) * 1e3, 2)} mm > h/2：中性轴位于截面之外`}
          </div>
        </div>
      </div>

      <svg viewBox={`0 0 ${VB_W} ${VB_H}`} className="block w-full select-none" role="img" aria-label="矩形截面正应力叠加分解图">
        <defs>
          <clipPath id="m5-col4-clip">
            <rect x={COLUMNS[3].x} y={TOP} width={COLUMNS[3].width} height={COL_H} />
          </clipPath>
        </defs>

        {COLUMNS.map((column, index) => {
          const centerX = column.x + column.width / 2
          const isSection = index === 0
          const isTotal = index === 3
          const rects =
            isSection
              ? [{ x: sectionX, width: sectionW }]
              : [{ x: column.x + 24, width: column.width - 48 }]
          return (
            <g key={column.badge}>
              {column.operator && (
                <text
                  x={column.x - 21}
                  y={(TOP + BOTTOM) / 2}
                  fontSize={20}
                  fill={CENTROID}
                  textAnchor="middle"
                  dominantBaseline="middle"
                  fontWeight={600}
                >
                  {column.operator}
                </text>
              )}
              <text x={centerX} y={TOP - 36} fontSize={10.5} fill="#475569" textAnchor="middle" fontWeight={600}>
                {`${['①', '②', '③', '④'][index]} ${column.header}`}
              </text>
              <text x={centerX} y={TOP - 20} fontSize={10} fill={NEUTRAL} textAnchor="middle" fontWeight={600}>
                {column.badge}
              </text>

              {rects.map((rect) => (
                <rect
                  key={rect.x}
                  x={rect.x}
                  y={TOP}
                  width={rect.width}
                  height={COL_H}
                  fill={isSection ? '#F8FAFC' : '#fff'}
                  stroke={OUTLINE}
                  strokeWidth={1.2}
                  rx={2}
                />
              ))}

              {/* 应力分布填充 */}
              {!isSection &&
                signRunPolygons(
                  index === 1 ? uniformSamples : index === 2 ? bendingSamples : totalSamples,
                  centerX,
                  scale,
                  yOf,
                ).map((polygon, polygonIndex) => (
                  <polygon
                    key={polygonIndex}
                    points={polygon.points}
                    fill={polygon.sign > 0 ? TENSION : COMPRESSION}
                    fillOpacity={0.55}
                    clipPath={isTotal ? 'url(#m5-col4-clip)' : undefined}
                  />
                ))}

              {/* 形心轴（灰虚线） */}
              <line
                x1={rects[0].x}
                y1={centroidY}
                x2={rects[0].x + rects[0].width}
                y2={centroidY}
                stroke={CENTROID}
                strokeWidth={1}
                strokeDasharray="4 3"
              />
              {isSection && (
                <>
                  <line
                    x1={sectionCenterX - 5}
                    y1={centroidY - 5}
                    x2={sectionCenterX + 5}
                    y2={centroidY + 5}
                    stroke={CENTROID}
                    strokeWidth={1}
                  />
                  <line
                    x1={sectionCenterX - 5}
                    y1={centroidY + 5}
                    x2={sectionCenterX + 5}
                    y2={centroidY - 5}
                    stroke={CENTROID}
                    strokeWidth={1}
                  />
                </>
              )}
            </g>
          )
        })}

        {/* 中性轴（橙色实线）：仅叠加总应力列 */}
        {neutralY !== null && (
          <g clipPath="url(#m5-col4-clip)">
            <line
              x1={COLUMNS[3].x + 12}
              y1={neutralY}
              x2={COLUMNS[3].x + COLUMNS[3].width - 12}
              y2={neutralY}
              stroke={NEUTRAL}
              strokeWidth={2}
            />
          </g>
        )}
        {neutralY !== null && neutralInside && (
          <text
            x={COLUMNS[3].x + COLUMNS[3].width - 14}
            y={Math.min(Math.max(neutralY - 6, TOP + 10), BOTTOM - 6)}
            fontSize={9.5}
            fill={NEUTRAL}
            textAnchor="end"
            fontWeight={600}
            className="tabular-nums"
          >
            中性轴 σ=0
          </text>
        )}

        {/* 叠加列上下边缘应力标注 */}
        <text
          x={COLUMNS[3].x + COLUMNS[3].width / 2}
          y={TOP - 4}
          fontSize={9.5}
          fill={solution.sigmaTop >= 0 ? '#E11D48' : '#0369A1'}
          textAnchor="middle"
          className="tabular-nums"
        >
          上缘 {fmtMPa(solution.sigmaTop)} MPa
        </text>
        <text
          x={COLUMNS[3].x + COLUMNS[3].width / 2}
          y={BOTTOM + 14}
          fontSize={9.5}
          fill={solution.sigmaBot >= 0 ? '#E11D48' : '#0369A1'}
          textAnchor="middle"
          className="tabular-nums"
        >
          下缘 {fmtMPa(solution.sigmaBot)} MPa
        </text>

        {/* 高度方向 y 轴标注 */}
        <text x={COLUMNS[3].x + COLUMNS[3].width + 4} y={TOP + 6} fontSize={9} fill={CENTROID}>
          y = −h/2
        </text>
        <text x={COLUMNS[3].x + COLUMNS[3].width + 4} y={centroidY + 3} fontSize={9} fill={CENTROID}>
          y = 0
        </text>
        <text x={COLUMNS[3].x + COLUMNS[3].width + 4} y={BOTTOM + 3} fontSize={9} fill={CENTROID}>
          y = +h/2
        </text>

        {/* 图例 */}
        <g transform={`translate(${COLUMNS[0].x}, ${VB_H - 12})`}>
          <rect x={0} y={-8} width={12} height={10} fill={TENSION} fillOpacity={0.55} rx={2} />
          <text x={17} y={0} fontSize={9.5} fill="#64748B">
            受拉区（+σ）
          </text>
          <rect x={86} y={-8} width={12} height={10} fill={COMPRESSION} fillOpacity={0.55} rx={2} />
          <text x={103} y={0} fontSize={9.5} fill="#64748B">
            受压区（−σ）
          </text>
          <line x1={180} y1={-3} x2={204} y2={-3} stroke={CENTROID} strokeWidth={1} strokeDasharray="4 3" />
          <text x={209} y={0} fontSize={9.5} fill="#64748B">
            形心轴
          </text>
          <line x1={258} y1={-3} x2={282} y2={-3} stroke={NEUTRAL} strokeWidth={2} />
          <text x={287} y={0} fontSize={9.5} fill="#64748B">
            实际中性轴
          </text>
        </g>
      </svg>
    </div>
  )
}
