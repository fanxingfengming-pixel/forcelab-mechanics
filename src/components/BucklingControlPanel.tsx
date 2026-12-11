import { useRef, type ReactNode } from 'react'
import type { BucklingInput, BucklingResult, BucklingSupportType } from '../types/buckling'
import type { DisplayUnits } from '../types/display'
import {
  BUCKLING_PRESET_CASES,
  BUCKLING_SUPPORT_LABELS,
  type BucklingPresetCase,
} from '../data/bucklingPresets'
import { fixed } from '../lib/format'
import { BUCKLING_LENGTH_FACTORS } from '../solver/buckling'
import NumberField from './NumberField'

interface BucklingControlPanelProps {
  input: BucklingInput
  result: BucklingResult
  units: DisplayUnits
  activePreset: string | null
  baselineSavedAt: string | null
  canSaveBaseline: boolean
  onPatch: (patch: Partial<BucklingInput>) => void
  onPreset: (id: string) => void
  onReset: () => void
  onUnits: (units: DisplayUnits) => void
  onSaveBaseline: () => void
  onClearBaseline: () => void
  onOpenReport: () => void
  onExport: () => void
  onImport: (text: string) => void
}

const selectCls =
  'rounded-md border border-hairline bg-white px-1.5 py-1 text-[10.5px] text-slate-600 outline-none focus:border-brand'

function Row({ label, unit, hint, children }: { label: string; unit?: ReactNode; hint?: string; children: ReactNode }) {
  return (
    <div className="space-y-1.5">
      <div className="flex items-baseline justify-between gap-2">
        <span className="text-[11.5px] font-medium text-slate-600">{label}</span>
        <span className="flex items-center gap-1.5">
          {hint && <span className="text-[10px] tabular-nums text-slate-400">{hint}</span>}
          {unit}
        </span>
      </div>
      {children}
    </div>
  )
}

function presetSummary(preset: BucklingPresetCase): string {
  const { input } = preset
  return `μ = ${fixed(BUCKLING_LENGTH_FACTORS[input.supportType], 1)} · L = ${fixed(input.L, 1)} m · P = ${fixed(input.P / 1e3, 0)} kN`
}

export default function BucklingControlPanel({
  input,
  result,
  units,
  activePreset,
  baselineSavedAt,
  canSaveBaseline,
  onPatch,
  onPreset,
  onReset,
  onUnits,
  onSaveBaseline,
  onClearBaseline,
  onOpenReport,
  onExport,
  onImport,
}: BucklingControlPanelProps) {
  const fileRef = useRef<HTMLInputElement>(null)
  const toForce = (value: number) => (units.force === 'kN' ? value / 1e3 : value)
  const fromForce = (value: number) => (units.force === 'kN' ? value * 1e3 : value)
  const statusMeta =
    result.status === 'valid'
      ? { label: '可计算', cls: 'border-emerald-200 bg-emerald-50 text-emerald-700' }
      : result.status === 'out_of_model_range'
        ? { label: '适用性警示', cls: 'border-amber-200 bg-amber-50 text-amber-700' }
        : { label: '输入无效', cls: 'border-rose-200 bg-rose-50 text-rose-700' }

  return (
    <aside className="flex flex-col gap-4 xl:sticky xl:top-[68px] xl:max-h-[calc(100vh-84px)] xl:self-start xl:overflow-y-auto xl:pr-0.5">
      <section className="rounded-xl border border-hairline bg-white p-4 shadow-[0_1px_2px_rgba(15,23,42,0.04)]">
        <div className="flex items-center justify-between gap-2">
          <div>
            <h2 className="text-[13px] font-semibold text-ink">控制台</h2>
            <p className="mt-0.5 text-[10.5px] text-slate-400">M6 压杆稳定 · 内部统一 SI</p>
          </div>
          <span className={`rounded-full border px-2 py-0.5 text-[10px] font-medium ${statusMeta.cls}`}>
            {statusMeta.label}
          </span>
        </div>

        <div className="mt-3 space-y-1">
          <div className="flex items-center justify-between px-0.5">
            <span className="text-[11.5px] font-medium text-slate-600">一键预设</span>
            <span className="text-[10px] text-slate-400">d=40 mm · E=200 GPa</span>
          </div>
          {BUCKLING_PRESET_CASES.map((preset) => (
            <button
              key={preset.id}
              type="button"
              onClick={() => onPreset(preset.id)}
              className={[
                'flex w-full items-center gap-2 rounded-lg border px-2.5 py-1.5 text-left transition-colors',
                activePreset === preset.id
                  ? 'border-brand/30 bg-brand/[0.04]'
                  : 'border-transparent hover:border-hairline hover:bg-slate-50',
              ].join(' ')}
            >
              <span
                className={[
                  'rounded px-1.5 py-0.5 text-[10px] font-semibold tabular-nums',
                  activePreset === preset.id ? 'bg-brand text-white' : 'bg-slate-100 text-slate-500',
                ].join(' ')}
              >
                {preset.id}
              </span>
              <span className="min-w-0 flex-1">
                <span className="block text-[11.5px] font-medium text-slate-700">{preset.title}</span>
                <span className="block text-[10px] tabular-nums text-slate-400">{presetSummary(preset)}</span>
              </span>
            </button>
          ))}
        </div>

        <div className="mt-4 space-y-3.5 border-t border-hairline pt-3.5">
          <Row label="端部约束" hint="长度因数 μ">
            <select
              className={`${selectCls} w-full`}
              value={input.supportType}
              onChange={(event) => onPatch({ supportType: event.target.value as BucklingSupportType })}
              aria-label="压杆端部约束"
            >
              {(Object.keys(BUCKLING_SUPPORT_LABELS) as BucklingSupportType[]).map((supportType) => (
                <option key={supportType} value={supportType}>
                  {BUCKLING_SUPPORT_LABELS[supportType]}
                </option>
              ))}
            </select>
          </Row>

          <Row label="杆长 L" unit={<span className="text-[10.5px] text-slate-400">m</span>} hint="0.3 – 6 m">
            <div className="flex items-center gap-2">
              <input
                type="range"
                className="flex-1 accent-brand"
                min={0.3}
                max={6}
                step={0.05}
                value={input.L}
                onChange={(event) => onPatch({ L: Number(event.target.value) })}
                aria-label="压杆杆长 L 滑块"
              />
              <NumberField
                value={input.L}
                decimals={2}
                step={0.1}
                min={0.01}
                ariaLabel="压杆杆长 L (m)"
                onChange={(value) => onPatch({ L: value })}
              />
            </div>
          </Row>

          <Row
            label="圆截面直径 d"
            unit={<span className="text-[10.5px] text-slate-400">mm</span>}
            hint={result.solution ? `i = ${fixed(result.solution.radiusOfGyration * 1e3, 2)} mm` : '实心圆截面'}
          >
            <div className="flex items-center gap-2">
              <input
                type="range"
                className="flex-1 accent-brand"
                min={10}
                max={100}
                step={1}
                value={input.d * 1e3}
                onChange={(event) => onPatch({ d: Number(event.target.value) / 1e3 })}
                aria-label="圆截面直径 d 滑块"
              />
              <NumberField
                value={input.d * 1e3}
                decimals={1}
                step={1}
                min={0.1}
                ariaLabel="圆截面直径 d (mm)"
                onChange={(value) => onPatch({ d: value / 1e3 })}
              />
            </div>
          </Row>

          <Row
            label="弹性模量 E"
            hint="材料参数"
            unit={
              <select
                className={selectCls}
                value={units.modulus}
                onChange={(event) => onUnits({ ...units, modulus: event.target.value as DisplayUnits['modulus'] })}
                aria-label="弹性模量单位"
              >
                <option value="GPa">GPa</option>
                <option value="MPa">MPa</option>
              </select>
            }
          >
            <div className="flex items-center gap-2">
              <input
                type="range"
                className="flex-1 accent-brand"
                min={units.modulus === 'GPa' ? 20 : 20000}
                max={units.modulus === 'GPa' ? 220 : 220000}
                step={units.modulus === 'GPa' ? 1 : 1000}
                value={units.modulus === 'GPa' ? input.E / 1e9 : input.E / 1e6}
                onChange={(event) =>
                  onPatch({ E: Number(event.target.value) * (units.modulus === 'GPa' ? 1e9 : 1e6) })
                }
                aria-label="弹性模量 E 滑块"
              />
              <NumberField
                value={units.modulus === 'GPa' ? input.E / 1e9 : input.E / 1e6}
                decimals={units.modulus === 'GPa' ? 1 : 0}
                step={units.modulus === 'GPa' ? 1 : 1000}
                min={1}
                ariaLabel="弹性模量 E"
                onChange={(value) => onPatch({ E: value * (units.modulus === 'GPa' ? 1e9 : 1e6) })}
              />
            </div>
          </Row>

          <Row
            label="轴向压力 P"
            hint={result.solution ? `n_st = ${Number.isFinite(result.solution.safetyFactor) ? fixed(result.solution.safetyFactor, 3) : '∞'}` : '非负'}
            unit={
              <select
                className={selectCls}
                value={units.force}
                onChange={(event) => onUnits({ ...units, force: event.target.value as DisplayUnits['force'] })}
                aria-label="轴向压力单位"
              >
                <option value="kN">kN</option>
                <option value="N">N</option>
              </select>
            }
          >
            <div className="flex items-center gap-2">
              <input
                type="range"
                className="flex-1 accent-brand"
                min={0}
                max={units.force === 'kN' ? 120 : 120000}
                step={units.force === 'kN' ? 1 : 1000}
                value={toForce(input.P)}
                onChange={(event) => onPatch({ P: fromForce(Number(event.target.value)) })}
                aria-label="轴向压力 P 滑块"
              />
              <NumberField
                value={toForce(input.P)}
                decimals={units.force === 'kN' ? 2 : 0}
                step={units.force === 'kN' ? 1 : 1000}
                min={0}
                ariaLabel="轴向压力 P"
                onChange={(value) => onPatch({ P: fromForce(value) })}
              />
            </div>
          </Row>
        </div>

        <button
          type="button"
          onClick={onReset}
          className="mt-4 w-full rounded-lg border border-hairline py-1.5 text-[11.5px] font-medium text-slate-600 transition-colors hover:border-brand/40 hover:text-brand"
        >
          ↺ 恢复 K01 默认参数
        </button>

        <div className="mt-3 border-t border-hairline pt-3">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] font-medium text-slate-500">方案对比</span>
            <span className="text-[9.5px] text-slate-400">
              {baselineSavedAt
                ? `方案 A 保存于 ${new Date(baselineSavedAt).toLocaleTimeString('zh-CN', { hour12: false })}`
                : '未保存基准'}
            </span>
          </div>
          <div className="mt-1.5 grid grid-cols-2 gap-1.5">
            <button
              type="button"
              onClick={onSaveBaseline}
              disabled={!canSaveBaseline}
              className="rounded-lg border border-brand/30 bg-brand/[0.04] px-2 py-1.5 text-[10.5px] font-medium text-brand hover:bg-brand/[0.08] disabled:cursor-not-allowed disabled:opacity-40"
            >
              保存为对比基准（方案 A）
            </button>
            <button
              type="button"
              onClick={onClearBaseline}
              disabled={!baselineSavedAt}
              className="rounded-lg border border-hairline px-2 py-1.5 text-[10.5px] text-slate-500 hover:border-slate-300 disabled:cursor-not-allowed disabled:opacity-40"
            >
              清除对比
            </button>
          </div>
        </div>
      </section>

      <section className="rounded-xl border border-hairline bg-white p-4 shadow-[0_1px_2px_rgba(15,23,42,0.04)]">
        <h3 className="text-[11.5px] font-semibold text-slate-600">输入检查与模型边界</h3>
        <div className="mt-2 space-y-2">
          {result.status === 'invalid' ? (
            result.errors.map((error) => (
              <p key={error} className="rounded-md bg-rose-50 px-2.5 py-2 text-[11px] leading-relaxed text-rose-700">
                {error}
              </p>
            ))
          ) : (
            <p className="flex items-center gap-1.5 text-[11px] text-emerald-700">
              <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
              参数通过校验，欧拉解已更新
            </p>
          )}
          {result.warnings.map((warning) => (
            <p
              key={warning.code}
              className="rounded-md border border-amber-200 bg-amber-50 px-2.5 py-2 text-[11px] leading-relaxed text-amber-800"
            >
              {warning.message}
            </p>
          ))}
          <p className="text-[10px] leading-relaxed text-slate-400">
            理想轴心受压细长杆模型；不模拟初始缺陷、材料塑性或后屈曲行为，不构成工程规范验算。
          </p>
        </div>
      </section>

      <section className="rounded-xl border border-hairline bg-white p-4 shadow-[0_1px_2px_rgba(15,23,42,0.04)]">
        <div className="flex items-center justify-between">
          <h3 className="text-[11.5px] font-semibold text-slate-600">实验记录与导出</h3>
          <span className="text-[9px] text-slate-400">自动保存</span>
        </div>
        <div className="mt-2 space-y-1.5">
          <button
            type="button"
            onClick={onOpenReport}
            className="w-full rounded-lg bg-brand px-2.5 py-2 text-[11px] font-medium text-white hover:bg-brand-soft"
          >
            生成实验报告预览
          </button>
          <div className="grid grid-cols-2 gap-1.5">
            <button
              type="button"
              onClick={onExport}
              className="rounded-lg border border-hairline py-1.5 text-[10.5px] text-slate-600 hover:border-brand/40 hover:text-brand"
            >
              导出 JSON
            </button>
            <button
              type="button"
              onClick={() => fileRef.current?.click()}
              className="rounded-lg border border-hairline py-1.5 text-[10.5px] text-slate-600 hover:border-brand/40 hover:text-brand"
            >
              导入 JSON
            </button>
          </div>
          <input
            ref={fileRef}
            type="file"
            accept=".json,application/json"
            className="hidden"
            onChange={(event) => {
              const file = event.target.files?.[0]
              if (!file) return
              const reader = new FileReader()
              reader.onload = () => onImport(String(reader.result ?? ''))
              reader.readAsText(file)
              event.target.value = ''
            }}
          />
          <p className="text-[9.5px] leading-relaxed text-slate-400">
            当前模块状态自动保存；报告支持打印 / 导出 PDF，JSON 可完整恢复 M6 工况与记录。
          </p>
        </div>
      </section>
    </aside>
  )
}
