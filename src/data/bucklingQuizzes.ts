/** 力觉 ForceLab —— M6 压杆稳定概念迁移题库 */

import type { QuizQuestion } from './quizzes'

export const BUCKLING_QUIZZES: readonly QuizQuestion[] = [
  {
    id: 'KQ01',
    topic: '计算长度系数敏感度',
    prompt: '理想细长压杆的材料、截面与杆长均不变，仅把计算长度系数 μ 减半。欧拉临界力 P_cr 如何变化？',
    choices: [
      { id: 'A', label: '变为原来的 2 倍' },
      { id: 'B', label: '变为原来的 4 倍' },
      { id: 'C', label: '变为原来的 1/2' },
      { id: 'D', label: '保持不变' },
    ],
    answerId: 'B',
    explanation:
      '计算长度 l_e=μL，欧拉临界力 P_cr=π²EI/l_e²，与 μ² 成反比。μ 减半时，P_cr 增大为原来的 1/(1/2)²=4 倍。',
    formulaRef: 'K-03 · K-05',
  },
  {
    id: 'KQ02',
    topic: '材料强度与稳定',
    prompt:
      '同一理想细长钢压杆改用屈服强度显著提高、但弹性模量 E 与普通钢基本相同的高强钢，几何与约束不变。其欧拉临界力 P_cr 通常会怎样？',
    choices: [
      { id: 'A', label: '随屈服强度同比例显著提高' },
      { id: 'B', label: '基本不变，因为 E 与截面惯性矩 I 基本不变' },
      { id: 'C', label: '必然降为原来的一半' },
      { id: 'D', label: '变为零，因为高强钢不会屈曲' },
    ],
    answerId: 'B',
    explanation:
      '细长杆欧拉临界力由 E、I 与计算长度决定，不直接包含屈服强度。普通钢与高强钢的弹性模量通常相近，因此提高强度等级不能显著提高其欧拉临界力。',
    formulaRef: 'K-02 · K-05',
  },
  {
    id: 'KQ03',
    topic: '欧拉公式适用条件',
    prompt: '关于本模块采用的教学阈值 λ_p=100，下列理解正确的是：',
    choices: [
      { id: 'A', label: '它是适用于所有材料和规范的固定界限，λ<100 时杆件绝不失稳' },
      { id: 'B', label: 'λ≥100 即可忽略轴心受压、线弹性等模型假设' },
      {
        id: 'C',
        label: '它仅用于提示本模块何时参考欧拉细长杆解；λ<100 时欧拉公式可能高估临界力，需采用其他模型',
      },
      { id: 'D', label: '它是钢材屈服强度与弹性模量之比的精确计算结果' },
    ],
    answerId: 'C',
    explanation:
      'λ_p=100 是本模块统一采用的教学提示阈值，不是通用规范值。欧拉解以理想轴心受压、线弹性与细长杆为前提；λ<100 时中柔度或短粗杆的破坏可能受塑性等效应控制，不能直接套用欧拉结果。',
    formulaRef: 'K-04 · K-06 · K-08',
  },
]

export function findBucklingQuiz(id: string): QuizQuestion | undefined {
  return BUCKLING_QUIZZES.find((quiz) => quiz.id === id)
}
