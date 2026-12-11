import type { StressInput, StressResult, StressSolution } from '../types/stress'
import type { AiServiceStatus } from '../types/ai'
import { fixed, fmtStress } from '../lib/format'
import StressDiagram from './charts/StressDiagram'
import StressMarginChart from './charts/StressMarginChart'

interface StressWorkbenchProps {
  input: StressInput
  solution: StressSolution
  result: StressResult
  frozen: boolean
  baseline: { input: StressInput; solution: StressSolution; savedAt: string } | null
  onSaveBaseline: () => void
  onClearBaseline: () => void
  onOpenReport: () => void
  aiStatus: AiServiceStatus
  aiOfflineReason: string
}

export default function StressWorkbench({
  input,
  solution,
  result,
  frozen,
  baseline,
  onSaveBaseline,
  onClearBaseline,
  onOpenReport,
  aiStatus,
  aiOfflineReason,
}: StressWorkbenchProps) {
  const exceeded = solution.strengthState === 'exceeded'
  const statusChip =
    result.status === 'valid'
      ? exceeded
        ? { text: '求解通过 · 超限警示', cls: 'border-orange-200 bg-orange-50 text-orange-700', dot: 'bg-orange-500' }
        : { text: '求解通过', cls: 'border-emerald-200 bg-emerald-50 text-emerald-700', dot: 'bg-emerald-500' }
      : { text: '显示上一有效结果', cls: 'border-rose-200 bg-rose-50 text-rose-700', dot: 'bg-rose-500' }

  const cells = [
    {
      label: '截面积 A',
      value: `${fixed(solution.area * 1e6, 1)} mm²`,
      note: `b×h = ${fixed(input.b * 1e3, 0)}×${fixed(input.h * 1e3, 0)} mm`,
    },
    {
      label: '抗弯截面系数 Wz',
      value: `${fixed(solution.sectionModulus * 1e6, 1)} cm³`,
      note: `Iz = ${fixed(solution.momentOfInertia * 1e8, 3)} cm⁴`,
    },
    {
      label: '最大绝对正应力 σ_abs_max',
      value: fmtStress(solution.sigmaAbsMax),
      note: `σ_top = ${fmtStress(solution.sigmaTop)} · σ_bot = ${fmtStress(solution.sigmaBot)}`,
    },
    {
      label: '应力利用率 η',
      value: `${fixed(solution.utilization * 100, 2)} %`,
      note: solution.neutralAxisOffset !== null ? `y₀ = ${fixed(solution.neutralAxisOffset * 1e3, 2)} mm` : 'M = 0',
    },
  ]

  return (
    <section className="min-w-0 space-y-3">
      <div className="flex flex-wrap items-end justify-between gap-2">
        <div>
          <h1 className="text-[15px] font-semibold tracking-tight text-ink">核心实验区</h1>
          <p className="text-[11px] text-slate-400">拉弯组合正应力叠加与教学参考强度比较 · 同源实时求解</p>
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
            disabled={result.status === 'invalid'}
            className="rounded-md border border-brand/30 bg-brand/[0.04] px-2 py-1 text-[10.5px] font-medium text-brand hover:bg-brand/[0.08] disabled:cursor-not-allowed disabled:opacity-40"
          >
            保存为对比基准（方案 A）
          </button>
          <button
            type="button"
            onClick={onClearBaseline}
            disabled={!baseline}
            className="rounded-md border border-hairline bg-white px-2 py-1 text-[10.5px] text-slate-500 hover:border-slate-300 disabled:cursor-not-allowed disabled:opacity-40"
          >
            清除对比
          </button>
          <button
            type="button"
            onClick={onOpenReport}
            className="rounded-md border border-hairline bg-white px-2 py-1 text-[10.5px] text-slate-500 hover:border-brand/40 hover:text-brand"
          >
            实验报告
          </button>
          <span className={`flex items-center gap-1.5 rounded-md border px-2 py-1 text-[10.5px] font-medium ${statusChip.cls}`}>
            <span className={`h-1.5 w-1.5 rounded-full ${statusChip.dot}`} />
            {statusChip.text}
          </span>
          {aiStatus === 'offline' && (
            <span
              title={aiOfflineReason || 'AI 服务不可用'}
              className="rounded-md border border-amber-200 bg-amber-50 px-2 py-1 text-[10.5px] font-medium text-amber-700"
            >
              离线规则引导（非实时大模型）
            </span>
          )}
        </div>
      </div>

      <div className="grid grid-cols-2 gap-px overflow-hidden rounded-lg border border-hairline bg-hairline sm:grid-cols-4">
        {cells.map((cell) => (
          <div key={cell.label} className="bg-white px-3 py-2">
            <div className="flex items-baseline justify-between gap-1">
              <span className="text-[10.5px] text-slate-400">{cell.label}</span>
              <span className="text-[9px] tabular-nums text-slate-400">{cell.note}</span>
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
      {result.warnings.map((warning) => (
        <p
          key={warning.code}
          className="rounded-md border border-amber-200 bg-amber-50 px-3 py-2 text-[11px] leading-relaxed text-amber-800"
        >
          {warning.message}
        </p>
      ))}
      {exceeded && (
        <p className="rounded-md border border-orange-200 bg-orange-50 px-3 py-2 text-[11px] font-medium text-orange-700">
          教学强度比较：σ_abs_max = {fmtStress(solution.sigmaAbsMax)} 已超过 [σ] = {fmtStress(input.sigmaAllow)}（η ={' '}
          {fixed(solution.utilization, 4)} {'>'} 1.0），教学上需增大截面（优先增大 h）或减小荷载。该提示仅作教学参考。
        </p>
      )}

      <div className="space-y-3">
        <div className="overflow-hidden rounded-xl border border-hairline bg-white shadow-[0_1px_2px_rgba(15,23,42,0.04)]">
          <StressDiagram input={input} solution={solution} />
        </div>
        <div className="overflow-hidden rounded-xl border border-hairline bg-white shadow-[0_1px_2px_rgba(15,23,42,0.04)]">
          <StressMarginChart sigmaAllow={input.sigmaAllow} solution={solution} baseline={baseline?.solution ?? null} />
        </div>
      </div>

      <p className="text-[10.5px] leading-relaxed text-slate-400">
        模型边界：矩形截面拉弯组合线弹性正应力叠加 σ(y) = N/A + M·y/Iz，y 从形心轴起算向下为正；不计算剪应力、翘曲与屈曲。[σ]
        为教学参考值，不构成工程规范验算。
      </p>
    </section>
  )
}
