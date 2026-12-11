import { useState } from 'react'
import type { BucklingInput, BucklingSolution } from '../types/buckling'
import type { PredictionRecord, QuizAnswers } from '../types/experiment'
import type { AiServiceStatus } from '../types/ai'
import type { BucklingPredictionQuestion } from '../data/bucklingPredictions'
import { BUCKLING_QUIZZES } from '../data/bucklingQuizzes'
import { fixed, fmtForce, fmtStress } from '../lib/format'
import QuizTab from './QuizTab'
import BucklingAiTutorTab from './BucklingAiTutorTab'
import BucklingPredictionTab from './BucklingPredictionTab'

interface BucklingEvidencePanelProps {
  input: BucklingInput
  solution: BucklingSolution
  valid: boolean
  baseline: { input: BucklingInput; solution: BucklingSolution; savedAt: string } | null
  question: BucklingPredictionQuestion | null
  prediction: PredictionRecord<BucklingInput> | null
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
  onApplyAiParams: (params: Partial<BucklingInput>, autoSaveCurrentAsA: boolean) => string | null
}

type TabKey = '预测' | 'AI 教学' | '概念题'
const TABS: readonly TabKey[] = ['预测', 'AI 教学', '概念题']

type ValueKind = 'area' | 'inertia' | 'length' | 'ratio' | 'force' | 'stress' | 'factor'
interface SummaryRow {
  id: string
  label: string
  formula: string
  kind: ValueKind
  pick: (solution: BucklingSolution) => number
}

const ROWS: readonly SummaryRow[] = [
  { id: 'K-01', label: '截面积 A', formula: 'A = π·d² / 4', kind: 'area', pick: (s) => s.area },
  { id: 'K-02', label: '截面惯性矩 I', formula: 'I = π·d⁴ / 64', kind: 'inertia', pick: (s) => s.momentOfInertia },
  { id: 'K-03', label: '计算长度 l_e', formula: 'l_e = μ·L', kind: 'length', pick: (s) => s.effectiveLength },
  { id: 'K-04', label: '柔度 λ', formula: 'λ = l_e / i，i = d / 4', kind: 'ratio', pick: (s) => s.slenderness },
  { id: 'K-05', label: '欧拉临界力 P_cr', formula: 'P_cr = π²·E·I / l_e²', kind: 'force', pick: (s) => s.criticalLoad },
  { id: 'K-06', label: '欧拉临界应力 σ_cr', formula: 'σ_cr = π²·E / λ²', kind: 'stress', pick: (s) => s.criticalStress },
  { id: 'K-07', label: '名义压应力 σ', formula: 'σ = P / A', kind: 'stress', pick: (s) => s.actualStress },
  { id: 'n_st', label: '稳定安全系数', formula: 'n_st = P_cr / P（教学参考）', kind: 'factor', pick: (s) => s.safetyFactor },
]

function formatValue(kind: ValueKind, value: number): string {
  if (kind === 'factor' && value === Number.POSITIVE_INFINITY) return '∞'
  if (!Number.isFinite(value)) return '—'
  switch (kind) {
    case 'area':
      return `${fixed(value * 1e6, 2)} mm²`
    case 'inertia':
      return `${fixed(value * 1e8, 3)} cm⁴`
    case 'length':
      return `${fixed(value, 3)} m`
    case 'ratio':
    case 'factor':
      return fixed(value, 3)
    case 'force':
      return fmtForce(value)
    case 'stress':
      return fmtStress(value)
  }
}

function deltaPercent(a: number, b: number): string {
  if (!Number.isFinite(a) || !Number.isFinite(b) || Math.abs(a) < 1e-12) return '—'
  const pct = ((b - a) / Math.abs(a)) * 100
  return Math.abs(pct) < 0.05 ? '0.0 %' : `${pct > 0 ? '+' : ''}${fixed(pct, 1)} %`
}

export default function BucklingEvidencePanel({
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
}: BucklingEvidencePanelProps) {
  const [tab, setTab] = useState<TabKey>('预测')

  return (
    <aside className="flex min-w-0 flex-col gap-4 xl:sticky xl:top-[68px] xl:self-start">
      <section className="rounded-xl border border-hairline bg-white shadow-[0_1px_2px_rgba(15,23,42,0.04)]">
        <div className="flex items-center justify-between border-b border-hairline px-4 py-3">
          <div>
            <h2 className="text-[13px] font-semibold text-ink">核心数值摘要</h2>
            <p className="mt-0.5 text-[10.5px] text-slate-400">
              {baseline ? '方案 A / B 并排对比 · Δ% 相对方案 A' : 'K-01 – K-07 · 同源求解器输出'}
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
              solution.stability === 'stable' ? 'bg-emerald-50 text-emerald-700' : 'bg-orange-50 text-orange-700',
            ].join(' ')}
          >
            {solution.stability === 'stable'
              ? '稳定（未失稳）：P < P_cr'
              : '已达/超过欧拉临界荷载：P ≥ P_cr，存在失稳风险'}
          </p>
          <p className="mt-2 text-[9.5px] leading-relaxed text-slate-400">
            μ = {fixed(solution.effectiveLengthFactor, 2)} · i = {fixed(solution.radiusOfGyration * 1e3, 3)} mm；
            理想模型不含初始缺陷、塑性或后屈曲行为。
          </p>
        </div>
      </section>

      <section className="overflow-hidden rounded-xl border border-hairline bg-white shadow-[0_1px_2px_rgba(15,23,42,0.04)]">
        <div className="flex border-b border-hairline" role="tablist" aria-label="M6 教学与预测">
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
            <BucklingPredictionTab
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
            <BucklingAiTutorTab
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
            <QuizTab quizzes={BUCKLING_QUIZZES} answers={quizAnswers} onAnswer={onQuizAnswer} onReset={onResetQuiz} />
          )}
        </div>
      </section>
    </aside>
  )
}
