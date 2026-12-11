import { useRef, useState, type ReactNode } from 'react'
import type { BucklingInput, BucklingSolution } from '../types/buckling'
import type { DisplayUnits } from '../types/display'
import type { PredictionRecord, QuizAnswers } from '../types/experiment'
import { BUCKLING_SUPPORT_LABELS } from '../data/bucklingPresets'
import { BUCKLING_FORMULAS, BUCKLING_MODEL_INFO } from '../data/bucklingModel'
import { findBucklingPredictionQuestion } from '../data/bucklingPredictions'
import { BUCKLING_QUIZZES } from '../data/bucklingQuizzes'
import { fixed, fmtStress } from '../lib/format'

interface BucklingReportModalProps {
  generatedAt: string
  moduleId: string
  input: BucklingInput
  solution: BucklingSolution
  units: DisplayUnits
  baseline: { input: BucklingInput; solution: BucklingSolution; savedAt: string } | null
  predictions: PredictionRecord<BucklingInput>[]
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

function formatInputValue(input: BucklingInput, units: DisplayUnits) {
  return [
    {
      label: '支撑类型',
      value: BUCKLING_SUPPORT_LABELS[input.supportType],
      note: input.supportType,
    },
    { label: '杆长 L', value: `${fixed(input.L, 3)} m` },
    {
      label: '实心圆截面直径 d',
      value: `${fixed(input.d * 1e3, 2)} mm`,
      note: `${input.d.toExponential(3)} m`,
    },
    {
      label: '弹性模量 E',
      value: units.modulus === 'GPa' ? `${fixed(input.E / 1e9, 1)} GPa` : `${fixed(input.E / 1e6, 0)} MPa`,
      note: `${input.E.toExponential(3)} Pa`,
    },
    {
      label: '轴向压力 P',
      value: formatForce(input.P, units),
      note: '理想轴心受压',
    },
  ]
}

function inputSummary(input: BucklingInput, units: DisplayUnits): string {
  const modulus = units.modulus === 'GPa' ? `${fixed(input.E / 1e9, 0)} GPa` : `${fixed(input.E / 1e6, 0)} MPa`
  return `${BUCKLING_SUPPORT_LABELS[input.supportType]} · L=${fixed(input.L, 2)} m · d=${fixed(
    input.d * 1e3,
    1,
  )} mm · E=${modulus} · P=${formatForce(input.P, units, units.force === 'kN' ? 2 : 0)}`
}

function formatSafetyFactor(value: number): string {
  if (value === Number.POSITIVE_INFINITY) return '∞'
  return Number.isFinite(value) ? fixed(value, 3) : '—'
}

const statusText: Record<PredictionRecord['status'], string> = {
  open: '未验证',
  verified: '已验证',
  skipped: '已跳过',
}

export default function BucklingReportModal({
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
}: BucklingReportModalProps) {
  const fileRef = useRef<HTMLInputElement>(null)
  const [importError, setImportError] = useState<string | null>(null)

  const metrics: Array<{
    id: string
    label: string
    pick: (s: BucklingSolution) => number
    fmt: (v: number) => string
  }> = [
    {
      id: 'K-01',
      label: '截面积 A',
      pick: (s) => s.area,
      fmt: (v) =>
        units.area === 'mm2' ? `${fixed(v * 1e6, 3)} mm²` : `${fixed(v * 1e4, 4)} cm²`,
    },
    {
      id: 'K-02',
      label: '截面惯性矩 I',
      pick: (s) => s.momentOfInertia,
      fmt: (v) => (units.inertia === 'cm4' ? `${fixed(v * 1e8, 3)} cm⁴` : `${fixed(v, 9)} m⁴`),
    },
    {
      id: 'K-03',
      label: '计算长度 l_e',
      pick: (s) => s.effectiveLength,
      fmt: (v) => `${fixed(v, 4)} m`,
    },
    { id: 'K-04', label: '柔度 λ', pick: (s) => s.slenderness, fmt: (v) => fixed(v, 2) },
    {
      id: 'K-05',
      label: '欧拉临界力 P_cr',
      pick: (s) => s.criticalLoad,
      fmt: (v) => formatForce(v, units),
    },
    {
      id: 'K-06',
      label: '欧拉临界应力 σ_cr',
      pick: (s) => s.criticalStress,
      fmt: (v) => fmtStress(v),
    },
    {
      id: 'K-07',
      label: '当前名义压应力 σ',
      pick: (s) => s.actualStress,
      fmt: (v) => fmtStress(v),
    },
    {
      id: 'SF',
      label: '安全系数 n = P_cr / P',
      pick: (s) => s.safetyFactor,
      fmt: formatSafetyFactor,
    },
  ]

  const quizAnswered = BUCKLING_QUIZZES.filter((quiz) => quizAnswers[quiz.id] != null)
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
                <p className="mt-1 text-[10.5px] text-slate-500">理想轴心受压直杆欧拉屈曲 · 交互探究记录</p>
              </div>
              <div className="text-right text-[10px] leading-relaxed text-slate-500">
                <div>实验时间：{generatedAt}</div>
                <div>模块：{moduleId} · buckling</div>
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

            <Section title="二、模型假设、公式与边界" hint={BUCKLING_MODEL_INFO.version}>
              <p className="text-[10px] leading-relaxed text-slate-500">
                模型：{BUCKLING_MODEL_INFO.title}；求解器：{BUCKLING_MODEL_INFO.solverPath}。
              </p>
              <ul className="mt-1.5 list-disc space-y-0.5 pl-4 text-[10px] leading-relaxed text-slate-600">
                {BUCKLING_MODEL_INFO.assumptions.map((item) => (
                  <li key={item}>{item}</li>
                ))}
              </ul>
              <div className="mt-2 grid grid-cols-1 gap-x-4 gap-y-0.5 sm:grid-cols-2">
                {BUCKLING_FORMULAS.map((formula) => (
                  <p key={formula.id} className="text-[9.5px] leading-relaxed text-slate-500">
                    <span className="font-semibold text-slate-600">{formula.id}</span> {formula.text}
                  </p>
                ))}
              </div>
              <p className="mt-2 rounded-md bg-slate-50 px-2.5 py-2 text-[9.5px] leading-relaxed text-slate-500">
                模型边界：结果用于理想欧拉压杆的教学分析，不替代工程规范稳定验算；柔度 λ ≥ 100
                时按细长杆解释，λ &lt; 100 时须保留下方教学适用性提示。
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
                长度系数 μ = {fixed(solution.effectiveLengthFactor, 3)}；回转半径 i ={' '}
                {fixed(solution.radiusOfGyration * 1e3, 3)} mm。P = 0 时安全系数按求解器定义显示为 ∞。
              </p>
            </Section>

            <Section title="四、稳定状态与教学适用性">
              <div
                className={[
                  'rounded-md border px-2.5 py-2 text-[10px] leading-relaxed',
                  solution.stability === 'stable'
                    ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
                    : 'border-rose-200 bg-rose-50 text-rose-800',
                ].join(' ')}
              >
                <span className="font-semibold">稳定状态：</span>
                {solution.stability === 'stable'
                  ? '稳定（P < P_cr）'
                  : '达到或超过欧拉临界状态（P ≥ P_cr）'}
                <span className="ml-2">安全系数 n = {formatSafetyFactor(solution.safetyFactor)}</span>
              </div>
              {solution.slenderness < 100 && (
                <p className="mt-2 rounded-md border border-amber-200 bg-amber-50 px-2.5 py-2 text-[10px] leading-relaxed text-amber-800">
                  教学适用性提示：当前柔度 λ = {fixed(solution.slenderness, 3)} &lt; 100，不属于细长压杆，欧拉公式可能高估临界力；以上数值不构成工程规范验算结论。
                </p>
              )}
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
                    const question = findBucklingPredictionQuestion(record.questionId)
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
              hint={`已答 ${quizAnswered.length} / ${BUCKLING_QUIZZES.length} · 正确 ${quizCorrect.length}`}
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
                  {BUCKLING_QUIZZES.map((quiz) => {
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
                本报告不记录在线大模型原文；所有讲解数值均以只读事实表 factId（K-01 … K-07）由求解器回填。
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
