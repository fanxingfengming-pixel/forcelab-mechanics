import { useState } from 'react'
import type { BeamInput, BeamSolution } from '../types/beam'
import type { PredictionRecord, QuizAnswers } from '../types/experiment'
import type { AiServiceStatus } from '../types/ai'
import type { PredictionQuestion } from '../data/predictions'
import { fixed, fmtDeflection, fmtForce, fmtMoment, fmtRatio } from '../lib/format'
import AiTutorTab from './AiTutorTab'
import PredictionTab from './PredictionTab'
import QuizTab from './QuizTab'

interface EvidencePanelProps {
  input: BeamInput
  solution: BeamSolution
  valid: boolean
  baseline: { input: BeamInput; solution: BeamSolution; savedAt: string } | null
  question: PredictionQuestion | null
  prediction: PredictionRecord | null
  onLockPrediction: (choiceId: string) => void
  onSkipPrediction: () => void
  onNextPrediction: () => void
  onAbandonPrediction: () => void
  quizAnswers: QuizAnswers
  onQuizAnswer: (quizId: string, choiceId: string) => void
  onResetQuiz: () => void
  aiStatus: AiServiceStatus
  aiOfflineReason: string
  onAiOffline: (reason: string) => void
  onApplyAiParams: (params: Partial<BeamInput>, autoSaveCurrentAsA: boolean) => string | null
}

type TabKey = '预测' | 'AI 教学' | '概念题'

const TABS: readonly TabKey[] = ['预测', 'AI 教学', '概念题']

type ValueKind = 'force' | 'moment' | 'deflection' | 'ratio' | 'stiffness'

interface SummaryRow {
  id: string
  label: string
  formula: string
  kind: ValueKind
  pick: (solution: BeamSolution, input: BeamInput) => number
}

const ROWS: readonly SummaryRow[] = [
  {
    id: 'F-01',
    label: '左支座反力 R_A',
    formula: 'R_A',
    kind: 'force',
    pick: (solution) => solution.reactions.RA,
  },
  {
    id: 'F-02',
    label: '右支座反力 R_B',
    formula: 'R_B',
    kind: 'force',
    pick: (solution) => solution.reactions.RB,
  },
  {
    id: 'F-03',
    label: '最大弯矩 M_max',
    formula: 'M_max · 解析极值',
    kind: 'moment',
    pick: (solution) => solution.momentMax.value,
  },
  {
    id: 'F-04',
    label: '最大挠度 δ_max',
    formula: 'δ_max · 解析求根',
    kind: 'deflection',
    pick: (solution) => solution.deflectionMax.value,
  },
  {
    id: 'F-05',
    label: '挠跨比 δ_max / L',
    formula: '阈值 1 %',
    kind: 'ratio',
    pick: (solution) => solution.deflectionRatio,
  },
  {
    id: 'F-06',
    label: '抗弯刚度 EI',
    formula: 'E · I',
    kind: 'stiffness',
    pick: (_solution, input) => input.E * input.I,
  },
]

function formatValue(kind: ValueKind, value: number): string {
  if (!Number.isFinite(value)) return '—'
  switch (kind) {
    case 'force':
      return fmtForce(value)
    case 'moment':
      return fmtMoment(value)
    case 'deflection':
      return fmtDeflection(value)
    case 'ratio':
      return fmtRatio(value)
    case 'stiffness':
      return `${fixed(value / 1e3, 1)} kN·m²`
  }
}

function deltaPercent(a: number, b: number): string {
  if (!Number.isFinite(a) || !Number.isFinite(b) || Math.abs(a) < 1e-12) return '—'
  const pct = ((b - a) / Math.abs(a)) * 100
  if (Math.abs(pct) < 0.05) return '0.0 %'
  return `${pct > 0 ? '+' : ''}${fixed(pct, 1)} %`
}

function deltaClass(a: number, b: number): string {
  if (!Number.isFinite(a) || Math.abs(a) < 1e-12) return 'text-slate-400'
  const diff = b - a
  if (Math.abs(diff) < Math.abs(a) * 5e-4) return 'text-slate-400'
  return diff > 0 ? 'text-amber-600' : 'text-sky-700'
}

export default function EvidencePanel({
  input,
  solution,
  valid,
  baseline,
  question,
  prediction,
  onLockPrediction,
  onSkipPrediction,
  onNextPrediction,
  onAbandonPrediction,
  quizAnswers,
  onQuizAnswer,
  onResetQuiz,
  aiStatus,
  aiOfflineReason,
  onAiOffline,
  onApplyAiParams,
}: EvidencePanelProps) {
  const [tab, setTab] = useState<TabKey>('预测')
  const residuals = `${solution.equilibrium.forceResidual.toExponential(1)} / ${solution.equilibrium.momentResidual.toExponential(1)}`

  return (
    <aside className="flex min-w-0 flex-col gap-4 xl:sticky xl:top-[68px] xl:self-start">
      <section className="rounded-xl border border-hairline bg-white shadow-[0_1px_2px_rgba(15,23,42,0.04)]">
        <div className="flex items-center justify-between border-b border-hairline px-4 py-3">
          <div>
            <h2 className="text-[13px] font-semibold text-ink">核心数值摘要</h2>
            <p className="mt-0.5 text-[10.5px] text-slate-400">
              {baseline ? '方案 A / B 并排对比 · Δ% 相对方案 A' : '公式编号可追溯 · 同源求解器输出'}
            </p>
          </div>
          <span className="rounded bg-brand/[0.06] px-1.5 py-0.5 text-[9.5px] font-medium text-brand">只读</span>
        </div>

        {baseline ? (
          <div className="px-3 py-2">
            <table className="w-full table-fixed text-[10.5px]">
              <thead>
                <tr className="text-slate-400">
                  <th className="w-[36%] py-1 text-left font-medium">指标</th>
                  <th className="py-1 text-right font-medium">方案 A</th>
                  <th className="py-1 text-right font-medium">方案 B</th>
                  <th className="py-1 text-right font-medium">Δ%</th>
                </tr>
              </thead>
              <tbody>
                {ROWS.map((row) => {
                  const a = row.pick(baseline.solution, baseline.input)
                  const b = row.pick(solution, input)
                  return (
                    <tr key={row.id} className="border-t border-hairline align-top">
                      <td className="py-1.5 pr-1">
                        <div className="flex items-center gap-1">
                          <span className="rounded bg-slate-100 px-1 py-0.5 text-[8.5px] tabular-nums text-slate-500">
                            {row.id}
                          </span>
                          <span className="truncate text-slate-600">{row.label}</span>
                        </div>
                        <div className="mt-0.5 text-[9px] text-slate-400">{row.formula}</div>
                      </td>
                      <td className="py-1.5 text-right tabular-nums text-slate-500">{formatValue(row.kind, a)}</td>
                      <td className="py-1.5 text-right font-semibold tabular-nums text-ink">{formatValue(row.kind, b)}</td>
                      <td className={`py-1.5 text-right tabular-nums ${deltaClass(a, b)}`}>{deltaPercent(a, b)}</td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
            <p className="border-t border-hairline pt-2 text-[9px] leading-relaxed text-slate-400">
              方案 A 保存于 {new Date(baseline.savedAt).toLocaleTimeString('zh-CN', { hour12: false })}；
              当前调整为方案 B。Δ% = (B − A) / |A| × 100%。
            </p>
          </div>
        ) : (
          <dl className="divide-y divide-hairline px-4">
            {ROWS.map((row) => {
              const value = row.pick(solution, input)
              const note =
                row.id === 'F-03'
                  ? `x = ${fixed(solution.momentMax.x, 3)} m`
                  : row.id === 'F-04'
                    ? `x = ${fixed(solution.deflectionMax.x, 3)} m`
                    : row.id === 'F-05'
                      ? solution.deflectionRatio > 0.01
                        ? '超阈值'
                        : '小变形'
                      : ''
              return (
                <div key={row.id} className="flex items-start justify-between gap-3 py-2.5">
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5">
                      <span className="rounded bg-slate-100 px-1 py-0.5 text-[9px] font-medium tabular-nums text-slate-500">
                        {row.id}
                      </span>
                      <dt className="truncate text-[11.5px] text-slate-600">{row.label}</dt>
                    </div>
                    <div className="mt-0.5 truncate text-[10px] text-slate-400">{row.formula}</div>
                  </div>
                  <div className="shrink-0 text-right">
                    <dd className="text-[12px] font-semibold tabular-nums text-ink">{formatValue(row.kind, value)}</dd>
                    {note && <div className="text-[9.5px] tabular-nums text-slate-400">{note}</div>}
                  </div>
                </div>
              )
            })}
          </dl>
        )}

        <p className="border-t border-hairline px-4 py-2.5 text-[10px] leading-relaxed text-slate-400">
          平衡残差 ΣF_y / ΣM_A = {residuals}（N / N·m）；事实表共 {solution.facts.length} 条，factId 唯一，
          所有数值均由 src/solver 直接返回，未做二次拟合。
        </p>
      </section>

      <section className="overflow-hidden rounded-xl border border-hairline bg-white shadow-[0_1px_2px_rgba(15,23,42,0.04)]">
        <div className="flex border-b border-hairline" role="tablist" aria-label="教学与预测">
          {TABS.map((item) => (
            <button
              key={item}
              type="button"
              role="tab"
              aria-selected={tab === item}
              onClick={() => setTab(item)}
              className={[
                'relative flex-1 px-2 py-2.5 text-[11.5px] font-medium transition-colors',
                tab === item ? 'text-brand' : 'text-slate-500 hover:text-slate-700',
              ].join(' ')}
            >
              {item}
              {tab === item && <span className="absolute inset-x-3 bottom-0 h-0.5 rounded-t bg-brand" />}
            </button>
          ))}
        </div>
        <div className="max-h-[560px] overflow-y-auto px-4 py-4">
          {tab === '预测' && (
            <PredictionTab
              input={input}
              valid={valid}
              question={question}
              record={prediction}
              onLock={onLockPrediction}
              onSkip={onSkipPrediction}
              onNext={onNextPrediction}
              onAbandon={onAbandonPrediction}
            />
          )}

          {tab === 'AI 教学' && (
            <AiTutorTab
              input={input}
              solution={solution}
              baseline={baseline}
              question={question}
              prediction={prediction}
              aiStatus={aiStatus}
              aiOfflineReason={aiOfflineReason}
              onAiOffline={onAiOffline}
              onApplyParams={onApplyAiParams}
            />
          )}

          {tab === '概念题' && (
            <QuizTab answers={quizAnswers} onAnswer={onQuizAnswer} onReset={onResetQuiz} />
          )}
        </div>
      </section>
    </aside>
  )
}
