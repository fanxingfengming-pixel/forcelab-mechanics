/**
 * 力觉 ForceLab —— 实验记录数据类型（可序列化为 JSON 快照）
 */

import type { BeamInput } from './beam'

export type PredictionStatus = 'open' | 'verified' | 'skipped'

/** 一次预测记录（锁定预测时保存基准输入，验证后写入实际结果） */
export interface PredictionRecord<TInput = BeamInput> {
  /** 记录唯一 id */
  recordId: string
  /** 预测题 id（对应 src/data/predictions.ts 或 axialPredictions.ts） */
  questionId: string
  /** 用户选择；跳过时为 null */
  choiceId: string | null
  status: PredictionStatus
  /** 锁定预测时的输入参数（验证基准） */
  baselineInput: TInput
  /** 锁定时间 ISO 字符串 */
  lockedAt: string
  /** 自动验证时间 ISO 字符串 */
  verifiedAt: string | null
  /** 预测是否正确；未验证为 null */
  correct: boolean | null
  /** 验证时计算的实际变化倍数 */
  actualRatios: Record<string, number> | null
}

/** 迁移题作答记录：quizId → choiceId */
export type QuizAnswers = Record<string, string>
