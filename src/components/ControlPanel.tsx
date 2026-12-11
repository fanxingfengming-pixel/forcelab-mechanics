import { useRef, type ReactNode } from 'react'
import type { BeamInput, BeamResult, LoadType } from '../types/beam'
import type { DisplayUnits } from '../types/display'
import { PRESET_CASES, type PresetCase } from '../data/presets'
import { cm4ToM4, GPaToPa, kNToN, m4ToCm4, NToKN, PaToGPa } from '../solver/units'
import { fixed, fmtRatio } from '../lib/format'
import NumberField from './NumberField'

interface ControlPanelProps {
  input: BeamInput
  result: BeamResult
  units: DisplayUnits
  activePreset: string | null
  baselineSavedAt: string | null
  canSaveBaseline: boolean
  onPatch: (patch: Partial<BeamInput>) => void
  onLoadType: (type: LoadType) => void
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

function presetSummary(preset: PresetCase): string {
  const { input } = preset
  if (input.loadType === 'point_load') {
    return `P = ${fixed((input.P ?? 0) / 1e3, 0)} kN · a = ${fixed(input.a ?? 0, 2)} m`
  }
  return `q = ${fixed((input.q ?? 0) / 1e3, 1)} kN/m`
}

export default function ControlPanel({
  input,
  result,
  units,
  activePreset,
  baselineSavedAt,
  canSaveBaseline,
  onPatch,
  onLoadType,
  onPreset,
  onReset,
  onUnits,
  onSaveBaseline,
  onClearBaseline,
  onOpenReport,
  onExport,
  onImport,
}: ControlPanelProps) {
  const fileRef = useRef<HTMLInputElement>(null)
  const isPoint = input.loadType === 'point_load'
  const L = input.L

  const toForce = (v: number) => (units.force === 'kN' ? NToKN(v) : v)
  const fromForce = (v: number) => (units.force === 'kN' ? kNToN(v) : v)
  const toModulus = (v: number) => (units.modulus === 'GPa' ? PaToGPa(v) : v / 1e6)
  const fromModulus = (v: number) => (units.modulus === 'GPa' ? GPaToPa(v) : v * 1e6)
  const toInertia = (v: number) => (units.inertia === 'cm4' ? m4ToCm4(v) : v)
  const fromInertia = (v: number) => (units.inertia === 'cm4' ? cm4ToM4(v) : v)

  const range = {
    L: { min: 1, max: 10, step: 0.05 },
    E: units.modulus === 'GPa' ? { min: 10, max: 400, step: 1 } : { min: 1e4, max: 4e5, step: 500 },
    I: units.inertia === 'cm4' ? { min: 100, max: 5000, step: 10 } : { min: 1e-6, max: 5e-5, step: 1e-7 },
    P: units.force === 'kN' ? { min: 0, max: 50, step: 0.1 } : { min: 0, max: 5e4, step: 100 },
    q: units.load === 'kN/m' ? { min: 0, max: 20, step: 0.1 } : { min: 0, max: 2e4, step: 10 },
    a: { min: L * 0.02, max: L * 0.98, step: L / 200 },
  }

  const statusMeta =
    result.status === 'valid'
      ? { label: '可计算', cls: 'border-emerald-200 bg-emerald-50 text-emerald-700' }
      : result.status === 'out_of_model_range'
        ? { label: '超出适用范围', cls: 'border-amber-200 bg-amber-50 text-amber-700' }
        : { label: '输入无效', cls: 'border-rose-200 bg-rose-50 text-rose-700' }

  const setLength = (nextL: number) => {
    if (!Number.isFinite(nextL) || nextL <= 0) return
    if (isPoint) {
      const nextA = Math.min(Math.max(input.a ?? nextL / 2, nextL * 0.02), nextL * 0.98)
      onPatch({ L: nextL, a: nextA })
    } else {
      onPatch({ L: nextL })
    }
  }

  return (
    <aside className="flex flex-col gap-4 xl:sticky xl:top-[68px] xl:max-h-[calc(100vh-84px)] xl:self-start xl:overflow-y-auto xl:pr-0.5">
      <section className="rounded-xl border border-hairline bg-white p-4 shadow-[0_1px_2px_rgba(15,23,42,0.04)]">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="text-[13px] font-semibold text-ink">控制台</h2>
            <p className="mt-0.5 text-[10.5px] text-slate-400">工况与参数 · 内部统一 SI</p>
          </div>
          <span className={`rounded-full border px-2 py-0.5 text-[10px] font-medium ${statusMeta.cls}`}>
            {statusMeta.label}
          </span>
        </div>

        <div className="mt-3 grid grid-cols-2 gap-1 rounded-lg bg-slate-100 p-1">
          {(
            [
              { type: 'point_load' as const, label: '集中力 P' },
              { type: 'uniform_load' as const, label: '均布荷载 q' },
            ]
          ).map((item) => (
            <button
              key={item.type}
              type="button"
              onClick={() => onLoadType(item.type)}
              className={[
                'rounded-md px-2 py-1.5 text-[11.5px] font-medium transition-colors',
                input.loadType === item.type
                  ? 'bg-white text-brand shadow-sm'
                  : 'text-slate-500 hover:text-slate-700',
              ].join(' ')}
            >
              {item.label}
            </button>
          ))}
        </div>

        <div className="mt-3 space-y-1">
          <div className="flex items-center justify-between px-0.5">
            <span className="text-[11.5px] font-medium text-slate-600">一键预设</span>
            <span className="text-[10px] text-slate-400">L=4 m · E=200 GPa · I=8e-6 m⁴</span>
          </div>
          {PRESET_CASES.map((preset) => (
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
          <Row label="跨长 L" unit={<span className="text-[10.5px] text-slate-400">m</span>} hint="1 – 10 m">
            <div className="flex items-center gap-2">
              <input
                type="range"
                className="flex-1 accent-brand"
                min={range.L.min}
                max={range.L.max}
                step={range.L.step}
                value={L}
                onChange={(event) => setLength(Number(event.target.value))}
                aria-label="跨长 L 滑块"
              />
              <NumberField
                value={L}
                decimals={2}
                step={0.1}
                min={0.1}
                ariaLabel="跨长 L (m)"
                onChange={setLength}
              />
            </div>
          </Row>

          <Row
            label="弹性模量 E"
            hint={`EI = ${fixed((input.E * input.I) / 1e3, 1)} kN·m²`}
            unit={
              <select
                className={selectCls}
                value={units.modulus}
                onChange={(event) =>
                  onUnits({ ...units, modulus: event.target.value as DisplayUnits['modulus'] })
                }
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
                decimals={units.modulus === 'GPa' ? 0 : 0}
                step={units.modulus === 'GPa' ? 1 : 1000}
                min={1}
                ariaLabel="弹性模量 E"
                onChange={(v) => onPatch({ E: fromModulus(v) })}
              />
            </div>
          </Row>

          <Row
            label="截面惯性矩 I"
            unit={
              <select
                className={selectCls}
                value={units.inertia}
                onChange={(event) =>
                  onUnits({ ...units, inertia: event.target.value as DisplayUnits['inertia'] })
                }
                aria-label="惯性矩单位"
              >
                <option value="cm4">cm⁴</option>
                <option value="m4">m⁴</option>
              </select>
            }
          >
            <div className="flex items-center gap-2">
              <input
                type="range"
                className="flex-1 accent-brand"
                min={range.I.min}
                max={range.I.max}
                step={range.I.step}
                value={toInertia(input.I)}
                onChange={(event) => onPatch({ I: fromInertia(Number(event.target.value)) })}
                aria-label="截面惯性矩 I 滑块"
              />
              <NumberField
                value={toInertia(input.I)}
                decimals={units.inertia === 'cm4' ? 0 : 7}
                step={units.inertia === 'cm4' ? 10 : 1e-6}
                min={0}
                ariaLabel="截面惯性矩 I"
                onChange={(v) => onPatch({ I: fromInertia(v) })}
              />
            </div>
          </Row>

          {isPoint ? (
            <>
              <Row
                label="集中力 P"
                hint={`b = ${fixed(L - (input.a ?? 0), 3)} m`}
                unit={
                  <select
                    className={selectCls}
                    value={units.force}
                    onChange={(event) =>
                      onUnits({ ...units, force: event.target.value as DisplayUnits['force'] })
                    }
                    aria-label="集中力单位"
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
                    min={range.P.min}
                    max={range.P.max}
                    step={range.P.step}
                    value={toForce(input.P ?? 0)}
                    onChange={(event) => onPatch({ P: fromForce(Number(event.target.value)) })}
                    aria-label="集中力 P 滑块"
                  />
                  <NumberField
                    value={toForce(input.P ?? 0)}
                    decimals={2}
                    step={units.force === 'kN' ? 0.1 : 100}
                    min={0}
                    ariaLabel="集中力 P"
                    onChange={(v) => onPatch({ P: fromForce(v) })}
                  />
                </div>
              </Row>

              <Row label="荷载位置 a" hint={`0 < a < ${fixed(L, 3)} m`} unit={<span className="text-[10.5px] text-slate-400">m</span>}>
                <div className="flex items-center gap-2">
                  <input
                    type="range"
                    className="flex-1 accent-brand"
                    min={range.a.min}
                    max={range.a.max}
                    step={range.a.step}
                    value={Math.min(Math.max(input.a ?? 0, range.a.min), range.a.max)}
                    onChange={(event) => onPatch({ a: Number(event.target.value) })}
                    aria-label="荷载位置 a 滑块"
                  />
                  <NumberField
                    value={input.a ?? 0}
                    decimals={3}
                    step={0.01}
                    min={0}
                    ariaLabel="荷载位置 a (m)"
                    onChange={(v) => onPatch({ a: v })}
                  />
                </div>
              </Row>
            </>
          ) : (
            <Row
              label="均布荷载 q"
              hint={`总荷载 = ${fixed(((input.q ?? 0) * L) / 1e3, 2)} kN`}
              unit={
                <select
                  className={selectCls}
                  value={units.load}
                  onChange={(event) =>
                    onUnits({ ...units, load: event.target.value as DisplayUnits['load'] })
                  }
                  aria-label="均布荷载单位"
                >
                  <option value="kN/m">kN/m</option>
                  <option value="N/m">N/m</option>
                </select>
              }
            >
              <div className="flex items-center gap-2">
                <input
                  type="range"
                  className="flex-1 accent-brand"
                  min={range.q.min}
                  max={range.q.max}
                  step={range.q.step}
                  value={units.load === 'kN/m' ? (input.q ?? 0) / 1e3 : (input.q ?? 0)}
                  onChange={(event) => {
                    const v = Number(event.target.value)
                    onPatch({ q: units.load === 'kN/m' ? kNToN(v) : v })
                  }}
                  aria-label="均布荷载 q 滑块"
                />
                <NumberField
                  value={units.load === 'kN/m' ? (input.q ?? 0) / 1e3 : (input.q ?? 0)}
                  decimals={2}
                  step={units.load === 'kN/m' ? 0.1 : 100}
                  min={0}
                  ariaLabel="均布荷载 q"
                  onChange={(v) => onPatch({ q: units.load === 'kN/m' ? kNToN(v) : v })}
                />
              </div>
            </Row>
          )}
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
              {baselineSavedAt ? `方案 A 保存于 ${new Date(baselineSavedAt).toLocaleTimeString('zh-CN', { hour12: false })}` : '未保存基准'}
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
              挠跨比 δ_max/L = {fmtRatio(result.solution.deflectionRatio)} · 阈值 1.000 %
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
