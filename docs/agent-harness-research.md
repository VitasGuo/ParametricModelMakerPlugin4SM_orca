# Agent Harness 调研与改造方案（2026-11）

> 触发问题：v0.7.0-beta.13 之后，建筑 / 雕塑 / 有设计感的造型仍然大面积做不像。
> 本文件是调研 + 诊断 + 改造设计，不含代码实现决策；落地顺序见第 5 节。

---

## 0. 结论先行

泛化差的根因**不是提示词写得不够多**，而是 harness（模型外面的脚手架）结构本身有五个硬缺口：

1. 只有**一次生成**，没有"先定形状规格、再写代码"的中间层；
2. 形状**没有可测量的定义**——"像不像"从来没有变成数字；
3. 审核是**自证**：同一个模型、同一个上下文、单次判断，解析失败还默认放行；
4. 上下文是**静态 79k**：21 个范例源码常驻，既是注意力稀释，也是范例锚定；
5. 没有**评估基准**，每次改提示词都靠手感。

最新 harness 研究给出的方向高度一致：**收益主要来自脚手架，而不是换模型**。
LangChain 在不换模型的情况下把 Terminal Bench 2.0 从 52.8% 做到 66.5%（+13.7pt）；
VeriHarness 用"验证协议 + 环境证据"在五个基准上稳定 +4~6pt，而单纯投票只有 +0.3~0.8pt。

对我们最关键的一条本地约束：**默认配置是 SenseNova `deepseek-flash`（纯文本）**，
`isMultimodal()` 为 false，所以"把三视图发给模型审核"这条路在默认配置下**根本不存在**，
`reviewDesign` 实际退化成让模型自己给自己打分。形状必须靠**数值证据**，不能靠视觉。

---

## 1. 现状诊断（对照 [pipeline.ts](../src/ai/pipeline.ts)、[verify.ts](../src/ai/verify.ts)）

| # | 结构性缺口 | 代码位置 | 后果 |
|---|---|---|---|
| 1 | 没有独立的"理解 / 规划"阶段 | `chat()` 一次调用就要产出 JSON + 代码 | `design_plan` 是自述，写错了没人拦（traps #46） |
| 2 | 没有中间表示（IR） | 直接产出 SCAD 源码 | 代码之前无法校验轮廓；计划与代码可以互相偏离 |
| 3 | 形状不可度量 | `verify.ts` 只查 bbox / 体积 / 开放边 / 贴床 | 「退台锥」与「双曲面收腰」在数值上完全等价，全部 pass |
| 4 | 审核是自证且默认放行 | `reviewDesign()`：同模型、单次、`catch`/解析失败返回 `pass` | 错误计划 → 错误模型 → 审核通过 |
| 5 | 单候选、失败才重抽 | `temperature` 0.7 一次；`MAX_AUTO_REPAIR_ROUNDS = 2` | 第一次轮廓就错时，两次修复只是围绕错误轮廓打补丁 |
| 6 | 静态上下文 + 范例元数据带主体名 | [examples.ts](../src/core/examples.ts) 21 源码 + 29 目录常驻；范例 69 的 `applies` 写着"广州塔" | 注意力被 50 个范例稀释；"这个范例就是给广州塔用的"形成虚假权威 |
| 7 | 失败不分层 | 所有问题都整份重写源码 | 数值偏差 5% 也要重写 600 行，收敛慢且引入新错 |
| 8 | 无评估基准 | 路线图 P1 仍未落地 | 无法回答"泛化到底变好没有" |

一句话：**我们把"像不像"交给了语言模型的自我评价，而它既看不见、也不会承认自己错。**

---

## 2. 调研发现（可迁移的 8 条）

### 2.1 VeriHarness（arXiv:2610.00972，2026-10）
在 1,166 个长任务、每任务 10 次采样上实测：

- **投票是无效信号**：10 次全票一致的结论里 **34% 是错的**；有争议的结论里 **74% 至少含一个正确候选**，但众数只有 47% 正确。
- 有效做法是**两个独立上下文的对抗检查**：① 争议裁决员（把互相矛盾的值拿去查证据）；② 共识挑战员（对"大家都同意"的结论**先提出它可能怎么错**，再去验证）。
- 关键设计：**裁决必须绑定一次在环境里执行的检查**，不允许"读一遍就打分"。
- 只看结果的 agentic verifier 只有 +2.2；加上协议结构是 +4.4；再加"修订"是 +6.4。
- 验证技能库可以**从失败里进化**，效果超过人写库（+11.0）。
- 建议验证预算 ≈ 生成成本的 30%。

对我们的直接映射：**不要 best-of-K 投票**；三次规格采样的分歧点，就是该去查证据的地方。

### 2.2 LangChain harness engineering（2026）
不换模型，只改 harness，Terminal Bench 2.0 52.8 → 66.5。三个旋钮：

- **self-verification loop**：模型写完不做验证就宣布完成，是最常见失败模式；通过提示 + `PreCompletionChecklistMiddleware` 强制"交付前再对照规格验一遍"。
- **deterministic context injection**：启动时主动注入环境事实，不指望模型自己探索。
- **doom loop 检测**：中间件识别重复无效动作并打断。
- 用 **trace analyzer** 把历史失败批量分析成 harness 改动建议（相当于 boosting）。

对我们的映射：我们已有日志与 `problems`，但**没有 trace→规则**的回路。

### 2.3 CRAFT（ICLAD 2026，OpenSCAD 方向最接近我们）
六阶段：理解 → 规划 → 编译 → 渲染 → 多视图 VLM 校正 → 组件验证；核心是：

- **JSON 中间表示**，保留**符号表达式**（`outer_diameter/2` 不改写成常数），代码仍可参数化；
- 规划阶段产物**可先做 schema 校验**，再进代码生成；
- **六视图**（前/后/左/右/顶/底）而不是一张图；
- **五层恢复**：从便宜的 schema 修复逐级升级到昂贵的语义重做；
- 组件级验证用**分级置信阈值**（必需件 85% / 次要 65% / 可选 50%）。

对我们的映射：`design_plan` 应该升级成**可校验的 shape IR**，而不是一句自然语言。

### 2.4 CADIR / ArtisanCAD（2026）
- 可执行 IR（构造图）+ 几何签名匹配 + 图检索，使生成结构**可复用、可编辑**；
- ArtisanCAD 把专家流程蒸馏成**带验证规则的参数化技能**，用检索注入，把模糊提示补全成可执行操作。

对我们的映射：范例应该拆成"**方法技能**（带骨架与验证规则）"和"**成品范例**"，方法技能按 IR 类型检索注入。

### 2.5 P3D-Bench / Text2CAD-Bench（2026）
- 参数化 3D 的瓶颈**不是能不能跑、像不像图**，而是"**规格 → 精确几何 + 部件结构**"的翻译；
- 复杂特征（L3）性能显著下降；通用模型在结构推理上明显弱于几何外观任务。

对我们的映射：这正是"广州塔 → 退台锥"的学术表述——模型能产出可运行、看起来还不错的东西，但**结构没有按规格兑现**。

---

## 3. 改造设计：Spec-First Measured Harness

### 3.1 新流水线

```
用户需求
  │
  ├─ A 理解 + 事实卡（1 次小调用）
  │    · 抽取主体类型/点名特征/约束/禁区
  │    · 先独立回忆：关键比例、轮廓标志点、必须避免的错误形态
  │    · 此时还不给任何范例（防锚定，顺序很重要）
  │
  ├─ B 规格采样 K=3（3 次小调用，高温 0.9，不同方法种子）
  │    · 只产出 shape IR（~500 token），不产出代码
  │    · 在"规格空间"采样，不在"代码空间"采样 —— 成本极低
  │
  ├─ C 规格裁决（1 次调用）
  │    · 只对三次 IR 的分歧点做证据核对：腰位？退台数？宽高比？
  │    · 选出 IR + 修订清单（不是投票，是裁决）
  │
  ├─ D 代码生成（1 次调用，低温 0.2）
  │    · 输入选定的 IR；IR 里的数字是唯一事实来源
  │    · 要求把轮廓表原样写成顶层常量 PROFILE = [[z,r],...]
  │
  ├─ E 机械验证（本地，0 次调用）
  │    · 编译 / 结构审计（已有）+ 计划-代码一致性 + 轮廓实测（新增）
  │
  ├─ F 分层修复（≤2 次调用，按层升级）
  │
  └─ G 形状裁决（1~2 次独立调用，仅点名主体启用）
       · 共识挑战员：先提出"它可能怎么错"
       · 争议裁决员：拿实测曲线与事实卡核对
```

默认调用数 4~6 次（当前 2~3 次）；但因为 **B 阶段每次只花 ~500 token**，主要增量在 A/C/G 三个小调用，成本约 2 倍，而不是 5 倍。

### 3.2 Shape IR（新增 `src/core/shape-ir.ts`）

```json
{
  "subject": "广州塔",
  "kind": "tower_profile",
  "axis": "z",
  "height_mm": 180,
  "profile": [
    { "z": 0.00, "r": 0.95, "note": "底部外扩格栅" },
    { "z": 0.12, "r": 1.00 },
    { "z": 0.60, "r": 0.32, "note": "最细腰，全塔最窄" },
    { "z": 0.78, "r": 0.52 },
    { "z": 0.88, "r": 0.10, "note": "天线根部" },
    { "z": 1.00, "r": 0.02 }
  ],
  "cross_section": "circle_24",
  "features": [
    { "id": "waist", "type": "profile_waist", "at": 0.60, "tol": 0.08 },
    { "id": "antenna", "type": "segment", "z": [0.88, 1.00] }
  ],
  "must_not": ["半径单调递减的退台锥", "中式楼阁屋檐"],
  "method": "voxel_sample"
}
```

要点：

- `r` **归一化**（1.0 = 最大半径），与绝对尺寸解耦，尺度参数另行给出；
- `profile` 是**采样点**不是公式——这样代码侧可以照抄成常量，**可以被程序逐点比对**；
- `must_not` 是负向断言，直接来自事实卡，专治"做成了另一座塔"；
- `method` 是枚举，用来检索方法技能（voxel_sample / loft_sections / sweep / hull_blob / composite）。

校验（纯 TS，代码前执行）：keyframe 数量 ≥4、z 单调、r∈(0,1]、腰位是否可解释、`must_not` 非空（点名主体时）。

### 3.3 轮廓实测（新增 `src/engine/mesh-profile.ts`）

从已有的二进制 STL 直接算，不需要任何新依赖：

1. 按 z 切 24~32 个带（band）；
2. 每带取顶点最大半径 `r(z)`（体素/回转体足够准；后续可加射线法）；
3. 归一化后得到**实测剖面曲线**，再抽四个描述量：
   - `aspect` 高/最大宽；
   - `waist`（去掉顶部 10% 天线后的最小 r 及其 z）；
   - `setbacks`（相邻带 r 下降 >8% 的台阶数）；
   - `monotonic`（r 是否单调递减——退台锥的签名）。
4. 与 IR 的 keyframes 逐点比对，输出**偏差表**：

```
z=0.60  目标 r=0.32  实测 r=0.71  偏差 +122%  ← 该处应为最细腰
腰位     目标 60%     实测 18%
形状签名 目标 先减后增  实测 单调递减（= 退台锥）
```

**这张表就是纯文本模型能看懂的"视觉"**。它把「广州塔 vs 哈利法塔」从审美判断变成一次数值断言，而且判定完全在本地、零成本、不可被模型自我说服。

同时新增两条机械检查：

- **计划-代码一致性**：要求 `PROFILE` 常量原样出现在源码里，用正则解析后与 IR 逐点比对；不一致 → L1 层修复（防止"计划一套、代码一套"）。
- **`part_spec` 新增 `kind: "profile"`**：把 IR 的关键点声明成可核验规格，复用现有射线测量框架（[part-spec.ts](../src/core/part-spec.ts)）。

### 3.4 对抗式形状裁决（改造 `reviewDesign`）

- **不允许默认放行**：解析失败 / 调用失败 → `uncertain`，进入修复层，最终由用户确认，而不是 `pass`。
- **两个独立调用、独立上下文**（VeriHarness 的核心结论，合并会掉点）：
  - *共识挑战员*：输入 IR + 实测偏差表 + 三视图（有视觉模型时），任务是"**先列出它可能怎么错**"，再逐条给证据；
  - *争议裁决员*：只看分歧点（腰位、退台数、must_not 命中），拿事实卡与实测曲线核对。
- 裁决输出改为结构化：`{verdict, confidence, failed_features[], evidence[]}`，便于统计与进修复提示。

### 3.5 分层恢复（替代"整份重写"）

| 层 | 触发 | 只改什么 | 相对成本 |
|---|---|---|---|
| L0 | IR schema 非法 | 重发 IR | 最低 |
| L1 | 编译 / lint / 结构 / 计划-代码不一致 | 只重写代码 | 低 |
| L2 | 轮廓偏差超容差 | **改 IR 数值**，再重生成代码 | 中 |
| L3 | 特征缺失 / 部件结构错 | 重规划（IR 结构变） | 高 |
| L4 | 主体错位（must_not 命中） | 回到事实卡，换方法/换剖面 | 最高 |
| L5 | 仍失败 | 交回用户 + 偏差表 + 两版候选 | — |

关键：**数值偏差走 L2，不允许直接手改代码**——代码是 IR 的函数，改数字必须回到 IR，否则下一次重生成又漂回去。

### 3.6 候选选择：在规格空间采样

- 点名主体（建筑/雕塑）时 K=3，**只采样 IR**，不采样代码；
- 评分 = 事实卡一致性 + `must_not` 违反数 + 裁决员结论；
- 分歧点优先送裁决（VeriHarness：分歧才是工作指令，投票是 bug）；
- 代码只对**胜出的 IR** 生成一次 → 编译器只跑一次；
- 功能性零件（盒/螺母/支架）**不启用** K=3，保持现状成本。

### 3.7 上下文：方法技能库 + 检索（替代 79k 常驻）

- 把范例拆成两类：
  - **方法技能**（voxel_sample / loft_sections / sweep / hull_blob / boolean_grid / lattice）：只注入**骨架 + 参数占位**，默认常数一律不注入；携带该方法的**验证规则**；
  - **成品范例**：保留现状，但只在明确命中时检索 top-1~2。
- **范例元数据去主体名**：`applies` 里不再写"广州塔"，改写"双曲面收腰塔类"——否则等于告诉模型"这个范例就是给广州塔用的"，这正是锚定的来源。
- 目标：常驻核心 ≤25k 字符，检索注入 ≤8k，总体显著低于现在 79k，注意力集中。
- 与现有 `PROMPT_FULL_IDS` 分级兼容，属于渐进改造，不需要一次推翻。

### 3.8 评估基准（否则一切无法验证）

`tests/bench/cases.json`，30 条：

- 12 条建筑地标（广州塔、埃菲尔、哈利法塔、悉尼歌剧院、泰姬陵、鸟巢、央视大楼、圣家堂、比萨斜塔、金门大桥、斗兽场、自由女神）；
- 10 条雕塑 / 造型（考尔德动态雕塑、布朗库西《无尽柱》、罗丹《思想者》、复活节岛石像、抽象构成、流体雕塑…）；
- 8 条有设计感的器物（椅、灯具、榨汁器、音响…）。

每条给**人工编写的参考 IR**（keyframes + must_not）——这是基准的锚，避免用模型自己当答案。

指标：`compilePass` / `structurePass` / `planCodeMatch` / `profileRMSE` / `adjudicatorPass` / `rounds` / `calls` / `tokens` / `seconds`。
报 **pass@1、pass@3**，其中 pass 定义 = 编译+结构+轮廓容差+裁决全过。
先跑基线（现在这一版），再逐项 A/B。这个基准不进 CI（需要 API Key），用 `npm run bench` 手动跑。

---

## 4. 为什么这套东西能治"泛化"

| 失败模式 | 现有 harness | 新 harness 怎么治 |
|---|---|---|
| 广州塔 → 退台锥 | 提示词喊"别做错" | 规格阶段就必须写出"腰在 60%、r 先减后增"；实测偏差表直接判死 |
| 雕塑做成一坨 | hull 团块最容易 | `method` 枚举 + 方法技能带结构骨架，不允许"看心情" |
| 计划一套代码一套 | 无人核对 | `PROFILE` 常量逐点比对（L1 机械检查） |
| 一次抽错无法挽回 | 只能重抽 | K=3 规格采样 + 分歧裁决 |
| 审核自证 | 同模型单次、失败放行 | 双上下文对抗 + 数值证据 + 不放行 |
| 范例锚定 | 79k 常驻、元数据带主体名 | 方法/成品分离 + 检索 + 去主体名 |

---

## 5. 落地路线

### P0（先做，直接决定后面所有判断是否成立）

1. **评估基准 30 题 + 参考 IR + 跑分脚本**（`tests/bench/`、`scripts/bench.ts`）
   —— 没有基线，后面全是感觉。产出：当前版本 pass@1 数值。
2. **`mesh-profile.ts` 轮廓实测 + 偏差表**（`src/engine/`，复用 STLLoader 数据）
   —— 纯本地、零 API 成本，立刻能在现有 `verify.ts` 里挂上。
3. **`shape-ir.ts` + `design_plan` 升级为结构化 IR**（`src/core/`）
   —— 先只做 `tower_profile` 一种 kind（建筑/塔/雕塑柱体），跑通再扩。

### P1（结构改造）

4. A/B/C 三段拆分（理解 → 规格采样 → 裁决），替换现在的一次生成。
5. 对抗式裁决 + 取消默认放行。
6. 分层恢复 L0~L4，替换"整份重写"。
7. 方法技能库拆分 + 去主体名 + 检索注入。

### P2（长期）

8. 验证技能库从失败中进化（trace → 检查项）。
9. 六视图渲染（现在 ISO/FRONT/TOP → 补 BACK/RIGHT/BOTTOM），视觉模型可用时提高判别力。
10. 主体事实卡人工库（20~30 条地标），解决"模型本身不知道这个地标"的知识缺口；与范例库严格分层，事实卡只写比例与禁区，不含代码。

---

## 6. 风险与取舍（必须先认账）

1. **模型知识天花板**：`deepseek-flash` 对冷门地标可能本来就不熟。事实卡写错 → 后面全错。缓解：冷门主体走 clarify（让用户给参考图/一句比例描述），或落 P2 的人工事实卡。
2. **成本翻倍**：4~6 次调用 vs 2~3 次。缓解：只对"点名主体"启用多阶段，功能件走快路径；提供「快速 / 精细」开关。
3. **轮廓测量是 1D 的**：对"横向展开"的雕塑（如动态雕塑、鸟巢编织结构）表达力不足。缓解：`kind` 扩展 `sections`（多截面面积/周长序列）与 `mask`（体素占用率），仍是数值，不改架构。
4. **基准过拟合**：30 题会被反复调提示词"背下来"。缓解：留 10 条 held-out，只在版本发布前跑。
5. **不要滑回提示词堆砌**：这套方案的核心是**把形状变成契约 + 证据**；如果最后又变成"再往 prompt 里加 500 字禁令"，就回到了今天这个坑。

---

## 8. 二次调研（2026-11-01，第二轮：形状度量 / 3D 代码基准 / 自评偏差）

> 第一轮回答了"harness 该怎么改"；第二轮回答两个更硬的问题：**①"像"到底怎么量？
> ②模型自己评自己到底有多不可信？** 两轮结论互相印证，以下是增量发现与方案修订。

### 8.1 3DCodeBench（Google DeepMind，arXiv:2606.01057，2026-05）——与我们任务最像的基准

VLM agent 写 Blender Python 程序化生成 3D，212 类、26K 组 prompt–code–mesh 三元组，
12 个前沿 VLM 实测。关键发现：

1. **失败模式**：大量失败是 API 用错（= 我们的 lint/静态检查已覆盖）；
   **编译成功的产物里仍普遍有断件、悬浮件**（物理合理性是主瓶颈）——
   我们的 mesh-structure 审计（开放边/连通体/贴床）恰好打在这个点上，已领先。
2. **测试时扩展是主要驱动力**：更高 thinking budget + **多轮带确定性执行反馈的精修**
   稳定提升性能；作者原话——"设计好处理环境反馈的 agentic harness 是解锁模型
   潜力的关键"。这直接佐证我们 P1 的分层修复方向，且提示：**确定性反馈
   （编译日志/实测表）的修复轮可以比现在更慷慨**，因为它不引入新错误。
3. **度量协议**（对我们的基准设计直接可抄）：
   - 可执行性（二值）→ 我们已有
   - 感知视图相似度：**SigLIP-2 / DINOv3** 特征余弦（渲染图 vs 参考图）——
     自动指标无法完全捕捉感知质量，需配人工偏好评测校准
   - 几何相似度：**Chamfer 距离**（表面均匀采样 10k 点）+ **Uni3D** 跨模态对齐
   - 人工 arena（两两比较 Elo）作最终校准
4. **警示**：VoxelCodeBench 类基准只做"简单体素"——我们范例 69 的体素塔正是
   这个舒适区陷阱；建筑/雕塑的难点在**剖面形状**而非体素化手法。

### 8.2 形状相似度的可落地度量族（确定性、本地零成本）

不需要神经网络，从我们已有的二进制 STL 直接算（`mesh-structure.ts` 已解析三角形）：

| 度量 | 算法 | 成本 | 判别力 |
|---|---|---|---|
| 1D 剖面曲线 RMSE | 按 z 切带 → 每带最大 r → 与 IR keyframes 比对 | 极低 | 塔/柱/瓶类：直接判"广州塔 vs 哈利法塔" |
| 2D 轮廓 IoU | 三角形投影到 FRONT/TOP 平面栅格化（64×64）→ 与期望轮廓掩码比 IoU | 低 | 任何"侧影可辨"的形状；比 1D 泛化 |
| 3D 体素 IoU | 网格 → 32³ 占用栅格 → 与参考占用栅格 IoU | 低 | 通用；Text2CAD/P3D-Bench 标准做法 |
| Chamfer 距离 | 表面采样 2k 点 → 双向最近邻均方 | 中 | 通用基准对外口径（对齐学术界） |

参考形状从哪来：**基准题**用人工参考 IR / 参考 STL；**生产环境**用 IR 的
keyframes 重建期望占用栅格（回转体足够），或 2D 轮廓掩码（事实卡提供）。
视觉模型可用时，再叠 SigLIP-2/DINO 渲染图相似度（对齐 3DCodeBench 协议）。

**方案修订**：`mesh-profile.ts` 从"只做 1D 剖面"扩为**确定性形状度量套件**
（profile RMSE + silhouette IoU + voxel IoU，Chamfer 可选），输出统一偏差报告；
`reviewDesign` 的裁决员把这份**数值报告**当第一证据，渲染图只作补充。

### 8.3 模型的空间认知本来就弱——知识缺口是真实的

- **Mind over Space**（arXiv:2603.21577）：MLLM 心理导航的地标认知 IoU **< 5%**、
  F1 < 35%——空间/形状认知不会从标准预训练里自然涌现。
- **AlloSpatial**（arXiv:2606.08952，华为诺亚/北航）：给模型外挂**结构化空间先验**
  （可查询的 Allocentric-Spatial Tree：质心/足迹/主轴/高度范围）+ 三段式推理脚手架
  （工具调用判断 → 证据收集与解耦 → 几何-语义仲裁），training-free 就把专有模型
  提升 **5%~18%**；并且**移除视觉输入后结构化表示仍能撑住推理**。
- **Spatial-Agent**（arXiv:2601.16965）：显式空间接地——把语义描述转成"精确几何
  含义"的计算表示，用中间表示（GeoFlow Graph）桥接知识与执行。

三条合起来的结论：**模型不知道广州塔长什么样，是能力缺口，不是态度问题**。
prompt 里加再多禁令也填不上。出路只有两条，都要做：
1. **结构化外部表示**（我们的 shape IR + 事实卡）替代"模型自己回忆"——
   AlloSpatial 证明外挂表示比让模型硬想更可靠；
2. **仲裁而不是听写**（几何-语义交叉验证）——噪声证据必须被挑战，不能被吸收。

### 8.4 自评偏差的学术证据——"审核员不能是作者"

- **ReTAS / Actor-Observer Asymmetry**（ACL 2026，arXiv:2604.19548）：LLM agent 呈现
  人类式"行动者-观察者不对称"——**给自己的失败找外部借口**（缺上下文、输入不全），
  对别人的失败归内因。这正是我们 `reviewDesign` 默认放行 + 同模型自评的病根。
- **MetaCrit**（arXiv:2507.15015）：监控 / 控制 / 元综合**分角色**的批判框架
  （Nelson 元认知理论），比单体自省显著更好——与 VeriHarness 的双上下文结论一致。

**方案修订**：对抗裁决加一条硬规则——生成模型**永远不能**给自己的产物判定通过；
裁决提示中显式要求"先写它可能怎么错"（thesis-antithesis），并禁止把失败归因于
"信息不足"而放行（ReTAS 的对症药）。

### 8.5 第二轮对 P0/P1 的修订汇总

| 项 | 原方案 | 修订 |
|---|---|---|
| mesh-profile | 1D 剖面 RMSE | 扩为确定性度量套件：profile RMSE + silhouette IoU + voxel IoU（Chamfer 可选） |
| 基准指标 | compilePass / profileRMSE / … | 补 silhouette IoU / voxel IoU；发布前用人工抽样校准阈值（对齐 3DCodeBench"自动指标不完全可信"结论） |
| 修复轮预算 | ≤2 轮 | 确定性反馈（编译日志/度量报告）的修复轮放宽到 3~4；LLM 主观反馈维持 ≤2 |
| 规格阶段 | 事实卡=模型自回忆 | 自回忆结果必须标注"待验证"；有参考图/用户描述时优先级高于模型回忆（AlloSpatial：外挂表示 > 硬想） |
| 裁决规则 | 双上下文对抗 | 加"作者不得自审"硬规则 + "先列反方假设"+ 禁止"信息不足"放行（ReTAS） |
| 范例 69 类体素题 | — | 基准中体素题只作 smoke，难度重心放**剖面/结构**题（3DCodeBench 教训） |

### 8.6 第二轮来源

- Gao et al., *3DCodeBench: Benchmarking Agentic Procedural 3D Modeling Via Code*（Google DeepMind + USC），arXiv:2606.01057。[链接](https://arxiv.org/html/2606.01057)
- Ruan et al., *AlloSpatial: Agentic Harness Framework for Spatial Reasoning in Foundation Models*（华为诺亚 + 北航），arXiv:2606.08952。[链接](https://arxiv.org/html/2606.08952)
- *Mind over Space: Can Multimodal Large Language Models Mentally Navigate?*，arXiv:2603.21577。[链接](https://arxiv.org/html/2603.21577)
- *Taming Actor-Observer Asymmetry in Agents via Dialectical Alignment*（ACL 2026），arXiv:2604.19548。[链接](https://arxiv.org/html/2604.19548)
- *MetaCrit: A Critical Thinking Framework for Self-Regulated LLM Reasoning*，arXiv:2507.15015。[链接](https://arxiv.org/html/2507.15015)
- *Spatial-Agent: Agentic Geo-spatial Reasoning with Scientific Core Concepts*，arXiv:2601.16965。[链接](https://arxiv.org/pdf/2601.16965v1.pdf)
- *Human-in-the-Loop: Quantitative Evaluation of 3D Models Generation by Large Language Models*（度量组合：体积精度/表面对齐/尺寸保真/拓扑复杂度）。[PDF](https://www.scitepress.org/Papers/2026/142270/142270.pdf)

---

## 7. 第一轮参考来源

- Zhang et al., *VeriHarness: Scaling Agentic Verification for Long-Horizon Tasks*, arXiv:2610.00972 (2026)。解读：[Stop Voting on Agent Outputs. Start Adjudicating Them.](https://sheldonwangrjt.github.io/ai%20engineering/llms/veriharness-agent-verification/)
- LangChain, *Harness Engineering for Agentic Coding Systems*（Terminal Bench 2.0，52.8→66.5）。[LLMOps Database 摘要](https://www.zenml.io/llmops-database/harness-engineering-for-agentic-coding-systems)
- Rafi et al., *CRAFT: Corrective and Robust Multi-Agent Framework for Text-to-Parametric CAD*, ICLAD 2026。[PDF](https://idealab-isu.github.io/CRAFT/static/pdfs/CRAFT_paper.pdf)
- *CADIR: A Cross-Backend Editable Intermediate Representation for Agentic CAD Generation*, arXiv:2608.00891。[链接](https://arxiv.org/html/2608.00891)
- *ArtisanCAD: An Industrial-Level CAD Agent with Expert-Grounded Knowledge Distillation*, arXiv:2607.05750。[链接](https://arxiv.org/abs/2607.05750)
- *P3D-Bench: Benchmarking MLLMs for Parametric 3D Generation and Structural Reasoning*, arXiv:2606.11152。[链接](https://arxiv.org/abs/2606.11152)
- *Text2CAD-Bench: A Benchmark for LLM-based Text-to-Parametric CAD Generation*, arXiv:2605.18430。[链接](https://arxiv.org/html/2605.18430)
