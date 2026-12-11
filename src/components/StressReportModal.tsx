import { useRef, useState, type ReactNode } from 'react'
import type { StressInput, StressSolution } from '../types/stress'
import type { DisplayUnits } from '../types/display'
import type { PredictionRecord, QuizAnswers } from '../types/experiment'
import { STRESS_MATERIALS } from '../data/stressPresets'
import { STRESS_FORMULAS, STRESS_MODEL_INFO } from '../data/stressModel'
import { findStressPredictionQuestion } from '../data/stressPredictions'
import { STRESS_QUIZZES } from '../data/stressQuizzes'
import { fixed, fmtStress } from '../lib/format'

interface StressReportModalProps {
  generatedAt: string
  moduleId: string
  input: StressInput
  solution: StressSolution
  units: DisplayUnits
  baseline: { input: StressInput; solution: StressSolution; savedAt: string } | null
  predictions: PredictionRecord<StressInput>[]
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

function formatForce(value: number, units: DisplayUnits, digits = 3): string {
  return units.force === 'kN' ? `${fixed(value / 1e3, digits)} kN` : `${fixed(value, digits)} N`
}

function formatMomentValue(value: number, units: DisplayUnits, digits = 3): string {
  return units.torque === 'kN·m' ? `${fixed(value / 1e3, digits)} kN·m` : `${fixed(value, digits)} N·m`
}

function formatInputValue(input: StressInput, units: DisplayUnits) {
  const material = STRESS_MATERIALS.find((item) => item.sigmaAllow === input.sigmaAllow)
  return [
    { label: '截面宽度 b', value: `${fixed(input.b * 1e3, 2)} mm`, note: `${input.b.toExponential(3)} m` },
    { label: '截面高度 h', value: `${fixed(input.h * 1e3, 2)} mm`, note: `${input.h.toExponential(3)} m` },
    { label: '轴向力 N', value: formatForce(input.N, units), note: '拉为正、压为负' },
    { label: '弯矩 M', value: formatMomentValue(input.M, units), note: '正弯矩使下边缘受拉' },
    {
      label: '教学参考许用应力 [σ]',
      value: `${fixed(input.sigmaAllow / 1e6, 1)} MPa`,
      note: material ? material.name : '自定义教学参考值',
    },
  ]
}

function inputSummary(input: StressInput, units: DisplayUnits): string {
  return `b=${fixed(input.b * 1e3, 1)} mm · h=${fixed(input.h * 1e3, 1)} mm · N=${formatForce(input.N, units, units.force === 'kN' ? 2 : 0)} · M=${formatMomentValue(input.M, units, units.torque === 'kN·m' ? 2 : 0)} · [σ]=${fixed(input.sigmaAllow / 1e6, 0)} MPa`
}

const statusText: Record<PredictionRecord['status'], string> = {
  open: '未验证',
  verified: '已验证',
  skipped: '已跳过',
}

export default function StressReportModal({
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
}: StressReportModalProps) {
  const fileRef = useRef<HTMLInputElement>(null)
  const [importError, setImportError] = useState<string | null>(null)

  const metrics: Array<{
    id: string
    label: string
    pick: (s: StressSolution) => number
    fmt: (v: number) => string
  }> = [
    { id: 'S-01', label: '截面积 A', pick: (s) => s.area, fmt: (v) => `${fixed(v * 1e6, 3)} mm²` },
    { id: 'S-02', label: '截面惯性矩 Iz', pick: (s) => s.momentOfInertia, fmt: (v) => `${fixed(v * 1e8, 4)} cm⁴` },
    { id: 'S-03', label: '抗弯截面系数 Wz', pick: (s) => s.sectionModulus, fmt: (v) => `${fixed(v * 1e6, 3)} cm³` },
    { id: 'S-04', label: '轴向正应力 σ_N', pick: (s) => s.sigmaN, fmt: (v) => fmtStress(v) },
    { id: 'S-05', label: '弯曲最大正应力 σ_M', pick: (s) => s.sigmaM, fmt: (v) => fmtStress(v) },
    { id: 'S-06', label: '上边缘正应力 σ_top', pick: (s) => s.sigmaTop, fmt: (v) => fmtStress(v) },
    { id: 'S-07', label: '下边缘正应力 σ_bot', pick: (s) => s.sigmaBot, fmt: (v) => fmtStress(v) },
    { id: 'S-08', label: '最大绝对正应力 σ_abs_max', pick: (s) => s.sigmaAbsMax, fmt: (v) => fmtStress(v) },
    { id: 'S-09', label: '应力利用率 η', pick: (s) => s.utilization, fmt: (v) => `${fixed(v * 100, 2)} %` },
  ]

  const quizAnswered = STRESS_QUIZZES.filter((quiz) => quizAnswers[quiz.id] != null)
  const quizCorrect = quizAnswered.filter((quiz) => quizAnswers[quiz.id] === quiz.answerId)
  const predictionVerified = predictions.filter((record) => record.status === 'verified')
  const predictionCorrect = predictionVerified.filter((record) => record.correct)

  const delta = (a: number, b: number): string => {
    if (!Number.isFinite(a) || !Number.isFinite(b) || Math.abs(a) < 1e-12) return '—'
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
                <p className="mt-1 text-[10.5px] text-slate-500">矩形截面拉弯组合正应力叠加 · 交互探究记录</p>
              </div>
              <div className="text-right text-[10px] leading-relaxed text-slate-500">
                <div>实验时间：{generatedAt}</div>
                <div>模块：{moduleId} · stress</div>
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
                        {row.note && <span className="ml-2 text-[9px] font-normal text-slate-400">{row.note}</span>}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </Section>

            <Section title="二、模型假设、公式与边界" hint={STRESS_MODEL_INFO.version}>
              <p className="text-[10px] leading-relaxed text-slate-500">
                模型：{STRESS_MODEL_INFO.title}；求解器：{STRESS_MODEL_INFO.solverPath}。
              </p>
              <ul className="mt-1.5 list-disc space-y-0.5 pl-4 text-[10px] leading-relaxed text-slate-600">
                {STRESS_MODEL_INFO.assumptions.map((item) => (
                  <li key={item}>{item}</li>
                ))}
              </ul>
              <div className="mt-2 grid grid-cols-1 gap-x-4 gap-y-0.5 sm:grid-cols-2">
                {STRESS_FORMULAS.map((formula) => (
                  <p key={formula.id} className="text-[9.5px] leading-relaxed text-slate-500">
                    <span className="font-semibold text-slate-600">{formula.id}</span> {formula.text}
                  </p>
                ))}
              </div>
              <p className="mt-2 rounded-md bg-slate-50 px-2.5 py-2 text-[9.5px] leading-relaxed text-slate-500">
                模型边界：结果用于矩形截面拉弯组合线弹性正应力的教学分析；不计算剪应力、翘曲与屈曲效应，不替代工程规范强度验算。
              </p>
            </Section>

            <Section
              title="三、核心数值与 A/B 对比"
              hint={
                baseline
                  ? `方案 A 保存于 ${new Date(baseline.savedAt).toLocaleString('zh-CN', { hour12: false })}`
                  : '未保存对比基准'
              }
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
              <p className="mt-1.5 text-[9px] leading-relaxed text-slate-400">
                中性轴偏移 y₀ ={' '}
                {solution.neutralAxisOffset === null
                  ? '—（M = 0）'
                  : `${fixed(solution.neutralAxisOffset * 1e3, 3)} mm${solution.neutralAxisInside ? '' : '（位于截面之外）'}`}{' '}
                （形心轴向下为正）。
              </p>
            </Section>

            <Section title="四、教学强度比较状态">
              <div
                className={[
                  'rounded-md border px-2.5 py-2 text-[10px] leading-relaxed',
                  solution.strengthState === 'within'
                    ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
                    : 'border-orange-200 bg-orange-50 text-orange-800',
                ].join(' ')}
              >
                <span className="font-semibold">教学强度比较：</span>
                {solution.strengthState === 'within'
                  ? `低于教学参考许用应力（η = ${fixed(solution.utilization, 4)} ≤ 1.0）`
                  : `超过教学参考许用应力（η = ${fixed(solution.utilization, 4)} > 1.0）：需增大截面或减小荷载`}
                <span className="ml-2">
                  [σ] = {fixed(input.sigmaAllow / 1e6, 1)} MPa · σ_abs_max = {fmtStress(solution.sigmaAbsMax)}
                </span>
              </div>
              <p className="mt-2 rounded-md border border-slate-200 bg-slate-50 px-2.5 py-2 text-[9.5px] leading-relaxed text-slate-500">
                声明：[σ] 取自教学参考值（Q235 160 MPa、6061 铝合金 110 MPa、45# 钢 220 MPa 或自定义），仅作教学参考，不构成工程规范验算或合格证。
              </p>
            </Section>

            <Section
              title="五、用户预测记录"
              hint={`共 ${predictions.length} 条 · 已验证 ${predictionVerified.length} · 一致 ${predictionCorrect.length}`}
            >
              {predictions.length === 0 ? (
                <p className="text-[10px] text-slate-400">本次实验尚未产生预测记录。</p>
              ) : (
                <ol className="space-y-2">
                  {predictions.map((record, index) => {
                    const question = findStressPredictionQuestion(record.questionId)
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
                            {Object.entries(ratios)
                              .map(
                                ([metric, value]) =>
                                  `${metric} ${Number.isFinite(value) ? `×${fixed(value, 3)}` : '—'}`,
                              )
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
              title="六、迁移题作答情况"
              hint={`已答 ${quizAnswered.length} / ${STRESS_QUIZZES.length} · 正确 ${quizCorrect.length}`}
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
                  {STRESS_QUIZZES.map((quiz) => {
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

            <Section title="七、AI 教学记录（预留字段）">
              <p className="rounded-md bg-slate-50 px-2.5 py-2 text-[10px] leading-relaxed text-slate-400">
                本报告不记录在线大模型原文；所有讲解数值均以只读事实表 factId（S-01 … S-09）由求解器回填。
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
