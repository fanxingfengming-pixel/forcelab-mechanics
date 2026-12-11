import type { BeamInput, BeamResult, BeamSolution, SectionValues } from '../types/beam'
import type { AiServiceStatus } from '../types/ai'
import { evaluateBeamAt } from '../solver/beam'
import { fixed, fmtDeflection, fmtForce, fmtMoment } from '../lib/format'
import type { ModuleId } from '../data/modules'
import BeamDiagram from './charts/BeamDiagram'
import ResponseChart from './charts/ResponseChart'

interface WorkbenchProps {
  input: BeamInput
  solution: BeamSolution
  result: BeamResult
  cursorX: number | null
  onCursor: (x: number | null) => void
  onMoveLoad: (x: number) => void
  moduleId: ModuleId
  frozen: boolean
  /** 方案 A 对比基准 */
  baseline: { input: BeamInput; solution: BeamSolution; savedAt: string } | null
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

export default function Workbench({
  input,
  solution,
  result,
  cursorX,
  onCursor,
  onMoveLoad,
  moduleId,
  frozen,
  baseline,
  onSaveBaseline,
  onClearBaseline,
  onOpenReport,
  aiStatus,
  aiOfflineReason,
}: WorkbenchProps) {
  const cursorValues: SectionValues | null = cursorX == null ? null : evaluateBeamAt(input, cursorX)
  const hasJump = cursorValues != null && Math.abs(cursorValues.VRight - cursorValues.VLeft) > 1e-6

  const cells: ReadoutCell[] = cursorValues
    ? [
        { key: 'x', label: '截面 x', value: `${fixed(cursorValues.x, 3)} m`, note: `跨长 ${fixed(input.L, 2)} m` },
        {
          key: 'V',
          label: '剪力 V(x)',
          value: hasJump
            ? `${fmtForce(cursorValues.VLeft)} / ${fmtForce(cursorValues.VRight)}`
            : fmtForce(cursorValues.V),
          note: hasJump ? '左极限 / 右极限' : '代数值',
        },
        { key: 'M', label: '弯矩 M(x)', value: fmtMoment(cursorValues.M), note: '下缘受拉为正' },
        { key: 'd', label: '挠度 δ(x)', value: fmtDeflection(cursorValues.delta), note: '向下为正' },
      ]
    : [
        { key: 'x', label: '截面 x', value: '—' },
        { key: 'V', label: '剪力 V(x)', value: '—' },
        { key: 'M', label: '弯矩 M(x)', value: '—' },
        { key: 'd', label: '挠度 δ(x)', value: '—' },
      ]

  const statusChip =
    result.status === 'valid'
      ? { text: '求解通过', cls: 'border-emerald-200 bg-emerald-50 text-emerald-700', dot: 'bg-emerald-500' }
      : result.status === 'out_of_model_range'
        ? { text: '超出适用范围', cls: 'border-amber-200 bg-amber-50 text-amber-700', dot: 'bg-amber-500' }
        : { text: '显示上一有效结果', cls: 'border-rose-200 bg-rose-50 text-rose-700', dot: 'bg-rose-500' }

  const moduleNote = moduleId === 'M4' ? 'M4 · 挠曲线与位移' : 'M1 · 内力与支座反力'
  const chartBaseline = baseline ? { solution: baseline.solution, L: baseline.input.L } : null
  const canSaveBaseline = result.status !== 'invalid'

  return (
    <section className="min-w-0 space-y-3">
      <div className="flex flex-wrap items-end justify-between gap-2">
        <div>
          <h1 className="text-[15px] font-semibold tracking-tight text-ink">核心实验区</h1>
          <p className="text-[11px] text-slate-400">
            四图共享同一 X 轴比例尺 · 悬停或点击任意图表联动标尺
          </p>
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
            {moduleNote}
          </span>
          <span
            className={`flex items-center gap-1.5 rounded-md border px-2 py-1 text-[10.5px] font-medium ${statusChip.cls}`}
          >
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
        <BeamDiagram input={input} solution={solution} onCursor={onCursor} onMoveLoad={onMoveLoad} />
        <ResponseChart
          kind="shear"
          solution={solution}
          L={input.L}
          cursorX={cursorX}
          cursorValues={cursorValues}
          onCursor={onCursor}
          moduleBadge={moduleId === 'M1' ? 'M1' : undefined}
          baseline={chartBaseline}
        />
        <ResponseChart
          kind="moment"
          solution={solution}
          L={input.L}
          cursorX={cursorX}
          cursorValues={cursorValues}
          onCursor={onCursor}
          moduleBadge={moduleId === 'M1' ? 'M1' : undefined}
          baseline={chartBaseline}
        />
        <ResponseChart
          kind="deflection"
          solution={solution}
          L={input.L}
          cursorX={cursorX}
          cursorValues={cursorValues}
          onCursor={onCursor}
          moduleBadge={moduleId === 'M4' ? 'M4' : undefined}
          baseline={chartBaseline}
        />
      </div>

      <p className="text-[10.5px] leading-relaxed text-slate-400">
        提示：受力图中的红色荷载箭头可左右拖动调整 a；四张图使用同一跨长比例尺，可直观对比剪力、弯矩与挠曲线的对应位置。
      </p>
    </section>
  )
}
