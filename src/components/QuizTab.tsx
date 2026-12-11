import { QUIZZES, type QuizQuestion } from '../data/quizzes'
import type { QuizAnswers } from '../types/experiment'

interface QuizTabProps {
  answers: QuizAnswers
  onAnswer: (quizId: string, choiceId: string) => void
  onReset: () => void
  /** 题库；缺省为梁模块 QUIZZES，可传入 M2 轴向题库 */
  quizzes?: readonly QuizQuestion[]
}

export default function QuizTab({ answers, onAnswer, onReset, quizzes = QUIZZES }: QuizTabProps) {
  const answered = quizzes.filter((quiz) => answers[quiz.id] != null)
  const correct = answered.filter((quiz) => answers[quiz.id] === quiz.answerId)

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between gap-2">
        <span className="text-[10.5px] text-slate-500">
          已答 {answered.length} / {quizzes.length} · 正确 {correct.length}
        </span>
        <button
          type="button"
          onClick={onReset}
          className="text-[10px] text-slate-400 underline decoration-dotted underline-offset-2 hover:text-slate-600"
        >
          重置作答
        </button>
      </div>

      <div className="space-y-3">
        {quizzes.map((quiz, index) => {
          const picked = answers[quiz.id]
          const isAnswered = picked != null
          const isCorrect = picked === quiz.answerId
          return (
            <article key={quiz.id} className="rounded-lg border border-hairline p-2.5">
              <div className="flex items-center gap-1.5">
                <span className="rounded bg-slate-100 px-1 py-0.5 text-[9px] font-semibold tabular-nums text-slate-500">
                  {String(index + 1).padStart(2, '0')}
                </span>
                <span className="text-[9.5px] text-slate-400">{quiz.topic}</span>
                <span className="ml-auto rounded bg-brand/[0.06] px-1 py-0.5 text-[9px] font-medium text-brand">
                  {quiz.formulaRef}
                </span>
              </div>
              <p className="mt-1.5 text-[11px] font-medium leading-relaxed text-slate-700">{quiz.prompt}</p>

              <div className="mt-2 space-y-1">
                {quiz.choices.map((choice) => {
                  const selected = picked === choice.id
                  const showCorrect = isAnswered && choice.id === quiz.answerId
                  const showWrong = isAnswered && selected && !isCorrect
                  return (
                    <button
                      key={choice.id}
                      type="button"
                      disabled={isAnswered}
                      onClick={() => onAnswer(quiz.id, choice.id)}
                      className={[
                        'flex w-full items-start gap-2 rounded-md border px-2 py-1.5 text-left text-[10.5px] leading-snug transition-colors',
                        showCorrect
                          ? 'border-emerald-300 bg-emerald-50 text-emerald-800'
                          : showWrong
                            ? 'border-rose-300 bg-rose-50 text-rose-800'
                            : selected
                              ? 'border-brand/40 bg-brand/[0.05] text-slate-700'
                              : 'border-hairline bg-white text-slate-600',
                        isAnswered ? 'cursor-default' : 'hover:border-brand/40 hover:bg-brand/[0.03]',
                      ].join(' ')}
                    >
                      <span className="font-semibold">{choice.id}</span>
                      <span className="min-w-0 flex-1">{choice.label}</span>
                      {showCorrect && <span className="text-[9px] font-semibold">正确</span>}
                      {showWrong && <span className="text-[9px] font-semibold">所选</span>}
                    </button>
                  )
                })}
              </div>

              {isAnswered && (
                <div
                  className={[
                    'mt-2 rounded-md px-2 py-1.5 text-[10px] leading-relaxed',
                    isCorrect ? 'bg-emerald-50 text-emerald-800' : 'bg-amber-50 text-amber-800',
                  ].join(' ')}
                >
                  <span className="font-semibold">{isCorrect ? '回答正确。' : '回答错误。'}</span>
                  {quiz.explanation}
                </div>
              )}
            </article>
          )
        })}
      </div>
    </div>
  )
}
