/**
 * 力觉 ForceLab —— 离线规则引导（非实时大模型）
 *
 * 当未配置 API Key、请求超时或网络异常时启用：
 * 依据当前工况与常见学习误区，生成带 factId 占位符的本地校核概念卡片。
 * 文案明确标注“本地规则”，绝不冒充在线 AI。
 */

import { extractFactIds } from './aiContract'
import type { BeamInput, BeamSolution } from '../types/beam'
import type { AxialInput, AxialSolution } from '../types/axial'
import type { TorsionInput, TorsionSolution } from '../types/torsion'
import type { BucklingInput, BucklingSolution } from '../types/buckling'
import type { StressInput, StressSolution } from '../types/stress'
import type { ExplainData, ExplainPredictionContext } from '../types/ai'

export interface OfflineExplainInput {
  input: BeamInput
  solution: BeamSolution
  prediction: ExplainPredictionContext | null
}

export interface AxialOfflineExplainInput {
  input: AxialInput
  solution: AxialSolution
  prediction: ExplainPredictionContext | null
}

export interface TorsionOfflineExplainInput {
  input: TorsionInput
  solution: TorsionSolution
  prediction: ExplainPredictionContext | null
}

export interface BucklingOfflineExplainInput {
  input: BucklingInput
  solution: BucklingSolution
  prediction: ExplainPredictionContext | null
}

export interface StressOfflineExplainInput {
  input: StressInput
  solution: StressSolution
  prediction: ExplainPredictionContext | null
}

/** 生成离线校核讲解（占位符由前端统一替换为求解器真实数值） */
export function buildOfflineExplanation({ input, solution, prediction }: OfflineExplainInput): ExplainData {
  const isPoint = input.loadType === 'point_load'

  const opening =
    '本地规则校核：以下内容按当前工况与常见学习误区生成，不是实时大模型回答。'

  const working = isPoint
    ? `当前工况为跨内集中力：跨长 {{input.L}}，集中力 {{input.P}} 作用于 {{input.a}}。由静力平衡可得支座反力 {{reaction.RA}} 与 {{reaction.RB}}；跨内最大弯矩 {{moment.max}} 出现在荷载作用截面，最大挠度 {{deflection.max}} 位于 {{deflection.max.x}} 处，挠跨比 {{deflection.ratio}}。抗弯刚度 EI = {{stiffness.EI}} 只影响挠度，不改变支座反力与弯矩。`
    : `当前工况为全跨均布荷载：跨长 {{input.L}}，均布荷载 {{input.q}}。两侧支座反力 {{reaction.RA}}，跨中最大弯矩 {{moment.max}}，最大挠度 {{deflection.max}} 位于 {{deflection.max.x}} 处，挠跨比 {{deflection.ratio}}。均布荷载下最大挠度对跨长非常敏感，改变跨长时挠度变化远快于弯矩。`

  const rangeNote =
    solution.deflectionRatio > 0.01
      ? '注意：当前挠跨比已超过线弹性小变形理论的适用阈值，挠度结果只适合做定性观察。'
      : ''

  const misconception = isPoint
    ? '常见误区：认为加大弹性模量 E 会同时降低弯矩。静定梁的反力与弯矩只由平衡方程和荷载分布决定，E 只通过抗弯刚度 EI 影响挠度。'
    : '常见误区：认为跨长加倍时最大挠度也只翻倍。均布荷载下挠度对跨长更敏感，其增长远快于弯矩。'

  const socraticHint = !prediction
    ? '先做一个预测：若把弹性模量 E 加倍，最大挠度会变成原来的几倍？再到控制台调节参数验证。'
    : prediction.correct === false
      ? '先不急着看答案：请把视线移到挠度曲线，比较参数改变前后峰值的相对变化；再看弯矩图，峰值的水平位置有没有移动？'
      : prediction.correct === true
        ? '你的预测与求解结果一致。请用剪力图和弯矩图解释：为什么改变刚度类参数没有改变支座反力？'
        : '请先锁定一个预测，再调参验证，最后用曲线解释你的判断依据。'

  const nextExperiment = isPoint
    ? '在左侧控制台把弹性模量 E 调整为当前值的 2 倍，保持 L、I、P、a 不变：观察挠度曲线峰值是否减半，同时确认剪力、弯矩图保持不变。'
    : '在左侧控制台把跨长 L 调整为当前值的 2 倍，保持 q、E、I 不变：观察挠度峰值与弯矩峰值的变化幅度差异，并与预测题对照。'

  const narration = [opening, working, rangeNote, misconception].filter(Boolean).join('\n\n')

  return {
    narration,
    citations: extractFactIds(narration),
    socraticHint,
    nextExperiment,
  }
}

/** M3 圆轴扭转的离线校核讲解（占位符由前端统一替换为求解器真实数值） */
export function buildTorsionOfflineExplanation({
  input,
  solution,
  prediction,
}: TorsionOfflineExplainInput): ExplainData {
  const opening = '本地规则校核：以下内容按当前圆轴工况与常见学习误区生成，不是实时大模型回答。'

  const working =
    '当前为等截面实心圆轴扭转：轴长 {{input.L}}，圆轴直径 {{input.d}}，剪切模量 {{input.G}}，' +
    '外加扭矩 {{input.T}}（正值为正向扭转）。由扭转理论可得极惯性矩 {{T-01}}、' +
    '抗扭截面系数 {{T-02}}、最大切应力 {{T-03}}、自由端扭转角 {{T-04}}、单位长度扭转角 {{T-05}}；' +
    '抗扭刚度 GJp = {{T-06}}。切应力沿半径线性分布：圆心为零、外表面最大。'

  const rangeNote =
    Math.abs(solution.maxShearStrain) > 0.002
      ? '注意：当前最大切应变已超过线弹性小变形教学提示阈值，切应力与扭转角结果只适合定性观察。'
      : ''

  const misconception =
    '常见误区：认为直径加倍后切应力与扭转角都只减半。τ_max 与 d³ 成反比、φ 与 d⁴ 成反比，直径对扭转的影响是高度非线性的。'

  const socraticHint = !prediction
    ? '先做一个预测：保持扭矩与轴长不变，把直径加倍，最大切应力与扭转角分别变为原来的几分之几？再到控制台调参验证。'
    : prediction.correct === false
      ? '先不急着看答案：比较方案 A/B 的最大切应力与扭转角，哪一项对直径更敏感？再用 τ_max 与 φ 的公式说明原因。'
      : prediction.correct === true
        ? '你的预测与求解结果一致。请用 τ_max = T/Wt 与 φ = T·L/(G·Jp) 解释：为什么直径加倍时切应力变为 1/8、扭转角变为 1/16？'
        : '请先锁定一个预测，再调参验证，最后用公式解释你的判断依据。'

  const nextExperiment =
    Math.abs(input.T) < 1e-9
      ? '先在左侧控制台施加一个非零扭矩（例如 +1 kN·m），观察扭矩图、扭转角图与外表面切应力箭头。'
      : '在左侧控制台把圆轴直径 d 调整为当前值的 2 倍，保持 L、G、T 不变：观察 τ_max 是否变为 1/8，同时确认扭矩图为常值。'

  const narration = [opening, working, rangeNote, misconception].filter(Boolean).join('\n\n')

  return {
    narration,
    citations: extractFactIds(narration),
    socraticHint,
    nextExperiment,
  }
}
/** M6 压杆稳定的离线校核讲解。 */
export function buildBucklingOfflineExplanation({
  input,
  solution,
  prediction,
}: BucklingOfflineExplainInput): ExplainData {
  const opening = '本地规则校核：以下内容按当前压杆工况与常见学习误区生成，不是实时大模型回答。'
  const working =
    '当前为理想轴心受压等截面实心圆杆：杆长 {{input.L}}，直径 {{input.d}}，弹性模量 {{input.E}}，' +
    '轴向压力 {{input.P}}，长度因数 {{input.mu}}。由同源求解器得到截面积 {{K-01}}、截面惯性矩 {{K-02}}、' +
    '计算长度 {{K-03}}、柔度 {{K-04}}、欧拉临界力 {{K-05}}、欧拉临界应力 {{K-06}} 与当前名义压应力 {{K-07}}。' +
    '临界力与长度因数的平方成反比，与弹性模量和截面惯性矩成正比；施加压力不改变临界力本身。'
  const rangeNote =
    solution.slenderness < 100
      ? '注意：当前柔度低于教学阈值，不属于细长压杆，欧拉公式可能高估临界力；本结果不构成工程规范验算。'
      : ''
  const stabilityNote =
    solution.stability === 'critical_exceeded'
      ? '当前压力已达到或超过欧拉临界荷载，图示仅用于提示失稳风险，不描述真实后屈曲大变形。'
      : '当前压力低于欧拉临界荷载；可比较名义压应力与临界应力的差距理解稳定裕度。'
  const misconception =
    '常见误区：认为换用高强钢就能按强度提高倍数提升细长杆临界力。欧拉临界力取决于弹性模量 E，而非材料屈服强度；多数钢材的 E 接近。'
  const socraticHint = !prediction
    ? '先预测：保持 L、d、E 不变，把两端铰支改为两端固定，P_cr 会变为原来的多少倍？再切换约束验证。'
    : prediction.correct === false
      ? '先比较方案 A/B 的计算长度与柔度，再观察 σ_cr–λ 曲线：μ 变小后，临界力为何按平方反比增大？'
      : prediction.correct === true
        ? '你的预测与求解结果一致。请用 P_cr = π²EI/(μL)² 解释约束改变时各量的变化。'
        : '请先锁定一个预测，再调整端部约束，最后用计算长度与柔度解释结果。'
  const nextExperiment =
    input.P === 0
      ? '先施加一个非零轴向压力，比较当前名义压应力与欧拉临界应力，再观察稳定状态。'
      : '保存当前工况为方案 A，再把端部约束切换为两端固定，比较计算长度、柔度与欧拉临界力的变化。'

  const narration = [opening, working, rangeNote, stabilityNote, misconception].filter(Boolean).join('\n\n')
  return { narration, citations: extractFactIds(narration), socraticHint, nextExperiment }
}

export function buildAxialOfflineExplanation({
  input,
  solution,
  prediction,
}: AxialOfflineExplainInput): ExplainData {  const opening = '本地规则校核：以下内容按当前杆件工况与常见学习误区生成，不是实时大模型回答。'

  const working =
    '当前为等截面直杆轴向拉压：杆长 {{input.L}}，截面积 {{input.A}}，弹性模量 {{input.E}}，' +
    '轴向力 {{input.F}}（拉正压负）。由截面法可得全杆轴力 {{A-01}}，正应力 {{A-02}}，' +
    '正应变 {{A-03}}，轴向总变形 {{A-04}}；抗拉压刚度 EA = {{A-05}}。' +
    '轴力与正应力只由 F 和 A 决定，弹性模量 E 只通过 EA 影响变形。'

  const rangeNote =
    Math.abs(solution.strain) > 0.002
      ? '注意：当前应变已超过线弹性小变形教学提示阈值，应力和变形结果只适合定性观察。'
      : ''

  const misconception =
    '常见误区：认为加大弹性模量 E 会降低正应力。σ = F/A 与 E 无关，E 加倍只会让 ΔL = F·L/(E·A) 减半。'

  const socraticHint = !prediction
    ? '先做一个预测：保持 F 与 A 不变，把 E 加倍，正应力 σ 与轴向变形 ΔL 分别会怎样变化？再到控制台调参验证。'
    : prediction.correct === false
      ? '先不急着看答案：比较方案 A/B 的正应力与轴向变形，哪一项随 E 改变？再用 σ = F/A 与 ΔL = F·L/(E·A) 说明原因。'
      : prediction.correct === true
        ? '你的预测与求解结果一致。请用 σ = F/A 与 ΔL = F·L/(E·A) 解释：为什么 E 加倍只让 ΔL 减半，而 σ 不变？'
        : '请先锁定一个预测，再调参验证，最后用公式解释你的判断依据。'

  const nextExperiment =
    Math.abs(input.F) < 1e-9
      ? '先在左侧控制台施加一个非零轴向力（例如 +40 kN），观察轴力图、位移图与固定端反力。'
      : '在左侧控制台把弹性模量 E 调整为当前值的 2 倍，保持 L、A、F 不变：观察 ΔL 是否减半，同时确认轴力 N 与正应力 σ 不变。'

  const narration = [opening, working, rangeNote, misconception].filter(Boolean).join('\n\n')

  return {
    narration,
    citations: extractFactIds(narration),
    socraticHint,
    nextExperiment,
  }
}

/** M5 应力与强度的离线校核讲解（占位符由前端统一替换为求解器真实数值）。 */
export function buildStressOfflineExplanation({
  input,
  solution,
  prediction,
}: StressOfflineExplainInput): ExplainData {
  const opening = '本地规则校核：以下内容按当前截面工况与常见学习误区生成，不是实时大模型回答。'

  const working =
    '当前为矩形截面拉弯组合正应力叠加：截面宽度 {{input.b}}，截面高度 {{input.h}}，' +
    '轴向力 {{input.N}}（拉正压负），弯矩 {{input.M}}（正弯矩使下边缘受拉），教学参考许用应力 {{input.sigmaAllow}}。' +
    '由同源求解器得到截面积 {{S-01}}、惯性矩 {{S-02}}、抗弯截面系数 {{S-03}}、轴向正应力 {{S-04}}、' +
    '弯曲最大正应力幅值 {{S-05}}、上边缘正应力 {{S-06}}、下边缘正应力 {{S-07}}、' +
    '截面最大绝对正应力 {{S-08}} 与应力利用率 {{S-09}}。'

  const rangeNote =
    solution.strengthState === 'exceeded'
      ? '注意：当前 σ_abs_max 已超过教学参考许用应力 [σ]（η > 1.0），教学上应增大截面或减小荷载；该比较仅作教学参考，不构成工程规范验算。'
      : ''

  const axisNote =
    solution.neutralAxisOffset === null
      ? '当前弯矩为零，截面只有均匀的正（压）应力，不存在弯曲应力梯度。'
      : solution.neutralAxisInside
        ? '拉弯组合使实际中性轴偏离形心轴：令 σ(y) = σ_N + M·y/Iz = 0 可解出 y_0 = −σ_N·Iz/M，可在叠加总应力图中观察橙色中性轴位置。'
        : '当前 |y_0| > h/2，中性轴位于截面之外：全截面处于同号应力状态。'

  const misconception =
    '常见误区：认为弯曲正应力与截面高度成反比。σ_M = M/Wz 与 Wz = b·h²/6 成反比，即与 h² 成反比——h 加倍时应力降为 1/4，这也是梁要竖放的原因。'

  const socraticHint = !prediction
    ? '先做一个预测：保持弯矩 M 与宽度 b 不变（N = 0），把截面高度 h 加倍，σ_abs_max 会变为原来的几分之几？再到控制台调参验证。'
    : prediction.correct === false
      ? '先不急着看答案：比较方案 A/B 的 Wz 与 σ_abs_max，观察应力对 h 和 b 的敏感度差异，再用 σ_M = M/Wz 说明原因。'
      : prediction.correct === true
        ? '你的预测与求解结果一致。请用 Wz = b·h²/6 解释：为什么 h 加倍时 σ_abs_max 变为 1/4，而 b 加倍只变为 1/2？'
        : '请先锁定一个预测，再按提示调参验证，最后用 Wz 与 h² 的关系解释你的判断依据。'

  const nextExperiment =
    Math.abs(input.M) < 1e-9 && input.N === 0
      ? '先在左侧控制台施加一个非零弯矩（例如 14.4 kN·m），观察截面应力叠加分解图与上下边缘应力。'
      : '保存当前工况为方案 A，再把截面高度 h 调整为当前值的 2 倍，比较 σ_abs_max 与利用率 η 的变化。'

  const narration = [opening, working, rangeNote, axisNote, misconception].filter(Boolean).join('\n\n')

  return {
    narration,
    citations: extractFactIds(narration),
    socraticHint,
    nextExperiment,
  }
}
