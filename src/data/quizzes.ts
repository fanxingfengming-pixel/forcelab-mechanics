/**
 * 力觉 ForceLab —— 概念迁移题库
 *
 * 每道题均经过力学核对，答案与解析引用 src/data/model.ts 中的公式编号；
 * 本题库与具体输入参数解耦，可在任意工况下作答。
 */

export interface QuizChoice {
  id: string
  label: string
}

export interface QuizQuestion {
  id: string
  /** 题目分组标签 */
  topic: string
  prompt: string
  choices: readonly QuizChoice[]
  /** 正确选项 id */
  answerId: string
  explanation: string
  /** 公式编号引用，如 "F-01 · F-05" */
  formulaRef: string
}

export const QUIZZES: readonly QuizQuestion[] = [
  {
    id: 'Q01',
    topic: '静定反力',
    prompt: '静定简支梁仅把材料弹性模量 E 提高一倍，其他条件不变。两端支座反力会怎样变化？',
    choices: [
      { id: 'A', label: '支座反力不变' },
      { id: 'B', label: '支座反力减半' },
      { id: 'C', label: '支座反力加倍' },
      { id: 'D', label: '无法确定，取决于截面形状' },
    ],
    answerId: 'A',
    explanation:
      '静定结构的支座反力只由静力平衡条件确定，与 E、I 等刚度参数无关。E 加倍只改变挠度（δ ∝ 1/EI），不改变反力与内力。',
    formulaRef: 'F-01 · F-02',
  },
  {
    id: 'Q02',
    topic: '跨度敏感度',
    prompt: '跨中受集中力 P 的简支梁，若跨长 L 变为原来的 2 倍（P、E、I 不变），最大挠度约变为原来的多少倍？',
    choices: [
      { id: 'A', label: '2 倍' },
      { id: 'B', label: '4 倍' },
      { id: 'C', label: '8 倍' },
      { id: 'D', label: '16 倍' },
    ],
    answerId: 'C',
    explanation:
      '跨中集中力挠度 δ_max = P·L³/(48·E·I)，对 L 呈三次方敏感。L 加倍时 2³ = 8，挠度变为 8 倍。',
    formulaRef: 'F-08 · F-05',
  },
  {
    id: 'Q03',
    topic: '跨度敏感度',
    prompt: '全跨受均布荷载 q 的简支梁，若跨长 L 变为原来的 2 倍（q、E、I 不变），最大挠度约变为原来的多少倍？',
    choices: [
      { id: 'A', label: '2 倍' },
      { id: 'B', label: '4 倍' },
      { id: 'C', label: '8 倍' },
      { id: 'D', label: '16 倍' },
    ],
    answerId: 'D',
    explanation:
      '均布荷载最大挠度 δ_max = 5·q·L⁴/(384·E·I)，对 L 呈四次方敏感。L 加倍时 2⁴ = 16，挠度变为 16 倍。',
    formulaRef: 'F-06',
  },
  {
    id: 'Q04',
    topic: '剪力突变',
    prompt: '简支梁在集中力作用截面处，剪力图出现竖向突变。其根本原因是：',
    choices: [
      { id: 'A', label: '弯矩在该截面发生突变' },
      { id: 'B', label: '集中力使剪力左右极限相差一个 P' },
      { id: 'C', label: '支座反力在该截面发生突变' },
      { id: 'D', label: '挠曲线斜率在该截面不连续' },
    ],
    answerId: 'B',
    explanation:
      '对含集中力作用点的微段列竖向平衡，剪力左、右极限之差恰等于 −P（向下荷载），因此剪力图出现大小为 P 的竖向跳跃；弯矩仍连续，只是斜率（剪力）发生改变。',
    formulaRef: 'F-07 · F-03',
  },
  {
    id: 'Q05',
    topic: '挠曲线',
    prompt: '跨内偏心集中力（a ≠ L/2）作用的简支梁，最大挠度出现的位置是：',
    choices: [
      { id: 'A', label: '总在跨中 x = L/2' },
      { id: 'B', label: '总在荷载作用点 x = a' },
      { id: 'C', label: '位于荷载与跨中之间，偏向荷载一侧' },
      { id: 'D', label: '总在靠近荷载的支座处' },
    ],
    answerId: 'C',
    explanation:
      '令 dδ/dx = 0 可得：当 a ≤ L/2 时 x_max = L − √((L² − a²)/3)，该位置大于 a 且小于 L/2，即位于荷载与跨中之间、偏向荷载一侧；a > L/2 时由对称性处理。',
    formulaRef: 'F-05',
  },
  {
    id: 'Q06',
    topic: '内力关系',
    prompt: '全跨均布荷载简支梁在跨中截面处剪力为零，该截面的弯矩具有什么特征？',
    choices: [
      { id: 'A', label: '弯矩为零' },
      { id: 'B', label: '弯矩取极大值 q·L²/8' },
      { id: 'C', label: '弯矩取极小负值' },
      { id: 'D', label: '弯矩发生竖向突变' },
    ],
    answerId: 'B',
    explanation:
      '由 dM/dx = V 可知，剪力过零且由正变负时弯矩取极大值。均布荷载下跨中 V = 0，M 达到 M_max = q·L²/8。',
    formulaRef: 'F-07 · F-04',
  },
  {
    id: 'Q07',
    topic: '偏心荷载',
    prompt: '跨中集中力 P 的简支梁，最大弯矩 M_max = P·L/4。若把 P 从跨中移向支座，最大弯矩将：',
    choices: [
      { id: 'A', label: '增大' },
      { id: 'B', label: '减小' },
      { id: 'C', label: '保持不变' },
      { id: 'D', label: '先减小后增大' },
    ],
    answerId: 'B',
    explanation:
      '偏心集中力最大弯矩 M_max = P·a·b/L = P·a·(L − a)/L，在 a = L/2 时取最大值 P·L/4；向支座移动时 a·b 减小，最大弯矩随之减小。',
    formulaRef: 'F-03 · F-08',
  },
  {
    id: 'Q08',
    topic: '刚度与曲率',
    prompt: '由挠曲线近似微分方程 δ″ = M/(E·I) 判断：其他条件不变，把抗弯刚度 EI 提高一倍，曲率与挠度将如何变化？',
    choices: [
      { id: 'A', label: '曲率减半，挠度减半' },
      { id: 'B', label: '曲率加倍，挠度加倍' },
      { id: 'C', label: '曲率不变，挠度减半' },
      { id: 'D', label: '曲率减半，挠度变为 1/4' },
    ],
    answerId: 'A',
    explanation:
      '弯矩 M 与刚度无关，曲率 κ ≈ M/(E·I) 与 EI 成反比；在小变形线性范围内，整条挠曲线按 1/EI 线性缩放，因此 EI 加倍时曲率与挠度均减半。',
    formulaRef: 'F-09 · F-05',
  },
]

export function findQuiz(id: string): QuizQuestion | undefined {
  return QUIZZES.find((quiz) => quiz.id === id)
}
