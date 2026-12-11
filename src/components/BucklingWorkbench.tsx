import type { BucklingInput, BucklingResult, BucklingSolution } from '../types/buckling'
import type { AiServiceStatus } from '../types/ai'
import { fixed, fmtForce, fmtStress } from '../lib/format'
import BucklingDiagram from './charts/BucklingDiagram'
import BucklingEulerChart from './charts/BucklingEulerChart'

interface BucklingWorkbenchProps {
  input: BucklingInput
  solution: BucklingSolution
  result: BucklingResult
  frozen: boolean
  baseline: { input: BucklingInput; solution: BucklingSolution; savedAt: string } | null
  onSaveBaseline: () => void
  onClearBaseline: () => void
  onOpenReport: () => void
  aiStatus: AiServiceStatus
  aiOfflineReason: string
}

export default function BucklingWorkbench({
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
}: BucklingWorkbenchProps) {
  const exceeded = solution.stability === 'critical_exceeded'
  const statusChip =
    result.status === 'valid'
      ? { text: '求解通过', cls: 'border-emerald-200 bg-emerald-50 text-emerald-700', dot: 'bg-emerald-500' }
      : result.status === 'out_of_model_range'
        ? { text: '欧拉适用性警示', cls: 'border-amber-200 bg-amber-50 text-amber-700', dot: 'bg-amber-500' }
        : { text: '显示上一有效结果', cls: 'border-rose-200 bg-rose-50 text-rose-700', dot: 'bg-rose-500' }
  const cells = [
    { label: '计算长度 l_e', value: `${fixed(solution.effectiveLength, 3)} m`, note: `μ = ${fixed(solution.effectiveLengthFactor, 2)}` },
    { label: '柔度 λ', value: fixed(solution.slenderness, 3), note: solution.slenderness < 100 ? 'λ < 100' : '细长杆教学区' },
    { label: '欧拉临界力 P_cr', value: fmtForce(solution.criticalLoad), note: fmtStress(solution.criticalStress) },
    {
      label: '稳定安全系数 n_st',
      value: solution.safetyFactor === Number.POSITIVE_INFINITY ? '∞' : fixed(solution.safetyFactor, 3),
      note: exceeded ? '失稳风险' : '教学参考',
    },
  ]

  return (
    <section className="min-w-0 space-y-3">
      <div className="flex flex-wrap items-end justify-between gap-2">
        <div>
          <h1 className="text-[15px] font-semibold tracking-tight text-ink">核心实验区</h1>
          <p className="text-[11px] text-slate-400">一阶屈曲模态与 σ_cr–λ 曲线 · 同源实时求解</p>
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
          已超临界荷载 P_cr：当前 P = {fmtForce(input.P)}，P_cr = {fmtForce(solution.criticalLoad)}。屈曲实线仅示意失稳风险，不表示后屈曲响应。
        </p>
      )}

      <div className="space-y-3">
        <div className="overflow-hidden rounded-xl border border-hairline bg-white shadow-[0_1px_2px_rgba(15,23,42,0.04)]">
          <BucklingDiagram input={input} solution={solution} />
        </div>
        <div className="overflow-hidden rounded-xl border border-hairline bg-white shadow-[0_1px_2px_rgba(15,23,42,0.04)]">
          <BucklingEulerChart input={input} solution={solution} baseline={baseline} />
        </div>
      </div>

      <p className="text-[10.5px] leading-relaxed text-slate-400">
        模型边界：等截面实心圆截面、理想轴心受压、线弹性细长杆。λ=100 为教学提示阈值；不模拟初始缺陷、材料塑性或后屈曲行为。
      </p>
    </section>
  )
}
