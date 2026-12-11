import type { TorsionInput, TorsionResult, TorsionSectionValues, TorsionSolution } from '../types/torsion'
import type { AiServiceStatus } from '../types/ai'
import { evaluateTorsionAt } from '../solver/torsion'
import { fixed, fmtTorque, fmtTwistAngle } from '../lib/format'
import TorsionChart from './charts/TorsionChart'
import TorsionDiagram from './charts/TorsionDiagram'

interface TorsionWorkbenchProps {
  input: TorsionInput
  solution: TorsionSolution
  result: TorsionResult
  cursorX: number | null
  onCursor: (x: number | null) => void
  frozen: boolean
  baseline: { input: TorsionInput; solution: TorsionSolution; savedAt: string } | null
  onSaveBaseline: () => void
  onClearBaseline: () => void
  onOpenReport: () => void
  aiStatus: AiServiceStatus
  aiOfflineReason: string
}

interface ReadoutCell {
  key: string
  label: string
  value: string
  note?: string
}

export default function TorsionWorkbench({
  input,
  solution,
  result,
  cursorX,
  onCursor,
  frozen,
  baseline,
  onSaveBaseline,
  onClearBaseline,
  onOpenReport,
  aiStatus,
  aiOfflineReason,
}: TorsionWorkbenchProps) {
  const cursorValues: TorsionSectionValues | null = cursorX == null ? null : evaluateTorsionAt(input, cursorX)

  const cells: ReadoutCell[] = cursorValues
    ? [
        { key: 'x', label: '截面 x', value: `${fixed(cursorValues.x, 3)} m`, note: `轴长 ${fixed(input.L, 2)} m` },
        {
          key: 'T',
          label: '扭矩 T(x)',
          value: fmtTorque(cursorValues.torque),
          note: cursorValues.torque >= 0 ? '正向' : '反向',
        },
        { key: 'tau', label: '外缘 τ_max(x)', value: `${fixed(cursorValues.tauMax / 1e6, 3)} MPa`, note: '全轴常值' },
        {
          key: 'phi',
          label: '扭转角 φ(x)',
          value: fmtTwistAngle(cursorValues.twist, 3),
          note: `${fixed(cursorValues.twist, 4)} rad`,
        },
      ]
    : [
        { key: 'x', label: '截面 x', value: '—' },
        { key: 'T', label: '扭矩 T(x)', value: '—' },
        { key: 'tau', label: '外缘 τ_max(x)', value: '—' },
        { key: 'phi', label: '扭转角 φ(x)', value: '—' },
      ]

  const statusChip =
    result.status === 'valid'
      ? { text: '求解通过', cls: 'border-emerald-200 bg-emerald-50 text-emerald-700', dot: 'bg-emerald-500' }
      : result.status === 'out_of_model_range'
        ? { text: '超出教学阈值', cls: 'border-amber-200 bg-amber-50 text-amber-700', dot: 'bg-amber-500' }
        : { text: '显示上一有效结果', cls: 'border-rose-200 bg-rose-50 text-rose-700', dot: 'bg-rose-500' }

  const chartBaseline = baseline ? { solution: baseline.solution, L: baseline.input.L } : null
  const canSaveBaseline = result.status !== 'invalid'

  return (
    <section className="min-w-0 space-y-3">
      <div className="flex flex-wrap items-end justify-between gap-2">
        <div>
          <h1 className="text-[15px] font-semibold tracking-tight text-ink">核心实验区</h1>
          <p className="text-[11px] text-slate-400">三图共享同一 X 轴比例尺 · 悬停或点击任意图表联动标尺</p>
        </div>
        <div className="flex flex-wrap items-center justify-end gap-2">
          {baseline && (
            <span className="rounded-md border border-slate-300 bg-slate-50 px-2 py-1 text-[10px] text-slate-500">
              方案 A 已保存
            </span>
          )}
          <button
            type="button"
            onClick={onSaveBaseline}
            disabled={!canSaveBaseline}
            className="rounded-md border border-brand/30 bg-brand/[0.04] px-2 py-1 text-[10.5px] font-medium text-brand transition-colors hover:bg-brand/[0.08] disabled:cursor-not-allowed disabled:opacity-40"
          >
            保存为对比基准（方案 A）
          </button>
          <button
            type="button"
            onClick={onClearBaseline}
            disabled={!baseline}
            className="rounded-md border border-hairline bg-white px-2 py-1 text-[10.5px] text-slate-500 transition-colors hover:border-slate-300 hover:text-slate-700 disabled:cursor-not-allowed disabled:opacity-40"
          >
            清除对比
          </button>
          <button
            type="button"
            onClick={onOpenReport}
            className="rounded-md border border-hairline bg-white px-2 py-1 text-[10.5px] text-slate-500 transition-colors hover:border-brand/40 hover:text-brand"
          >
            实验报告
          </button>
          <span className="rounded-md border border-hairline bg-white px-2 py-1 text-[10.5px] text-slate-500">
            M3 · 切应力、扭转角与抗扭刚度
          </span>
          <span className={`flex items-center gap-1.5 rounded-md border px-2 py-1 text-[10.5px] font-medium ${statusChip.cls}`}>
            <span className={`h-1.5 w-1.5 rounded-full ${statusChip.dot}`} />
            {statusChip.text}
          </span>
          {aiStatus === 'offline' && (
            <span
              title={aiOfflineReason || '未配置 AI_API_KEY 或 AI 服务不可用'}
              className="flex items-center gap-1.5 rounded-md border border-amber-200 bg-amber-50 px-2 py-1 text-[10.5px] font-medium text-amber-700"
            >
              <span className="h-1.5 w-1.5 rounded-full bg-amber-500" />
              离线规则引导（非实时大模型）
            </span>
          )}
        </div>
      </div>

      <div className="grid grid-cols-2 gap-px overflow-hidden rounded-lg border border-hairline bg-hairline sm:grid-cols-4">
        {cells.map((cell) => (
          <div key={cell.key} className="bg-white px-3 py-2">
            <div className="flex items-baseline justify-between gap-1">
              <span className="text-[10.5px] text-slate-400">{cell.label}</span>
              {cell.note && <span className="text-[9px] text-slate-400">{cell.note}</span>}
            </div>
            <div className="mt-0.5 truncate text-[13px] font-semibold tabular-nums text-ink">{cell.value}</div>
          </div>
        ))}
      </div>

      {frozen && (
        <p className="rounded-md border border-rose-200 bg-rose-50 px-3 py-1.5 text-[11px] text-rose-700">
          当前输入不合法，图表保持上一有效结果；请修正左侧参数后继续观察。
        </p>
      )}

      <div className="overflow-hidden rounded-xl border border-hairline bg-white shadow-[0_1px_2px_rgba(15,23,42,0.04)]">
        <TorsionDiagram input={input} solution={solution} cursorX={cursorX} onCursor={onCursor} />
        <TorsionChart
          kind="torque"
          solution={solution}
          L={input.L}
          cursorX={cursorX}
          cursorValues={cursorValues}
          onCursor={onCursor}
          baseline={chartBaseline}
        />
        <TorsionChart
          kind="angle"
          solution={solution}
          L={input.L}
          cursorX={cursorX}
          cursorValues={cursorValues}
          onCursor={onCursor}
          baseline={chartBaseline}
        />
      </div>

      <p className="text-[10.5px] leading-relaxed text-slate-400">
        提示：扭矩 T(x) 沿全轴常值，扭转角 φ(x) 自固定端线性增长；横截面切应力沿半径线性分布，圆心为零、外表面最大。示意图中的扭转变形已按标注倍数放大，不代表真实比例。
      </p>
    </section>
  )
}
