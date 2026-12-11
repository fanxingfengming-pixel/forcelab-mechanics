import { useRef, type ReactNode } from 'react'
import type { AxialInput, AxialResult } from '../types/axial'
import type { DisplayUnits } from '../types/display'
import { AXIAL_PRESET_CASES, type AxialPresetCase } from '../data/axialPresets'
import { cm2ToM2, GPaToPa, kNToN, m2ToCm2, m2ToMm2, mm2ToM2, NToKN, PaToGPa } from '../solver/units'
import { fixed, fmtStrain } from '../lib/format'
import NumberField from './NumberField'

interface AxialControlPanelProps {
  input: AxialInput
  result: AxialResult
  units: DisplayUnits
  activePreset: string | null
  baselineSavedAt: string | null
  canSaveBaseline: boolean
  onPatch: (patch: Partial<AxialInput>) => void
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
  'rounded-md border border-hairline bg-white px-1 py-1 text-[10.5px] text-slate-500 outline-none focus:border-brand'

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

function presetSummary(preset: AxialPresetCase): string {
  const { input } = preset
  return `F = ${input.F >= 0 ? '+' : '−'}${fixed(Math.abs(input.F) / 1e3, 0)} kN · A = ${fixed(input.A * 1e6, 0)} mm²`
}

export default function AxialControlPanel({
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
}: AxialControlPanelProps) {
  const fileRef = useRef<HTMLInputElement>(null)

  const toForce = (v: number) => units.force === 'kN' ? NToKN(v) : v
  const fromForce = (v: number) => units.force === 'kN' ? kNToN(v) : v
  const toModulus = (v: number) => units.modulus === 'GPa' ? PaToGPa(v) : v / 1e6
  const fromModulus = (v: number) => units.modulus === 'GPa' ? GPaToPa(v) : v * 1e6
  const toArea = (v: number) => units.area === 'mm2' ? m2ToMm2(v) : m2ToCm2(v)
  const fromArea = (v: number) => units.area === 'mm2' ? mm2ToM2(v) : cm2ToM2(v)

  const range = {
    L: { min: 0.5, max: 10, step: 0.05 },
    E: units.modulus === 'GPa' ? { min: 10, max: 400, step: 1 } : { min: 1e4, max: 4e5, step: 500 },
    A: units.area === 'mm2' ? { min: 20, max: 6000, step: 10 } : { min: 0.2, max: 60, step: 0.1 },
    F: units.force === 'kN' ? { min: -150, max: 150, step: 1 } : { min: -150e3, max: 150e3, step: 500 },
  }

  const statusMeta =
    result.status === 'valid'
      ? { label: '可计算', cls: 'border-emerald-200 bg-emerald-50 text-emerald-700' }
      : result.status === 'out_of_model_range'
        ? { label: '超出教学阈值', cls: 'border-amber-200 bg-amber-50 text-amber-700' }
        : { label: '输入无效', cls: 'border-rose-200 bg-rose-50 text-rose-700' }

  return (
    <aside className="flex flex-col gap-4 xl:sticky xl:top-[68px] xl:max-h-[calc(100vh-84px)] xl:self-start xl:overflow-y-auto xl:pr-0.5">
      <section className="rounded-xl border border-hairline bg-white p-4 shadow-[0_1px_2px_rgba(15,23,42,0.04)]">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="text-[13px] font-semibold text-ink">控制台</h2>
            <p className="mt-0.5 text-[10.5px] text-slate-400">M2 轴向拉压 · 内部统一 SI</p>
          </div>
          <span className={`rounded-full border px-2 py-0.5 text-[10px] font-medium ${statusMeta.cls}`}>
            {statusMeta.label}
          </span>
        </div>

        <div className="mt-3 space-y-1">
          <div className="flex items-center justify-between px-0.5">
            <span className="text-[11.5px] font-medium text-slate-600">一键预设</span>
            <span className="text-[10px] text-slate-400">L=2 m · A=400 mm²</span>
          </div>
          {AXIAL_PRESET_CASES.map((preset) => (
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
          <Row label="杆长 L" unit={<span className="text-[10.5px] text-slate-400">m</span>} hint="0.5 – 10 m">
            <div className="flex items-center gap-2">
              <input
                type="range"
                className="flex-1 accent-brand"
                min={range.L.min}
                max={range.L.max}
                step={range.L.step}
                value={input.L}
                onChange={(event) => onPatch({ L: Number(event.target.value) })}
                aria-label="杆长 L 滑块"
              />
              <NumberField
                value={input.L}
                decimals={2}
                step={0.1}
                min={0.01}
                ariaLabel="杆长 L (m)"
                onChange={(v) => onPatch({ L: v })}
              />
            </div>
          </Row>

          <Row
            label="截面积 A"
            hint={`A = ${fixed(input.A * 1e6, 0)} mm²`}
            unit={
              <select
                className={selectCls}
                value={units.area}
                onChange={(event) => onUnits({ ...units, area: event.target.value as DisplayUnits['area'] })}
                aria-label="截面积单位"
              >
                <option value="mm2">mm²</option>
                <option value="cm2">cm²</option>
              </select>
            }
          >
            <div className="flex items-center gap-2">
              <input
                type="range"
                className="flex-1 accent-brand"
                min={range.A.min}
                max={range.A.max}
                step={range.A.step}
                value={toArea(input.A)}
                onChange={(event) => onPatch({ A: fromArea(Number(event.target.value)) })}
                aria-label="截面积 A 滑块"
              />
              <NumberField
                value={toArea(input.A)}
                decimals={units.area === 'mm2' ? 0 : 2}
                step={units.area === 'mm2' ? 10 : 0.1}
                min={0.01}
                ariaLabel="截面积 A"
                onChange={(v) => onPatch({ A: fromArea(v) })}
              />
            </div>
          </Row>

          <Row
            label="弹性模量 E"
            hint={`EA = ${fixed((input.E * input.A) / 1e6, 2)} MN`}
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
                min={range.E.min}
                max={range.E.max}
                step={range.E.step}
                value={toModulus(input.E)}
                onChange={(event) => onPatch({ E: fromModulus(Number(event.target.value)) })}
                aria-label="弹性模量 E 滑块"
              />
              <NumberField
                value={toModulus(input.E)}
                decimals={0}
                step={units.modulus === 'GPa' ? 1 : 1000}
                min={1}
                ariaLabel="弹性模量 E"
                onChange={(v) => onPatch({ E: fromModulus(v) })}
              />
            </div>
          </Row>

          <Row
            label="轴向力 F"
            hint="拉正 / 压负"
            unit={
              <select
                className={selectCls}
                value={units.force}
                onChange={(event) => onUnits({ ...units, force: event.target.value as DisplayUnits['force'] })}
                aria-label="轴向力单位"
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
                min={range.F.min}
                max={range.F.max}
                step={range.F.step}
                value={toForce(input.F)}
                onChange={(event) => onPatch({ F: fromForce(Number(event.target.value)) })}
                aria-label="轴向力 F 滑块"
              />
              <NumberField
                value={toForce(input.F)}
                decimals={2}
                step={units.force === 'kN' ? 0.5 : 100}
                ariaLabel="轴向力 F"
                onChange={(v) => onPatch({ F: fromForce(v) })}
              />
            </div>
          </Row>
        </div>

        <button
          type="button"
          onClick={onReset}
          className="mt-4 flex w-full items-center justify-center gap-1.5 rounded-lg border border-hairline py-1.5 text-[11.5px] font-medium text-slate-600 transition-colors hover:border-brand/40 hover:text-brand"
        >
          <span aria-hidden className="text-[13px] leading-none">↺</span>
          恢复默认参数
        </button>

        <div className="mt-3 border-t border-hairline pt-3">
          <div className="flex items-center justify-between">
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
              className="rounded-lg border border-brand/30 bg-brand/[0.04] px-2 py-1.5 text-[10.5px] font-medium text-brand transition-colors hover:bg-brand/[0.08] disabled:cursor-not-allowed disabled:opacity-40"
            >
              保存为对比基准（方案 A）
            </button>
            <button
              type="button"
              onClick={onClearBaseline}
              disabled={!baselineSavedAt}
              className="rounded-lg border border-hairline px-2 py-1.5 text-[10.5px] text-slate-500 transition-colors hover:border-slate-300 hover:text-slate-700 disabled:cursor-not-allowed disabled:opacity-40"
            >
              清除对比
            </button>
          </div>
        </div>
      </section>

      <section className="rounded-xl border border-hairline bg-white p-4 shadow-[0_1px_2px_rgba(15,23,42,0.04)]">
        <h3 className="text-[11.5px] font-semibold text-slate-600">输入检查与适用性</h3>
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
              参数通过校验，结果已更新
            </p>
          )}

          {result.warnings.map((warning) => (
            <div
              key={warning.code}
              className="rounded-md border border-amber-200 bg-amber-50 px-2.5 py-2 text-[11px] leading-relaxed text-amber-800"
            >
              {warning.message}
            </div>
          ))}

          {result.solution && (
            <p className="text-[10.5px] tabular-nums text-slate-400">
              正应变 ε = {fmtStrain(result.solution.strain)} · 教学提示阈值 0.200 %
            </p>
          )}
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
            className="w-full rounded-lg bg-brand px-2.5 py-2 text-[11px] font-medium text-white transition-colors hover:bg-brand-soft"
          >
            生成实验报告预览
          </button>
          <div className="grid grid-cols-2 gap-1.5">
            <button
              type="button"
              onClick={onExport}
              className="rounded-lg border border-hairline py-1.5 text-[10.5px] text-slate-600 transition-colors hover:border-brand/40 hover:text-brand"
            >
              导出 JSON
            </button>
            <button
              type="button"
              onClick={() => fileRef.current?.click()}
              className="rounded-lg border border-hairline py-1.5 text-[10.5px] text-slate-600 transition-colors hover:border-brand/40 hover:text-brand"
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
            最近一次实验状态自动保存至浏览器 localStorage；报告内可一键打印 / 导出 PDF。
          </p>
        </div>
      </section>
    </aside>
  )
}
