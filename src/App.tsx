import { useEffect, useMemo, useRef, useState } from 'react'
import AxialControlPanel from './components/AxialControlPanel'
import AxialEvidencePanel from './components/AxialEvidencePanel'
import AxialReportModal from './components/AxialReportModal'
import AxialWorkbench from './components/AxialWorkbench'
import BucklingControlPanel from './components/BucklingControlPanel'
import BucklingEvidencePanel from './components/BucklingEvidencePanel'
import BucklingReportModal from './components/BucklingReportModal'
import BucklingWorkbench from './components/BucklingWorkbench'
import ControlPanel from './components/ControlPanel'
import EvidencePanel from './components/EvidencePanel'
import ReportModal from './components/ReportModal'
import StressControlPanel from './components/StressControlPanel'
import StressEvidencePanel from './components/StressEvidencePanel'
import StressReportModal from './components/StressReportModal'
import StressWorkbench from './components/StressWorkbench'
import TopNav from './components/TopNav'
import TorsionControlPanel from './components/TorsionControlPanel'
import TorsionEvidencePanel from './components/TorsionEvidencePanel'
import TorsionReportModal from './components/TorsionReportModal'
import TorsionWorkbench from './components/TorsionWorkbench'
import Workbench from './components/Workbench'
import { MODULES, type ModuleDef, type ModuleId } from './data/modules'
import { PRESET_CASES } from './data/presets'
import { AXIAL_PRESET_CASES, DEFAULT_AXIAL_INPUT } from './data/axialPresets'
import { DEFAULT_TORSION_INPUT, TORSION_PRESET_CASES } from './data/torsionPresets'
import { BUCKLING_PRESET_CASES, DEFAULT_BUCKLING_INPUT } from './data/bucklingPresets'
import { DEFAULT_STRESS_INPUT, STRESS_PRESET_CASES } from './data/stressPresets'
import {
  PREDICTION_BANK,
  findPredictionQuestion,
  gradeChoice,
  ratiosFrom,
} from './data/predictions'
import {
  AXIAL_PREDICTION_BANK,
  axialRatiosFrom,
  findAxialPredictionQuestion,
  gradeAxialChoice,
} from './data/axialPredictions'
import {
  TORSION_PREDICTION_BANK,
  findTorsionPredictionQuestion,
  gradeTorsionChoice,
  torsionRatiosFrom,
} from './data/torsionPredictions'
import {
  BUCKLING_PREDICTION_BANK,
  bucklingRatiosFrom,
  findBucklingPredictionQuestion,
  gradeBucklingChoice,
} from './data/bucklingPredictions'
import {
  STRESS_PREDICTION_BANK,
  findStressPredictionQuestion,
  gradeStressChoice,
  stressRatiosFrom,
} from './data/stressPredictions'
import { solveBeam } from './solver/beam'
import { solveAxial } from './solver/axial'
import { solveTorsion } from './solver/torsion'
import { solveBuckling } from './solver/buckling'
import { solveStress } from './solver/stress'
import { clamp } from './lib/num'
import { probeAiTutor } from './lib/aiTutor'
import type { AiServiceStatus } from './types/ai'
import {
  SNAPSHOT_APP,
  SNAPSHOT_VERSION,
  loadStoredSnapshot,
  parseSnapshotText,
  storeSnapshot,
  type ExperimentSnapshot,
} from './lib/snapshot'
import type { BeamInput, BeamSolution, LoadType } from './types/beam'
import type { AxialInput, AxialSolution } from './types/axial'
import type { TorsionInput, TorsionSolution } from './types/torsion'
import type { BucklingInput, BucklingSolution } from './types/buckling'
import type { StressInput, StressSolution } from './types/stress'
import type { LabType } from './types/lab'
import type { PredictionRecord, QuizAnswers } from './types/experiment'
import { DEFAULT_UNITS, type DisplayUnits } from './types/display'

const DEFAULT_INPUT: BeamInput = PRESET_CASES[0].input
const UNIFORM_PRESET = PRESET_CASES[2]

interface BeamBaselineState {
  input: BeamInput
  solution: BeamSolution
  savedAt: string
}

interface AxialBaselineState {
  input: AxialInput
  solution: AxialSolution
  savedAt: string
}

interface TorsionBaselineState {
  input: TorsionInput
  solution: TorsionSolution
  savedAt: string
}

interface BucklingBaselineState {
  input: BucklingInput
  solution: BucklingSolution
  savedAt: string
}

interface StressBaselineState {
  input: StressInput
  solution: StressSolution
  savedAt: string
}

function sameInput(a: BeamInput, b: BeamInput): boolean {
  if (a.loadType !== b.loadType || a.L !== b.L || a.E !== b.E || a.I !== b.I) return false
  return a.loadType === 'point_load' ? a.P === b.P && a.a === b.a : a.q === b.q
}

function sameAxialInput(a: AxialInput, b: AxialInput): boolean {
  return a.L === b.L && a.A === b.A && a.E === b.E && a.F === b.F
}

function sameTorsionInput(a: TorsionInput, b: TorsionInput): boolean {
  return a.L === b.L && a.d === b.d && a.G === b.G && a.T === b.T
}

function sameBucklingInput(a: BucklingInput, b: BucklingInput): boolean {
  return a.L === b.L && a.d === b.d && a.E === b.E && a.P === b.P && a.supportType === b.supportType
}

function sameStressInput(a: StressInput, b: StressInput): boolean {
  return a.b === b.b && a.h === b.h && a.N === b.N && a.M === b.M && a.sigmaAllow === b.sigmaAllow
}

function makeId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') return crypto.randomUUID()
  return `pred-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`
}

export default function App() {
  const [bootstrap] = useState(() => loadStoredSnapshot())
  const bootstrapLab: LabType =
    bootstrap?.moduleType === 'buckling' || (!bootstrap?.moduleType && bootstrap?.moduleId === 'M6')
      ? 'buckling'
      : bootstrap?.moduleType === 'stress' || (!bootstrap?.moduleType && bootstrap?.moduleId === 'M5')
        ? 'stress'
        : bootstrap?.moduleType === 'axial' || (!bootstrap?.moduleType && bootstrap?.moduleId === 'M2')
          ? 'axial'
          : bootstrap?.moduleType === 'torsion' || (!bootstrap?.moduleType && bootstrap?.moduleId === 'M3')
            ? 'torsion'
            : 'beam'

  const [moduleId, setModuleId] = useState<ModuleId>(bootstrap?.moduleId ?? 'M1')
  const isAxial = moduleId === 'M2'
  const isTorsion = moduleId === 'M3'
  const isStress = moduleId === 'M5'
  const isBuckling = moduleId === 'M6'

  const [units, setUnits] = useState<DisplayUnits>(bootstrap?.units ?? DEFAULT_UNITS)
  const [toast, setToast] = useState<string | null>(null)

  // ---- 简支梁（M1/M4）独立状态 ----
  const [beamInput, setBeamInput] = useState<BeamInput>(
    bootstrap && bootstrapLab === 'beam' ? (bootstrap.input as BeamInput) : DEFAULT_INPUT,
  )
  const [cursorX, setCursorX] = useState<number | null>(null)
  const [beamBaseline, setBeamBaseline] = useState<BeamBaselineState | null>(() => {
    const stored = bootstrapLab === 'beam' ? bootstrap?.baseline : null
    if (!stored) return null
    const solution = solveBeam(stored.input as BeamInput).solution
    return solution ? { input: stored.input as BeamInput, solution, savedAt: stored.savedAt } : null
  })
  const [beamPredictions, setBeamPredictions] = useState<PredictionRecord<BeamInput>[]>(
    bootstrapLab === 'beam' ? ((bootstrap?.predictions ?? []) as PredictionRecord<BeamInput>[]) : [],
  )
  const [beamPredictionId, setBeamPredictionId] = useState<string | null>(() => {
    if (bootstrapLab !== 'beam') return null
    const list = bootstrap?.predictions ?? []
    return list.length > 0 ? list[list.length - 1].recordId : null
  })
  const [beamPredictionCursor, setBeamPredictionCursor] = useState(0)
  const [beamQuizAnswers, setBeamQuizAnswers] = useState<QuizAnswers>(
    bootstrapLab === 'beam' ? bootstrap?.quizAnswers ?? {} : {},
  )

  // ---- 轴向拉压（M2）独立状态 ----
  const [axialInput, setAxialInput] = useState<AxialInput>(
    bootstrap && bootstrapLab === 'axial' ? (bootstrap.input as AxialInput) : DEFAULT_AXIAL_INPUT,
  )
  const [axialCursorX, setAxialCursorX] = useState<number | null>(null)
  const [axialBaseline, setAxialBaseline] = useState<AxialBaselineState | null>(() => {
    const stored = bootstrapLab === 'axial' ? bootstrap?.baseline : null
    if (!stored) return null
    const solution = solveAxial(stored.input as AxialInput).solution
    return solution ? { input: stored.input as AxialInput, solution, savedAt: stored.savedAt } : null
  })
  const [axialPredictions, setAxialPredictions] = useState<PredictionRecord<AxialInput>[]>(
    bootstrapLab === 'axial' ? ((bootstrap?.predictions ?? []) as PredictionRecord<AxialInput>[]) : [],
  )
  const [axialPredictionId, setAxialPredictionId] = useState<string | null>(() => {
    if (bootstrapLab !== 'axial') return null
    const list = bootstrap?.predictions ?? []
    return list.length > 0 ? list[list.length - 1].recordId : null
  })
  const [axialPredictionCursor, setAxialPredictionCursor] = useState(0)
  const [axialQuizAnswers, setAxialQuizAnswers] = useState<QuizAnswers>(
    bootstrapLab === 'axial' ? bootstrap?.quizAnswers ?? {} : {},
  )

  // ---- 圆轴扭转（M3）独立状态 ----
  const [torsionInput, setTorsionInput] = useState<TorsionInput>(
    bootstrap && bootstrapLab === 'torsion' ? (bootstrap.input as TorsionInput) : DEFAULT_TORSION_INPUT,
  )
  const [torsionCursorX, setTorsionCursorX] = useState<number | null>(null)
  const [torsionBaseline, setTorsionBaseline] = useState<TorsionBaselineState | null>(() => {
    const stored = bootstrapLab === 'torsion' ? bootstrap?.baseline : null
    if (!stored) return null
    const solution = solveTorsion(stored.input as TorsionInput).solution
    return solution ? { input: stored.input as TorsionInput, solution, savedAt: stored.savedAt } : null
  })
  const [torsionPredictions, setTorsionPredictions] = useState<PredictionRecord<TorsionInput>[]>(
    bootstrapLab === 'torsion' ? ((bootstrap?.predictions ?? []) as PredictionRecord<TorsionInput>[]) : [],
  )
  const [torsionPredictionId, setTorsionPredictionId] = useState<string | null>(() => {
    if (bootstrapLab !== 'torsion') return null
    const list = bootstrap?.predictions ?? []
    return list.length > 0 ? list[list.length - 1].recordId : null
  })
  const [torsionPredictionCursor, setTorsionPredictionCursor] = useState(0)
  const [torsionQuizAnswers, setTorsionQuizAnswers] = useState<QuizAnswers>(
    bootstrapLab === 'torsion' ? bootstrap?.quizAnswers ?? {} : {},
  )

  // ---- 压杆稳定（M6）独立状态 ----
  const [bucklingInput, setBucklingInput] = useState<BucklingInput>(
    bootstrap && bootstrapLab === 'buckling' ? (bootstrap.input as BucklingInput) : DEFAULT_BUCKLING_INPUT,
  )
  const [bucklingBaseline, setBucklingBaseline] = useState<BucklingBaselineState | null>(() => {
    const stored = bootstrapLab === 'buckling' ? bootstrap?.baseline : null
    if (!stored) return null
    const solution = solveBuckling(stored.input as BucklingInput).solution
    return solution ? { input: stored.input as BucklingInput, solution, savedAt: stored.savedAt } : null
  })
  const [bucklingPredictions, setBucklingPredictions] = useState<PredictionRecord<BucklingInput>[]>(
    bootstrapLab === 'buckling' ? ((bootstrap?.predictions ?? []) as PredictionRecord<BucklingInput>[]) : [],
  )
  const [bucklingPredictionId, setBucklingPredictionId] = useState<string | null>(() => {
    if (bootstrapLab !== 'buckling') return null
    const list = bootstrap?.predictions ?? []
    return list.length > 0 ? list[list.length - 1].recordId : null
  })
  const [bucklingPredictionCursor, setBucklingPredictionCursor] = useState(0)
  const [bucklingQuizAnswers, setBucklingQuizAnswers] = useState<QuizAnswers>(
    bootstrapLab === 'buckling' ? bootstrap?.quizAnswers ?? {} : {},
  )

  // ---- 应力与强度（M5）独立状态 ----
  const [stressInput, setStressInput] = useState<StressInput>(
    bootstrap && bootstrapLab === 'stress' ? (bootstrap.input as StressInput) : DEFAULT_STRESS_INPUT,
  )
  const [stressBaseline, setStressBaseline] = useState<StressBaselineState | null>(() => {
    const stored = bootstrapLab === 'stress' ? bootstrap?.baseline : null
    if (!stored) return null
    const solution = solveStress(stored.input as StressInput).solution
    return solution ? { input: stored.input as StressInput, solution, savedAt: stored.savedAt } : null
  })
  const [stressPredictions, setStressPredictions] = useState<PredictionRecord<StressInput>[]>(
    bootstrapLab === 'stress' ? ((bootstrap?.predictions ?? []) as PredictionRecord<StressInput>[]) : [],
  )
  const [stressPredictionId, setStressPredictionId] = useState<string | null>(() => {
    if (bootstrapLab !== 'stress') return null
    const list = bootstrap?.predictions ?? []
    return list.length > 0 ? list[list.length - 1].recordId : null
  })
  const [stressPredictionCursor, setStressPredictionCursor] = useState(0)
  const [stressQuizAnswers, setStressQuizAnswers] = useState<QuizAnswers>(
    bootstrapLab === 'stress' ? bootstrap?.quizAnswers ?? {} : {},
  )

  const [reportOpen, setReportOpen] = useState(false)
  const [reportGeneratedAt, setReportGeneratedAt] = useState('')

  const [aiStatus, setAiStatus] = useState<AiServiceStatus>('checking')
  const [aiOfflineReason, setAiOfflineReason] = useState('')

  const beamResult = useMemo(() => solveBeam(beamInput), [beamInput])
  const axialResult = useMemo(() => solveAxial(axialInput), [axialInput])
  const torsionResult = useMemo(() => solveTorsion(torsionInput), [torsionInput])
  const bucklingResult = useMemo(() => solveBuckling(bucklingInput), [bucklingInput])
  const stressResult = useMemo(() => solveStress(stressInput), [stressInput])

  const beamLastValid = useRef<{ input: BeamInput; solution: BeamSolution } | null>(null)
  if (beamResult.solution) beamLastValid.current = { input: beamInput, solution: beamResult.solution }
  const beamActive = beamResult.solution ? { input: beamInput, solution: beamResult.solution } : beamLastValid.current
  const beamFrozen = !beamResult.solution && beamActive !== null
  const beamValid = beamResult.status !== 'invalid'

  const axialLastValid = useRef<{ input: AxialInput; solution: AxialSolution } | null>(null)
  if (axialResult.solution) axialLastValid.current = { input: axialInput, solution: axialResult.solution }
  const axialActive = axialResult.solution ? { input: axialInput, solution: axialResult.solution } : axialLastValid.current
  const axialFrozen = !axialResult.solution && axialActive !== null
  const axialValid = axialResult.status !== 'invalid'

  const torsionLastValid = useRef<{ input: TorsionInput; solution: TorsionSolution } | null>(null)
  if (torsionResult.solution) torsionLastValid.current = { input: torsionInput, solution: torsionResult.solution }
  const torsionActive = torsionResult.solution
    ? { input: torsionInput, solution: torsionResult.solution }
    : torsionLastValid.current
  const torsionFrozen = !torsionResult.solution && torsionActive !== null
  const torsionValid = torsionResult.status !== 'invalid'

  const bucklingLastValid = useRef<{ input: BucklingInput; solution: BucklingSolution } | null>(null)
  if (bucklingResult.solution) {
    bucklingLastValid.current = { input: bucklingInput, solution: bucklingResult.solution }
  }
  const bucklingActive = bucklingResult.solution
    ? { input: bucklingInput, solution: bucklingResult.solution }
    : bucklingLastValid.current
  const bucklingFrozen = !bucklingResult.solution && bucklingActive !== null
  const bucklingValid = bucklingResult.status !== 'invalid'

  const stressLastValid = useRef<{ input: StressInput; solution: StressSolution } | null>(null)
  if (stressResult.solution) stressLastValid.current = { input: stressInput, solution: stressResult.solution }
  const stressActive = stressResult.solution
    ? { input: stressInput, solution: stressResult.solution }
    : stressLastValid.current
  const stressFrozen = !stressResult.solution && stressActive !== null
  const stressValid = stressResult.status !== 'invalid'

  const beamActivePreset = PRESET_CASES.find((preset) => sameInput(preset.input, beamInput))?.id ?? null
  const axialActivePreset =
    AXIAL_PRESET_CASES.find((preset) => sameAxialInput(preset.input, axialInput))?.id ?? null
  const torsionActivePreset =
    TORSION_PRESET_CASES.find((preset) => sameTorsionInput(preset.input, torsionInput))?.id ?? null
  const bucklingActivePreset =
    BUCKLING_PRESET_CASES.find((preset) => sameBucklingInput(preset.input, bucklingInput))?.id ?? null
  const stressActivePreset =
    STRESS_PRESET_CASES.find((preset) => sameStressInput(preset.input, stressInput))?.id ?? null

  const predictionQuestion = useMemo(() => {
    const bank = PREDICTION_BANK[beamInput.loadType]
    return bank[beamPredictionCursor % bank.length]
  }, [beamInput.loadType, beamPredictionCursor])

  const axialPredictionQuestion = useMemo(
    () => AXIAL_PREDICTION_BANK[axialPredictionCursor % AXIAL_PREDICTION_BANK.length],
    [axialPredictionCursor],
  )

  const torsionPredictionQuestion = useMemo(
    () => TORSION_PREDICTION_BANK[torsionPredictionCursor % TORSION_PREDICTION_BANK.length],
    [torsionPredictionCursor],
  )
  const bucklingPredictionQuestion = useMemo(
    () => BUCKLING_PREDICTION_BANK[bucklingPredictionCursor % BUCKLING_PREDICTION_BANK.length],
    [bucklingPredictionCursor],
  )
  const stressPredictionQuestion = useMemo(
    () => STRESS_PREDICTION_BANK[stressPredictionCursor % STRESS_PREDICTION_BANK.length],
    [stressPredictionCursor],
  )

  const beamActivePrediction = useMemo(
    () => beamPredictions.find((record) => record.recordId === beamPredictionId) ?? null,
    [beamPredictions, beamPredictionId],
  )
  const axialActivePrediction = useMemo(
    () => axialPredictions.find((record) => record.recordId === axialPredictionId) ?? null,
    [axialPredictions, axialPredictionId],
  )
  const torsionActivePrediction = useMemo(
    () => torsionPredictions.find((record) => record.recordId === torsionPredictionId) ?? null,
    [torsionPredictions, torsionPredictionId],
  )
  const bucklingActivePrediction = useMemo(
    () => bucklingPredictions.find((record) => record.recordId === bucklingPredictionId) ?? null,
    [bucklingPredictions, bucklingPredictionId],
  )
  const stressActivePrediction = useMemo(
    () => stressPredictions.find((record) => record.recordId === stressPredictionId) ?? null,
    [stressPredictions, stressPredictionId],
  )

  useEffect(() => {
    if (!toast) return
    const timer = window.setTimeout(() => setToast(null), 3800)
    return () => window.clearTimeout(timer)
  }, [toast])

  useEffect(() => {
    let alive = true
    void probeAiTutor().then((result) => {
      if (!alive) return
      setAiStatus(result.configured ? 'online' : 'offline')
      setAiOfflineReason(result.reason ?? '')
    })
    return () => {
      alive = false
    }
  }, [])

  // 梁工况切换时，旧工况下尚未验证的预测自动跳过
  useEffect(() => {
    setBeamPredictions((prev) => {
      let changed = false
      const next = prev.map((record) => {
        if (record.status !== 'open') return record
        const question = findPredictionQuestion(record.questionId)
        if (question && question.loadType !== beamInput.loadType) {
          changed = true
          return {
            ...record,
            status: 'skipped' as const,
            choiceId: null,
            verifiedAt: null,
            correct: null,
            actualRatios: null,
          }
        }
        return record
      })
      return changed ? next : prev
    })
  }, [beamInput.loadType])

  // 梁预测自动验证
  useEffect(() => {
    const open = beamPredictions.find((record) => record.status === 'open')
    if (!open || open.choiceId == null || !beamResult.solution) return
    const question = findPredictionQuestion(open.questionId)
    if (!question || question.loadType !== beamInput.loadType) return
    if (!question.isTarget(beamInput, open.baselineInput)) return
    const baselineSolution = solveBeam(open.baselineInput).solution
    if (!baselineSolution) return

    const ratios = ratiosFrom(baselineSolution, beamResult.solution)
    const choice = question.choices.find((item) => item.id === open.choiceId)
    const correct = gradeChoice(choice, ratios)
    const verifiedAt = new Date().toISOString()

    setBeamPredictions((prev) =>
      prev.map((record) =>
        record.recordId === open.recordId
          ? { ...record, status: 'verified' as const, verifiedAt, correct, actualRatios: ratios }
          : record,
      ),
    )
    setToast(correct ? '预测验证通过：与求解结果一致' : '预测验证：与求解结果不一致，请查看对比')
  }, [beamInput, beamResult.solution, beamPredictions])

  // 轴向预测自动验证
  useEffect(() => {
    const open = axialPredictions.find((record) => record.status === 'open')
    if (!open || open.choiceId == null || !axialResult.solution) return
    const question = findAxialPredictionQuestion(open.questionId)
    if (!question) return
    if (!question.isTarget(axialInput, open.baselineInput)) return
    const baselineSolution = solveAxial(open.baselineInput).solution
    if (!baselineSolution) return

    const ratios = axialRatiosFrom(baselineSolution, axialResult.solution)
    const choice = question.choices.find((item) => item.id === open.choiceId)
    const correct = gradeAxialChoice(choice, ratios)
    const verifiedAt = new Date().toISOString()

    setAxialPredictions((prev) =>
      prev.map((record) =>
        record.recordId === open.recordId
          ? { ...record, status: 'verified' as const, verifiedAt, correct, actualRatios: ratios }
          : record,
      ),
    )
    setToast(correct ? '预测验证通过：与求解结果一致' : '预测验证：与求解结果不一致，请查看对比')
  }, [axialInput, axialResult.solution, axialPredictions])

  // 圆轴扭转预测自动验证
  useEffect(() => {
    const open = torsionPredictions.find((record) => record.status === 'open')
    if (!open || open.choiceId == null || !torsionResult.solution) return
    const question = findTorsionPredictionQuestion(open.questionId)
    if (!question) return
    if (!question.isTarget(torsionInput, open.baselineInput)) return
    const baselineSolution = solveTorsion(open.baselineInput).solution
    if (!baselineSolution) return

    const ratios = torsionRatiosFrom(baselineSolution, torsionResult.solution)
    const choice = question.choices.find((item) => item.id === open.choiceId)
    const correct = gradeTorsionChoice(choice, ratios)
    const verifiedAt = new Date().toISOString()

    setTorsionPredictions((prev) =>
      prev.map((record) =>
        record.recordId === open.recordId
          ? { ...record, status: 'verified' as const, verifiedAt, correct, actualRatios: ratios }
          : record,
      ),
    )
    setToast(correct ? '预测验证通过：与求解结果一致' : '预测验证：与求解结果不一致，请查看对比')
  }, [torsionInput, torsionResult.solution, torsionPredictions])

  // 压杆稳定预测自动验证
  useEffect(() => {
    const open = bucklingPredictions.find((record) => record.status === 'open')
    if (!open || open.choiceId == null || !bucklingResult.solution) return
    const question = findBucklingPredictionQuestion(open.questionId)
    if (!question || !question.isTarget(bucklingInput, open.baselineInput)) return
    const baselineSolution = solveBuckling(open.baselineInput).solution
    if (!baselineSolution) return

    const ratios = bucklingRatiosFrom(baselineSolution, bucklingResult.solution)
    const choice = question.choices.find((item) => item.id === open.choiceId)
    const correct = gradeBucklingChoice(choice, ratios)
    const verifiedAt = new Date().toISOString()
    setBucklingPredictions((prev) =>
      prev.map((record) =>
        record.recordId === open.recordId
          ? { ...record, status: 'verified' as const, verifiedAt, correct, actualRatios: ratios }
          : record,
      ),
    )
    setToast(correct ? '预测验证通过：与求解结果一致' : '预测验证：与求解结果不一致，请查看对比')
  }, [bucklingInput, bucklingResult.solution, bucklingPredictions])

  // 应力与强度预测自动验证
  useEffect(() => {
    const open = stressPredictions.find((record) => record.status === 'open')
    if (!open || open.choiceId == null || !stressResult.solution) return
    const question = findStressPredictionQuestion(open.questionId)
    if (!question || !question.isTarget(stressInput, open.baselineInput)) return
    const baselineSolution = solveStress(open.baselineInput).solution
    if (!baselineSolution) return

    const ratios = stressRatiosFrom(baselineSolution, stressResult.solution)
    const choice = question.choices.find((item) => item.id === open.choiceId)
    const correct = gradeStressChoice(choice, ratios)
    const verifiedAt = new Date().toISOString()
    setStressPredictions((prev) =>
      prev.map((record) =>
        record.recordId === open.recordId
          ? { ...record, status: 'verified' as const, verifiedAt, correct, actualRatios: ratios }
          : record,
      ),
    )
    setToast(correct ? '预测验证通过：与求解结果一致' : '预测验证：与求解结果不一致，请查看对比')
  }, [stressInput, stressResult.solution, stressPredictions])

  // ---- 简支梁操作 ----
  const patchBeam = (next: Partial<BeamInput>) => setBeamInput((prev) => ({ ...prev, ...next }))

  const switchLoadType = (type: LoadType) => {
    setBeamInput((prev) => {
      if (prev.loadType === type) return prev
      const shared = { loadType: type, L: prev.L, E: prev.E, I: prev.I }
      return type === 'point_load'
        ? { ...shared, P: 10e3, a: clamp(prev.L / 2, prev.L * 0.02, prev.L * 0.98) }
        : { ...shared, q: 2e3 }
    })
    setCursorX(null)
  }

  const applyBeamPreset = (id: string) => {
    const preset = PRESET_CASES.find((item) => item.id === id)
    if (!preset) return
    setBeamInput(preset.input)
    setCursorX(null)
  }

  const resetBeam = () => {
    setBeamInput(beamInput.loadType === 'uniform_load' ? UNIFORM_PRESET.input : DEFAULT_INPUT)
    setCursorX(null)
  }

  const saveBeamBaseline = () => {
    if (!beamResult.solution) {
      setToast('当前参数无效，无法保存方案 A')
      return
    }
    setBeamBaseline({ input: beamInput, solution: beamResult.solution, savedAt: new Date().toISOString() })
    setToast('已保存为对比基准（方案 A）：继续调参即为方案 B')
  }

  const clearBeamBaseline = () => {
    if (!beamBaseline) return
    setBeamBaseline(null)
    setToast('已清除方案 A 对比基准')
  }

  const applyBeamAiParams = (proposed: Partial<BeamInput>, autoSaveCurrentAsA: boolean): string | null => {
    if (!beamActive) return '当前没有可用的有效工况。'
    const merged: BeamInput = { ...beamActive.input, ...proposed }
    const checked = solveBeam(merged)
    if (checked.status === 'invalid') return checked.errors[0] ?? '草案参数无法通过求解器校验。'

    if (autoSaveCurrentAsA && !beamBaseline) {
      setBeamBaseline({
        input: beamActive.input,
        solution: beamActive.solution,
        savedAt: new Date().toISOString(),
      })
    }
    setBeamInput(merged)
    setCursorX(null)
    setToast('已应用 AI 调参草案：求解器已重新计算，可使用 A/B 对比')
    return null
  }

  const lockBeamPrediction = (choiceId: string) => {
    if (!beamValid) {
      setToast('当前参数无效，无法锁定预测')
      return
    }
    const loadMagnitude = beamInput.loadType === 'point_load' ? beamInput.P ?? 0 : beamInput.q ?? 0
    if (loadMagnitude <= 0) {
      setToast('当前荷载为 0，无法进行预测对比')
      return
    }
    const record: PredictionRecord<BeamInput> = {
      recordId: makeId(),
      questionId: predictionQuestion.id,
      choiceId,
      status: 'open',
      baselineInput: { ...beamInput },
      lockedAt: new Date().toISOString(),
      verifiedAt: null,
      correct: null,
      actualRatios: null,
    }
    setBeamPredictions((prev) => [
      ...prev.map((item) =>
        item.status === 'open'
          ? {
              ...item,
              status: 'skipped' as const,
              choiceId: null,
              verifiedAt: null,
              correct: null,
              actualRatios: null,
            }
          : item,
      ),
      record,
    ])
    setBeamPredictionId(record.recordId)
    setToast('预测已锁定：请按提示调参，系统会自动比对')
  }

  const skipBeamPrediction = () => {
    const record: PredictionRecord<BeamInput> = {
      recordId: makeId(),
      questionId: predictionQuestion.id,
      choiceId: null,
      status: 'skipped',
      baselineInput: { ...beamInput },
      lockedAt: new Date().toISOString(),
      verifiedAt: null,
      correct: null,
      actualRatios: null,
    }
    setBeamPredictions((prev) => [
      ...prev.map((item) =>
        item.status === 'open'
          ? {
              ...item,
              status: 'skipped' as const,
              choiceId: null,
              verifiedAt: null,
              correct: null,
              actualRatios: null,
            }
          : item,
      ),
      record,
    ])
    setBeamPredictionId(null)
    setBeamPredictionCursor((cursor) => cursor + 1)
    setToast('已跳过本题：系统未替你作答，本次不计入正误')
  }

  const abandonBeamPrediction = () => {
    if (!beamActivePrediction) return
    setBeamPredictions((prev) =>
      prev.map((record) =>
        record.recordId === beamActivePrediction.recordId
          ? {
              ...record,
              status: 'skipped' as const,
              choiceId: null,
              verifiedAt: null,
              correct: null,
              actualRatios: null,
            }
          : record,
      ),
    )
    setBeamPredictionId(null)
    setBeamPredictionCursor((cursor) => cursor + 1)
    setToast('已放弃本次预测，换下一题')
  }

  const nextBeamPrediction = () => {
    setBeamPredictionId(null)
    setBeamPredictionCursor((cursor) => cursor + 1)
  }

  const answerBeamQuiz = (quizId: string, choiceId: string) => {
    setBeamQuizAnswers((prev) => (prev[quizId] ? prev : { ...prev, [quizId]: choiceId }))
  }

  const resetBeamQuiz = () => {
    setBeamQuizAnswers({})
    setToast('迁移题作答已重置')
  }

  // ---- 轴向拉压操作 ----
  const patchAxial = (next: Partial<AxialInput>) => setAxialInput((prev) => ({ ...prev, ...next }))

  const applyAxialPreset = (id: string) => {
    const preset = AXIAL_PRESET_CASES.find((item) => item.id === id)
    if (!preset) return
    setAxialInput(preset.input)
    setAxialCursorX(null)
  }

  const resetAxial = () => {
    setAxialInput(DEFAULT_AXIAL_INPUT)
    setAxialCursorX(null)
  }

  const saveAxialBaseline = () => {
    if (!axialResult.solution) {
      setToast('当前参数无效，无法保存方案 A')
      return
    }
    setAxialBaseline({ input: axialInput, solution: axialResult.solution, savedAt: new Date().toISOString() })
    setToast('已保存为对比基准（方案 A）：继续调参即为方案 B')
  }

  const clearAxialBaseline = () => {
    if (!axialBaseline) return
    setAxialBaseline(null)
    setToast('已清除方案 A 对比基准')
  }

  const applyAxialAiParams = (proposed: Partial<AxialInput>, autoSaveCurrentAsA: boolean): string | null => {
    if (!axialActive) return '当前没有可用的有效工况。'
    const merged: AxialInput = { ...axialActive.input, ...proposed }
    const checked = solveAxial(merged)
    if (checked.status === 'invalid') return checked.errors[0] ?? '草案参数无法通过求解器校验。'

    if (autoSaveCurrentAsA && !axialBaseline) {
      setAxialBaseline({
        input: axialActive.input,
        solution: axialActive.solution,
        savedAt: new Date().toISOString(),
      })
    }
    setAxialInput(merged)
    setAxialCursorX(null)
    setToast('已应用 AI 调参草案：轴向求解器已重新计算，可使用 A/B 对比')
    return null
  }

  const lockAxialPrediction = (choiceId: string) => {
    if (!axialValid) {
      setToast('当前参数无效，无法锁定预测')
      return
    }
    if (Math.abs(axialInput.F) <= 0) {
      setToast('当前轴向力为 0，无法进行预测对比')
      return
    }
    const record: PredictionRecord<AxialInput> = {
      recordId: makeId(),
      questionId: axialPredictionQuestion.id,
      choiceId,
      status: 'open',
      baselineInput: { ...axialInput },
      lockedAt: new Date().toISOString(),
      verifiedAt: null,
      correct: null,
      actualRatios: null,
    }
    setAxialPredictions((prev) => [
      ...prev.map((item) =>
        item.status === 'open'
          ? {
              ...item,
              status: 'skipped' as const,
              choiceId: null,
              verifiedAt: null,
              correct: null,
              actualRatios: null,
            }
          : item,
      ),
      record,
    ])
    setAxialPredictionId(record.recordId)
    setToast('预测已锁定：请按提示调参，系统会自动比对')
  }

  const skipAxialPrediction = () => {
    const record: PredictionRecord<AxialInput> = {
      recordId: makeId(),
      questionId: axialPredictionQuestion.id,
      choiceId: null,
      status: 'skipped',
      baselineInput: { ...axialInput },
      lockedAt: new Date().toISOString(),
      verifiedAt: null,
      correct: null,
      actualRatios: null,
    }
    setAxialPredictions((prev) => [
      ...prev.map((item) =>
        item.status === 'open'
          ? {
              ...item,
              status: 'skipped' as const,
              choiceId: null,
              verifiedAt: null,
              correct: null,
              actualRatios: null,
            }
          : item,
      ),
      record,
    ])
    setAxialPredictionId(null)
    setAxialPredictionCursor((cursor) => cursor + 1)
    setToast('已跳过本题：系统未替你作答，本次不计入正误')
  }

  const abandonAxialPrediction = () => {
    if (!axialActivePrediction) return
    setAxialPredictions((prev) =>
      prev.map((record) =>
        record.recordId === axialActivePrediction.recordId
          ? {
              ...record,
              status: 'skipped' as const,
              choiceId: null,
              verifiedAt: null,
              correct: null,
              actualRatios: null,
            }
          : record,
      ),
    )
    setAxialPredictionId(null)
    setAxialPredictionCursor((cursor) => cursor + 1)
    setToast('已放弃本次预测，换下一题')
  }

  const nextAxialPrediction = () => {
    setAxialPredictionId(null)
    setAxialPredictionCursor((cursor) => cursor + 1)
  }

  const answerAxialQuiz = (quizId: string, choiceId: string) => {
    setAxialQuizAnswers((prev) => (prev[quizId] ? prev : { ...prev, [quizId]: choiceId }))
  }

  const resetAxialQuiz = () => {
    setAxialQuizAnswers({})
    setToast('迁移题作答已重置')
  }

  // ---- 圆轴扭转操作 ----
  const patchTorsion = (next: Partial<TorsionInput>) => setTorsionInput((prev) => ({ ...prev, ...next }))

  const applyTorsionPreset = (id: string) => {
    const preset = TORSION_PRESET_CASES.find((item) => item.id === id)
    if (!preset) return
    setTorsionInput(preset.input)
    setTorsionCursorX(null)
  }

  const resetTorsion = () => {
    setTorsionInput(DEFAULT_TORSION_INPUT)
    setTorsionCursorX(null)
  }

  const saveTorsionBaseline = () => {
    if (!torsionResult.solution) {
      setToast('当前参数无效，无法保存方案 A')
      return
    }
    setTorsionBaseline({ input: torsionInput, solution: torsionResult.solution, savedAt: new Date().toISOString() })
    setToast('已保存为对比基准（方案 A）：继续调参即为方案 B')
  }

  const clearTorsionBaseline = () => {
    if (!torsionBaseline) return
    setTorsionBaseline(null)
    setToast('已清除方案 A 对比基准')
  }

  const applyTorsionAiParams = (proposed: Partial<TorsionInput>, autoSaveCurrentAsA: boolean): string | null => {
    if (!torsionActive) return '当前没有可用的有效工况。'
    const merged: TorsionInput = { ...torsionActive.input, ...proposed }
    const checked = solveTorsion(merged)
    if (checked.status === 'invalid') return checked.errors[0] ?? '草案参数无法通过求解器校验。'

    if (autoSaveCurrentAsA && !torsionBaseline) {
      setTorsionBaseline({
        input: torsionActive.input,
        solution: torsionActive.solution,
        savedAt: new Date().toISOString(),
      })
    }
    setTorsionInput(merged)
    setTorsionCursorX(null)
    setToast('已应用 AI 调参草案：扭转求解器已重新计算，可使用 A/B 对比')
    return null
  }

  const lockTorsionPrediction = (choiceId: string) => {
    if (!torsionValid) {
      setToast('当前参数无效，无法锁定预测')
      return
    }
    if (Math.abs(torsionInput.T) <= 0) {
      setToast('当前扭矩为 0，无法进行预测对比')
      return
    }
    const record: PredictionRecord<TorsionInput> = {
      recordId: makeId(),
      questionId: torsionPredictionQuestion.id,
      choiceId,
      status: 'open',
      baselineInput: { ...torsionInput },
      lockedAt: new Date().toISOString(),
      verifiedAt: null,
      correct: null,
      actualRatios: null,
    }
    setTorsionPredictions((prev) => [
      ...prev.map((item) =>
        item.status === 'open'
          ? {
              ...item,
              status: 'skipped' as const,
              choiceId: null,
              verifiedAt: null,
              correct: null,
              actualRatios: null,
            }
          : item,
      ),
      record,
    ])
    setTorsionPredictionId(record.recordId)
    setToast('预测已锁定：请按提示调参，系统会自动比对')
  }

  const skipTorsionPrediction = () => {
    const record: PredictionRecord<TorsionInput> = {
      recordId: makeId(),
      questionId: torsionPredictionQuestion.id,
      choiceId: null,
      status: 'skipped',
      baselineInput: { ...torsionInput },
      lockedAt: new Date().toISOString(),
      verifiedAt: null,
      correct: null,
      actualRatios: null,
    }
    setTorsionPredictions((prev) => [
      ...prev.map((item) =>
        item.status === 'open'
          ? {
              ...item,
              status: 'skipped' as const,
              choiceId: null,
              verifiedAt: null,
              correct: null,
              actualRatios: null,
            }
          : item,
      ),
      record,
    ])
    setTorsionPredictionId(null)
    setTorsionPredictionCursor((cursor) => cursor + 1)
    setToast('已跳过本题：系统未替你作答，本次不计入正误')
  }

  const abandonTorsionPrediction = () => {
    if (!torsionActivePrediction) return
    setTorsionPredictions((prev) =>
      prev.map((record) =>
        record.recordId === torsionActivePrediction.recordId
          ? {
              ...record,
              status: 'skipped' as const,
              choiceId: null,
              verifiedAt: null,
              correct: null,
              actualRatios: null,
            }
          : record,
      ),
    )
    setTorsionPredictionId(null)
    setTorsionPredictionCursor((cursor) => cursor + 1)
    setToast('已放弃本次预测，换下一题')
  }

  const nextTorsionPrediction = () => {
    setTorsionPredictionId(null)
    setTorsionPredictionCursor((cursor) => cursor + 1)
  }

  const answerTorsionQuiz = (quizId: string, choiceId: string) => {
    setTorsionQuizAnswers((prev) => (prev[quizId] ? prev : { ...prev, [quizId]: choiceId }))
  }

  const resetTorsionQuiz = () => {
    setTorsionQuizAnswers({})
    setToast('迁移题作答已重置')
  }

  // ---- 压杆稳定操作 ----
  const patchBuckling = (next: Partial<BucklingInput>) => setBucklingInput((prev) => ({ ...prev, ...next }))

  const applyBucklingPreset = (id: string) => {
    const preset = BUCKLING_PRESET_CASES.find((item) => item.id === id)
    if (preset) setBucklingInput({ ...preset.input })
  }

  const resetBuckling = () => setBucklingInput({ ...DEFAULT_BUCKLING_INPUT })

  const saveBucklingBaseline = () => {
    if (!bucklingResult.solution) {
      setToast('当前参数无效，无法保存方案 A')
      return
    }
    setBucklingBaseline({ input: bucklingInput, solution: bucklingResult.solution, savedAt: new Date().toISOString() })
    setToast('已保存为对比基准（方案 A）：继续调参即为方案 B')
  }

  const clearBucklingBaseline = () => {
    if (!bucklingBaseline) return
    setBucklingBaseline(null)
    setToast('已清除方案 A 对比基准')
  }

  const applyBucklingAiParams = (
    proposed: Partial<BucklingInput>,
    autoSaveCurrentAsA: boolean,
  ): string | null => {
    if (!bucklingActive) return '当前没有可用的有效工况。'
    const merged: BucklingInput = { ...bucklingActive.input, ...proposed }
    const checked = solveBuckling(merged)
    if (checked.status === 'invalid') return checked.errors[0] ?? '草案参数无法通过求解器校验。'
    if (autoSaveCurrentAsA && !bucklingBaseline) {
      setBucklingBaseline({
        input: bucklingActive.input,
        solution: bucklingActive.solution,
        savedAt: new Date().toISOString(),
      })
    }
    setBucklingInput(merged)
    setToast('已应用 AI 调参草案：压杆稳定求解器已重新计算，可使用 A/B 对比')
    return null
  }

  const lockBucklingPrediction = (choiceId: string) => {
    if (!bucklingValid) {
      setToast('当前参数无效，无法锁定预测')
      return
    }
    const record: PredictionRecord<BucklingInput> = {
      recordId: makeId(),
      questionId: bucklingPredictionQuestion.id,
      choiceId,
      status: 'open',
      baselineInput: { ...bucklingInput },
      lockedAt: new Date().toISOString(),
      verifiedAt: null,
      correct: null,
      actualRatios: null,
    }
    setBucklingPredictions((prev) => [
      ...prev.map((item) =>
        item.status === 'open'
          ? { ...item, status: 'skipped' as const, choiceId: null, verifiedAt: null, correct: null, actualRatios: null }
          : item,
      ),
      record,
    ])
    setBucklingPredictionId(record.recordId)
    setToast('预测已锁定：请按提示调参，系统会自动比对')
  }

  const skipBucklingPrediction = () => {
    const record: PredictionRecord<BucklingInput> = {
      recordId: makeId(),
      questionId: bucklingPredictionQuestion.id,
      choiceId: null,
      status: 'skipped',
      baselineInput: { ...bucklingInput },
      lockedAt: new Date().toISOString(),
      verifiedAt: null,
      correct: null,
      actualRatios: null,
    }
    setBucklingPredictions((prev) => [
      ...prev.map((item) =>
        item.status === 'open'
          ? { ...item, status: 'skipped' as const, choiceId: null, verifiedAt: null, correct: null, actualRatios: null }
          : item,
      ),
      record,
    ])
    setBucklingPredictionId(null)
    setBucklingPredictionCursor((cursor) => cursor + 1)
    setToast('已跳过本题：系统未替你作答，本次不计入正误')
  }

  const abandonBucklingPrediction = () => {
    if (!bucklingActivePrediction) return
    setBucklingPredictions((prev) =>
      prev.map((record) =>
        record.recordId === bucklingActivePrediction.recordId
          ? { ...record, status: 'skipped' as const, choiceId: null, verifiedAt: null, correct: null, actualRatios: null }
          : record,
      ),
    )
    setBucklingPredictionId(null)
    setBucklingPredictionCursor((cursor) => cursor + 1)
    setToast('已放弃本次预测，换下一题')
  }

  const nextBucklingPrediction = () => {
    setBucklingPredictionId(null)
    setBucklingPredictionCursor((cursor) => cursor + 1)
  }

  const answerBucklingQuiz = (quizId: string, choiceId: string) => {
    setBucklingQuizAnswers((prev) => (prev[quizId] ? prev : { ...prev, [quizId]: choiceId }))
  }

  const resetBucklingQuiz = () => {
    setBucklingQuizAnswers({})
    setToast('迁移题作答已重置')
  }

  // ---- 应力与强度操作 ----
  const patchStress = (next: Partial<StressInput>) => setStressInput((prev) => ({ ...prev, ...next }))

  const applyStressPreset = (id: string) => {
    const preset = STRESS_PRESET_CASES.find((item) => item.id === id)
    if (preset) setStressInput({ ...preset.input })
  }

  const resetStress = () => setStressInput({ ...DEFAULT_STRESS_INPUT })

  const saveStressBaseline = () => {
    if (!stressResult.solution) {
      setToast('当前参数无效，无法保存方案 A')
      return
    }
    setStressBaseline({ input: stressInput, solution: stressResult.solution, savedAt: new Date().toISOString() })
    setToast('已保存为对比基准（方案 A）：继续调参即为方案 B')
  }

  const clearStressBaseline = () => {
    if (!stressBaseline) return
    setStressBaseline(null)
    setToast('已清除方案 A 对比基准')
  }

  const applyStressAiParams = (proposed: Partial<StressInput>, autoSaveCurrentAsA: boolean): string | null => {
    if (!stressActive) return '当前没有可用的有效工况。'
    const merged: StressInput = { ...stressActive.input, ...proposed }
    const checked = solveStress(merged)
    if (checked.status === 'invalid') return checked.errors[0] ?? '草案参数无法通过求解器校验。'
    if (autoSaveCurrentAsA && !stressBaseline) {
      setStressBaseline({
        input: stressActive.input,
        solution: stressActive.solution,
        savedAt: new Date().toISOString(),
      })
    }
    setStressInput(merged)
    setToast('已应用 AI 调参草案：应力求解器已重新计算，可使用 A/B 对比')
    return null
  }

  const lockStressPrediction = (choiceId: string) => {
    if (!stressValid) {
      setToast('当前参数无效，无法锁定预测')
      return
    }
    const record: PredictionRecord<StressInput> = {
      recordId: makeId(),
      questionId: stressPredictionQuestion.id,
      choiceId,
      status: 'open',
      baselineInput: { ...stressInput },
      lockedAt: new Date().toISOString(),
      verifiedAt: null,
      correct: null,
      actualRatios: null,
    }
    setStressPredictions((prev) => [
      ...prev.map((item) =>
        item.status === 'open'
          ? { ...item, status: 'skipped' as const, choiceId: null, verifiedAt: null, correct: null, actualRatios: null }
          : item,
      ),
      record,
    ])
    setStressPredictionId(record.recordId)
    setToast('预测已锁定：请按提示调参，系统会自动比对')
  }

  const skipStressPrediction = () => {
    const record: PredictionRecord<StressInput> = {
      recordId: makeId(),
      questionId: stressPredictionQuestion.id,
      choiceId: null,
      status: 'skipped',
      baselineInput: { ...stressInput },
      lockedAt: new Date().toISOString(),
      verifiedAt: null,
      correct: null,
      actualRatios: null,
    }
    setStressPredictions((prev) => [
      ...prev.map((item) =>
        item.status === 'open'
          ? { ...item, status: 'skipped' as const, choiceId: null, verifiedAt: null, correct: null, actualRatios: null }
          : item,
      ),
      record,
    ])
    setStressPredictionId(null)
    setStressPredictionCursor((cursor) => cursor + 1)
    setToast('已跳过本题：系统未替你作答，本次不计入正误')
  }

  const abandonStressPrediction = () => {
    if (!stressActivePrediction) return
    setStressPredictions((prev) =>
      prev.map((record) =>
        record.recordId === stressActivePrediction.recordId
          ? { ...record, status: 'skipped' as const, choiceId: null, verifiedAt: null, correct: null, actualRatios: null }
          : record,
      ),
    )
    setStressPredictionId(null)
    setStressPredictionCursor((cursor) => cursor + 1)
    setToast('已放弃本次预测，换下一题')
  }

  const nextStressPrediction = () => {
    setStressPredictionId(null)
    setStressPredictionCursor((cursor) => cursor + 1)
  }

  const answerStressQuiz = (quizId: string, choiceId: string) => {
    setStressQuizAnswers((prev) => (prev[quizId] ? prev : { ...prev, [quizId]: choiceId }))
  }

  const resetStressQuiz = () => {
    setStressQuizAnswers({})
    setToast('迁移题作答已重置')
  }

  // ---- 模块切换 ----
  const selectModule = (id: ModuleId) => {
    const module = MODULES.find((item) => item.id === id)
    if (!module?.available) return
    setModuleId(id)
    setReportOpen(false)
    setToast(`${module.id} · ${module.name} 已切换（${module.note}）`)
  }

  const announcePlanned = (module: ModuleDef) => {
    setToast(`${module.id} · ${module.name}：规划中，将在后续路线图开放，当前不可用。`)
  }

  const markAiOffline = (reason: string) => {
    setAiStatus('offline')
    setAiOfflineReason(reason)
  }

  // ---- 快照导入 / 导出 ----
  const buildSnapshot = (): ExperimentSnapshot => {
    if (isStress) {
      return {
        app: SNAPSHOT_APP,
        schemaVersion: SNAPSHOT_VERSION,
        exportedAt: new Date().toISOString(),
        moduleType: 'stress',
        moduleId,
        units,
        input: stressInput,
        baseline: stressBaseline ? { input: stressBaseline.input, savedAt: stressBaseline.savedAt } : null,
        predictions: stressPredictions,
        quizAnswers: stressQuizAnswers,
        aiTeachingLog: [],
      }
    }
    if (isBuckling) {
      return {
        app: SNAPSHOT_APP,
        schemaVersion: SNAPSHOT_VERSION,
        exportedAt: new Date().toISOString(),
        moduleType: 'buckling',
        moduleId,
        units,
        input: bucklingInput,
        baseline: bucklingBaseline ? { input: bucklingBaseline.input, savedAt: bucklingBaseline.savedAt } : null,
        predictions: bucklingPredictions,
        quizAnswers: bucklingQuizAnswers,
        aiTeachingLog: [],
      }
    }
    if (isTorsion) {
      return {
        app: SNAPSHOT_APP,
        schemaVersion: SNAPSHOT_VERSION,
        exportedAt: new Date().toISOString(),
        moduleType: 'torsion',
        moduleId,
        units,
        input: torsionInput,
        baseline: torsionBaseline ? { input: torsionBaseline.input, savedAt: torsionBaseline.savedAt } : null,
        predictions: torsionPredictions,
        quizAnswers: torsionQuizAnswers,
        aiTeachingLog: [],
      }
    }
    if (isAxial) {
      return {
        app: SNAPSHOT_APP,
        schemaVersion: SNAPSHOT_VERSION,
        exportedAt: new Date().toISOString(),
        moduleType: 'axial',
        moduleId,
        units,
        input: axialInput,
        baseline: axialBaseline ? { input: axialBaseline.input, savedAt: axialBaseline.savedAt } : null,
        predictions: axialPredictions,
        quizAnswers: axialQuizAnswers,
        aiTeachingLog: [],
      }
    }
    return {
      app: SNAPSHOT_APP,
      schemaVersion: SNAPSHOT_VERSION,
      exportedAt: new Date().toISOString(),
      moduleType: 'beam',
      moduleId,
      units,
      input: beamInput,
      baseline: beamBaseline ? { input: beamBaseline.input, savedAt: beamBaseline.savedAt } : null,
      predictions: beamPredictions,
      quizAnswers: beamQuizAnswers,
      aiTeachingLog: [],
    }
  }

  useEffect(() => {
    const activeSolution = isStress
      ? stressResult.solution
      : isBuckling
        ? bucklingResult.solution
        : isTorsion
          ? torsionResult.solution
          : isAxial
            ? axialResult.solution
            : beamResult.solution
    if (!activeSolution) return
    const timer = window.setTimeout(() => {
      storeSnapshot(buildSnapshot())
    }, 400)
    return () => window.clearTimeout(timer)
  }, [
    isAxial,
    isTorsion,
    isStress,
    isBuckling,
    moduleId,
    units,
    beamInput,
    axialInput,
    torsionInput,
    bucklingInput,
    stressInput,
    beamBaseline,
    axialBaseline,
    torsionBaseline,
    bucklingBaseline,
    stressBaseline,
    beamPredictions,
    axialPredictions,
    torsionPredictions,
    bucklingPredictions,
    stressPredictions,
    beamQuizAnswers,
    axialQuizAnswers,
    torsionQuizAnswers,
    bucklingQuizAnswers,
    stressQuizAnswers,
    beamResult.solution,
    axialResult.solution,
    torsionResult.solution,
    bucklingResult.solution,
    stressResult.solution,
  ])

  const exportSnapshot = () => {
    const solution = isStress
      ? stressResult.solution
      : isBuckling
        ? bucklingResult.solution
        : isTorsion
          ? torsionResult.solution
          : isAxial
            ? axialResult.solution
            : beamResult.solution
    if (!solution) {
      setToast('当前参数无效，无法导出实验快照')
      return
    }
    const snapshot = buildSnapshot()
    const blob = new Blob([JSON.stringify(snapshot, null, 2)], { type: 'application/json' })
    const url = URL.createObjectURL(blob)
    const link = document.createElement('a')
    link.href = url
    link.download = `forcelab-${snapshot.moduleType}-${snapshot.exportedAt.replace(/[:]/g, '-').slice(0, 19)}.json`
    link.click()
    URL.revokeObjectURL(url)
    setToast('实验快照已导出为 JSON')
  }

  const applySnapshot = (snapshot: ExperimentSnapshot) => {
    const lab: LabType =
      snapshot.moduleType === 'buckling' || (!snapshot.moduleType && snapshot.moduleId === 'M6')
        ? 'buckling'
        : snapshot.moduleType === 'stress' || (!snapshot.moduleType && snapshot.moduleId === 'M5')
          ? 'stress'
          : snapshot.moduleType === 'torsion' || (!snapshot.moduleType && snapshot.moduleId === 'M3')
            ? 'torsion'
            : snapshot.moduleType === 'axial' || (!snapshot.moduleType && snapshot.moduleId === 'M2')
              ? 'axial'
              : 'beam'
    setModuleId(snapshot.moduleId)
    setUnits(snapshot.units)
    setReportOpen(false)

    if (lab === 'stress') {
      const input = snapshot.input as StressInput
      const baselineSolution = snapshot.baseline
        ? solveStress(snapshot.baseline.input as StressInput).solution
        : null
      setStressInput(input)
      setStressBaseline(
        snapshot.baseline && baselineSolution
          ? {
              input: snapshot.baseline.input as StressInput,
              solution: baselineSolution,
              savedAt: snapshot.baseline.savedAt,
            }
          : null,
      )
      const records = snapshot.predictions as unknown as PredictionRecord<StressInput>[]
      setStressPredictions(records)
      setStressPredictionId(records.length > 0 ? records[records.length - 1].recordId : null)
      setStressPredictionCursor(0)
      setStressQuizAnswers(snapshot.quizAnswers)
    } else if (lab === 'buckling') {
      const input = snapshot.input as BucklingInput
      const baselineSolution = snapshot.baseline
        ? solveBuckling(snapshot.baseline.input as BucklingInput).solution
        : null
      setBucklingInput(input)
      setBucklingBaseline(
        snapshot.baseline && baselineSolution
          ? {
              input: snapshot.baseline.input as BucklingInput,
              solution: baselineSolution,
              savedAt: snapshot.baseline.savedAt,
            }
          : null,
      )
      const records = snapshot.predictions as unknown as PredictionRecord<BucklingInput>[]
      setBucklingPredictions(records)
      setBucklingPredictionId(records.length > 0 ? records[records.length - 1].recordId : null)
      setBucklingPredictionCursor(0)
      setBucklingQuizAnswers(snapshot.quizAnswers)
    } else if (lab === 'torsion') {
      const input = snapshot.input as TorsionInput
      const baselineSolution = snapshot.baseline
        ? solveTorsion(snapshot.baseline.input as TorsionInput).solution
        : null
      setTorsionInput(input)
      setTorsionBaseline(
        snapshot.baseline && baselineSolution
          ? {
              input: snapshot.baseline.input as TorsionInput,
              solution: baselineSolution,
              savedAt: snapshot.baseline.savedAt,
            }
          : null,
      )
      const records = snapshot.predictions as unknown as PredictionRecord<TorsionInput>[]
      setTorsionPredictions(records)
      setTorsionPredictionId(records.length > 0 ? records[records.length - 1].recordId : null)
      setTorsionPredictionCursor(0)
      setTorsionQuizAnswers(snapshot.quizAnswers)
      setTorsionCursorX(null)
    } else if (lab === 'axial') {
      const input = snapshot.input as AxialInput
      const baselineSolution = snapshot.baseline
        ? solveAxial(snapshot.baseline.input as AxialInput).solution
        : null
      setAxialInput(input)
      setAxialBaseline(
        snapshot.baseline && baselineSolution
          ? { input: snapshot.baseline.input as AxialInput, solution: baselineSolution, savedAt: snapshot.baseline.savedAt }
          : null,
      )
      const records = snapshot.predictions as unknown as PredictionRecord<AxialInput>[]
      setAxialPredictions(records)
      setAxialPredictionId(records.length > 0 ? records[records.length - 1].recordId : null)
      setAxialPredictionCursor(0)
      setAxialQuizAnswers(snapshot.quizAnswers)
      setAxialCursorX(null)
    } else {
      const input = snapshot.input as BeamInput
      const baselineSolution = snapshot.baseline
        ? solveBeam(snapshot.baseline.input as BeamInput).solution
        : null
      setBeamInput(input)
      setBeamBaseline(
        snapshot.baseline && baselineSolution
          ? { input: snapshot.baseline.input as BeamInput, solution: baselineSolution, savedAt: snapshot.baseline.savedAt }
          : null,
      )
      const records = snapshot.predictions as unknown as PredictionRecord<BeamInput>[]
      setBeamPredictions(records)
      setBeamPredictionId(records.length > 0 ? records[records.length - 1].recordId : null)
      setBeamPredictionCursor(0)
      setBeamQuizAnswers(snapshot.quizAnswers)
      setCursorX(null)
    }
    setToast('实验快照已恢复：模块、参数、A/B 对比状态与记录已还原')
  }

  const importSnapshot = (text: string): string | null => {
    const parsed = parseSnapshotText(text)
    if (!parsed.ok) {
      setToast(`导入失败：${parsed.error}`)
      return parsed.error
    }
    applySnapshot(parsed.snapshot)
    return null
  }

  const openReport = () => {
    const solution = isStress
      ? stressResult.solution
      : isBuckling
        ? bucklingResult.solution
        : isTorsion
          ? torsionResult.solution
          : isAxial
            ? axialResult.solution
            : beamResult.solution
    if (!solution) {
      setToast('当前参数无效，无法生成实验报告')
      return
    }
    setReportGeneratedAt(new Date().toLocaleString('zh-CN', { hour12: false }))
    setReportOpen(true)
  }

  return (
    <>
      <div className="app-shell min-h-screen">
        <TopNav active={moduleId} onSelect={selectModule} onPlanned={announcePlanned} />

        <main className="mx-auto max-w-[1680px] px-4 pb-12 pt-4 xl:px-6">
          <div className="grid grid-cols-1 gap-4 xl:grid-cols-[312px_minmax(0,1fr)_336px]">
            {isStress ? (
              <StressControlPanel
                input={stressInput}
                result={stressResult}
                units={units}
                activePreset={stressActivePreset}
                baselineSavedAt={stressBaseline?.savedAt ?? null}
                canSaveBaseline={stressValid}
                onPatch={patchStress}
                onPreset={applyStressPreset}
                onReset={resetStress}
                onUnits={setUnits}
                onSaveBaseline={saveStressBaseline}
                onClearBaseline={clearStressBaseline}
                onOpenReport={openReport}
                onExport={exportSnapshot}
                onImport={importSnapshot}
              />
            ) : isBuckling ? (
              <BucklingControlPanel
                input={bucklingInput}
                result={bucklingResult}
                units={units}
                activePreset={bucklingActivePreset}
                baselineSavedAt={bucklingBaseline?.savedAt ?? null}
                canSaveBaseline={bucklingValid}
                onPatch={patchBuckling}
                onPreset={applyBucklingPreset}
                onReset={resetBuckling}
                onUnits={setUnits}
                onSaveBaseline={saveBucklingBaseline}
                onClearBaseline={clearBucklingBaseline}
                onOpenReport={openReport}
                onExport={exportSnapshot}
                onImport={importSnapshot}
              />
            ) : isTorsion ? (
              <TorsionControlPanel
                input={torsionInput}
                result={torsionResult}
                units={units}
                activePreset={torsionActivePreset}
                baselineSavedAt={torsionBaseline?.savedAt ?? null}
                canSaveBaseline={torsionValid}
                onPatch={patchTorsion}
                onPreset={applyTorsionPreset}
                onReset={resetTorsion}
                onUnits={setUnits}
                onSaveBaseline={saveTorsionBaseline}
                onClearBaseline={clearTorsionBaseline}
                onOpenReport={openReport}
                onExport={exportSnapshot}
                onImport={importSnapshot}
              />
            ) : isAxial ? (
              <AxialControlPanel
                input={axialInput}
                result={axialResult}
                units={units}
                activePreset={axialActivePreset}
                baselineSavedAt={axialBaseline?.savedAt ?? null}
                canSaveBaseline={axialValid}
                onPatch={patchAxial}
                onPreset={applyAxialPreset}
                onReset={resetAxial}
                onUnits={setUnits}
                onSaveBaseline={saveAxialBaseline}
                onClearBaseline={clearAxialBaseline}
                onOpenReport={openReport}
                onExport={exportSnapshot}
                onImport={importSnapshot}
              />
            ) : (
              <ControlPanel
                input={beamInput}
                result={beamResult}
                units={units}
                activePreset={beamActivePreset}
                baselineSavedAt={beamBaseline?.savedAt ?? null}
                canSaveBaseline={beamValid}
                onPatch={patchBeam}
                onLoadType={switchLoadType}
                onPreset={applyBeamPreset}
                onReset={resetBeam}
                onUnits={setUnits}
                onSaveBaseline={saveBeamBaseline}
                onClearBaseline={clearBeamBaseline}
                onOpenReport={openReport}
                onExport={exportSnapshot}
                onImport={importSnapshot}
              />
            )}

            {isStress ? (
              stressActive ? (
                <StressWorkbench
                  input={stressActive.input}
                  solution={stressActive.solution}
                  result={stressResult}
                  frozen={stressFrozen}
                  baseline={stressBaseline}
                  onSaveBaseline={saveStressBaseline}
                  onClearBaseline={clearStressBaseline}
                  onOpenReport={openReport}
                  aiStatus={aiStatus}
                  aiOfflineReason={aiOfflineReason}
                />
              ) : (
                <section className="rounded-xl border border-hairline bg-white p-6 text-[12px] text-slate-500">
                  等待有效输入：请修正左侧参数后查看图表。
                </section>
              )
            ) : isBuckling ? (
              bucklingActive ? (
                <BucklingWorkbench
                  input={bucklingActive.input}
                  solution={bucklingActive.solution}
                  result={bucklingResult}
                  frozen={bucklingFrozen}
                  baseline={bucklingBaseline}
                  onSaveBaseline={saveBucklingBaseline}
                  onClearBaseline={clearBucklingBaseline}
                  onOpenReport={openReport}
                  aiStatus={aiStatus}
                  aiOfflineReason={aiOfflineReason}
                />
              ) : (
                <section className="rounded-xl border border-hairline bg-white p-6 text-[12px] text-slate-500">
                  等待有效输入：请修正左侧参数后查看图表。
                </section>
              )
            ) : isTorsion ? (
              torsionActive ? (
                <TorsionWorkbench
                  input={torsionActive.input}
                  solution={torsionActive.solution}
                  result={torsionResult}
                  cursorX={torsionCursorX}
                  onCursor={setTorsionCursorX}
                  frozen={torsionFrozen}
                  baseline={torsionBaseline}
                  onSaveBaseline={saveTorsionBaseline}
                  onClearBaseline={clearTorsionBaseline}
                  onOpenReport={openReport}
                  aiStatus={aiStatus}
                  aiOfflineReason={aiOfflineReason}
                />
              ) : (
                <section className="rounded-xl border border-hairline bg-white p-6 text-[12px] text-slate-500">
                  等待有效输入：请修正左侧参数后查看图表。
                </section>
              )
            ) : isAxial ? (
              axialActive ? (
                <AxialWorkbench
                  input={axialActive.input}
                  solution={axialActive.solution}
                  result={axialResult}
                  cursorX={axialCursorX}
                  onCursor={setAxialCursorX}
                  frozen={axialFrozen}
                  baseline={axialBaseline}
                  onSaveBaseline={saveAxialBaseline}
                  onClearBaseline={clearAxialBaseline}
                  onOpenReport={openReport}
                  aiStatus={aiStatus}
                  aiOfflineReason={aiOfflineReason}
                />
              ) : (
                <section className="rounded-xl border border-hairline bg-white p-6 text-[12px] text-slate-500">
                  等待有效输入：请修正左侧参数后查看图表。
                </section>
              )
            ) : beamActive ? (
              <Workbench
                input={beamActive.input}
                solution={beamActive.solution}
                result={beamResult}
                cursorX={cursorX}
                onCursor={setCursorX}
                onMoveLoad={(x) => patchBeam({ a: x })}
                moduleId={moduleId}
                frozen={beamFrozen}
                baseline={beamBaseline}
                onSaveBaseline={saveBeamBaseline}
                onClearBaseline={clearBeamBaseline}
                onOpenReport={openReport}
                aiStatus={aiStatus}
                aiOfflineReason={aiOfflineReason}
              />
            ) : (
              <section className="rounded-xl border border-hairline bg-white p-6 text-[12px] text-slate-500">
                等待有效输入：请修正左侧参数后查看图表。
              </section>
            )}

            {isStress
              ? stressActive && (
                  <StressEvidencePanel
                    input={stressActive.input}
                    solution={stressActive.solution}
                    valid={stressValid}
                    baseline={stressBaseline}
                    question={stressPredictionQuestion}
                    prediction={stressActivePrediction}
                    onLockPrediction={lockStressPrediction}
                    onSkipPrediction={skipStressPrediction}
                    onNextPrediction={nextStressPrediction}
                    onAbandonPrediction={abandonStressPrediction}
                    quizAnswers={stressQuizAnswers}
                    onQuizAnswer={answerStressQuiz}
                    onResetQuiz={resetStressQuiz}
                    aiStatus={aiStatus}
                    aiOfflineReason={aiOfflineReason}
                    onAiOffline={markAiOffline}
                    onApplyAiParams={applyStressAiParams}
                  />
                )
              : isBuckling
              ? bucklingActive && (
                  <BucklingEvidencePanel
                    input={bucklingActive.input}
                    solution={bucklingActive.solution}
                    valid={bucklingValid}
                    baseline={bucklingBaseline}
                    question={bucklingPredictionQuestion}
                    prediction={bucklingActivePrediction}
                    onLockPrediction={lockBucklingPrediction}
                    onSkipPrediction={skipBucklingPrediction}
                    onNextPrediction={nextBucklingPrediction}
                    onAbandonPrediction={abandonBucklingPrediction}
                    quizAnswers={bucklingQuizAnswers}
                    onQuizAnswer={answerBucklingQuiz}
                    onResetQuiz={resetBucklingQuiz}
                    aiStatus={aiStatus}
                    aiOfflineReason={aiOfflineReason}
                    onAiOffline={markAiOffline}
                    onApplyAiParams={applyBucklingAiParams}
                  />
                )
              : isTorsion
              ? torsionActive && (
                  <TorsionEvidencePanel
                    input={torsionActive.input}
                    solution={torsionActive.solution}
                    valid={torsionValid}
                    baseline={torsionBaseline}
                    question={torsionPredictionQuestion}
                    prediction={torsionActivePrediction}
                    onLockPrediction={lockTorsionPrediction}
                    onSkipPrediction={skipTorsionPrediction}
                    onNextPrediction={nextTorsionPrediction}
                    onAbandonPrediction={abandonTorsionPrediction}
                    quizAnswers={torsionQuizAnswers}
                    onQuizAnswer={answerTorsionQuiz}
                    onResetQuiz={resetTorsionQuiz}
                    aiStatus={aiStatus}
                    aiOfflineReason={aiOfflineReason}
                    onAiOffline={markAiOffline}
                    onApplyAiParams={applyTorsionAiParams}
                  />
                )
              : isAxial
              ? axialActive && (
                  <AxialEvidencePanel
                    input={axialActive.input}
                    solution={axialActive.solution}
                    valid={axialValid}
                    baseline={axialBaseline}
                    question={axialPredictionQuestion}
                    prediction={axialActivePrediction}
                    onLockPrediction={lockAxialPrediction}
                    onSkipPrediction={skipAxialPrediction}
                    onNextPrediction={nextAxialPrediction}
                    onAbandonPrediction={abandonAxialPrediction}
                    quizAnswers={axialQuizAnswers}
                    onQuizAnswer={answerAxialQuiz}
                    onResetQuiz={resetAxialQuiz}
                    aiStatus={aiStatus}
                    aiOfflineReason={aiOfflineReason}
                    onAiOffline={markAiOffline}
                    onApplyAiParams={applyAxialAiParams}
                  />
                )
              : beamActive && (
                  <EvidencePanel
                    input={beamActive.input}
                    solution={beamActive.solution}
                    valid={beamValid}
                    baseline={beamBaseline}
                    question={predictionQuestion}
                    prediction={beamActivePrediction}
                    onLockPrediction={lockBeamPrediction}
                    onSkipPrediction={skipBeamPrediction}
                    onNextPrediction={nextBeamPrediction}
                    onAbandonPrediction={abandonBeamPrediction}
                    quizAnswers={beamQuizAnswers}
                    onQuizAnswer={answerBeamQuiz}
                    onResetQuiz={resetBeamQuiz}
                    aiStatus={aiStatus}
                    aiOfflineReason={aiOfflineReason}
                    onAiOffline={markAiOffline}
                    onApplyAiParams={applyBeamAiParams}
                  />
                )}
          </div>
        </main>

        {toast && (
          <div
            role="status"
            className="fixed bottom-5 left-1/2 z-50 max-w-[90vw] -translate-x-1/2 rounded-lg border border-brand/20 bg-brand px-4 py-2 text-[11.5px] text-white shadow-lg"
          >
            {toast}
          </div>
        )}
      </div>

      {reportOpen && !isAxial && !isTorsion && !isStress && !isBuckling && beamResult.solution && (
        <ReportModal
          generatedAt={reportGeneratedAt || new Date().toLocaleString('zh-CN', { hour12: false })}
          moduleId={moduleId}
          input={beamInput}
          solution={beamResult.solution}
          units={units}
          baseline={beamBaseline}
          predictions={beamPredictions}
          quizAnswers={beamQuizAnswers}
          onClose={() => setReportOpen(false)}
          onExport={exportSnapshot}
          onImport={importSnapshot}
        />
      )}

      {reportOpen && isAxial && axialResult.solution && (
        <AxialReportModal
          generatedAt={reportGeneratedAt || new Date().toLocaleString('zh-CN', { hour12: false })}
          moduleId={moduleId}
          input={axialInput}
          solution={axialResult.solution}
          units={units}
          baseline={axialBaseline}
          predictions={axialPredictions}
          quizAnswers={axialQuizAnswers}
          onClose={() => setReportOpen(false)}
          onExport={exportSnapshot}
          onImport={importSnapshot}
        />
      )}
      {reportOpen && isStress && stressResult.solution && (
        <StressReportModal
          generatedAt={reportGeneratedAt || new Date().toLocaleString('zh-CN', { hour12: false })}
          moduleId={moduleId}
          input={stressInput}
          solution={stressResult.solution}
          units={units}
          baseline={stressBaseline}
          predictions={stressPredictions}
          quizAnswers={stressQuizAnswers}
          onClose={() => setReportOpen(false)}
          onExport={exportSnapshot}
          onImport={importSnapshot}
        />
      )}

      {reportOpen && isBuckling && bucklingResult.solution && (
        <BucklingReportModal
          generatedAt={reportGeneratedAt || new Date().toLocaleString('zh-CN', { hour12: false })}
          moduleId={moduleId}
          input={bucklingInput}
          solution={bucklingResult.solution}
          units={units}
          baseline={bucklingBaseline}
          predictions={bucklingPredictions}
          quizAnswers={bucklingQuizAnswers}
          onClose={() => setReportOpen(false)}
          onExport={exportSnapshot}
          onImport={importSnapshot}
        />
      )}
      {reportOpen && isTorsion && torsionResult.solution && (
        <TorsionReportModal
          generatedAt={reportGeneratedAt || new Date().toLocaleString('zh-CN', { hour12: false })}
          moduleId={moduleId}
          input={torsionInput}
          solution={torsionResult.solution}
          units={units}
          baseline={torsionBaseline}
          predictions={torsionPredictions}
          quizAnswers={torsionQuizAnswers}
          onClose={() => setReportOpen(false)}
          onExport={exportSnapshot}
          onImport={importSnapshot}
        />
      )}
    </>
  )
}
