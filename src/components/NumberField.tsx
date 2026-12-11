import { useEffect, useRef, useState } from 'react'

interface NumberFieldProps {
  value: number
  onChange: (value: number) => void
  decimals?: number
  step?: number
  min?: number
  max?: number
  disabled?: boolean
  ariaLabel: string
}

function formatDraft(value: number, decimals: number): string {
  if (!Number.isFinite(value)) return ''
  const text = value.toFixed(decimals)
  if (!text.includes('.')) return text
  return text.replace(/0+$/, '').replace(/\.$/, '')
}

/**
 * 精确数字输入框：内部维护草稿字符串，允许输入中间态（如 "1."），
 * 仅在可解析为有限数值时同步给上层；外部值变化（滑块 / 预设 / 重置）时回填。
 */
export default function NumberField({
  value,
  onChange,
  decimals = 3,
  step = 1,
  min,
  max,
  disabled,
  ariaLabel,
}: NumberFieldProps) {
  const [draft, setDraft] = useState(() => formatDraft(value, decimals))
  const lastValue = useRef(value)

  useEffect(() => {
    if (value !== lastValue.current) {
      lastValue.current = value
      setDraft(formatDraft(value, decimals))
    }
  }, [value, decimals])

  return (
    <input
      type="number"
      inputMode="decimal"
      aria-label={ariaLabel}
      className="w-full rounded-md border border-hairline bg-canvas px-2 py-1 text-right text-[12.5px] tabular-nums text-ink outline-none transition-colors focus:border-brand focus:bg-white disabled:opacity-50"
      value={draft}
      step={step}
      min={min}
      max={max}
      disabled={disabled}
      onChange={(event) => {
        const raw = event.target.value
        setDraft(raw)
        const parsed = Number(raw)
        if (raw.trim() !== '' && Number.isFinite(parsed)) {
          lastValue.current = parsed
          onChange(parsed)
        }
      }}
      onBlur={() => setDraft(formatDraft(value, decimals))}
    />
  )
}
