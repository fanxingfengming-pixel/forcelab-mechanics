/**
 * 力觉 ForceLab —— M3 圆轴扭转概念迁移题库（经力学核对）
 */

import type { QuizQuestion } from './quizzes'

export const TORSION_QUIZZES: readonly QuizQuestion[] = [
  {
    id: 'TQ01',
    topic: '直径四次方敏感度',
    prompt: '等截面实心圆轴，其他条件不变，仅把直径 d 加倍。极惯性矩 Jp 变为原来的多少倍？',
    choices: [
      { id: 'A', label: '2 倍' },
      { id: 'B', label: '4 倍' },
      { id: 'C', label: '8 倍' },
      { id: 'D', label: '16 倍' },
    ],
    answerId: 'D',
    explanation:
      'Jp = π·d⁴/32 与直径的四次方成正比，d 加倍时 Jp 变为 2⁴ = 16 倍；抗扭截面系数 Wt = π·d³/16 变为 8 倍，因此 τ_max 变为 1/8、φ 变为 1/16。',
    formulaRef: 'T-01 · T-02 · T-03',
  },
  {
    id: 'TQ02',
    topic: '切应力分布',
    prompt: '圆轴扭转时，横截面上的切应力沿半径方向如何分布？',
    choices: [
      { id: 'A', label: '沿半径均匀分布，各处都等于 τ_max' },
      { id: 'B', label: '圆心处为零，外表面最大，沿半径线性增大' },
      { id: 'C', label: '圆心处最大，外表面为零' },
      { id: 'D', label: '按半径的平方增大，外表面最大' },
    ],
    answerId: 'B',
    explanation:
      '由 τ(ρ) = T·ρ/Jp 可知，切应力与半径 ρ 成正比：圆心 ρ = 0 处切应力为零，外表面 ρ = d/2 处达到最大值 τ_max = T/Wt，沿半径线性分布。',
    formulaRef: 'T-04 · T-03',
  },
  {
    id: 'TQ03',
    topic: '空心圆轴',
    prompt: '工程中常采用空心圆轴代替等外径实心圆轴，其主要力学原因是：',
    choices: [
      { id: 'A', label: '空心轴抗扭截面系数一定更大' },
      { id: 'B', label: '圆心附近切应力很小，把材料移到外缘可提高材料利用率' },
      { id: 'C', label: '空心轴的剪切模量 G 更高' },
      { id: 'D', label: '空心轴不会产生扭转角' },
    ],
    answerId: 'B',
    explanation:
      '扭转切应力沿半径线性分布，圆心附近材料承担的切应力很小。把材料移到外缘可在相近用钢量下获得更大的极惯性矩 Jp 与抗扭刚度 GJp，从而节省材料并减轻自重。',
    formulaRef: 'T-04 · T-06',
  },
]

export function findTorsionQuiz(id: string): QuizQuestion | undefined {
  return TORSION_QUIZZES.find((quiz) => quiz.id === id)
}
