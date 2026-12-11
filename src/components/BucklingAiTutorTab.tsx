import { useEffect, useRef, useState } from 'react'
import type { BucklingInput, BucklingSolution } from '../types/buckling'
import type { FactEntry } from '../types/beam'
import type { PredictionRecord } from '../types/experiment'
import type { AiServiceStatus, ExplainData, NlToParamsData } from '../types/ai'
import type { BucklingPredictionQuestion } from '../data/bucklingPredictions'
import { validateExplainOutput, validateNlToParamsOutput } from '../lib/aiContract'
import { buildBucklingFactTable, factDisplay, renderNarration } from '../lib/aiFacts'
import {
  AiTutorError,
  buildBucklingExplainContext,
  buildBucklingNlToParamsRequest,
  buildBucklingPredictionContext,
  requestAiTutor,
} from '../lib/aiTutor'
import { checkBucklingProposedParams, type ParamChange } from '../lib/aiParams'
import { buildBucklingOfflineExplanation } from '../lib/offlineTutor'

interface BucklingAiTutorTabProps {
  input: BucklingInput
  solution: BucklingSolution
  baseline: { input: BucklingInput; solution: BucklingSolution; savedAt: string } | null
  question: BucklingPredictionQuestion | null
  prediction: PredictionRecord<BucklingInput> | null
  aiStatus: AiServiceStatus
  aiOfflineReason: string
  onAiOffline: (reason: string) => void
  onApplyParams: (params: Partial<BucklingInput>, autoSaveCurrentAsA: boolean) => string | null
}

interface ExplainResult {
  data: ExplainData
  source: 'online' | 'local'
  note: string | null
  inputKey: string
  facts: FactEntry[]
}

interface DraftResult {
  data: NlToParamsData
  changes: ParamChange[]
  inputKey: string
}

const STATUS_META: Record<AiServiceStatus, { text: string; badge: string; dot: string }> = {
  checking: { text: '正在检测 AI 服务…', badge: 'border-slate-200 bg-slate-50 text-slate-500', dot: 'bg-slate-400' },
  online: { text: '在线 AI（同源服务端）', badge: 'border-emerald-200 bg-emerald-50 text-emerald-700', dot: 'bg-emerald-500' },
  offline: { text: '离线规则引导（非实时大模型）', badge: 'border-amber-200 bg-amber-50 text-amber-700', dot: 'bg-amber-500' },
}

const EXAMPLES = [
  { label: '两端固定 + L=4 m', text: '把约束改成两端固定，杆长改成 4 米和现在对比。' },
  { label: '悬臂 + 压力减半', text: '把约束改成一端固定一端自由，轴向压力减半，与现在对比。' },
]

function inputKeyOf(input: BucklingInput): string {
  return [input.L, input.d, input.E, input.P, input.supportType].join('|')
}

function Narration({ text, facts }: { text: string; facts: readonly FactEntry[] }) {
  return (
    <p className="whitespace-pre-wrap text-[11.5px] leading-relaxed text-slate-600">
      {renderNarration(text, facts).map((segment, index) =>
        segment.kind === 'text' ? (
          <span key={index}>{segment.text}</span>
        ) : (
          <mark
            key={index}
            title={`${segment.factId} · ${segment.statement}`}
            className="rounded bg-amber-100 px-0.5 font-semibold tabular-nums text-amber-900"
          >
            {segment.display}
          </mark>
        ),
      )}
    </p>
  )
}

export default function BucklingAiTutorTab({
  input,
  solution,
  baseline,
  question,
  prediction,
  aiStatus,
  aiOfflineReason,
  onAiOffline,
  onApplyParams,
}: BucklingAiTutorTabProps) {
  const [userQuestion, setUserQuestion] = useState('')
  const [explainResult, setExplainResult] = useState<ExplainResult | null>(null)
  const [explainPending, setExplainPending] = useState(false)
  const explainAbort = useRef<AbortController | null>(null)
  const [utterance, setUtterance] = useState('')
  const [draft, setDraft] = useState<DraftResult | null>(null)
  const [draftPending, setDraftPending] = useState(false)
  const [draftError, setDraftError] = useState<string | null>(null)
  const draftAbort = useRef<AbortController | null>(null)

  const inputKey = inputKeyOf(input)
  const facts = buildBucklingFactTable(input, solution)
  const statusMeta = STATUS_META[aiStatus]
  const explainStale = explainResult != null && explainResult.inputKey !== inputKey
  const draftStale = draft != null && draft.inputKey !== inputKey
  const relevantPrediction = prediction && question && prediction.questionId === question.id ? prediction : null

  useEffect(() => {
    explainAbort.current?.abort()
    draftAbort.current?.abort()
    explainAbort.current = null
    draftAbort.current = null
    setExplainPending(false)
    setDraftPending(false)
  }, [inputKey])

  const fallbackToLocal = (note: string, offlineReason?: string) => {
    const data = buildBucklingOfflineExplanation({
      input,
      solution,
      prediction: buildBucklingPredictionContext(relevantPrediction, question),
    })
    setExplainResult({ data, source: 'local', note, inputKey, facts })
    if (offlineReason) onAiOffline(offlineReason)
  }

  const runExplain = async () => {
    explainAbort.current?.abort()
    if (aiStatus === 'offline') {
      fallbackToLocal('离线规则引导模式：以下内容由本地规则生成，非实时大模型。')
      return
    }
    const context = buildBucklingExplainContext({
      input,
      solution,
      baseline,
      record: relevantPrediction,
      question,
      userQuestion,
    })
    const controller = new AbortController()
    explainAbort.current = controller
    setExplainPending(true)
    try {
      const response = await requestAiTutor({ mode: 'explain', context }, { signal: controller.signal })
      if (controller.signal.aborted) return
      if (response.ok && response.mode === 'explain') {
        const checked = validateExplainOutput(response.data, new Set(context.facts.map((fact) => fact.factId)))
        if (checked.ok) {
          setExplainResult({ data: checked.data, source: 'online', note: null, inputKey, facts })
        } else {
          fallbackToLocal(`AI 输出未通过事实校验（${checked.reason}），已改用本地校核模板。`)
        }
      } else {
        fallbackToLocal('AI 返回格式异常，已改用本地校核模板。')
      }
    } catch (error) {
      if (controller.signal.aborted) return
      if (error instanceof AiTutorError) {
        if (error.code === 'CANCELLED') return
        fallbackToLocal(
          error.offline ? `${error.message} 已改用本地校核模板。` : error.message,
          error.offline ? error.message : undefined,
        )
      } else {
        fallbackToLocal('AI 调用失败，已改用本地校核模板。')
      }
    } finally {
      if (explainAbort.current === controller) {
        explainAbort.current = null
        setExplainPending(false)
      }
    }
  }

  const runDraft = async () => {
    setDraftError(null)
    if (!utterance.trim()) return
    if (aiStatus === 'offline') {
      setDraftError('离线规则引导模式下不解析自然语言调参，请使用左侧控制台手动调参。')
      return
    }
    draftAbort.current?.abort()
    const controller = new AbortController()
    draftAbort.current = controller
    setDraftPending(true)
    try {
      const response = await requestAiTutor(buildBucklingNlToParamsRequest(input, utterance), { signal: controller.signal })
      if (controller.signal.aborted) return
      if (response.ok && response.mode === 'nl_to_params') {
        const structural = validateNlToParamsOutput(response.data, 'buckling')
        if (!structural.ok) {
          setDraftError(structural.reason)
          return
        }
        const checked = checkBucklingProposedParams(input, structural.data.proposedParams)
        if (!checked.ok) {
          setDraftError(checked.reason)
          return
        }
        setDraft({ data: structural.data, changes: checked.changes, inputKey })
      } else {
        setDraftError('AI 返回格式异常，未生成调参草案。')
      }
    } catch (error) {
      if (controller.signal.aborted) return
      if (error instanceof AiTutorError) {
        if (error.code === 'CANCELLED') return
        setDraftError(error.message)
        if (error.offline) onAiOffline(error.message)
      } else {
        setDraftError('AI 调用失败，未生成调参草案。')
      }
    } finally {
      if (draftAbort.current === controller) {
        draftAbort.current = null
        setDraftPending(false)
      }
    }
  }

  const applyDraft = () => {
    if (!draft || draftStale) return
    const error = onApplyParams(draft.data.proposedParams as Partial<BucklingInput>, draft.data.autoSaveCurrentAsA)
    if (error) {
      setDraftError(error)
      return
    }
    setDraft(null)
    setUtterance('')
    setDraftError(null)
  }

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-1.5">
        <span className={`inline-flex items-center gap-1.5 rounded-full border px-2 py-0.5 text-[10px] font-medium ${statusMeta.badge}`}>
          <span className={`h-1.5 w-1.5 rounded-full ${statusMeta.dot}`} />
          {statusMeta.text}
        </span>
        <span className="text-[9px] text-slate-400">K-01 – K-07 · factId 引用</span>
      </div>

      {aiStatus === 'offline' && (
        <p className="rounded-md border border-amber-200 bg-amber-50 px-2.5 py-1.5 text-[10px] leading-relaxed text-amber-800">
          {aiOfflineReason || 'AI 服务不可用。'} 讲解使用本地规则，不冒充在线大模型。
        </p>
      )}

      <section className="rounded-lg border border-hairline bg-white">
        <div className="border-b border-hairline px-2.5 py-1.5">
          <h3 className="text-[11.5px] font-semibold text-slate-700">受控讲解与苏格拉底式纠偏</h3>
          <p className="mt-0.5 text-[9.5px] text-slate-400">数值只能由同源求解器事实表回填。</p>
        </div>
        <div className="space-y-2 px-2.5 py-2">
          <textarea
            value={userQuestion}
            onChange={(event) => setUserQuestion(event.target.value)}
            maxLength={1200}
            rows={2}
            placeholder="例如：为什么两端固定后临界力变为两端铰支的 4 倍？"
            className="w-full resize-none rounded-md border border-hairline bg-canvas px-2 py-1.5 text-[11px] leading-relaxed text-slate-700 outline-none focus:border-brand"
          />
          <div className="flex items-center justify-between gap-2">
            <span className="text-[9px] text-slate-400">{userQuestion.length} / 1200</span>
            <button
              type="button"
              onClick={() => void runExplain()}
              disabled={explainPending}
              className="rounded-md bg-brand px-2.5 py-1 text-[10.5px] font-medium text-white hover:bg-brand-soft disabled:opacity-50"
            >
              {explainPending ? '生成中…' : aiStatus === 'offline' ? '生成本地校核讲解' : '生成 AI 讲解'}
            </button>
          </div>

          {explainResult ? (
            <div className={`rounded-md border border-hairline ${explainStale ? 'opacity-70' : ''}`}>
              <div className="flex items-center gap-1.5 border-b border-hairline px-2 py-1.5">
                <span className={`rounded px-1.5 py-0.5 text-[9px] ${explainResult.source === 'online' ? 'bg-emerald-50 text-emerald-700' : 'bg-amber-50 text-amber-700'}`}>
                  {explainResult.source === 'online' ? '在线 AI 讲解' : '本地规则校核模板'}
                </span>
                {explainStale && <span className="rounded bg-slate-200 px-1.5 py-0.5 text-[9px] text-slate-500">旧工况（已过期）</span>}
              </div>
              <div className="space-y-2 px-2 py-2">
                <Narration text={explainResult.data.narration} facts={explainResult.facts} />
                {explainResult.data.socraticHint && (
                  <div className="rounded border-l-2 border-amber-300 bg-amber-50/60 px-2 py-1.5">
                    <div className="text-[9px] font-medium text-amber-700">苏格拉底式追问</div>
                    <p className="mt-0.5 text-[11px] leading-relaxed text-amber-900">{explainResult.data.socraticHint}</p>
                  </div>
                )}
                <div className="rounded border-l-2 border-sky-300 bg-sky-50/60 px-2 py-1.5">
                  <div className="text-[9px] font-medium text-sky-700">下一步实验建议</div>
                  <p className="mt-0.5 text-[11px] leading-relaxed text-sky-900">{explainResult.data.nextExperiment}</p>
                </div>
                {explainResult.data.citations.length > 0 && (
                  <div className="flex flex-wrap gap-1">
                    {explainResult.data.citations.map((factId) => (
                      <span key={factId} className="rounded bg-slate-100 px-1.5 py-0.5 text-[9px] tabular-nums text-slate-500">
                        {factId} · {factDisplay(explainResult.facts, factId)}
                      </span>
                    ))}
                  </div>
                )}
                {explainResult.note && <p className="text-[9px] leading-relaxed text-slate-400">{explainResult.note}</p>}
              </div>
            </div>
          ) : (
            <p className="text-[10px] leading-relaxed text-slate-400">可询问柔度、约束因数、临界力或模型适用性；参数变化后旧讲解会标记过期。</p>
          )}
        </div>
      </section>

      <section className="rounded-lg border border-hairline bg-white">
        <div className="border-b border-hairline px-2.5 py-1.5">
          <h3 className="text-[11.5px] font-semibold text-slate-700">自然语言调参（NL → Params）</h3>
          <p className="mt-0.5 text-[9.5px] text-slate-400">确认后由 buckling.ts 校验并重算，支持约束类型与 A/B。</p>
        </div>
        <div className="space-y-2 px-2.5 py-2">
          <textarea
            value={utterance}
            onChange={(event) => setUtterance(event.target.value)}
            maxLength={500}
            rows={2}
            disabled={aiStatus === 'offline'}
            placeholder="例如：把约束改成两端固定，杆长改成 4 米和现在对比。"
            className="w-full resize-none rounded-md border border-hairline bg-canvas px-2 py-1.5 text-[11px] leading-relaxed text-slate-700 outline-none focus:border-brand disabled:opacity-50"
          />
          <div className="flex flex-wrap gap-1">
            {EXAMPLES.map((example) => (
              <button
                key={example.label}
                type="button"
                disabled={aiStatus === 'offline'}
                onClick={() => setUtterance(example.text)}
                className="rounded border border-hairline px-1.5 py-0.5 text-[9px] text-slate-500 hover:border-brand/40 hover:text-brand disabled:opacity-40"
              >
                {example.label}
              </button>
            ))}
          </div>
          <div className="flex items-center justify-between gap-2">
            <span className="text-[9px] text-slate-400">{utterance.length} / 500</span>
            <button
              type="button"
              onClick={() => void runDraft()}
              disabled={draftPending || aiStatus === 'offline' || !utterance.trim()}
              className="rounded-md border border-brand/30 bg-brand/[0.04] px-2.5 py-1 text-[10.5px] font-medium text-brand hover:bg-brand/[0.08] disabled:opacity-40"
            >
              {draftPending ? '解析中…' : '生成调参草案'}
            </button>
          </div>
          {aiStatus === 'offline' && <p className="text-[9.5px] text-slate-400">离线模式请使用左侧控制台手动调参。</p>}
          {draftError && <p className="text-[10px] leading-relaxed text-rose-600">{draftError}</p>}

          {draft && (
            <div className="rounded-md border border-brand/20 bg-brand/[0.02]">
              <div className="flex items-center gap-1.5 border-b border-brand/10 px-2 py-1.5">
                <span className="text-[10px] font-semibold text-brand">AI 调参确认卡片</span>
                {draftStale && <span className="rounded bg-slate-200 px-1.5 py-0.5 text-[9px] text-slate-500">旧工况（已过期）</span>}
              </div>
              <div className="space-y-2 px-2 py-2">
                <p className="text-[11px] leading-relaxed text-slate-600">{draft.data.summary}</p>
                <ul className="space-y-1">
                  {draft.changes.map((change) => (
                    <li key={change.key} className="rounded bg-white px-2 py-1 text-[10.5px]">
                      <span className="block text-slate-500">{change.label}</span>
                      <span className="mt-0.5 block tabular-nums text-slate-500">
                        {change.fromText} <span className="mx-1 text-slate-300">→</span>
                        <span className="font-semibold text-ink">{change.toText}</span>
                      </span>
                    </li>
                  ))}
                </ul>
                <p className="text-[9.5px] leading-relaxed text-slate-500">
                  {draft.data.autoSaveCurrentAsA
                    ? baseline
                      ? '保留现有方案 A，应用后当前参数作为方案 B。'
                      : '应用前自动保存当前工况为方案 A，再以草案重算方案 B。'
                    : '不改变现有 A/B 对比设置。'}
                </p>
                <div className="flex justify-end gap-1.5">
                  <button
                    type="button"
                    onClick={() => { setDraft(null); setDraftError(null) }}
                    className="rounded-md border border-hairline px-2 py-1 text-[10px] text-slate-500"
                  >
                    取消
                  </button>
                  <button
                    type="button"
                    onClick={applyDraft}
                    disabled={draftStale}
                    className="rounded-md bg-brand px-2.5 py-1 text-[10.5px] font-medium text-white hover:bg-brand-soft disabled:opacity-40"
                  >
                    应用并重算
                  </button>
                </div>
              </div>
            </div>
          )}
        </div>
      </section>
    </div>
  )
}
