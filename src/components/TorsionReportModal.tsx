import { useRef, useState, type ReactNode } from 'react'
import type { TorsionInput, TorsionSolution } from '../types/torsion'
import type { DisplayUnits } from '../types/display'
import type { PredictionRecord, QuizAnswers } from '../types/experiment'
import { TORSION_FORMULAS, TORSION_MODEL_INFO } from '../data/torsionModel'
import {
  TORSION_PREDICTION_METRICS,
  findTorsionPredictionQuestion,
  type TorsionPredictionMetric,
} from '../data/torsionPredictions'
import { TORSION_QUIZZES } from '../data/torsionQuizzes'
import {
  fixed,
  fmtPolarMoment,
  fmtSectionModulus,
  fmtStress,
  fmtTorsionalRigidity,
  fmtTorque,
  fmtTwistAngle,
} from '../lib/format'

interface TorsionReportModalProps {
  generatedAt: string
  moduleId: string
  input: TorsionInput
  solution: TorsionSolution
  units: DisplayUnits
  baseline: { input: TorsionInput; solution: TorsionSolution; savedAt: string } | null
  predictions: PredictionRecord<TorsionInput>[]
  quizAnswers: QuizAnswers
  onClose: () => void
  onExport: () => void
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

function formatInputValue(input: TorsionInput, units: DisplayUnits) {
  return [
    { label: '轴长 L', value: `${fixed(input.L, 3)} m` },
    { label: '圆轴直径 d', value: `${fixed(input.d * 1e3, 2)} mm`, note: `${input.d.toExponential(3)} m` },
    {
      label: '剪切弹性模量 G',
      value: units.modulus === 'GPa' ? `${fixed(input.G / 1e9, 1)} GPa` : `${fixed(input.G / 1e6, 0)} MPa`,
      note: `${input.G.toExponential(3)} Pa`,
    },
    {
      label: '外加扭矩 T',
      value: units.torque === 'kN·m' ? `${fixed(input.T / 1e3, 3)} kN·m` : `${fixed(input.T, 1)} N·m`,
      note: input.T >= 0 ? '正向扭转（逆时针）' : '反向扭转（顺时针）',
    },
  ]
}

function inputSummary(input: TorsionInput, units: DisplayUnits): string {
  const torque = units.torque === 'kN·m' ? `${fixed(input.T / 1e3, 2)} kN·m` : `${fixed(input.T, 0)} N·m`
  const modulus = units.modulus === 'GPa' ? `${fixed(input.G / 1e9, 0)} GPa` : `${fixed(input.G / 1e6, 0)} MPa`
  return `L=${fixed(input.L, 2)} m · d=${fixed(input.d * 1e3, 1)} mm · G=${modulus} · T=${torque}`
}

const statusText: Record<PredictionRecord['status'], string> = {
  open: '未验证',
  verified: '已验证',
  skipped: '已跳过',
}

export default function TorsionReportModal({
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
}: TorsionReportModalProps) {
  const fileRef = useRef<HTMLInputElement>(null)
  const [importError, setImportError] = useState<string | null>(null)

  const metrics: Array<{ id: string; label: string; pick: (s: TorsionSolution) => number; fmt: (v: number) => string }> = [
    { id: 'T-01', label: '极惯性矩 Jp', pick: (s) => s.polarMoment, fmt: (v) => fmtPolarMoment(v) },
    { id: 'T-02', label: '抗扭截面系数 Wt', pick: (s) => s.sectionModulus, fmt: (v) => fmtSectionModulus(v) },
    { id: 'T-03', label: '最大切应力 τ_max', pick: (s) => s.maxShearStress, fmt: (v) => fmtStress(v) },
    { id: 'T-04', label: '自由端扭转角 φ', pick: (s) => s.twistAngle, fmt: (v) => `${fixed(v, 4)} rad / ${fmtTwistAngle(v, 3)}` },
    { id: 'T-05', label: '单位长度扭转角 θ', pick: (s) => s.twistRate, fmt: (v) => `${fixed(v, 4)} rad/m` },
    { id: 'T-06', label: '抗扭刚度 GJp', pick: (s) => s.torsionalRigidity, fmt: (v) => fmtTorsionalRigidity(v) },
  ]

  const quizAnswered = TORSION_QUIZZES.filter((quiz) => quizAnswers[quiz.id] != null)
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
                <p className="mt-1 text-[10.5px] text-slate-500">等截面实心圆轴扭转 · 交互探究记录</p>
              </div>
              <div className="text-right text-[10px] leading-relaxed text-slate-500">
                <div>实验时间：{generatedAt}</div>
                <div>模块：{moduleId} · torsion</div>
                <div>报告版本：v1.1</div>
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

            <Section title="二、模型假设与公式版本" hint={TORSION_MODEL_INFO.version}>
              <p className="text-[10px] leading-relaxed text-slate-500">
                模型：{TORSION_MODEL_INFO.title}；求解器：{TORSION_MODEL_INFO.solverPath}。
              </p>
              <ul className="mt-1.5 list-disc space-y-0.5 pl-4 text-[10px] leading-relaxed text-slate-600">
                {TORSION_MODEL_INFO.assumptions.map((item) => (
                  <li key={item}>{item}</li>
                ))}
              </ul>
              <div className="mt-2 grid grid-cols-1 gap-x-4 gap-y-0.5 sm:grid-cols-2">
                {TORSION_FORMULAS.map((formula) => (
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
                </tbody>
              </table>
              <p className="mt-1.5 text-[9px] text-slate-400">
                平衡校核 T_wall = {fmtTorque(solution.equilibrium.wallTorque)}（= −T），ΣT ={' '}
                {solution.equilibrium.momentResidual.toExponential(1)} N·m。
              </p>
            </Section>

            <Section title="四、用户预测记录" hint={`共 ${predictions.length} 条`}>
              {predictions.length === 0 ? (
                <p className="text-[10px] text-slate-400">本次实验尚未产生预测记录。</p>
              ) : (
                <ol className="space-y-2">
                  {predictions.map((record, index) => {
                    const question = findTorsionPredictionQuestion(record.questionId)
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
                          {record.verifiedAt &&
                            ` · 验证于 ${new Date(record.verifiedAt).toLocaleTimeString('zh-CN', { hour12: false })}`}
                        </p>
                        {ratios && (
                          <p className="mt-0.5 text-[9px] leading-relaxed text-slate-400">
                            实际变化倍数：
                            {(Object.keys(TORSION_PREDICTION_METRICS) as TorsionPredictionMetric[])
                              .map((metric) => {
                                const value = ratios[metric]
                                return `${TORSION_PREDICTION_METRICS[metric].short} ${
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
              hint={`已答 ${quizAnswered.length} / ${TORSION_QUIZZES.length} · 正确 ${quizCorrect.length}`}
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
                  {TORSION_QUIZZES.map((quiz) => {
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
                            picked == null
                              ? 'text-slate-400'
                              : picked === quiz.answerId
                                ? 'text-emerald-700'
                                : 'text-rose-700',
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
                本报告不记录在线大模型原文；所有讲解数值均以只读事实表 factId（T-01 … T-06）由求解器回填。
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
