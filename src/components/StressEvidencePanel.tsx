import { useState } from 'react'
import type { StressInput, StressSolution } from '../types/stress'
import type { PredictionRecord, QuizAnswers } from '../types/experiment'
import type { AiServiceStatus } from '../types/ai'
import type { StressPredictionQuestion } from '../data/stressPredictions'
import { STRESS_QUIZZES } from '../data/stressQuizzes'
import { fixed, fmtStress } from '../lib/format'
import QuizTab from './QuizTab'
import StressAiTutorTab from './StressAiTutorTab'
import StressPredictionTab from './StressPredictionTab'

interface StressEvidencePanelProps {
  input: StressInput
  solution: StressSolution
  valid: boolean
  baseline: { input: StressInput; solution: StressSolution; savedAt: string } | null
  question: StressPredictionQuestion | null
  prediction: PredictionRecord<StressInput> | null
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
  onApplyAiParams: (params: Partial<StressInput>, autoSaveCurrentAsA: boolean) => string | null
}

type TabKey = '预测' | 'AI 教学' | '概念题'
const TABS: readonly TabKey[] = ['预测', 'AI 教学', '概念题']

type ValueKind = 'area' | 'inertia' | 'modulus' | 'stress' | 'ratio' | 'offset'
interface SummaryRow {
  id: string
  label: string
  formula: string
  kind: ValueKind
  pick: (solution: StressSolution) => number
}

const ROWS: readonly SummaryRow[] = [
  { id: 'S-01', label: '截面积 A', formula: 'A = b·h', kind: 'area', pick: (s) => s.area },
  { id: 'S-02', label: '截面惯性矩 Iz', formula: 'Iz = b·h³ / 12', kind: 'inertia', pick: (s) => s.momentOfInertia },
  { id: 'S-03', label: '抗弯截面系数 Wz', formula: 'Wz = b·h² / 6', kind: 'modulus', pick: (s) => s.sectionModulus },
  { id: 'S-04', label: '轴向正应力 σ_N', formula: 'σ_N = N / A', kind: 'stress', pick: (s) => s.sigmaN },
  { id: 'S-05', label: '弯曲最大正应力 σ_M', formula: 'σ_M = M / Wz', kind: 'stress', pick: (s) => s.sigmaM },
  { id: 'S-06', label: '上边缘正应力 σ_top', formula: 'σ_top = σ_N − σ_M', kind: 'stress', pick: (s) => s.sigmaTop },
  { id: 'S-07', label: '下边缘正应力 σ_bot', formula: 'σ_bot = σ_N + σ_M', kind: 'stress', pick: (s) => s.sigmaBot },
  { id: 'S-08', label: '最大绝对正应力', formula: 'σ_abs_max = max(|σ_top|, |σ_bot|)', kind: 'stress', pick: (s) => s.sigmaAbsMax },
  { id: 'S-09', label: '应力利用率 η', formula: 'η = σ_abs_max / [σ]（教学参考）', kind: 'ratio', pick: (s) => s.utilization },
]

function formatValue(kind: ValueKind, value: number): string {
  if (!Number.isFinite(value)) return '—'
  switch (kind) {
    case 'area':
      return `${fixed(value * 1e6, 2)} mm²`
    case 'inertia':
      return `${fixed(value * 1e8, 3)} cm⁴`
    case 'modulus':
      return `${fixed(value * 1e6, 2)} cm³`
    case 'stress':
      return fmtStress(value)
    case 'ratio':
      return `${fixed(value * 100, 2)} %`
    case 'offset':
      return `${fixed(value * 1e3, 2)} mm`
  }
}

function deltaPercent(a: number, b: number): string {
  if (!Number.isFinite(a) || !Number.isFinite(b) || Math.abs(a) < 1e-12) return '—'
  const pct = ((b - a) / Math.abs(a)) * 100
  return Math.abs(pct) < 0.05 ? '0.0 %' : `${pct > 0 ? '+' : ''}${fixed(pct, 1)} %`
}

export default function StressEvidencePanel({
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
}: StressEvidencePanelProps) {
  const [tab, setTab] = useState<TabKey>('预测')

  return (
    <aside className="flex min-w-0 flex-col gap-4 xl:sticky xl:top-[68px] xl:self-start">
      <section className="rounded-xl border border-hairline bg-white shadow-[0_1px_2px_rgba(15,23,42,0.04)]">
        <div className="flex items-center justify-between border-b border-hairline px-4 py-3">
          <div>
            <h2 className="text-[13px] font-semibold text-ink">核心数值摘要</h2>
            <p className="mt-0.5 text-[10.5px] text-slate-400">
              {baseline ? '方案 A / B 并排对比 · Δ% 相对方案 A' : 'S-01 – S-09 · 同源求解器输出'}
            </p>
          </div>
          <span className="rounded bg-brand/[0.06] px-1.5 py-0.5 text-[9.5px] font-medium text-brand">只读</span>
        </div>

        {baseline ? (
          <div className="overflow-x-auto px-3 py-2">
            <table className="w-full table-fixed text-[10px]">
              <thead>
                <tr className="text-slate-400">
                  <th className="w-[37%] py-1 text-left font-medium">指标</th>
                  <th className="py-1 text-right font-medium">方案 A</th>
                  <th className="py-1 text-right font-medium">方案 B</th>
                  <th className="py-1 text-right font-medium">Δ%</th>
                </tr>
              </thead>
              <tbody>
                {ROWS.map((row) => {
                  const a = row.pick(baseline.solution)
                  const b = row.pick(solution)
                  return (
                    <tr key={row.id} className="border-t border-hairline align-top">
                      <td className="py-1.5 pr-1">
                        <div className="flex items-center gap-1">
                          <span className="rounded bg-slate-100 px-1 py-0.5 text-[8px] tabular-nums text-slate-500">{row.id}</span>
                          <span className="truncate text-slate-600">{row.label}</span>
                        </div>
                      </td>
                      <td className="py-1.5 text-right tabular-nums text-slate-500">{formatValue(row.kind, a)}</td>
                      <td className="py-1.5 text-right font-semibold tabular-nums text-ink">{formatValue(row.kind, b)}</td>
                      <td className="py-1.5 text-right tabular-nums text-slate-500">{deltaPercent(a, b)}</td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        ) : (
          <dl className="divide-y divide-hairline px-4">
            {ROWS.map((row) => (
              <div key={row.id} className="flex items-start justify-between gap-3 py-2">
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5">
                    <span className="rounded bg-slate-100 px-1 py-0.5 text-[8.5px] tabular-nums text-slate-500">{row.id}</span>
                    <dt className="truncate text-[11.5px] text-slate-600">{row.label}</dt>
                  </div>
                  <div className="mt-0.5 truncate text-[9.5px] text-slate-400">{row.formula}</div>
                </div>
                <dd className="shrink-0 pt-1 text-[11.5px] font-semibold tabular-nums text-ink">
                  {formatValue(row.kind, row.pick(solution))}
                </dd>
              </div>
            ))}
          </dl>
        )}

        <div className="border-t border-hairline px-4 py-2.5">
          <p
            className={[
              'rounded-md px-2 py-1.5 text-[10px] font-medium',
              solution.strengthState === 'within' ? 'bg-emerald-50 text-emerald-700' : 'bg-orange-50 text-orange-700',
            ].join(' ')}
          >
            {solution.strengthState === 'within'
              ? '低于教学参考许用应力：σ_abs_max ≤ [σ]'
              : '超过教学参考许用应力（η > 1.0）：需增大截面或减小荷载'}
          </p>
          <p className="mt-2 text-[9.5px] leading-relaxed text-slate-400">
            {solution.neutralAxisOffset === null
              ? 'M = 0，无弯曲应力梯度。'
              : solution.neutralAxisInside
                ? `中性轴偏移 y₀ = ${fixed(solution.neutralAxisOffset * 1e3, 2)} mm（形心轴向下为正）。`
                : `|y₀| = ${fixed(Math.abs(solution.neutralAxisOffset) * 1e3, 2)} mm > h/2，中性轴位于截面之外。`}
            [σ] 为教学参考值，不构成工程规范验算或合格证。
          </p>
        </div>
      </section>

      <section className="overflow-hidden rounded-xl border border-hairline bg-white shadow-[0_1px_2px_rgba(15,23,42,0.04)]">
        <div className="flex border-b border-hairline" role="tablist" aria-label="M5 教学与预测">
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
            <StressPredictionTab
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
            <StressAiTutorTab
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
            <QuizTab quizzes={STRESS_QUIZZES} answers={quizAnswers} onAnswer={onQuizAnswer} onReset={onResetQuiz} />
          )}
        </div>
      </section>
    </aside>
  )
}
