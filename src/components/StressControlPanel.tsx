import { useRef, type ReactNode } from 'react'
import type { StressInput, StressResult } from '../types/stress'
import type { DisplayUnits } from '../types/display'
import {
  STRESS_MATERIALS,
  STRESS_PRESET_CASES,
  type StressPresetCase,
} from '../data/stressPresets'
import { fixed } from '../lib/format'
import NumberField from './NumberField'

interface StressControlPanelProps {
  input: StressInput
  result: StressResult
  units: DisplayUnits
  activePreset: string | null
  baselineSavedAt: string | null
  canSaveBaseline: boolean
  onPatch: (patch: Partial<StressInput>) => void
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

function presetSummary(preset: StressPresetCase): string {
  const { input } = preset
  return `b = ${fixed(input.b * 1e3, 0)} · h = ${fixed(input.h * 1e3, 0)} mm · N = ${fixed(input.N / 1e3, 0)} kN · M = ${fixed(input.M / 1e3, 1)} kN·m`
}

export default function StressControlPanel({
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
}: StressControlPanelProps) {
  const fileRef = useRef<HTMLInputElement>(null)
  const toForce = (value: number) => (units.force === 'kN' ? value / 1e3 : value)
  const fromForce = (value: number) => (units.force === 'kN' ? value * 1e3 : value)
  const toMoment = (value: number) => (units.torque === 'kN·m' ? value / 1e3 : value)
  const fromMoment = (value: number) => (units.torque === 'kN·m' ? value * 1e3 : value)
  const statusMeta =
    result.status === 'valid'
      ? { label: '可计算', cls: 'border-emerald-200 bg-emerald-50 text-emerald-700' }
      : { label: '输入无效', cls: 'border-rose-200 bg-rose-50 text-rose-700' }
  const activeMaterial = STRESS_MATERIALS.find((material) => material.sigmaAllow === input.sigmaAllow)

  return (
    <aside className="flex flex-col gap-4 xl:sticky xl:top-[68px] xl:max-h-[calc(100vh-84px)] xl:self-start xl:overflow-y-auto xl:pr-0.5">
      <section className="rounded-xl border border-hairline bg-white p-4 shadow-[0_1px_2px_rgba(15,23,42,0.04)]">
        <div className="flex items-center justify-between gap-2">
          <div>
            <h2 className="text-[13px] font-semibold text-ink">控制台</h2>
            <p className="mt-0.5 text-[10.5px] text-slate-400">M5 应力与强度 · 内部统一 SI</p>
          </div>
          <span className={`rounded-full border px-2 py-0.5 text-[10px] font-medium ${statusMeta.cls}`}>
            {statusMeta.label}
          </span>
        </div>

        <div className="mt-3 space-y-1">
          <div className="flex items-center justify-between px-0.5">
            <span className="text-[11.5px] font-medium text-slate-600">一键预设</span>
            <span className="text-[10px] text-slate-400">b=60 mm · h=120 mm · [σ]=160 MPa</span>
          </div>
          {STRESS_PRESET_CASES.map((preset) => (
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
          <Row
            label="截面宽度 b"
            unit={<span className="text-[10.5px] text-slate-400">mm</span>}
            hint={result.solution ? `A = ${fixed(result.solution.area * 1e6, 1)} mm²` : '矩形截面'}
          >
            <div className="flex items-center gap-2">
              <input
                type="range"
                className="flex-1 accent-brand"
                min={10}
                max={300}
                step={1}
                value={input.b * 1e3}
                onChange={(event) => onPatch({ b: Number(event.target.value) / 1e3 })}
                aria-label="截面宽度 b 滑块"
              />
              <NumberField
                value={input.b * 1e3}
                decimals={1}
                step={1}
                min={1}
                ariaLabel="截面宽度 b (mm)"
                onChange={(value) => onPatch({ b: value / 1e3 })}
              />
            </div>
          </Row>

          <Row
            label="截面高度 h"
            unit={<span className="text-[10.5px] text-slate-400">mm</span>}
            hint={result.solution ? `Wz = ${fixed(result.solution.sectionModulus * 1e6, 1)} cm³` : '竖放承弯'}
          >
            <div className="flex items-center gap-2">
              <input
                type="range"
                className="flex-1 accent-brand"
                min={10}
                max={600}
                step={1}
                value={input.h * 1e3}
                onChange={(event) => onPatch({ h: Number(event.target.value) / 1e3 })}
                aria-label="截面高度 h 滑块"
              />
              <NumberField
                value={input.h * 1e3}
                decimals={1}
                step={1}
                min={1}
                ariaLabel="截面高度 h (mm)"
                onChange={(value) => onPatch({ h: value / 1e3 })}
              />
            </div>
          </Row>

          <Row
            label="轴向力 N"
            hint="拉 + / 压 −"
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
                min={units.force === 'kN' ? -500 : -500000}
                max={units.force === 'kN' ? 500 : 500000}
                step={units.force === 'kN' ? 2 : 2000}
                value={toForce(input.N)}
                onChange={(event) => onPatch({ N: fromForce(Number(event.target.value)) })}
                aria-label="轴向力 N 滑块"
              />
              <NumberField
                value={toForce(input.N)}
                decimals={units.force === 'kN' ? 2 : 0}
                step={units.force === 'kN' ? 2 : 2000}
                ariaLabel="轴向力 N（拉正压负）"
                onChange={(value) => onPatch({ N: fromForce(value) })}
              />
            </div>
          </Row>

          <Row
            label="弯矩 M"
            hint="正弯矩下缘受拉"
            unit={
              <select
                className={selectCls}
                value={units.torque}
                onChange={(event) => onUnits({ ...units, torque: event.target.value as DisplayUnits['torque'] })}
                aria-label="弯矩单位"
              >
                <option value="kN·m">kN·m</option>
                <option value="N·m">N·m</option>
              </select>
            }
          >
            <div className="flex items-center gap-2">
              <input
                type="range"
                className="flex-1 accent-brand"
                min={units.torque === 'kN·m' ? -30 : -30000}
                max={units.torque === 'kN·m' ? 30 : 30000}
                step={units.torque === 'kN·m' ? 0.2 : 200}
                value={toMoment(input.M)}
                onChange={(event) => onPatch({ M: fromMoment(Number(event.target.value)) })}
                aria-label="弯矩 M 滑块"
              />
              <NumberField
                value={toMoment(input.M)}
                decimals={units.torque === 'kN·m' ? 2 : 0}
                step={units.torque === 'kN·m' ? 0.2 : 200}
                ariaLabel="弯矩 M"
                onChange={(value) => onPatch({ M: fromMoment(value) })}
              />
            </div>
          </Row>

          <Row
            label="教学参考许用应力 [σ]"
            hint="仅教学参考"
            unit={<span className="text-[10.5px] text-slate-400">MPa</span>}
          >
            <div className="flex items-center gap-2">
              <select
                className={`${selectCls} shrink-0`}
                value={activeMaterial?.id ?? 'custom'}
                onChange={(event) => {
                  const material = STRESS_MATERIALS.find((item) => item.id === event.target.value)
                  if (material) onPatch({ sigmaAllow: material.sigmaAllow })
                }}
                aria-label="参考材料选择"
              >
                {STRESS_MATERIALS.map((material) => (
                  <option key={material.id} value={material.id}>
                    {material.name}
                  </option>
                ))}
                {!activeMaterial && <option value="custom">自定义</option>}
              </select>
              <NumberField
                value={input.sigmaAllow / 1e6}
                decimals={1}
                step={5}
                min={1}
                ariaLabel="教学参考许用应力 (MPa)"
                onChange={(value) => onPatch({ sigmaAllow: value * 1e6 })}
              />
            </div>
          </Row>
        </div>

        <button
          type="button"
          onClick={onReset}
          className="mt-4 w-full rounded-lg border border-hairline py-1.5 text-[11.5px] font-medium text-slate-600 transition-colors hover:border-brand/40 hover:text-brand"
        >
          ↺ 恢复 S01 默认参数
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
              参数通过校验，应力叠加解已更新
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
            矩形截面拉弯组合线弹性模型；不计算剪应力、翘曲与屈曲效应。许用应力为教学参考值，不构成工程规范验算或合格证。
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
            当前模块状态自动保存；报告支持打印 / 导出 PDF，JSON 可完整恢复 M5 工况与记录。
          </p>
        </div>
      </section>
    </aside>
  )
}
