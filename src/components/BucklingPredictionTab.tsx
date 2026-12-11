import type { BucklingInput } from '../types/buckling'
import type { PredictionRecord } from '../types/experiment'
import {
  BUCKLING_PREDICTION_METRICS,
  findBucklingPredictionQuestion,
  gradeBucklingChoice,
  type BucklingPredictionMetric,
  type BucklingPredictionQuestion,
} from '../data/bucklingPredictions'
import { fixed } from '../lib/format'

interface BucklingPredictionTabProps {
  input: BucklingInput
  valid: boolean
  question: BucklingPredictionQuestion | null
  record: PredictionRecord<BucklingInput> | null
  onLock: (choiceId: string) => void
  onSkip: () => void
  onNext: () => void
  onAbandon: () => void
}

export default function BucklingPredictionTab({
  input,
  valid,
  question,
  record,
  onLock,
  onSkip,
  onNext,
  onAbandon,
}: BucklingPredictionTabProps) {
  const recordQuestion = record ? findBucklingPredictionQuestion(record.questionId) : undefined
  const shown = recordQuestion ?? question
  const lockedChoice = record && recordQuestion
    ? recordQuestion.choices.find((choice) => choice.id === record.choiceId) ?? null
    : null
  const targetReached =
    record?.status === 'open' && recordQuestion != null && recordQuestion.isTarget(input, record.baselineInput)
  const canLock = valid && question != null && record == null

  if (!shown) {
    return <p className="text-[11.5px] leading-relaxed text-slate-500">当前输入无效，请先修正左侧参数。</p>
  }

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between gap-2">
        <span className="rounded bg-brand/[0.06] px-1.5 py-0.5 text-[9.5px] font-medium text-brand">
          预测题 · {shown.formulaRef}
        </span>
        <span className="text-[9.5px] text-slate-400">
          {record ? record.status === 'skipped' ? '已跳过' : record.status === 'open' ? '已锁定' : '已验证' : '未作答'}
        </span>
      </div>

      <p className="text-[11.5px] font-medium leading-relaxed text-slate-700">{shown.prompt}</p>

      <div className="space-y-1.5">
        {shown.choices.map((choice) => {
          const selected = record?.choiceId === choice.id
          const actualChoice =
            record?.status === 'verified' && record.actualRatios
              ? gradeBucklingChoice(choice, record.actualRatios as Record<BucklingPredictionMetric, number>)
              : false
          return (
            <button
              key={choice.id}
              type="button"
              disabled={record != null || !canLock}
              onClick={() => onLock(choice.id)}
              className={[
                'flex w-full items-start gap-2 rounded-lg border px-2.5 py-2 text-left transition-colors',
                selected ? 'border-brand/40 bg-brand/[0.05]' : 'border-hairline bg-white',
                record == null && canLock ? 'hover:border-brand/40 hover:bg-brand/[0.03]' : '',
                record != null ? 'cursor-default' : '',
              ].join(' ')}
            >
              <span
                className={[
                  'mt-0.5 grid h-4 w-4 shrink-0 place-items-center rounded-full border text-[9px] font-semibold',
                  selected ? 'border-brand bg-brand text-white' : 'border-slate-300 text-slate-400',
                ].join(' ')}
              >
                {choice.id}
              </span>
              <span className="min-w-0 flex-1">
                <span className="block text-[11.5px] leading-snug text-slate-700">{choice.label}</span>
                {record?.status === 'verified' && actualChoice && (
                  <span className="mt-0.5 block text-[9.5px] text-emerald-600">与求解结果一致</span>
                )}
              </span>
            </button>
          )
        })}
      </div>

      {!valid && (
        <p className="rounded-md bg-rose-50 px-2.5 py-2 text-[10.5px] text-rose-700">当前参数无效，修正后才能锁定预测。</p>
      )}

      {record == null && (
        <button
          type="button"
          onClick={onSkip}
          className="w-full rounded-lg border border-dashed border-slate-300 py-1.5 text-[10.5px] text-slate-500 hover:border-slate-400 hover:text-slate-600"
        >
          跳过本题（系统不代答，不计入正误）
        </button>
      )}

      {record?.status === 'open' && (
        <div className="space-y-2 rounded-lg border border-brand/20 bg-brand/[0.03] px-2.5 py-2">
          <div className="flex items-center gap-1.5">
            <span className={`h-1.5 w-1.5 rounded-full ${targetReached ? 'bg-emerald-500' : 'bg-amber-500'}`} />
            <span className="text-[10.5px] font-medium text-slate-600">已锁定：{lockedChoice?.label ?? record.choiceId}</span>
          </div>
          <p className="text-[10.5px] leading-relaxed text-slate-500">{shown.verifyHint}</p>
          <p className="text-[10.5px] leading-relaxed text-slate-400">
            {targetReached ? '检测到验证操作，正在与求解结果比对…' : '完成指定调参后，系统会自动比对，无需手工提交。'}
          </p>
          <button
            type="button"
            onClick={onAbandon}
            className="text-[10px] text-slate-400 underline decoration-dotted underline-offset-2 hover:text-slate-600"
          >
            放弃本次预测，换下一题
          </button>
        </div>
      )}

      {record?.status === 'verified' && (
        <div
          className={[
            'space-y-2 rounded-lg border px-2.5 py-2',
            record.correct ? 'border-emerald-200 bg-emerald-50' : 'border-rose-200 bg-rose-50',
          ].join(' ')}
        >
          <p className={`text-[11px] font-semibold ${record.correct ? 'text-emerald-700' : 'text-rose-700'}`}>
            {record.correct ? '✓ 预测与求解结果一致' : '✕ 预测与求解结果不一致'}
          </p>
          <p className="text-[10.5px] leading-relaxed text-slate-600">我的预测：{lockedChoice?.label ?? '—'}</p>
          {(Object.keys(BUCKLING_PREDICTION_METRICS) as BucklingPredictionMetric[]).map((metric) => {
            const ratio = record.actualRatios?.[metric]
            return (
              <div key={metric} className="rounded bg-white/70 px-2 py-1.5">
                <div className="text-[9px] text-slate-400">{BUCKLING_PREDICTION_METRICS[metric].label}</div>
                <div className="text-[11px] font-semibold tabular-nums text-ink">
                  实际 {ratio != null && Number.isFinite(ratio) ? `×${fixed(ratio, 3)}` : '—'}
                </div>
              </div>
            )
          })}
          <p className="text-[10.5px] leading-relaxed text-slate-500">{shown.explanation}</p>
          <button
            type="button"
            onClick={onNext}
            className="w-full rounded-md border border-hairline bg-white py-1.5 text-[10.5px] font-medium text-slate-600 hover:border-brand/40 hover:text-brand"
          >
            下一题
          </button>
        </div>
      )}

      {record?.status === 'skipped' && (
        <div className="space-y-2 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-2">
          <p className="text-[10.5px] leading-relaxed text-slate-500">本题已跳过，未记录预测且不计入正误。</p>
          <button
            type="button"
            onClick={onNext}
            className="w-full rounded-md border border-hairline bg-white py-1.5 text-[10.5px] font-medium text-slate-600 hover:border-brand/40 hover:text-brand"
          >
            下一题
          </button>
        </div>
      )}

      {record == null && (
        <p className="text-[9.5px] leading-relaxed text-slate-400">
          选择即锁定预测；随后仅按提示改变指定参数，系统会使用同源求解器自动验证。
        </p>
      )}
    </div>
  )
}
