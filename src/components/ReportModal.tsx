import { useRef, useState, type ReactNode } from 'react'
import type { BeamInput, BeamSolution } from '../types/beam'
import type { DisplayUnits } from '../types/display'
import type { PredictionRecord, QuizAnswers } from '../types/experiment'
import type { ModuleId } from '../data/modules'
import { FORMULAS, MODEL_INFO } from '../data/model'
import { PREDICTION_METRICS, findPredictionQuestion, type PredictionMetric } from '../data/predictions'
import { QUIZZES } from '../data/quizzes'
import { fixed, fmtDeflection, fmtForce, fmtMoment, fmtRatio } from '../lib/format'

interface ReportModalProps {
  generatedAt: string
  moduleId: ModuleId
  input: BeamInput
  solution: BeamSolution
  units: DisplayUnits
  baseline: { input: BeamInput; solution: BeamSolution; savedAt: string } | null
  predictions: PredictionRecord[]
  quizAnswers: QuizAnswers
  onClose: () => void
  onExport: () => void
  /** 返回错误信息；成功返回 null（成功后弹窗会被关闭） */
  onImport: (text: string) => string | null
}

function Section({ title, hint, children }: { title: string; hint?: string; children: ReactNode }) {
  return (
    <section className="print-break border-t border-slate-200 pt-3">
      <div className="flex items-baseline justify-between gap-2">
        <h3 className="text-[12.5px] font-semibold text-slate-800">{title}</h3>
        {hint && <span className="text-[9.5px] text-slate-400">{hint}</span>}
      </div>
      <div className="mt-2">{children}</div>
    </section>
  )
}

function formatInputValue(input: BeamInput, units: DisplayUnits) {
  const rows: Array<{ label: string; value: string; note?: string }> = [
    {
      label: '工况类型',
      value: input.loadType === 'point_load' ? '跨内集中力（point_load）' : '全跨均布荷载（uniform_load）',
    },
    { label: '跨长 L', value: `${fixed(input.L, 3)} m` },
    {
      label: '弹性模量 E',
      value: units.modulus === 'GPa' ? `${fixed(input.E / 1e9, 1)} GPa` : `${fixed(input.E / 1e6, 0)} MPa`,
      note: `${input.E.toExponential(3)} Pa`,
    },
    {
      label: '截面惯性矩 I',
      value: units.inertia === 'cm4' ? `${fixed(input.I * 1e8, 0)} cm⁴` : `${fixed(input.I, 9)} m⁴`,
      note: `${input.I.toExponential(3)} m⁴`,
    },
  ]

  if (input.loadType === 'point_load') {
    rows.push({
      label: '集中力 P',
      value: units.force === 'kN' ? `${fixed((input.P ?? 0) / 1e3, 3)} kN` : `${fixed(input.P ?? 0, 1)} N`,
      note: `${(input.P ?? 0).toFixed(1)} N`,
    })
    rows.push({ label: '荷载位置 a', value: `${fixed(input.a ?? 0, 3)} m` })
    rows.push({ label: '右段长度 b = L − a', value: `${fixed(input.L - (input.a ?? 0), 3)} m` })
  } else {
    rows.push({
      label: '均布荷载 q',
      value: units.load === 'kN/m' ? `${fixed((input.q ?? 0) / 1e3, 3)} kN/m` : `${fixed(input.q ?? 0, 1)} N/m`,
      note: `${(input.q ?? 0).toFixed(1)} N/m`,
    })
    rows.push({ label: '总荷载 q·L', value: `${fixed(((input.q ?? 0) * input.L) / 1e3, 3)} kN` })
  }
  return rows
}

function inputSummary(input: BeamInput, units: DisplayUnits): string {
  const common = `L=${fixed(input.L, 2)} m · E=${
    units.modulus === 'GPa' ? `${fixed(input.E / 1e9, 0)} GPa` : `${fixed(input.E / 1e6, 0)} MPa`
  } · I=${units.inertia === 'cm4' ? `${fixed(input.I * 1e8, 0)} cm⁴` : `${fixed(input.I, 9)} m⁴`}`
  return input.loadType === 'point_load'
    ? `${common} · P=${units.force === 'kN' ? `${fixed((input.P ?? 0) / 1e3, 2)} kN` : `${fixed(input.P ?? 0, 0)} N`} · a=${fixed(input.a ?? 0, 3)} m`
    : `${common} · q=${units.load === 'kN/m' ? `${fixed((input.q ?? 0) / 1e3, 2)} kN/m` : `${fixed(input.q ?? 0, 0)} N/m`}`
}

const statusText: Record<PredictionRecord['status'], string> = {
  open: '未验证',
  verified: '已验证',
  skipped: '已跳过',
}

export default function ReportModal({
  generatedAt,
  moduleId,
  input,
  solution,
  units,
  baseline,
  predictions,
  quizAnswers,
  onClose,
  onExport,
  onImport,
}: ReportModalProps) {
  const fileRef = useRef<HTMLInputElement>(null)
  const [importError, setImportError] = useState<string | null>(null)
  const stiffness = input.E * input.I

  const metrics: Array<{ id: string; label: string; pick: (s: BeamSolution) => number; fmt: (v: number) => string }> = [
    { id: 'F-01', label: '左支座反力 R_A', pick: (s) => s.reactions.RA, fmt: (v) => fmtForce(v) },
    { id: 'F-02', label: '右支座反力 R_B', pick: (s) => s.reactions.RB, fmt: (v) => fmtForce(v) },
    { id: 'F-03', label: '最大弯矩 M_max', pick: (s) => s.momentMax.value, fmt: (v) => fmtMoment(v) },
    { id: 'F-04', label: '最大挠度 δ_max', pick: (s) => s.deflectionMax.value, fmt: (v) => fmtDeflection(v) },
    { id: 'F-05', label: '挠跨比 δ_max / L', pick: (s) => s.deflectionRatio, fmt: (v) => fmtRatio(v) },
  ]

  const quizAnswered = QUIZZES.filter((quiz) => quizAnswers[quiz.id] != null)
  const quizCorrect = quizAnswered.filter((quiz) => quizAnswers[quiz.id] === quiz.answerId)

  const delta = (a: number, b: number): string => {
    if (!Number.isFinite(a) || Math.abs(a) < 1e-12) return '—'
    const pct = ((b - a) / Math.abs(a)) * 100
    return Math.abs(pct) < 0.05 ? '0.0 %' : `${pct > 0 ? '+' : ''}${fixed(pct, 1)} %`
  }

  const handleFile = (file: File | undefined) => {
    if (!file) return
    const reader = new FileReader()
    reader.onload = () => {
      const error = onImport(String(reader.result ?? ''))
      setImportError(error)
    }
    reader.readAsText(file)
    if (fileRef.current) fileRef.current.value = ''
  }

  return (
    <div className="report-overlay fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-slate-900/45 p-4">
      <div className="report-sheet my-4 w-full max-w-3xl overflow-hidden rounded-xl bg-white shadow-2xl">
        <div className="no-print flex flex-wrap items-center justify-end gap-2 border-b border-slate-200 bg-slate-50 px-4 py-2.5">
          <button
            type="button"
            onClick={() => window.print()}
            className="rounded-md bg-brand px-2.5 py-1.5 text-[10.5px] font-medium text-white hover:bg-brand-soft"
          >
            打印 / 导出 PDF
          </button>
          <button
            type="button"
            onClick={onExport}
            className="rounded-md border border-hairline bg-white px-2.5 py-1.5 text-[10.5px] text-slate-600 hover:border-brand/40 hover:text-brand"
          >
            导出 JSON
          </button>
          <button
            type="button"
            onClick={() => fileRef.current?.click()}
            className="rounded-md border border-hairline bg-white px-2.5 py-1.5 text-[10.5px] text-slate-600 hover:border-brand/40 hover:text-brand"
          >
            导入 JSON
          </button>
          <input
            ref={fileRef}
            type="file"
            accept=".json,application/json"
            className="hidden"
            onChange={(event) => handleFile(event.target.files?.[0])}
          />
          <button
            type="button"
            onClick={onClose}
            className="rounded-md border border-hairline bg-white px-2.5 py-1.5 text-[10.5px] text-slate-500 hover:text-slate-700"
          >
            关闭
          </button>
        </div>

        {importError && (
          <div className="no-print border-b border-rose-200 bg-rose-50 px-4 py-2 text-[10.5px] leading-relaxed text-rose-700">
            导入失败：{importError}
          </div>
        )}

        <article className="report-body px-7 py-6 text-slate-700">
          <header className="print-break border-b border-slate-300 pb-3">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h1 className="text-[18px] font-semibold tracking-tight text-slate-900">力觉 ForceLab 实验报告</h1>
                <p className="mt-1 text-[10.5px] text-slate-500">
                  Euler–Bernoulli 静定简支梁 · 交互探究记录
                </p>
              </div>
              <div className="text-right text-[10px] leading-relaxed text-slate-500">
                <div>实验时间：{generatedAt}</div>
                <div>模块：{moduleId}</div>
                <div>报告版本：v1.0</div>
              </div>
            </div>
          </header>

          <div className="mt-4 space-y-4">
            <Section title="一、输入参数与单位" hint="内部求解统一 SI，展示单位可切换">
              <table className="w-full text-[10.5px]">
                <tbody>
                  {formatInputValue(input, units).map((row) => (
                    <tr key={row.label} className="border-b border-slate-100 last:border-0">
                      <td className="w-[38%] py-1 text-slate-500">{row.label}</td>
                      <td className="py-1 font-medium tabular-nums text-slate-800">
                        {row.value}
                        {row.note && <span className="ml-2 text-[9px] font-normal text-slate-400">= {row.note}</span>}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </Section>

            <Section title="二、模型假设与公式版本" hint={MODEL_INFO.version}>
              <p className="text-[10px] leading-relaxed text-slate-500">
                模型：{MODEL_INFO.title}；求解器：{MODEL_INFO.solverPath}。
              </p>
              <ul className="mt-1.5 list-disc space-y-0.5 pl-4 text-[10px] leading-relaxed text-slate-600">
                {MODEL_INFO.assumptions.map((item) => (
                  <li key={item}>{item}</li>
                ))}
              </ul>
              <div className="mt-2 grid grid-cols-1 gap-x-4 gap-y-0.5 sm:grid-cols-2">
                {FORMULAS.map((formula) => (
                  <p key={formula.id} className="text-[9.5px] leading-relaxed text-slate-500">
                    <span className="font-semibold text-slate-600">{formula.id}</span> {formula.text}
                  </p>
                ))}
              </div>
            </Section>

            <Section
              title="三、核心数值与 A/B 对比"
              hint={baseline ? `方案 A 保存于 ${new Date(baseline.savedAt).toLocaleString('zh-CN', { hour12: false })}` : '未保存对比基准'}
            >
              {baseline && (
                <p className="mb-1.5 text-[9.5px] leading-relaxed text-slate-500">
                  方案 A：{inputSummary(baseline.input, units)}
                  <br />
                  方案 B：{inputSummary(input, units)}
                </p>
              )}
              <table className="w-full text-[10.5px]">
                <thead>
                  <tr className="border-b border-slate-200 text-slate-500">
                    <th className="py-1 text-left font-medium">指标</th>
                    {baseline && <th className="py-1 text-right font-medium">方案 A</th>}
                    <th className="py-1 text-right font-medium">方案 B</th>
                    {baseline && <th className="py-1 text-right font-medium">Δ%</th>}
                  </tr>
                </thead>
                <tbody>
                  {metrics.map((metric) => {
                    const b = metric.pick(solution)
                    const a = baseline ? metric.pick(baseline.solution) : null
                    return (
                      <tr key={metric.id} className="border-b border-slate-100">
                        <td className="py-1 text-slate-600">
                          <span className="mr-1 text-[8.5px] text-slate-400">{metric.id}</span>
                          {metric.label}
                        </td>
                        {baseline && <td className="py-1 text-right tabular-nums text-slate-500">{metric.fmt(a!)}</td>}
                        <td className="py-1 text-right font-semibold tabular-nums text-slate-900">{metric.fmt(b)}</td>
                        {baseline && <td className="py-1 text-right tabular-nums text-slate-600">{delta(a!, b)}</td>}
                      </tr>
                    )
                  })}
                  <tr>
                    <td className="py-1 text-slate-600">
                      <span className="mr-1 text-[8.5px] text-slate-400">F-06</span>抗弯刚度 EI
                    </td>
                    {baseline && (
                      <td className="py-1 text-right tabular-nums text-slate-500">
                        {fixed((baseline.input.E * baseline.input.I) / 1e3, 1)} kN·m²
                      </td>
                    )}
                    <td className="py-1 text-right font-semibold tabular-nums text-slate-900">
                      {fixed(stiffness / 1e3, 1)} kN·m²
                    </td>
                    {baseline && (
                      <td className="py-1 text-right tabular-nums text-slate-600">
                        {delta(baseline.input.E * baseline.input.I, stiffness)}
                      </td>
                    )}
                  </tr>
                </tbody>
              </table>
              <p className="mt-1.5 text-[9px] text-slate-400">
                平衡残差 ΣF_y / ΣM_A = {solution.equilibrium.forceResidual.toExponential(1)} /{' '}
                {solution.equilibrium.momentResidual.toExponential(1)}（N / N·m）。
              </p>
            </Section>

            <Section title="四、用户预测记录" hint={`共 ${predictions.length} 条`}>
              {predictions.length === 0 ? (
                <p className="text-[10px] text-slate-400">本次实验尚未产生预测记录。</p>
              ) : (
                <ol className="space-y-2">
                  {predictions.map((record, index) => {
                    const question = findPredictionQuestion(record.questionId)
                    const choice = question?.choices.find((item) => item.id === record.choiceId)
                    const ratios = record.actualRatios
                    return (
                      <li key={record.recordId} className="rounded-md border border-slate-200 px-2.5 py-2">
                        <p className="text-[10px] font-medium leading-relaxed text-slate-700">
                          {index + 1}. [{record.questionId}] {question?.prompt ?? '（题目已失效）'}
                        </p>
                        <p className="mt-0.5 text-[9.5px] leading-relaxed text-slate-500">
                          我的预测：{choice ? `${choice.id} · ${choice.label}` : '未作答（跳过）'}
                        </p>
                        <p className="text-[9.5px] leading-relaxed text-slate-500">
                          状态：{statusText[record.status]}
                          {record.status === 'verified' && (
                            <span className={record.correct ? ' text-emerald-700' : ' text-rose-700'}>
                              {' '}
                              · {record.correct ? '与求解结果一致' : '与求解结果不一致'}
                            </span>
                          )}
                          {record.verifiedAt && ` · 验证于 ${new Date(record.verifiedAt).toLocaleTimeString('zh-CN', { hour12: false })}`}
                        </p>
                        {ratios && (
                          <p className="mt-0.5 text-[9px] leading-relaxed text-slate-400">
                            实际变化倍数：
                            {(Object.keys(PREDICTION_METRICS) as PredictionMetric[])
                              .map((metric) => {
                                const value = ratios[metric]
                                return `${PREDICTION_METRICS[metric].short} ${
                                  Number.isFinite(value) ? `×${fixed(value, 3)}` : '—'
                                }`
                              })
                              .join('，')}
                          </p>
                        )}
                      </li>
                    )
                  })}
                </ol>
              )}
            </Section>

            <Section
              title="五、迁移题作答情况"
              hint={`已答 ${quizAnswered.length} / ${QUIZZES.length} · 正确 ${quizCorrect.length}`}
            >
              <table className="w-full text-[10px]">
                <thead>
                  <tr className="border-b border-slate-200 text-slate-500">
                    <th className="py-1 text-left font-medium">题号</th>
                    <th className="py-1 text-left font-medium">主题</th>
                    <th className="py-1 text-left font-medium">作答</th>
                    <th className="py-1 text-right font-medium">结果</th>
                  </tr>
                </thead>
                <tbody>
                  {QUIZZES.map((quiz) => {
                    const picked = quizAnswers[quiz.id]
                    const resultText = picked == null ? '未作答' : picked === quiz.answerId ? '正确' : '错误'
                    return (
                      <tr key={quiz.id} className="border-b border-slate-100">
                        <td className="py-1 tabular-nums text-slate-500">{quiz.id}</td>
                        <td className="py-1 text-slate-600">{quiz.topic}</td>
                        <td className="py-1 tabular-nums text-slate-600">{picked ?? '—'}</td>
                        <td
                          className={[
                            'py-1 text-right font-medium',
                            picked == null ? 'text-slate-400' : picked === quiz.answerId ? 'text-emerald-700' : 'text-rose-700',
                          ].join(' ')}
                        >
                          {resultText}
                        </td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </Section>

            <Section title="六、AI 教学记录（预留字段）">
              <p className="rounded-md bg-slate-50 px-2.5 py-2 text-[10px] leading-relaxed text-slate-400">
                本版本预留：第四阶段将接入基于只读事实表（唯一 factId）的教学问答记录，当前暂无数据。
              </p>
            </Section>
          </div>

          <footer className="mt-5 border-t border-slate-200 pt-2 text-[9px] text-slate-400">
            本报告由力觉 ForceLab 自动生成；所有数值均由确定性求解器直接输出，未做人工填写或二次拟合。
          </footer>
        </article>
      </div>
    </div>
  )
}
