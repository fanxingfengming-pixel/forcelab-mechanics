import { MODULES, type ModuleDef, type ModuleId } from '../data/modules'

interface TopNavProps {
  active: ModuleId
  onSelect: (id: ModuleId) => void
  onPlanned: (module: ModuleDef) => void
}

export default function TopNav({ active, onSelect, onPlanned }: TopNavProps) {
  return (
    <header className="sticky top-0 z-30 border-b border-hairline bg-white/85 backdrop-blur">
      <div className="mx-auto flex max-w-[1680px] flex-wrap items-center gap-x-5 gap-y-2 px-4 py-2.5 xl:px-6">
        <div className="flex items-center gap-2.5">
          <span className="grid h-8 w-8 place-items-center rounded-lg bg-brand text-[13px] font-semibold text-white shadow-sm">
            力
          </span>
          <div className="leading-tight">
            <div className="text-[15px] font-semibold tracking-tight text-ink">力觉 ForceLab</div>
            <div className="text-[10.5px] tracking-wide text-slate-400">工程力学交互实验室</div>
          </div>
        </div>

        <nav
          aria-label="力学模块切换"
          className="ml-auto flex max-w-full items-center gap-1 overflow-x-auto pb-0.5"
        >
          <span className="mr-1.5 hidden shrink-0 text-[11px] text-slate-400 sm:inline">模块</span>
          {MODULES.map((module) => {
            const isActive = module.available && module.id === active
            return (
              <button
                key={module.id}
                type="button"
                aria-pressed={module.available ? isActive : undefined}
                onClick={() => (module.available ? onSelect(module.id) : onPlanned(module))}
                className={[
                  'flex shrink-0 items-center gap-1.5 rounded-md border px-2.5 py-1.5 text-[11.5px] transition-colors',
                  module.available
                    ? isActive
                      ? 'border-brand bg-brand text-white shadow-sm'
                      : 'border-hairline bg-white text-slate-600 hover:border-brand/40 hover:text-brand'
                    : 'border-transparent bg-slate-50 text-slate-400 hover:bg-slate-100',
                ].join(' ')}
              >
                <span className="font-semibold tabular-nums">{module.id}</span>
                <span>{module.name}</span>
                {!module.available && (
                  <span className="rounded bg-slate-200/70 px-1 py-[1px] text-[9px] leading-none text-slate-500">
                    规划中
                  </span>
                )}
              </button>
            )
          })}
        </nav>
      </div>
    </header>
  )
}
