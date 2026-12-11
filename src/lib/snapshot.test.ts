import { describe, expect, it } from 'vitest'
import type { BeamInput } from '../types/beam'
import type { AxialInput } from '../types/axial'
import type { TorsionInput } from '../types/torsion'
import type { BucklingInput } from '../types/buckling'
import { DEFAULT_UNITS } from '../types/display'
import {
  SNAPSHOT_APP,
  SNAPSHOT_VERSION,
  parseSnapshot,
  parseSnapshotText,
  type ExperimentSnapshot,
} from './snapshot'

const INPUT: BeamInput = { loadType: 'point_load', L: 4, E: 200e9, I: 8e-6, P: 10e3, a: 2 }
const NOW = '2026-12-09T10:00:00.000Z'

function baseSnapshot(): ExperimentSnapshot {
  return {
    app: SNAPSHOT_APP,
    schemaVersion: SNAPSHOT_VERSION,
    exportedAt: NOW,
    moduleId: 'M1',
    units: DEFAULT_UNITS,
    input: INPUT,
    baseline: { input: { ...INPUT, E: 400e9 }, savedAt: NOW },
    predictions: [
      {
        recordId: 'pred-1',
        questionId: 'P-E2',
        choiceId: 'A',
        status: 'verified',
        baselineInput: INPUT,
        lockedAt: NOW,
        verifiedAt: NOW,
        correct: true,
        actualRatios: { RA: 1, RB: 1, Mmax: 1, dmax: 0.5 },
      },
      {
        recordId: 'pred-2',
        questionId: 'P-I2',
        choiceId: null,
        status: 'skipped',
        baselineInput: INPUT,
        lockedAt: NOW,
        verifiedAt: null,
        correct: null,
        actualRatios: null,
      },
    ],
    quizAnswers: { Q01: 'A', Q03: 'D' },
    aiTeachingLog: [],
  }
}

describe('实验快照：序列化与校验', () => {
  it('合法快照可通过 JSON 往返并 100% 保留记录', () => {
    const result = parseSnapshotText(JSON.stringify(baseSnapshot()))
    expect(result.ok).toBe(true)
    if (!result.ok) return
    expect(result.snapshot.input).toEqual(INPUT)
    expect((result.snapshot.baseline?.input as BeamInput).E).toBe(400e9)
    expect(result.snapshot.predictions).toHaveLength(2)
    expect(result.snapshot.predictions[0].correct).toBe(true)
    expect(result.snapshot.quizAnswers).toEqual({ Q01: 'A', Q03: 'D' })
  })

  it('非法输入参数（L = 0）被拒绝', () => {
    const snapshot = baseSnapshot()
    snapshot.input = { ...INPUT, L: 0 }
    const result = parseSnapshot(snapshot)
    expect(result.ok).toBe(false)
  })

  it('非法对比基准参数被拒绝', () => {
    const snapshot = baseSnapshot()
    snapshot.baseline = { input: { ...INPUT, a: 5 }, savedAt: NOW }
    expect(parseSnapshot(snapshot).ok).toBe(false)
  })

  it('不存在的预测题目 / 选项被拒绝', () => {
    const badQuestion = baseSnapshot()
    badQuestion.predictions[0] = { ...badQuestion.predictions[0], questionId: 'NOT-EXIST' }
    expect(parseSnapshot(badQuestion).ok).toBe(false)

    const badChoice = baseSnapshot()
    badChoice.predictions[0] = { ...badChoice.predictions[0], choiceId: 'Z' }
    expect(parseSnapshot(badChoice).ok).toBe(false)
  })

  it('预测记录状态不自洽时被拒绝', () => {
    const snapshot = baseSnapshot()
    snapshot.predictions[1] = { ...snapshot.predictions[1], choiceId: 'A' }
    expect(parseSnapshot(snapshot).ok).toBe(false)
  })

  it('不存在的迁移题题号被拒绝', () => {
    const snapshot = baseSnapshot()
    snapshot.quizAnswers = { Q99: 'A' }
    expect(parseSnapshot(snapshot).ok).toBe(false)
  })

  it('非 JSON 文本给出明确错误', () => {
    const result = parseSnapshotText('not-json')
    expect(result.ok).toBe(false)
    if (!result.ok) expect(result.error).toContain('JSON')
  })
})

describe('实验快照：M2 轴向拉压兼容', () => {
  const AXIAL: AxialInput = { L: 2, A: 400e-6, E: 200e9, F: 40e3 }

  function axialSnapshot(): ExperimentSnapshot {
    return {
      app: SNAPSHOT_APP,
      schemaVersion: SNAPSHOT_VERSION,
      exportedAt: NOW,
      moduleType: 'axial',
      moduleId: 'M2',
      units: DEFAULT_UNITS,
      input: AXIAL,
      baseline: { input: { ...AXIAL, E: 400e9 }, savedAt: NOW },
      predictions: [
        {
          recordId: 'axial-pred-1',
          questionId: 'X-E2',
          choiceId: 'B',
          status: 'verified',
          baselineInput: AXIAL,
          lockedAt: NOW,
          verifiedAt: NOW,
          correct: true,
          actualRatios: { N: 1, sigma: 1, dL: 0.5 },
        },
      ],
      quizAnswers: { AQ01: 'A', AQ03: 'B' },
      aiTeachingLog: [],
    }
  }

  it('moduleType=axial 的快照可完整往返', () => {
    const result = parseSnapshotText(JSON.stringify(axialSnapshot()))
    expect(result.ok).toBe(true)
    if (!result.ok) return
    expect(result.snapshot.moduleType).toBe('axial')
    expect(result.snapshot.moduleId).toBe('M2')
    expect(result.snapshot.input).toEqual(AXIAL)
    expect((result.snapshot.baseline?.input as AxialInput).E).toBe(400e9)
    expect(result.snapshot.predictions[0].questionId).toBe('X-E2')
    expect(result.snapshot.quizAnswers).toEqual({ AQ01: 'A', AQ03: 'B' })
  })

  it('moduleType 与 moduleId 不一致时被拒绝', () => {
    const snapshot = axialSnapshot()
    snapshot.moduleId = 'M1'
    expect(parseSnapshot(snapshot).ok).toBe(false)
  })

  it('轴向模块引用梁题目/梁迁移题时被拒绝', () => {
    const badPrediction = axialSnapshot()
    badPrediction.predictions[0] = { ...badPrediction.predictions[0], questionId: 'P-E2' }
    expect(parseSnapshot(badPrediction).ok).toBe(false)

    const badQuiz = axialSnapshot()
    badQuiz.quizAnswers = { Q01: 'A' }
    expect(parseSnapshot(badQuiz).ok).toBe(false)
  })
})

describe('实验快照：M3 圆轴扭转', () => {
  const TORSION: TorsionInput = { L: 2, d: 0.04, G: 80e9, T: 1000 }

  function torsionSnapshot(): ExperimentSnapshot {
    return {
      app: SNAPSHOT_APP,
      schemaVersion: SNAPSHOT_VERSION,
      exportedAt: NOW,
      moduleType: 'torsion',
      moduleId: 'M3',
      units: DEFAULT_UNITS,
      input: TORSION,
      baseline: { input: { ...TORSION, T: 2000 }, savedAt: NOW },
      predictions: [
        {
          recordId: 'torsion-pred-1',
          questionId: 'R-D2',
          choiceId: 'A',
          status: 'verified',
          baselineInput: TORSION,
          lockedAt: NOW,
          verifiedAt: NOW,
          correct: true,
          actualRatios: { tauMax: 0.125, phi: 0.0625 },
        },
      ],
      quizAnswers: { TQ01: 'D', TQ02: 'B' },
      aiTeachingLog: [],
    }
  }

  it('moduleType=torsion 的快照可完整往返', () => {
    const result = parseSnapshotText(JSON.stringify(torsionSnapshot()))
    expect(result.ok).toBe(true)
    if (!result.ok) return
    expect(result.snapshot.moduleType).toBe('torsion')
    expect(result.snapshot.moduleId).toBe('M3')
    expect(result.snapshot.input).toEqual(TORSION)
    expect((result.snapshot.baseline?.input as TorsionInput).T).toBe(2000)
    expect(result.snapshot.predictions[0].questionId).toBe('R-D2')
    expect(result.snapshot.quizAnswers).toEqual({ TQ01: 'D', TQ02: 'B' })
  })

  it('moduleType 与 moduleId 不一致或引用梁/轴向题目时被拒绝', () => {
    const wrongModule = torsionSnapshot()
    wrongModule.moduleId = 'M1'
    expect(parseSnapshot(wrongModule).ok).toBe(false)

    const badPrediction = torsionSnapshot()
    badPrediction.predictions[0] = { ...badPrediction.predictions[0], questionId: 'P-E2' }
    expect(parseSnapshot(badPrediction).ok).toBe(false)

    const badQuiz = torsionSnapshot()
    badQuiz.quizAnswers = { Q01: 'A' }
    expect(parseSnapshot(badQuiz).ok).toBe(false)
  })
})

describe('实验快照：M6 压杆稳定', () => {
  const BUCKLING: BucklingInput = { L: 3, d: 0.04, E: 200e9, P: 20e3, supportType: 'pinned_pinned' }

  function bucklingSnapshot(): ExperimentSnapshot {
    return {
      app: SNAPSHOT_APP,
      schemaVersion: SNAPSHOT_VERSION,
      exportedAt: NOW,
      moduleType: 'buckling',
      moduleId: 'M6',
      units: DEFAULT_UNITS,
      input: BUCKLING,
      baseline: { input: { ...BUCKLING, supportType: 'fixed_fixed' }, savedAt: NOW },
      predictions: [
        {
          recordId: 'buckling-pred-1',
          questionId: 'R-K-SUPPORT-FF',
          choiceId: 'A',
          status: 'verified',
          baselineInput: BUCKLING,
          lockedAt: NOW,
          verifiedAt: NOW,
          correct: true,
          actualRatios: { criticalLoad: 4 },
        },
      ],
      quizAnswers: { KQ01: 'B', KQ03: 'C' },
      aiTeachingLog: [],
    }
  }

  it('moduleType=buckling 的工况、A/B、预测和概念题可完整往返', () => {
    const result = parseSnapshotText(JSON.stringify(bucklingSnapshot()))
    expect(result.ok).toBe(true)
    if (!result.ok) return
    expect(result.snapshot.moduleType).toBe('buckling')
    expect(result.snapshot.moduleId).toBe('M6')
    expect(result.snapshot.input).toEqual(BUCKLING)
    expect((result.snapshot.baseline?.input as BucklingInput).supportType).toBe('fixed_fixed')
    expect(result.snapshot.predictions[0].actualRatios).toEqual({ criticalLoad: 4 })
    expect(result.snapshot.quizAnswers).toEqual({ KQ01: 'B', KQ03: 'C' })
  })

  it('拒绝模块不一致、非法约束、跨模块预测与概念题', () => {
    const wrongModule = bucklingSnapshot()
    wrongModule.moduleId = 'M1'
    expect(parseSnapshot(wrongModule).ok).toBe(false)

    const wrongSupport = bucklingSnapshot()
    wrongSupport.input = { ...BUCKLING, supportType: 'invalid' } as unknown as BucklingInput
    expect(parseSnapshot(wrongSupport).ok).toBe(false)

    const badPrediction = bucklingSnapshot()
    badPrediction.predictions[0] = { ...badPrediction.predictions[0], questionId: 'P-E2' }
    expect(parseSnapshot(badPrediction).ok).toBe(false)

    const badQuiz = bucklingSnapshot()
    badQuiz.quizAnswers = { Q01: 'A' }
    expect(parseSnapshot(badQuiz).ok).toBe(false)
  })
})
