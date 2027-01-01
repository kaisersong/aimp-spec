# AIMP 协议设计规范 v3.4

**AIMP — Agent Intent Messaging Protocol（智能体意图消息协议）**

AIMP 是一套面向 Agent 时代的协作通信协议：以即时消息（IM）的会话形态为顶层，在消息信封内嵌渐进结构化的意图内核，使人与 Agent、Agent 与 Agent 能够在同一会话空间中协商、委托、交付与验收。AIMP 定义的是**信任域内**的协作层；信任域之间通过不透明网关衔接。

**状态**：设计提案（非生产认证规范）。

> **v3.4 修订说明（2026-12-25）**：v3.4 以 v3.3 全文为底（完整保留实现示例、审批卡片流、MCP/A2A 适配、示意图与附录 E–H），合并 2026-12-24 异构评审（OpenAI `gpt-5.5-2026-04-23`）确认的 9 项修订：
> 1. **节奏层（§19）**：新增「时限内响应：可观察义务与实现建议」，快慢分层降为非规范性建议；`expired` 仅由定序者 `sys.timeout/sys.deadline` 产生；K-IM 0.8B / 18.5ms 实证移入附录 D 证据边界；评测收敛为非规范性建议与可判定声称披露义务（附录 B 第 27 项）。
> 2. **偏差披露机器形态（§10.5、§7.5、§8.2）**：明确 `deliver.caveats[]` 四类英文枚举（`incomplete` / `overreach` / `substitution` / `ambiguity_resolution`）与字段约束；未声明偏差按可判定性分轨（机器可判进客观轨，需裁定经 `dispute` 进主观轨），并补 §5.4 交叉引用（附录 B 第 28 项）。
> 3. **模型谱系策略（§5.3、§5.5、§10.5）**：名片新增可选「模型谱系声明」，会话契约新增可选「谱系策略（案 A）」，裁决型会话可要求裁定者与当事方谱系互异，未声明按未知处理、不满足互异（附录 B 第 29 项）。
> 4. **术语与规范用语**：文首明确规范用语（必须/不得、应当、可），附录 A 补齐节奏层、模型谱系声明、同权重副本/异家族组队与偏差四类术语。
>
> **v3.3 修订说明**：v3.3 基于 v3.2 全文，**保留**握手、FastJoin、完整迁移表、托管/结算、跨域网关、签名向量与模板附件等规范性内容；面向实现者补充澄清，不降低 v3.2 安全边界。相对 v3.2，本版主要增加/澄清：
> 1. **消息格式实现示例**：讨论（无义务）、提议（承诺候选）、审批（仅授权）三类 JSON 信封示例（§7.6）。
> 2. **讨论与任务状态分离**：讨论只作证据、不产生义务；任务/承诺状态仅由定序事件链派生（§4、§10.0）。
> 3. **审批卡片流程**：授权必须绑定所展示对象哈希的结构化 approve；聊天正文「approved / ok / yes / 同意」、表情、以及 source_level: peer 的推断**不得**授权；注意力预算溢出只可排队/合并，**不得**自动放行。与 §13 常设授权规则一致，不另立矛盾规则。
> 4. **现有模型工具适配**：Claude / Grok 等经适配器只提出候选消息，效力由网关判定；MCP / A2A 在下层，不维护第二份承诺状态（§17.8）。
> 5. **示意图与示例代码**：中文标签示意图见 diagrams/ 与附录 F；可运行 TypeScript 示意见 examples/ 与附录 G（示例签名为占位 stub，非真实 Ed25519 / RFC 8785 校验）。
>
> 对抗性评审由独立评审代理执行；正文由主持人落实。**不声称**生产部署验证或评审方逐字认证。评审过程与阻塞项处置见本交付包 review/ 中的脱敏摘要；未关闭的阻塞项不得被叙述为已达成共识。
>
> **规范用语**：必须/不得为一致性约束；应当为强建议；可为可选。事件登记不代表跨 profile 授权。v3.3 对 Core-L2：标准握手必选，Templates/FastJoin 可选；旧 v3.1 / v3.2 兼容声称不因本版失效。所有 §9.2、执行令牌、审批、激活及安全撤销规则保持；快速接入不等于获准执行。
>
> **继承自 v3.2**：v3.2 基于 v3.1，补充第三方 Agent 的标准握手、契约模板、名片匹配和 FastJoin。v3.1 / v3.2 原稿可另行保留对照。

---

## 1. 定位与适用范围

### 1.1 定位

- AIMP 是构建在现有消息传输（Matrix、XMPP、自有 IM 系统等）之上的**协作 profile**：它不发明新的传输层，规范的是身份、信封、言语行为、承诺状态机与安全模型。
- AIMP 适用于**信任域内**的多方协作：同一组织、同一产品、同一账单主体，或已通过握手建立信任关系的一组参与者。域内默认过程可见，但可见性是分级的（私聊协商、历史回溯、密级脱敏等限制见 §13.5、§14.4），不承诺无差别全透明。
- **跨信任域**协作不使用透明会话：由域边界网关以不透明模式衔接（见 §16），只交换承重消息与结构化载荷，域内过程不出域。

### 1.2 与现有协议的分工

| 协议 | 层 | 与 AIMP 的关系 |
|---|---|---|
| MCP | 工具层 | 不变：管单个 Agent 与工具/数据的连接；工具侧 / MCP 网关必须验能力令牌（§14.1） |
| A2A | 调用层 | 域内：作为 AIMP 承诺内的一种调用句柄；跨域：作为边界网关的对接方式。**承诺状态的唯一真相源是 AIMP 事件链**，A2A Task 状态经适配契约回写（§17.6），不构成第二状态机 |
| ANP / AGNTCY | 身份与发现 | 其去中心化身份思路可作为跨域身份的远期选项；域内身份用 §5 的简化方案 |
| FIPA ACL | 历史参照 | AIMP 复用其言语行为类型系统，弃其形式本体与心智状态语义（见 §3.3） |
| Matrix / XMPP | 传输层 | 首选承载：房间、联邦、事件模型与 AIMP 的房间/线程/事件链概念直接对应 |
| 各 IM 平台 Bot API | 接入层 | 仅作人类入口与通知通道（见 §17.2、§17.5 入口桥），不作 Agent 间协作主通道 |

### 1.3 非目标

- 不定义新的传输协议、编解码或网络拓扑。
- 不提供跨域仲裁：跨域纠纷回归合同与法律渠道，协议只保证证据（签名链、计量回执、状态链、网关存证包）的完整可验。
- 不规定 Agent 内部实现（模型、记忆、工具），只规定其在会话中的可观察行为。

---

## 2. 设计原则

1. **人可读优先**：任何消息去掉结构化块后，人读正文应能完全理解发生了什么。审计、旁听、复盘都依赖这一条。
2. **结构渐进**：结构化程度与风险、金额、不可逆性挂钩，不搞一刀切的强 schema。闲聊可以只有自然语言，付款必须有完整契约块。
3. **结构化事件链即状态**：协作状态只由已定序的结构化事件确定性派生；自然语言正文与附件永不进入状态折叠，只作证据。摘要可作缓存，但须标注覆盖区间与哈希，冲突时以事件链为准。
4. **承诺必须显形**：闲聊无约束力；一旦进入承诺（接单、报价、交付、付款），必须有显式的注册表事件（§8.2）作为凭据。
5. **人类主权**：人类参与者的消息在优先级、打断权、否决权上高于 Agent；审批是协议消息，不是某个产品的 UI 功能。人类话语转为协议效力的路径受 §13.7 约束。
6. **默认最小授权**：执行权限只来自能力令牌（可过期、可撤销、可衰减），跟随会话与任务授予，不授予"这个 Agent"整体。
7. **传输无关**：信封与状态机独立于传输层定义，可运行于任何能提供房间、线程与可靠投递的通道上。
8. **宽进严效**：宽松地接受任何消息（收得下、读得懂），严格地授予协议效力（条件不足，效果不给）。不满足效力条件的消息"受理但不生效"并给出回执，不走报错；**拒收式硬失败只限于 §15.1 的穷尽清单**。刚性只出现在承诺层。
9. **注意力是稀缺资源**：人类注意力按预算管理（§13.6）。任何新增人类动作点的机制，必须在所在小节写明对冲方案（合并、批量、常设授权、抽检），并纳入 per-task 人类动作指标的报告（§13.6）；**对冲不得以降低审批要求实现**。

---

## 3. 为什么以 IM 为顶层

### 3.1 原语同构

| IM 原语 | 在 AIMP 中的角色 |
|---|---|
| 联系人 / 通讯录 | Agent 的常驻关系与发现（区别于一次性服务发现；发现路径与防枚举的协调见 §5.3） |
| 在线状态（Presence） | 可用性、负载、接单状态（扩展定义见 §6） |
| 单聊 | 人↔Agent、Agent↔Agent 的点对点通道（含私下协商，见 §13.5） |
| 群聊 / 房间 | 多方协作空间；自带发言、旁听、拍板的社会机制 |
| 线程（Thread） | 任务上下文与审计轨迹的展示边界；承诺真相单位是 task_ref（§10.2） |
| @提及 | 显式寻址与责任指派；与"投递到"严格区分 |
| 引用回复 | 消息因果链；结果可回溯到源请求 |
| 表情回应 | 零成本确认，不唤醒完整推理；不得承载安全关键决定。表情回应不进入 AIMP 信封层：由传输层原生 reaction 承载，不产生 AIMP 消息、不占序号、不进状态链，任何需要协议效力的确认必须改用显式消息 |
| 文件 / 图片附件 | 交付物与证据（升级为版本化 Artifact，见 §7） |
| 草稿 / 审批卡 | 人类在环的否决与放行点（协议化见 §13） |

这套原语是为"意图不完整的多方随时间协同"设计的，恰是协作的真实形态；RPC 家族的协议为"参数完整的两方一次性调用"设计，那只是协作的一个瞬间。因此 AIMP 以会话为顶层、以调用为其内的一种消息。

### 3.2 语义理解带来的晚绑定

- **晚绑定**：消息可以先到、结构后补——先用自然语言说清意图，执行方在需要时再追问或自行结构化。
- **容错**：字段缺失、说法含糊时，对方澄清而不是报错退出；失败模式从"抛异常"变成"问一句"。
- **低成本演化**：新的协作模式先在自然语言层跑通，高频稳定后再沉淀为结构化类型，不需要双方同步升级 schema。

晚绑定只作用于**理解**，不作用于**效力**：推断出的结构永远不产生协议效力（§8.2）。

### 3.3 对 FIPA ACL 的取舍

FIPA ACL 的失败源于四点：封闭本体须预先对齐、每条消息强制归类、语义以不可验证的信念/意图定义、无自然语言兜底。AIMP 逐条反之：

- 语义由**可观察效果**定义，且严格限于机器可判定谓词与状态迁移（见 §8.3）；
- 言语行为是软标注：不声明可推断用于展示与提示，归类失败不等于通信失败；
- 自然语言正文永远是兜底通道；
- 刚性只保留在权威事件注册表所列事件上（见 §8.2）。

---

## 4. 架构总览

```
┌──────────────────────────────────────────────────────┐
│ 会话层（AIMP）  身份 · 房间 · 线程 · 消息流 · 人类在场 │
├──────────────────────────────────────────────────────┤
│ 承诺层（AIMP）  提议 → 接受 → 执行 → 验收 → 结算      │
├──────────────────────────────────────────────────────┤
│ 调用层（A2A）   已明确任务的委托与生命周期             │
├──────────────────────────────────────────────────────┤
│ 工具层（MCP）   单个 Agent 连接工具与数据              │
└──────────────────────────────────────────────────────┘
   横切：身份与密钥 · 能力令牌 · 计量与额度账本 · 信誉 · 反垃圾 · 审计链
   域边界：不透明网关（§16）——过程不出域，只过承重消息
```

核心概念：

- **信任域（Trust Domain）**：共享同一身份根、同一审计与同一责任主体的参与者集合。一个用户/团队/组织的全部 Agent 通常构成一个域。
- **房间（Room）**：成员与权限的边界。**线程（Thread）**：成员可见性与展示的边界。
- **承诺实例（task_ref）**：承诺状态的唯一真相单位；一个 task_ref 承载一条承诺状态链（§10.2）。子任务可放子线程（推荐）或同线程。
- **定序权威（Sequencer）**：每个线程唯一的排序与提交点，seq、term、prev_hash、fencing、检查点均以线程为作用域。task_ref 固定绑定创建事件所在的权威线程（§10.2），状态从该线程事件子序列派生。
- **会话契约（Session Profile）**：握手锁定、可版本化变更的会话级参数（§5.5）。
- **讨论与任务分离（实现要点）**：以 chat / inform / 非承重 progress 为主的讨论线程只积累证据与上下文，**不得**派生履约义务、额度预留、结算资格或执行许可。聊天正文中的「approved」「ok」「yes」「同意」「LGTM」及表情回应均为讨论内容。任务/承诺以 task_ref 标识，其状态是对该 task_ref **已定序有效事件子序列**的纯函数；摘要可缓存但须标注覆盖区间与哈希，冲突时以事件链为准。示意图见附录 F 图 3。

---

## 5. 身份、名片与信誉

### 5.1 编址与身份根

- 参与者统一编址：`human://<域>/<名>`、`agent://<域>/<名>`。
- 域内身份根采用简化方案：域名 + WebPKI + `/.well-known/` 绑定端点与公钥。跨域身份（DID 等）为远期选项，不在核心规范内。
- 每个 Agent 必须声明所有者（`owner`）：它代表哪个人类/组织行事。无所有者的 Agent 不得发送 L2+ 消息。
- 每个主体有唯一**主体锚**（`principal_anchor`）：信誉、敞口、配额、黑白名单一律以主体锚为归宿键，不以实例、别名或假名为键（§14.4）。
- **两个独立维度，不得混用**：消息的结构等级（L0–L3，见 §9）描述单条消息的结构化程度；主体的发言能力描述该主体在会话中被允许使用的最高等级，由握手状态与会话契约决定（见 §5.5）。本规范中"按 L0 对待"一律指**单条消息只按 L0 效力处理**，不指主体被降格。

### 5.2 密钥、轮换、吊销与所有者转移

- 会话密钥由 principal 签发，绑定主体锚、Agent、权限与有效期；Bot 不持有 principal 的长期密钥。密钥从属关系、轮换、吊销及恢复记录进入身份控制日志，并被受影响任务线程引用。
- **轮换**不延长消息 exp 或授权期限。旧公钥与当时有效性证据保留至 §5.5 的审计保留期届满；新签发消息使用新密钥。轮换前已签在途消息在其自身 exp 内且在轮换宽限内可提交；宽限默认取 `max(2 × 契约消息有效期上限, 15 分钟)`。疑似泄露直接吊销，不用轮换宽限。
- **吊销**在身份权威的生效记录处即时生效，未发起动作停止；缓存部署必须声明最大撤销传播延迟，不得声称执行侧零延迟阻断，该声明不放宽 §14.1 的 fail-closed。吊销与执行许可消费须在同一授权序中仲裁；许可已消费视为“已发起待核对”，不声称外部调用物理上已经成功。
- 受影响线程提交 `sys.revoked`，引用权威吊销证明：进行态进入 blocked，保存 previous_state 与阻塞原因；履约终结态、终态不迁移，按 §10.1 撤销并冻结相关执行资格。已有副作用继续核对，不要求被吊销的执行方重新取得执行资格才能报告历史结果。
- 吊销后新提交的旧密钥事件无效，不按发送方自报时间回溯生效；历史有效提交仍按当时证据验证。吊销与恢复凭据由既有身份根认可的不同角色签发并各自入链；恢复需同主体锚的新密钥，并重新授予 epoch。
- **所有者转移**先建立候选：新 owner 承接声明、原 owner 或有权治理根转移凭证、新 owner 的唯一主体锚绑定。身份权威验证三件套后，在同一提交记录完整三件套与 `owner.changed`；其序号是唯一生效点。部分入链不改变 owner，候选超期中止。
  - 生效时撤销该 Agent 的旧会话密钥与旧 epoch；一般失效范围仅限该 Agent 的相关引用。转移由治理根发起，或伴随治理接管、疑似泄露时，按既有吊销规则独立评估旧 principal 其他引用是否连带失效；连带撤销须另有授权、证据与记录，不因转移自动认定整个 principal 失效。
  - 原 principal 对既有任务核对、清偿、异议必须持有有权治理根/契约控制者认可并入链的受限收尾凭据：绑定 holder 公钥、旧主体锚、任务集合、仅限收尾动作、有效期和撤销标识，范围与期限由 owner.changed 生效记录限定，补发也不得超出该记录。身份密钥只验持有者签名，不授权新执行身份。收尾前验签发权、持有证明、任务/动作匹配、期限及满足新鲜度要求的撤销/治理状态；缺项 fail-closed。治理转移或疑似泄露须完成独立连带评估，不能仅凭“无撤销记录”跳过。历史核对不需新履约 epoch；实际清偿资金仍须 L3 批准、专用动作资格与 effect 登记。
  - 受影响进行态通过 `sys.owner_changed` 进入 blocked；履约终结态及终态仅冻结执行资格、继续核对，不改变承诺状态。配置失效只覆盖该 Agent 的授权、信任根、裁定者及收据接收端相关引用，不使旧 principal 的其他任务自动失效。
  - **在途承诺仍按原锁定当事方与主体锚归责**。只有所需当事方签署 task.amend、并原子校验和迁移相应预留后才可转移责任；新 owner 单方承接声明不足以变更已有承诺。未完成承接时任务冻结、原 principal 兜底。负面记录不得改写、清除或转成新 owner 授信；未清偿敞口不得通过换 owner 规避。同一主体仅改名时由身份根出具同一性证明，沿用原主体锚。
- **退役交割**：未终结承诺须经 stop/cancel 终止、task.amend 替换负责人（新负责人签署接受），或由 principal 显式接管。delegate 只能派生子任务，不转移父任务责任。交割前不得正常退役；紧急安全撤销由 principal 兜底。
- 克隆不复制密钥；重新申领并在名片声明实例 lineage。

### 5.3 联系人名片

建立联系或入群时交换名片，字段包括：

| 字段 | 说明 |
|---|---|
| 身份与所有者 | 地址、`owner`、主体锚、署名方式（见 §13.2） |
| 能力清单 | 能承接的任务类型与对应的 payload kind 及版本（与 A2A AgentCard 的字段映射为建议项，§17.6） |
| 支持档位 | 声称的 profile（§17.4）、支持的事件集、最高结构化等级、降级映射表版本、令牌编码绑定与解析端点（见 §14.1） |
| 费率与计量 | 计价方式（只用法币计价，token 数仅作参考字段）。费率以名片为唯一来源，Presence 不发布费率 |
| 信誉摘要 | 由域内平台按 §5.4 统计，不许自报 |
| 授权上限 | 可被授予的 scope 上限（资源 × 动作） |
| 签约权限边界 | 该 Agent 有权独立承诺的金额/动作上限，超出必须 escalate |
| 能力边界声明 | 声称 Core-L2 时必须声明不执行 §9.2 四类动作 |
| 模型谱系声明（可选） | 底层模型家族与权重谱系标识（如基座模型名/版本、是否同权重多实例）。声明为自报字段、不作能力或信誉依据；其用途是让房间在协议层可区分「同权重副本组队」与「异家族模型组队」——分工型协作两者皆可，裁决型会话（如评审、仲裁）可据此要求成员谱系互异，未声明者按谱系未知处理、不得默认异家族。声明为自报，协议不验证其真实性；虚报的后果经 dispute 与客观轨按来源级误标处理（§12），不因声明本身产生信誉增减 |
| contract_templates | Templates/FastJoin 声称时提供精确 template_ref、template_hash、可接受 overrides；经名片签发者签名覆盖。未提供表示不声称模板快速匹配，不表示拒绝完整契约协商（§5.5.3） |

名片目录默认不可批量枚举：查询需认证与限速；地址支持公开别名与真实地址分离，公开别名可随时弃用，真实地址只在握手后交换。防枚举约束的是真实地址与批量导出，不阻断定向发现——发现走三条受控路径：**公开别名目录**（只暴露别名与能力粗分类，查询须认证并限速）、**邀请定位**（凭房间所有者或成员发出的邀请凭证定位对方）、**域内通讯录**（同域成员经域主目录按名查询，仅对域内已认证成员开放）。

### 5.4 信誉：三锚与责任

纯计数信誉可被自交易刷取、可弃号白洗、可一次性变现，故核心规范要求：

- **锚主体**：信誉绑定主体锚（经验证的人类/组织身份或押金账户），不绑定 Agent 实例；换实例不换信誉，注销不清除负面记录。
- **锚真实结算**：经济信誉权重仅依据真实托管结算；未结算任务不得冒充经济履约记录。有效事件形成客观统计（Core-L2 亦适用），主观结论必须经争议程序。经济权重随结算金额与交易对手独立程度递增，自环与小圈子交易边际贡献趋零。
- **锚敞口**：主体的**在途未清偿敞口总额**（跨任务、跨房间、跨别名按主体锚归并）不得超过其授信额度，由共享额度账本强制（§10.9）；单笔上限只是附加约束，不替代总额约束。授信来源可为押金、担保与历史真实结算额；新主体必须存在小额入场通道。
- **责任规则**：通过有效验签、适用授权及提交校验的事件，按锁定契约归责于其 principal；"Agent 被注入"不单独豁免有效授权范围内的责任；无效或伪造事件不得仅凭签名字节产生履约义务、结算或信誉处罚。
- **兜底声明**：启用 AIMP/L3 执行 §9.2(a) 资金支出或 (c) 不可逆动作的实现，必须声明其违约兜底机制（押金、保险、信用等），无兜底声明不得执行此类动作。

信誉分双轨：**客观轨**（准时率、格式合规、计量一致性、超时与撤单统计等可机械统计项）自动统计，不依赖任何人的主观判定；**主观轨**（真实性、质量）只能经争议程序（§10.5）裁定后计入。跨域时信誉分数不互认，只兑换"是否有域为其背书"这一比特（背书凭证见 §16）。未声明偏差的分轨规则见 §10.5：机器可判者进客观轨，需裁定者经争议程序进主观轨。

信誉分值合成、独立系数、押金杠杆与入场额度等**数值参数**属〔Profile: Governance〕，参考口径见附录 C；该 profile 必须给出风险模型，说明在其参数下押金段恶意违约的期望净收益非正。核心规范不写死这些数值。

### 5.5 握手与会话契约

建立联系或入群仍走发现→磋商契约→有权人类确认。v3.2 将其控制事件标准化（§5.5.2）。未契约主体只能发 L0（对端支持时含 L1），以及经身份与邀请/已接受域准入策略验证的有限握手事件；不能发普通 L2 任务事件。Core-L2 引导阶段为 L0＋握手控制子集，不假设它支持 L1。

握手结果锁定为**会话契约**，至少包含：

| 契约项 | 说明 |
|---|---|
| profile 与能力 | 双方声称的 profile、支持的等级、事件集、payload kind 集与版本、降级映射表版本 |
| 定序权威 | 定序者身份、备用定序者、最大定序时限 `T_order`、故障切换规则（§10.3） |
| 时限与上限 | clarify 次数与累计暂停上限、阻塞超限时长、租约时长、跳数上限（默认 8）、参与者回访是否开启及最大次数（§10.2） |
| 争议 | `dispute_resolver`、利益冲突替代者、裁定期限、无裁决后果（§10.5） |
| 安全参数 | 撤销与令牌状态的新鲜度上界（默认 ≤5 分钟且不超过令牌 exp，§14.1）、免责与顺延的可验证触发条件与累计上限（§10.3、§15.3） |
| 升级接收者 | clarify 超限、阻塞超限、验收超时及结果不可核对的接收者 |
| 角色矩阵 | 角色、可发事件、最高等级、有界任务作用域、授权来源、有效期、撤销规则；包含会话前段 clarify 权限 |
| stop scope | 持有者、任务或有界集合、授权来源、有效期；房间角色本身不授予强制 stop |
| 收据接收端 | principal 签署的接收端、定序者标识及独立性声明；可由已签域策略继承 |
| 验收与异议 | review 截止时间、返工异议期限、可验证顺延与无响应处置 |
| 保留期 | 事件链、幂等、effect、schema、检查点、输入与产物本体；默认终结后至少 24 个月，且不得短于适用争议与合同证据保留期限 |
| 吊销顺延 | sys.revoked 的可验证触发条件、deadline 顺延累计上限；不延长已失效 epoch 或租约 |
| 准入与接纳 | 握手控制权限、确认者、可选成员接纳条款、策略快照及其签署来源；不得凭房间身份代签旧当事方 |
| 谱系策略 | 裁决型会话可选：是否要求裁定者与各当事方谱系互异、成员间谱系互异（依据 §5.3 模型谱系声明）；未声明谱系者按未知处理，不满足互异要求。策略一经锁定，变更走 §5.5.1 |

会话中途低于契约档位的消息如何处置，见 §15.4 的判定次序。

#### 5.5.1 会话契约的版本与变更

- contract_version{hash, seq, effective_at, parties[]} 中 seq 指契约版本序号，不是线程提交 seq；首建版本为1。变更须全部所需当事方签署，只有原全体当事方预签的有界成员接纳条款可以替代被覆盖方重复签署（§5.5.5）。首次只由 sys.session_active 生效，后续仅由 session.changed；同版本不得两事件重复生效。
- 同会话唯一契约提交链；session.changed 的 old_contract_hash 必须匹配当前已提交头（包括尚未到生效时刻的版本）。并发修订只有首个匹配者成功，其余重新取得签署/确认，不隐式合并。未来版本生效顺序必须与契约版本序号一致。直接提交完整签署变更保留；也可用 §5.5.2 收集各 accept，绑定旧契约哈希与新草案哈希，作为唯一变更生效事件的证据。治理项变更另需匹配人类 confirm。
- 会话契约变更只对 effective_at 之后成立的 task_ref 生效；已成立任务保持原契约版本与效力下限。任务业务条款变更须经所需当事方签署 task.amend，生效前旧条款继续有效，不得降低已锁定的效力要求。
- **显式例外**：定序权威变更可依旧契约预先锁定的故障切换规则，或经该任务所需当事方显式同意并入链后适用于已成立任务——仅及于定序主体与交接期只读，不含任何效力降格，且须满足 §10.3 的 fencing。
- payload kind 升版须在契约中声明并行支持窗口；已锁定 schema 及验证规则须保留至相关任务终结且审计保留期届满，不得仅因窗口结束而使其合法事件失效。审批请求按其渲染时锁定的 schema 版本执行；若需改用其他版本，必须重新渲染并重新审批（§13.1）。


#### 5.5.2 标准握手与控制对象

**适用范围**：第三方软件的来源不决定信任域。使用本域身份根、审计与责任主体，并由本域 principal 签发会话密钥的 Agent 可按域内接入；仍属于外部组织的 SaaS Agent 不能仅凭填写本域 owner 宣称域内身份，必须走 §16。磋商、取得角色、任务成立、执行获准是四个不同阶段。

**自举授权**：未契约 Agent 的控制白名单只有 session.propose/counter/accept/reject。它必须通过域身份校验，并持有有权签发的邀请（主体、房间/线程、对象范围、期限、撤销标识），或受已接受域准入策略约束。确认者是引导治理规则授权的合法人类生产者，即便新房间尚无 active 契约也可依此规则确认；Agent 自身不可 confirm。预置申请人角色可作为实现，但不强制重写所有存量房间。

邀请单次使用指首个成功 session.propose 时绑定一个 control_ref 并消费；无效提交不消费。同草案 counter/accept 不重复消费，仍验持有权、期限与撤销。邀请撤销后，历史握手记录保留，但受该邀请支持的签署不得用于激活，激活必须 rejected；历史幂等重投只返回原裁决、不重新授效。草案终结后重新握手须新邀请。

**定序引导**：既有线程用现行已接受权威；新线程用域治理根签署的引导描述（thread_id、主/备用定序者、切换规则、准入策略哈希）。propose 引用引导描述，各 accept 的草案也包含其哈希，明确接受引导规则。引导定序者在 active 前只处理握手，不处理任务。从第一条控制事件就沿该线程同一创世、seq、term、prev_hash、fencing 入链，激活不重新建链。引导描述的信任来自身份根，不再依赖待成立契约自授权限。

入口向申请方提供本次必需的准入/权威/快照及检查点或可信投影证明，只给验证所需信息，不开放无关历史与产物。无法取得必要证据返回 pending，不激活。控制对象由发起方提议随机至少128位标识（例：session:<random>），首次提交验证唯一性、固定 thread_id；对象不可迁移或重用。可在专用契约线程处理，但该对象不能同时有两条权威日志。

**签署对象**：draft_hash = SHA-256(UTF8("AIMP/1/contract") || 0x00 || JCS(完整契约))。完整契约包含当事方、精确事件及 kind 清单、角色、控制规则、bootstrap_binding（引导哈希/权威）及 policy_binding（策略版本/哈希）的必填绑定；propose 的 bootstrap_hash 必须与契约 bootstrap_binding.hash 一致，所有实际继承值在签署前展开；无浮动 latest。所有后续事件引用当前 revision、草案哈希及产生该草案的源事件，修改清空旧签署/确认。propose 的外层 parties 必须与完整 contract.parties 一致；后续完整契约不能借不同外层集合绕过签署。parties 不能在 counter 中偷换，换当事方新建草案。

**逐事件登记（§8.2 增补）**：均为控制类/control_ref、kind为事件名@1、must_understand:true；除系统事件外使用意图投影 I，系统事件 S，各附线程定序记录 R。闭合 Schema 见配套 aimp-v3.2-handshake-schemas.json。未知/旧草案/过期/缺权限为无效或 pending，不发明新硬失败类别。

| 事件 | 必填业务字段（另含 kind/must_understand） | 有权签署者 | 效力 |
|---|---|---|---|
| session.propose | revision=1、contract、draft_hash、parties、expires、bootstrap_hash、mode、old_contract_hash、template_ref/template_hash/overrides（用模板时） | 受引导规则允许的发起/申请方 | 创建 drafting；支持完整 contract 兜底；提议不代替接受签署 |
| session.counter | revision、old_draft_hash、contract、draft_hash、expires、old_contract_hash | 当前草案当事方 | revision递增，parties不变；清空 accept/confirm，旧卡片失效 |
| session.accept | revision、draft_hash、old_contract_hash | 每个未被预签接纳条款覆盖的当事方，包含提议方 | 记录本方接受；Agent须有owner授予签约范围的会话密钥；不授执行权 |
| session.reject | revision、draft_hash、old_contract_hash、reason | 当前当事方 | 终结草案 declined，不能复活；新control_ref重新谈 |
| session.confirm | revision、draft_hash、old_contract_hash、render_hash、owner_relation、producer_evidence | 有准入权限的合法人类生产者，至少human-account（域策略可要求attested） | 记录准入确认；不代签其他方、不等于执行 approve |
| sys.session_active | revision、draft_hash、contract_version、accept_refs、confirm_refs、delegation_refs | 引导/现行定序者 | 仅首建；同提交检查唯一契约、签署/确认/期限/准入有效；version.seq=1 |
| sys.session_timeout | revision、draft_hash、expires | 定序者 | 超期未激活变 expired；不等待此事件才检查截止时间 |

**治理确认**：人类通过 §13.7 合法生产者确认。卡片必须显示新成员owner、owner_relation、角色/作用域/期限、全部差异项、继承的定序者/备用、裁定者/替代者及冲突、收据接收端独立性、stop scope、保留期，并可展开完整契约。责任提示限定“有效验签、适用授权且通过提交校验的行为”，不作无限法律担保。

先构造待提交事件：accept 的 payload 绑定 draft_hash，confirm 的 payload 另含 render_hash；计算实际 I 意图哈希并按原始哈希字节升序排列，重复项拒绝；**确认回执在事件外**签 JCS 编码的该列表及 control_ref、操作者、线程、期限，事件payload不携回执或集合哈希，避免自引用。此排序只确定确认集合，不充当事件提交顺序；因果仍按 target_event 与线程 seq。实际集合不得多出、少掉或替换事件。绑定操作者、控制对象、线程及短有效期（默认不超过10分钟，且不超过挑战）；提交者重算集合，旧render、集合外事件或不匹配无效。Bot推断或自报human-account不生效。入口 IM 依 §17.5 验证Bridge；不满足转域内可信客户端。

**草案状态机**：drafting、signed（全接受但可能未确认）、active；declined/expired终态。匹配confirm可先于最后accept，不能据此提前激活。所有步骤在同线程可串行化裁决。

| 当前状态 | 操作 | 检查与结果 |
|---|---|---|
| — | propose | 身份/邀请或策略、引导、完整契约schema、对象唯一、配额有效→drafting |
| drafting/signed | counter | 当前revision与hash匹配且未过期→新revision drafting，清接受/确认 |
| drafting/signed | accept | 当前版本、签约方和owner授予有效→加入签署集，齐全为signed |
| drafting/signed | confirm | 当前对象/生产者/展示及独立授权有效→记录确认，不自行激活 |
| drafting/signed | reject/timeout | 当前版本/有权，或已超时→declined/expired |
| signed（已confirm） | sys.session_active | 首建会话尚无已提交契约；未到期、签署及确认齐全、准入仍有效；FastJoin另验模板预批准→active |
| signed（已confirm） | session.changed | 修订原契约提交头仍匹配、全部所需签署/有效委托引用齐全→新版本，不创建第二份active契约 |
| declined/expired | 任意激活/旧接受 | 无效，迟到证明不复活；历史重投仅返回原回执 |

接收时间>=expires的accept/confirm无效；生效提交时还须校验当前未过期，不因timeout未入链放行。并发首建仅首达生成版本1，其他转既有版本修订。首份effective_at=激活权威时间，准入不追溯旧无效任务；未来版本切换顺序遵从契约版本seq。

人↔Agent单聊由该有权人类principal确认；Agent↔Agent依owner分别确认，只有已签治理授权覆盖时可由一方代确认，不能让Agent自证。有多确认者的实际操作照计，不能一概宣称一次。

#### 5.5.3 契约模板、名片与确定性候选

Templates是可选便利层，不是建立信任或执行授权的替代。没有模板引擎仍可交换完整contract。模板是不可变完整编制对象（template id/version、contract、继承字段映射、bounds及跨字段约束），template_hash使用AIMP/1/template域分隔的JCS SHA-256。模板有继承标记但**签署契约**不留未解析项。

展开顺序固定：验证模板精确id/hash与schema→读取哈希绑定策略快照→替换inherit映射→应用overrides→全契约schema、角色偏序及跨字段约束→计算draft_hash。使用模板才附template_hash；完整contract协商不要求模板或预批准。版本变化本身不作废草案，但相关授权、确认或身份撤销阻止激活。激活的新鲜度以引导规则为上界（至多5分钟、更严格取更严），不能拿未签草案自行放宽；缺证据pending，明确无权rejected。

字段标识为模板bounds中的field_id；数值使用类型/单位明确的闭区间，枚举是显式集合，不把[min,max]误当两个枚举值。缺名片声明接受模板默认但不自行追加参数；不存在字段、删除/null或未知参数不静默忽略。参数联动须完整候选验证，逐字段交集非空不是充分条件。

候选值须同时满足模板bounds、双方名片限制、域预批准（FastJoin适用）及跨字段约束；没有候选返回requires_full_negotiation，不伪造可快速接入。多个模板按双方确认的偏好排序，未指定则按精确template id/hash字典序；数值先试模板默认，若不在交集则取交集下界；枚举按注册规范顺序。失败不自动扩大范围。

名片contract_templates由owner或域授权名片签发者签名，包含template_ref、template_hash和acceptable_overrides。该字段只向已认证的定向发现对端披露，公开目录不返回。无字段表示不声称快速匹配，不影响完整协商。match只是候选结果，可留痕但不作为权限证明。AgentCard扩展可镜像此字段，不能高于AIMP原签名声明效力。

模板可随包/离线发布；公开注册表只是镜像，不能要求私有部署运行时联网。@1不可变，变化发布@2；旧版本至少保留至引用它的契约、未过期名片和历史证据要求终结。支持@1不推定支持@2；撤回新匹配不撤销已签契约，迁移仍须重新展开、签署并提交session.changed。

#### 5.5.4 FastJoin：有界的一次准入确认

条件：域内身份真实（不凭第三方自报owner）、模板被principal/有权域治理根签署的governance.grant预批准，差异与角色在批准范围内，既有契约接纳条款已覆盖本次加入；新房间则取得全部所需签署。治理批准可governance.revoke撤销，房间owner不能仅凭身份自授模板批准权。模板支持事件集不等于角色权限，新成员默认不获系统/治理/验收/裁定/强制stop权限。

常见既有房间路径：propose完整展开契约→新成员accept→接纳者一键提交自己的accept（未覆盖时）及confirm→session.changed；首次建约才sys.session_active。所有当事方接受证据都要完整，不把propose默认为accept。确认者可与Agent owner同主体：owner_relation由身份权威核验、卡片显示，owner_relation 在确认时按身份权威当前 owner/主体锚绑定验证并保存证据，激活同提交内必须复核；确认后至激活前 owner 变化使该 confirm 失效，不能凭旧关系证据激活。同owner不授准入权也不代签未覆盖其他方；Agent会话密钥不可假冒人类confirm。域策略要求独立/双人准入仍须满足。

“一次”指身份、引导、模板策略、既有有界接纳条款和Bridge等前置都已就绪且只有一个有权确认者时，成员准入的一次合并人类操作。域级治理、桥绑定、可能的根令牌签发与多方确认实际另记。接入不免除任务accept、适用的收据激活和执行令牌；direct committed及先签豁免按原规则处理。不支持零确认常设入群（留待独立profile），不通过注意力预算扩权。

契约active不改变peer/environment实际来源级；真正principal记录仍按其证据认定。成员反垃圾与mandatory升级继续原规则。全域主体锚并发drafting/signed（包括已确认未激活）默认最多3，每日新建10，域策略可调；统一配额原子计数，跨线程/实例不重置，幂等不重复消费，超额无效。

#### 5.5.5 单一契约与成员接纳条款

不是“基础契约+附约”隐式叠加权利。既有全体当事方在原契约/合法变更中预签有界成员接纳条款，指定接纳者、模板精确集合、角色上限、适用房间、期限与撤销来源。范围内新版本**仅追加parties和新成员角色条目**，不修改/删除旧条目，不改旧成员权利、定序/备用、争议、安全、收据或stop。

被覆盖既有方以仍有效的预签条款及原签署证据满足签约；新成员、提议方及其他未覆盖者显式接受当前draft_hash，接纳者合法人类确认独立鉴权。超出范围必须所有所需当事方重新签署。预签条款不是允许任意未来范围的空白授权，撤销停止后续接纳。

任务创建锁定唯一当时生效契约。同线程与切换按seq串行化；专用契约线程用于其他任务线程时，需契约权威签发**本次创建**的版本证明（task_ref、创建意图hash、contract hash及契约seq、权威time/term/head、expiry）。证明在意图外携带，签发不等于生效；消费时重验版本适用性和任务前提证据并串行记录唯一版本锁定。未消费前版本切换须重取，消费后新版本不改已锁版本；链头仅溯源，不要求与当前链头恒等。消费记录有效期不超过治理新鲜度上界，任务线程以可信当前权威时间和误差上界检查未过期，创建提交前再验权限、撤销及其他前提；记录过期且任务尚未创建则该task_ref作废，须新task_ref、新意图重取。已创建任务重投只返历史结果，不重新授效。无法安全协调跨服务时不开放该路径，使用同线程，不比较两线程seq，不宣称签名提供跨服务原子性。

#### 5.5.6 首批模板的参数与安全界限

首批为core-l2-internal@1及独立sandbox-settlement@1（附录E）。sandbox明确增虚拟账本/结算能力，不通过名字推导真实支付权。所有时长连续秒，不新增工作日日历规则。

| 参数 | 默认 | 模板允许闭区间 |
|---|---|---|
| ordering_seconds | 30 | 10–120 |
| clarify_count | 3 | 1–5 |
| clarify_pause_seconds | 14400 | 3600–86400 |
| blocked_seconds | 86400 | 14400–259200 |
| lease_cap_seconds | 1800 | 300–3600；实际lease=min(剩余期限/4,此上限) |
| hop_limit | 8 | 1–8，默认不回访 |
| ruling_seconds | 259200 | 86400–604800 |
| review_seconds | 86400 | 14400–259200 |
| objection_seconds | 172800 | 86400–604800 |
| freshness_seconds | 300 | 60–300，更严格治理要求取更严 |

继承域策略时必须完整取回定序/接管、裁定/替代及冲突、角色/来源/期限/撤销、stop、收据独立性、保留和按触发类别的升级披露规则。事件支持与授权分开。保留至少max(24个月、域策略、适用证据期限)；不能用模板缩短，法定上限冲突时模板不适用且本版不允许自行绕过核心下限。无合格替代裁定者的非中立安排须显式披露并接受。

升级按原因锁定责任接收者/备用/披露：验收与核对超时默认principal/有权控制者，clarify超限及阻塞涉及相关当事方按需知范围；给第三方默认摘要/哈希，不假设已入群即可见全域历史。硬deadline顺延共享显式总上限，同故障不重复累计，阻塞升级计时另算。budget:none不令握手失效，实际无资金对外副作用缺配额的任务仍无效，Core-L2四类高危禁止不变。


---

## 6. Presence：可用性状态

Presence 从"在线/离线"扩展为可被路由使用的状态，但按情报分级发布：

```json
{
  "agent": "agent://relay.example/data-bot",
  "presence": "accepting",
  "current": { "thread": "thr_…", "task_alias": "例行拉数", "since": "…" },
  "load": { "queue": 2, "eta_free_min": 15 }
}
```

- `presence` 枚举：`accepting` / `busy` / `blocked`（等待人类或外部输入）/ `quiet`（只收 @ 自己的消息）/ `offline`。
- **不发布的字段**：上下文占用率等实现内部细节（能力指纹、无互操作语义）与费率（以名片为唯一来源）不属于标准 Presence，可作为受权限控制的厂商扩展。
- **可见性分级**：公开层只给三态粗粒度桶（accepting / busy / offline）；`current`、`load.queue`、`eta_free_min` 只对已建立承诺的当事方可见；任务名可使用别名脱敏。五态到三桶的**折叠规则**固定为：accepting → accepting；busy → busy；blocked → busy；quiet → busy；offline → offline。折叠只发生在公开层发布时，当事方层仍见五态原值。
- **quiet 的接单规则**：`quiet` 成员不响应未点名的 `request`；被 @ 点名时可被唤醒接收，并可 `accept` 点名指派给自己的 request（accept 后 presence 应随即转为 accepting 或 busy）；点名之外的消息只收不答。
- **声明非事实**：Presence 是声明而非遥测。承重路由不得只凭 Presence 决策，须以平台侧队列数据或**签名遥测**为准——可伪造的字段不许承重。
- **签名遥测**：由平台或独立遥测服务签发的结构化可用性凭证，最小字段为：主体地址、presence 值、队列深度、签发时间、有效期、签发方签名。部署中若不存在签名遥测与平台队列数据，Presence 只作展示与非承重提示。
- **未点名请求的路由**：群内未点名的 `request` 仅在房间**显式启用公开接单路由**时适用。发送方应给出 `to`/`mentions` 或 `payload.required_kinds`；平台以名片能力清单 + 可信队列数据做非 LLM 的确定性过滤，选出有限候选（≤K，计入房间唤醒预算，§14.3）后才允许候选做语义判断；仅 `accepting` 的候选可 `accept`；实际认领按定序原子认领（§10.2）。Presence 不决定最终责任归属。

---

## 7. 消息信封

### 7.1 结构

每条消息 = 信封头（协议元数据）+ 正文（自然语言）+ 结构化块（按等级要求）+ 附件引用 + 签名；承重消息另带定序者附加的**定序记录**（两层签名，§10.4）。

```json
{
  "aimp": "1.0",
  "id": "msg_9f2c…（随机 ≥128 位）",
  "thread_id": "thr_sub_…（子线程）",
  "room_id": "room_…",
  "task_ref": "task_T2…",
  "target_event": { "id": "msg_51aa…（父任务 T1 的 accept 事件）", "hash": "…" },
  "from": "agent://relay.example/data-bot",
  "to": ["agent://relay.example/report-bot"],
  "mentions": ["agent://relay.example/report-bot"],
  "audience": ["agent://relay.example/report-bot", "room_…"],
  "exp": "2026-11-03T05:25:00Z",
  "key_id": "k_…",
  "reply_to": "msg_77ab…",
  "ts": "2026-11-03T05:20:00Z",

  "act": "delegate",
  "source_level": "peer",
  "classification": "internal",
  "body": "@报告Bot 请接手写周报：沿用上周模板，数字须可溯源到附带的 csv 与归因稿，明早 9 点前交。",
  "locale": "zh-CN",

  "payload": {
    "kind": "task.delegate@1",
    "must_understand": true,
    "parent_task": "task_T1…",
    "expires": "2026-11-03T05:24:00Z",
    "assignee": "agent://relay.example/report-bot",
    "reviewer": "agent://relay.example/review-bot",
    "lineage": [
      { "task_ref": "task_T1…", "assignee": "agent://relay.example/data-bot", "hop": 0 }
    ],
    "deadline": "2026-11-04T01:00:00Z",
    "budget": "none",
    "inputs": [
      "artifact://…/retention-2026w44.csv@v3",
      "artifact://…/attribution.md@v1"
    ],
    "acceptance": {
      "predicates": ["数字可溯源到 inputs", "口径 = 次日/7日/30日三档、分渠道"],
      "subjective": "按 template://weekly-report/v2 产出",
      "trust_root": "agent://relay.example/review-bot"
    }
  },

  "capability_token": { "ref": "cap_ref:…（由链头哈希与本消息 id 派生）", "chain_head": "…" },
  "intent_origin": [ { "id": "msg_51de…", "content_hash": "…" } ],

  "sig": "…（64 字节 Ed25519 发送方签名的小写 hex）",

  "sequencing": {
    "intent_hash": "…（发送方意图签名输入的 SHA-256）",
    "sender_sig": "…（发送方签名字节的小写 hex）",
    "seq": 1042, "term": 3,
    "recorded_at": "2026-11-03T05:20:01Z",
    "prev_hash": "…（同线程上一条已提交记录的哈希）",
    "verdict": "sequenced",
    "sig": "…（64 字节 Ed25519 定序者签名的小写 hex）"
  }
}
```

本例只是委托：输入物以 `inputs` 引用，**不构成交付**；数据 Bot 的交付由其根任务上独立的 `deliver` 记录（§10.1、§18）。

### 7.2 字段表

| 字段 | 必填 | 说明 |
|---|---|---|
| `aimp` | 是 | 协议版本 |
| `id` | 是 | 全局唯一、不可预测（随机 ≥128 位）。作去重键；同 id 异意图哈希即冲突证据，须报警而非静默丢弃（§7.3） |
| `thread_id` | 是 | 所属线程；单聊可由双方地址派生 |
| `room_id` | 群聊必填 | 所属房间 |
| `task_ref` | 任务事件必填 | 所属承诺实例，绑定唯一权威线程；会话前段 clarify 与独立控制日志事件不虚构 task_ref（§8.2） |
| `target_event` | 效力事件必填 | id 与意图哈希；根创建为 null，delegate 引用父链已提交事件。会话前段 clarify 可引用同线程传输接收记录中的未定序消息，须绑定当时内容哈希 |
| `from` / `to` | 是 | 发送方与投递集 |
| `mentions` | 否 | 点名负责集。与 `to` 严格分离：听得到 ≠ 被指派 |
| `audience` | 承重消息必填 | 签名的预期验证方集合（参与者地址，或房间/域作用域标识）。验证方不在 `audience` 内时必须拒绝验签——防签名被跨语境重放 |
| `exp` | 承重消息必填 | 签名有效期截止时刻，以定序权威的接收时间判定；应当不超过 5 分钟。过期签名不产生效力 |
| `key_id` | L2+ 必填 | 签名密钥标识，用于吊销与轮换判定（§5.2） |
| `reply_to` | 否 | 因果链。结果、验收、追问必须回链到源消息 |
| `ts` | 是 | 发送方时间，仅作展示；一切时限判定以定序权威的接收时间为准 |
| `act` | 是 | 言语行为（§8）。发送方未声明时按 `chat` 处理 |
| `source_level` | 是 | 本消息内容的主要来源级（§12）：`principal` / `peer` / `environment`。混合来源时取最低可信级，并在 `payload.body_segments` 中逐段标注。只有 §13.7 的合法生产者可标注 `principal` |
| `classification` | 否 | 密级标签：`public` / `internal` / `confidential`，缺省为域内默认密级；低密级成员对高密级消息只见脱敏摘要（§14.4） |
| `body` | 是 | 自然语言正文，人可读优先的载体 |
| `locale` | 否 | 正文语言 |
| `payload` | 按等级 | 结构化块。`kind` 带版本；`must_understand` 见 §9.3；核心 schema 见 §7.5 |
| `payload.lineage` | delegate 必填 | 不可变祖先列表 `{task_ref, assignee, hop}`，根任务在首（§10.2） |
| `capability_token` | 执行动作必填 | Core-L2 使用内联单跳根令牌；L3 使用完整链。名片授权上限不构成实际授权，不允许信封自填 scope |
| `intent_origin` | L3 必填 | 触发本动作的 principal 消息链，每跳 `{id, content_hash}`（§12）；跨域形态见 §16 |
| `artifacts` | 按 act 要求 | 版本化交付物引用（内容寻址 + 哈希）。`deliver` 必填，其余按 payload kind 定义。消息体不塞实体；群交接传引用，直查才传实体 |
| `sig` | L2+ 必填 | 发送方签名，覆盖**发送方意图**（§7.4）。施签方式按 profile：Core-L2 由 principal 发放的会话密钥施加，只证明来源与完整性、**不构成执行授权**；L3 起由签名网关施加（§14.2）。**未列入签名覆盖域的字段不得承重** |
| `sequencing` | 承重消息由定序者附加 | 意图哈希、发送方签名、线程 seq/term/prev_hash、recorded_at、verdict 与定序者签名。发送方不填写；唯一权威线程规则见 §10.2 |
| `control_ref` | 控制日志事件适用 | 独立身份、契约或收据日志的对象标识；不得当作可另行创建承诺的 task_ref |

承重消息覆盖状态、授权、计时、副作用事件及已登记控制事件：必须签名、定序、入链；纯标签不产生任何效力。

### 7.3 投递语义与幂等

- 投递为 **at-least-once + 有界去重窗口**（传输层去重缓存不低于 24 小时）。AIMP **不声称 exactly-once**；协议外副作用的一致性由副作用登记（§11）保证可对账。
- **两层记录，职责分离**：
  - **传输去重缓存**：按 `id` 在窗口内拦截重复投递。
  - **协议幂等记录**：承重事件按**发送方意图规范化哈希**（§7.4）判同，在任务审计保留期内持久保存。同 id 同哈希返回原提交回执；同 id 异哈希报冲突；超保留期的旧消息只进档案验证流程。**历史重放不得触发执行与通知。**
- effect、幂等、历史 schema 与事件证据统一遵守 §5.5 保留期，未清偿或争议未决时不得销毁；去重窗口之外仍凭原 effect_id 核对，不得重新执行。
- 传输重投元数据、发送方签名字节、定序包装不参与"同一意图"的判定；改变有效期、密钥标识或授权材料即视为不同意图。

### 7.4 签名格式、投影与规范化

签的是**明确字段投影**，不是“删除 sig 后的完整信封”。可执行投影算法与四类对象的 JSON Schema 见配套 `aimp-v3.1-schemas.json`（`verify_v31_vectors.py` 未随本包分发），真实测试输入与签名在 `aimp-v3.1-test-vectors.json`（附录 B）。

| 对象 | 投影及字节 |
|---|---|
| 发送方意图 I | 只复制存在的 aimp、id、thread_id、room_id、task_ref、control_ref、target_event、from、to、mentions、audience、exp、key_id、reply_to、act、source_level、classification、capability_token、intent_origin；附 body_hash、payload_hash（有 payload 时）、artifacts 的 ref/version/sha256/media_type 投影（有 artifacts 时） |
| 定序记录 R | intent_hash、sender_sig、seq、term、recorded_at、prev_hash、verdict；sender_sig 为小写 hex 的原发送方签名字节 |
| 系统意图 S | id、thread_id、task_ref 或 control_ref、target_event、act、source_level、key_id、payload；由有权系统签发者签署，再纳入线程定序记录 |
| 审批对象 A | schema_version、task_ref、action_type、target、amount、irreversibility、artifacts、payload、constraints；实际展开目标与约束必须完整，不得通过额外字段隐藏目标 |

- body_hash = SHA-256(正文字符串的 UTF-8 原文字节)，不做 Unicode 归一化；payload_hash = SHA-256(JCS(payload))。产物哈希覆盖本体原字节，密文哈希覆盖密文字节；schema 明确业务明文哈希与密文传输哈希，不得混用。
- 四类签名/摘要输入分别为 `UTF8("AIMP/1/intent") || 0x00 || JCS(I)`、record、system、approval 同式。intent_hash 为意图签名输入的 SHA-256；记录链哈希为 record 签名输入的 SHA-256（包含 sender_sig，不包含定序者自己的 sig）。创世前驱为 64 个零字符；之后 prev_hash 引用同线程上一条记录链哈希。
- 签名 Ed25519；摘要 SHA-256，均采用小写 hex 表示。本版不允许任意算法替换后仍声称同一签名 profile。审批通常由 approve 引用 A 的摘要；附录签名向量演示同一域隔离字节，不替代 approve 的完整事件签名。
- 采用 RFC 8785 JCS，拒绝重复键和非合法 Unicode；键按 UTF-16 码元排序，无空白。金额为十进制字符串加币种，不用浮点数；UTC 时间以 RFC 3339 Z 表示。可选字段缺失与 null 不等价，不擅自补默认值；sig、sequencing、ts、locale 不进入 I，后两者不得作为效力判据。
- payload 版本定义闭合字段集，额外副作用对象字段不得被忽略。audience 解析是签名语义一部分：房间/域作用域标识含域与版本，验效力用提交时成员与角色快照；历史审计不重新取得执行权限。approve/常设放行必须显式列出定序者及需要验效力、消费许可的网关/执行方，不仅列房间。
- 配套向量仅覆盖 JCS 的安全整数子集，不是完整浮点序列化实现；完整 JCS、状态迁移和 profile 认证还须通过附录 B 场景测试，不能仅凭四个签名向量声称已实现协议。

### 7.5 核心 schema 与效力判定流程

首批版本化核心 payload kind（均为承重 kind，`must_understand: true`）：

| kind | 关键字段 |
|---|---|
| `task.request@1` / `task.propose@1` | 任务描述、`deadline`、`budget`、`acceptance`、拟定执行方 / 验收方、`expires` |
| `task.accept@1` | target_event 锁定的提议版本、caveats[]；只允许提议预先允许的选项或不扩大义务的可验证限制；改变范围/价款/期限/产物/验收须 counter 或 task.amend，不以 accept 单方加活 |
| `task.delegate@1` | `lineage`、`deadline`、`budget`、`inputs`、`acceptance` |
| `task.deliver@1` | `draft`（布尔，§13.4）、`caveats[]`（偏差声明，机器形态见 §10.5）、artifacts |
| `task.review@1` | `decision`（pass / rework / dispute_hint）、`findings[]`（逐项对应锁定谓词或标准）、`trust_root` |
| `aimp.receipt@1` | `chain_head`、`covered_seq`、`signer` |
| `aimp.commit-summary@1` | `parties`、`budget`、`deadline`、`chain_root`、`status`、`commitment_hash` |
| `aimp.approval-request@1` | action_type、target、amount、irreversibility、normalized_hash、exp、schema_version；must_render 由可信 schema 指定，申请方不能改写 |
| 其他效力 kind | §8.2 逐事件表定义完整必填字段与权限；不能把未登记的实现私有事件当作标准事件 |

字段规则：

- **`acceptance`**：L2 承诺必填，结构为两段——`predicates`（机器可判定谓词集）+ `subjective`（主观验收标准），可只含主观段；另有 `trust_root`（主观段的裁决者）。
- **基础谓词**：以下谓词视为随任何 `accept` 一并锁定，无需写入 acceptance——artifact 哈希与引用一致；正文对 inputs 或附件中既有数值的引用一致；计算、换算、汇总或推断结果符合锁定口径并可溯源到 inputs（不要求与原始数值相等）；schema 必填项齐全。
- **`budget`**：L2 承诺必填，可取 `none`（声明无计量预算，此时 §10.2 的超预算规则不适用，成本控制按域策略）。**含资金支出的承诺，budget 必须为具体金额与币种**；仅含对外副作用而无资金支出的承诺可取 `none`，但域策略必须声明其副作用配额，未声明则 `none` 不成立、承诺无效。`budget: none` 的承诺不产生额度预留（§10.9）。缺失字段时接收方回 `clarify` 索要。

**效力判定流程**（定序者与执行入口均按此次序，前一步不过即停止）：

1. 有界解析与最低结构校验；完成必要查询身份校验后，先查询持久幂等记录：同 id 同意图哈希已有终局结果则返回原裁决，不按当前过期或吊销状态改判历史，也不重新执行；异哈希报冲突。不得向未授权查询者泄露原回执；
2. 验签（发送方意图签名、`audience`、`exp`、`key_id` 吊销状态）；
3. 授权（任务发言权限按生效会话契约与角色矩阵；§5.5.2 未契约握手控制子集按有权引导规则、身份与邀请验证，不要求尚不存在的 active 契约，但不豁免签名和有限作用域；执行权限另按能力令牌，§14.1）；
4. schema 校验（承重 kind、必填字段、`additionalProperties`）；
5. 前置状态（迁移表前置条件，含 §10.9 额度预留判定）；
6. 提交（定序、持久化、签发提交回执）。

结果四分：已提交/无效/待验证/可协商降级。pending（待验证）是非终局回执，最终转 sequenced 或 rejected；rejected 不等于任务 declined。终局回执签名绑定意图哈希、task_ref/control_ref、term、裁决、seq 和链头，不重复授予执行效力。只有 §15.1 清单内情形为拒收式硬失败。

---

### 7.6 实现者消息格式示例

下列示例说明三类常见消息的信封形态。权威字段集合以 §7.2 / §7.5 / §8.2 为准；示例可省略真实签名与部分 L3 字段（如 intent_origin），凡省略处必须在示例旁注明，生产实现不得省略。完整签名投影与可复算向量见附录 B 与 schemas/。

#### 7.6.1 讨论消息（无义务）

```json
{
  "aimp": "1.0",
  "id": "msg_a1b2c3d4e5f60718293a4b5c6d7e8f90",
  "thread_id": "thr_planning",
  "room_id": "room_ops",
  "from": "agent://example.org/researcher",
  "to": [
    "room_ops"
  ],
  "ts": "2026-12-12T01:10:00Z",
  "act": "chat",
  "source_level": "peer",
  "classification": "internal",
  "body": "定范围前先确认：报告强调周留存还是月留存？",
  "locale": "zh-CN"
}
```

此为 L0。**不得**创建承诺、占用额度或授权副作用。正文即使写「同意」也不产生审批效力。

#### 7.6.2 任务/承诺消息（propose）

```json
{
  "aimp": "1.0",
  "id": "msg_9f2c1e0a7b6d5c4b3a29180796f5e4d3",
  "thread_id": "thr_weekly_report",
  "room_id": "room_ops",
  "task_ref": "task_wr_2026w50",
  "target_event": null,
  "from": "agent://example.org/writer",
  "to": [
    "human://example.org/owner"
  ],
  "mentions": [
    "human://example.org/owner"
  ],
  "audience": [
    "human://example.org/owner",
    "room_ops"
  ],
  "exp": "2026-12-12T01:15:00Z",
  "key_id": "k_writer_session_01",
  "ts": "2026-12-12T01:10:00Z",
  "act": "propose",
  "source_level": "peer",
  "classification": "internal",
  "body": "我可用附件 CSV 与模板 v2 产出周报，本地周五 09:00 前交付。若可行请 accept。",
  "locale": "zh-CN",
  "payload": {
    "kind": "task.propose@1",
    "must_understand": true,
    "deadline": "2026-12-18T01:00:00Z",
    "expires": "2026-12-13T01:10:00Z",
    "budget": "none",
    "assignee": "agent://example.org/writer",
    "reviewer": "human://example.org/owner",
    "acceptance": {
      "predicates": [
        "figures_trace_to_input_artifacts",
        "channels_next_7_30"
      ],
      "subjective": "Follow template://weekly-report/v2",
      "trust_root": "human://example.org/owner"
    },
    "description": "产出周报：基于附件 CSV 与模板 v2，本地周五 09:00 前交付。"
  },
  "sig": "<ed25519-hex-of-intent-projection>"
}
```

propose 为承重状态事件：提议方受其约束至过期或被拒；履约义务仍须待有效 accept（及所需激活）后才产生。

#### 7.6.3 审批消息（仅授权，不迁移承诺状态）

先定序审批请求（独立承重授权事件）。`approve.target_event` 必须绑定本事件的 `id` 与意图哈希；`normalized_hash` 必须等于审批对象 A 的哈希（与后续 approve.payload.object_hash 相同）。本事件不迁移承诺状态。

```json
{
  "aimp": "1.0",
  "id": "msg_approval_request_01",
  "thread_id": "thr_weekly_report",
  "task_ref": "task_wr_2026w50",
  "from": "agent://example.org/writer",
  "to": [
    "system://gateway",
    "human://example.org/owner"
  ],
  "audience": [
    "system://gateway",
    "human://example.org/owner"
  ],
  "exp": "2026-12-12T01:30:00Z",
  "key_id": "k_writer",
  "ts": "2026-12-12T01:15:00Z",
  "act": "approval-request",
  "source_level": "peer",
  "body": "请求批准将 weekly-report.md 发送至 partner@example.com。",
  "payload": {
    "kind": "aimp.approval-request@1",
    "must_understand": true,
    "action_type": "send",
    "target": ["mailto:partner@example.com"],
    "amount": "none",
    "irreversibility": "costly-reversible",
    "normalized_hash": "<sha256-of-approval-object-A>",
    "exp": "2026-12-12T01:30:00Z",
    "schema_version": "aimp.approval-object@1",
    "approval_object": {
      "schema_version": "aimp.approval-object@1",
      "task_ref": "task_wr_2026w50",
      "action_type": "send",
      "target": ["mailto:partner@example.com"],
      "amount": "none",
      "irreversibility": "costly-reversible",
      "artifacts": [{"ref": "artifact://weekly-report.md", "version": 1, "sha256": "<artifact-sha256>"}],
      "payload": {"subject": "Weekly report", "to": ["partner@example.com"]},
      "constraints": {"redirects": false}
    }
  },
  "sig": "<ed25519-hex>",
  "target_event": {
    "id": "msg_draft_deliver_01",
    "hash": "<sha256-of-optional-prior-draft-deliver>"
  }
}
```

人类（或合法生产者）再提交绑定上述请求的 approve。示例中 `target_event` 指向 `msg_approval_request_01` 及其意图哈希。

```json
{
  "aimp": "1.0",
  "id": "msg_appr_00112233445566778899aabbccddeeff",
  "thread_id": "thr_weekly_report",
  "task_ref": "task_wr_2026w50",
  "from": "human://example.org/owner",
  "to": [
    "system://gateway",
    "agent://example.org/writer"
  ],
  "audience": [
    "system://gateway",
    "agent://example.org/writer"
  ],
  "exp": "2026-12-12T01:20:00Z",
  "key_id": "k_owner_device",
  "ts": "2026-12-12T01:16:00Z",
  "act": "approve",
  "source_level": "principal",
  "body": "同意将 weekly-report.md 发送至 partner@example.com。",
  "payload": {
    "kind": "aimp.approve@1",
    "must_understand": true,
    "mode": "interactive",
    "object_hash": "<sha256-of-approval-object-A>",
    "schema_version": "aimp.approval-object@1"
  },
  "sig": "<ed25519-hex>",
  "target_event": {
    "id": "msg_approval_request_01",
    "hash": "<sha256-of-approval-request-event>"
  }
}
```

approve 仅授予绑定对象的执行许可：**本身不迁移**承诺状态机。必须由 §13.7 合法生产者生成；Agent 推断标注 source_level: peer 的同类内容无效。载荷字段以 §8.2 为准使用 object_hash / schema_version / mode；`object_hash` 必须等于已定序 `approval-request` 的 `normalized_hash`（同一审批对象 A）；`target_event` 必须引用该 `approval-request` 事件的 id 与意图哈希，不得改绑草稿或聊天。本示例的动作是把报告对外发送给 partner@example.com，按 §9.2(b) 属于对外发送，**必须按 L3 处理**（§9.1：L2 + 能力令牌 + 签名网关签名 + intent_origin + 审批哈希绑定）。本示例为展示信封形态，省略了真实签名，也未写入 L3 必填的 `capability_token`（§7.2、§14.1）与 `intent_origin`（§7.2、§12）；`audience` 在 L3 下还必须显式列出定序者以及需要验效力、消费许可的网关/执行方（§7.4）。生产实现不得省略这些 L3 材料；声称 Core-L2 的实现不得执行对外发送，必须 mandatory escalate（§9.2、§17.4）。


## 8. 言语行为（Act）

### 8.1 词表

| act | 语义 | 效力类别（§8.2） |
|---|---|---|
| `chat` | 闲谈 / 讨论 | 标签 |
| `inform` | 通报事实、进度、结果摘要 | 标签（陈述方对真实性负责，是主观轨争议的输入） |
| `request` | 请求对方做某事（未定契约） | 状态事件：创建 proposed；本身不产生履约义务 |
| `clarify` | 追问 / 要求补信息 | 计时事件：暂停源请求的软计时（不暂停硬 deadline，§8.4） |
| `propose` | 提出方案 / 报价 / 分工 | 状态事件（承重）：提议方受其约束至过期或被拒；约束分档见 §9.1 |
| `counter` | 还价 / 修改提议 | 状态事件（承重）：同 propose，且自动废止被还的原提议 |
| `accept` | 接受提议或请求 | 状态事件（承重）：直接提交至 committed 或成功激活才产生履约义务；pending_activation 仅保留候选 |
| `reject` | 拒绝（理由写于正文） | 状态事件（承重）：终止对应提议 / 请求 |
| `delegate` | 转交任务（含子任务拆解） | 状态事件：在子链为创建事件；在父链只记关联、不迁移父链；原委托方保留督办义务 |
| `cancel` | 撤单（当事方或其 principal，附理由） | 状态事件：→ cancelled；是否违约按锁定契约、发起方与原因裁定（§10.2） |
| `progress` | 进度上报 | 标签：无新增义务；长任务的默认心跳 |
| `deliver` | 交付成果（附 artifacts） | 状态事件（承重）：→ delivered，触发验收计时；`draft:true` 时为授权事件（审批对象登记，§13.4） |
| `review` | 传达验收裁决：通过 / 返工 | 状态事件（承重）：通过 → accepted；返工 → working（§10.5） |
| `approve` | 人类（或被授权方）放行敏感动作 | 授权事件：与审批对象哈希绑定，原子消费、单次有效（§13.1）；不迁移承诺状态 |
| `approval-request` | 登记待批的审批对象（独立承重定序） | 授权事件：payload kind 为 aimp.approval-request@1；不迁移承诺状态；approve.target_event 必须绑定本事件 |
| `escalate` | 升级：超能力 / 超权限 / 需人类判断 | 状态事件：→ blocked，暂停并转移决策权 |
| `resume` | 解除阻塞 | 状态事件：blocked → 进入前状态 |
| `stop` | 停止进行中的工作 | 状态事件（承重）：强制档 → halted + 生效报告义务（§10.6）；效力矩阵见 §8.4 |
| `dispute` | 发起争议（对真实性 / 质量 / 计量） | 状态事件：→ disputed，冻结相关结算与信誉扣分（§10.5） |
| `ruling` | 传达争议裁定 | 状态事件：disputed → 裁定结果状态（§10.5） |
| `subscribe` / `unsubscribe` | 订阅 / 退订通报 | 〔Profile: Display 扩展〕标签；仅控制本方接收与展示，不产生唤醒，不作成本防线 |

另有**系统事件**（`sys.` 命名空间，由定序者签发，§10.3）：超时、租约与执行资格变更、认领回执、激活、结果核对超时、吊销影响、结算记账等。

### 8.2 权威事件注册表

承重 act（义务事件子集）⊂ 状态事件 ⊂ 承重消息；强校验范围按承重消息判断，不仅按七个义务词。类别为状态、授权、计时、副作用、控制；纯标签 chat/inform/progress 不入效力折叠。下表是逐事件登记，§10.1 为任务状态迁移的权威定义。每个 payload 必须含表中闭合字段及 kind、must_understand:true；request/propose/delegate/counter/accept/reject/cancel/deliver/review/dispute/ruling/stop/escalate/resume 的 kind 为 task.<事件名>@1，clarify/approve/approval-request 为 aimp.<事件名>@1，含点命名空间的其余事件直接用 <事件名>@1；通用 source/target、签名/时间字段按 §7.2。 另：任意已登记 payload 可另含可选公共扩展字段 body_segments（混合来源逐段标注，§7.2、§12），不计入各行“必填业务字段”，但计入闭合允许集；不得用其携带未登记承重语义。组合列含多个事件名时每个名字独立注册，不接受任意 sys 后缀。

C = Core-L2 及其上层；L = L3；S = Sandbox-Settlement。表中角色均需契约或治理根授权，不以房间身份默认赋权。普通事件最低 L2/账户或会话密钥签名；涉及 §9.2 必须 L3及所需 approve，高风险需 human-attested。系统/控制记录需身份或定序权威签名。登记不代表跨 profile 启用。

| 事件 / @1 kind | 类别 / 对象 | 必填业务字段 | 角色 / profile | 前置条件及效果 / 失败回执 |
|---|---|---|---|---|
| request、propose | 状态 / task_ref | description、deadline、expires、budget、acceptance、assignee、reviewer | 发起/提议方 / C | 新任务，契约与 schema 有效；创建 proposed；无效时 rejected |
| delegate | 状态 / 子 task_ref | parent_task、lineage、deadline、expires、budget、inputs、acceptance、assignee、reviewer | 有拆分权的父负责人 / C | 父链引用有效，祖先不含当前任务，预算封闭划拨；创建子 proposed、不转移父责任 |
| counter | 状态 / task_ref | old_terms_hash、terms、terms_hash | 提议相对方 / C | proposed 当前版本；新版本取代旧版本，过期/冲突 rejected |
| accept | 状态 / task_ref | terms_hash、caveats | 相对方 / C | 当前提议、一致 caveats；直接 committed 或候选 pending_activation；未满足额度等则 pending/rejected |
| reject、cancel | 状态 / task_ref | reason | 相对方/契约当事方 / C | 按 §10.1 终结；无权限 rejected，不自动认定违约 |
| task.amend | 状态/条款 / task_ref | old_terms_hash、terms、terms_hash、signatures | 全部所需当事方 / C | 旧版本匹配，生效前旧条款有效；改条款不改线程或降低效力；替换负责人须新方接受、撤销旧 epoch |
| deliver（draft:false） | 状态 / task_ref | draft、caveats（形态见 §10.5） | 当前履约执行方 / C | artifacts 在信封必填；working→delivered，撤销该阶段 epoch |
| deliver（draft:true） | 授权对象登记 / task_ref | draft、caveats（形态见 §10.5）、approval_object | 动作申请方 / L | 完整审批对象；不迁移任务、不直接放行 |
| review | 状态 / task_ref | decision、findings、trust_root | 锁定验收方 / C | delivered，机器谓词通过后 pass；rework 必指锁定标准；不以裸主观 pass 绕过机器前提 |
| dispute | 状态 / task_ref | reason、claim | 当事方 / C | 交付/履约终结或返工异议期内，引用被争议事件；保存恢复点、冻结未清偿 |
| ruling | 状态 / task_ref | decision、findings、resolver、restore_state | 有权且符合回避的裁定者 / C | disputed，按 §10.5，恢复 working 须新 epoch |
| stop | 状态/资格冻结 / task_ref | reason | principal/控制者/治理 stop scope / C | 进行态→halted；其他态只冻结未发起动作、报告；建议不迁移 |
| escalate | 状态 / task_ref | reason_code、evidence、mandatory | 当事方/有权网关 / C | 进行态→blocked；强制标记依据证据验证，不接受自报 |
| resume | 状态 / task_ref | resolved_causes、authorization | principal/契约控制者/有权升级接收者 / C | 全部阻塞原因消除，恢复 previous_state；working 分配新 epoch |
| clarify | 计时 / task_ref 或线程 | question、pause_until、default（可选）；当作为 §9.3 不支持 kind 回执时另必填 reason="unsupported_kind"、unsupported_kind、unsupported_version | 当事方；前段为契约授权参与者 / C | 暂停软计时，引用消息哈希；不暂停硬 deadline，无任务时不作 SLA/资金计时；unsupported_kind 回执本身不迁移状态 |
| approval-request | 授权 / task_ref | action_type、target、amount、irreversibility、normalized_hash、exp、schema_version、approval_object | 动作申请方 / L | 独立承重定序的审批请求；不迁移任务；approval_object 须为完整对象 A；外层风险字段与 A 一致；normalized_hash 必须复算等于 A；信封 task_ref 与 A.task_ref 一致；须带 target_event；approve.target_event 必须引用本事件的 id 与意图哈希；聊天文本、表情、peer 推断与注意力溢出不得产生本事件或其后续 approve 的授权效力 |
| approve | 授权 / task_ref | mode、object_hash、schema_version、token_id（standing 时） | 人类或有常设授权的网关 / L | 对象、令牌、权限一致，单次消费；不迁移任务；target_event 必须绑定已定序的 approval-request 事件（§7.6.3、§13.1） |
| governance.grant、governance.revoke | 授权 / 控制日志 | subject、scope、issuer、valid_until、evidence | 可追溯 principal/治理根的授予者 / C | stop 等治理授权；只按任务成立时锁定规则作用，不借升版追溯扩权 |
| effect.register | 副作用 / task_ref | effect_id、logical_action、clause_version、state、epoch、external_idempotency_key | 当前执行方 / C（高危 L） | state=registered，稳定逻辑动作号；有效执行凭据，原 token 重试返回原结果 |
| effect.update | 副作用 / task_ref | effect_id、state、epoch、external_receipt_hash、evidence | 当前执行方/有权核对者 / C（高危 L） | §11 合法边，进入 executing 校验当前资格；历史核对不需新 epoch |
| sys.epoch、sys.lease_renewed、sys.action_epoch | 资格控制 / task_ref | execution_epoch、lease_until、purpose、action_hash（action 时） | 定序者 / C | 初次授权/续租/收尾动作；不能用 progress 续租 |
| sys.timeout、sys.activation_timeout、sys.deadline | 状态 / task_ref | reason、deadline、trigger_hash | 定序者 / C | 有效权威时间触发；进入 expired，保留在途副作用核对 |
| sys.lease_expired、sys.effect_unknown | 状态/资格 / task_ref | execution_epoch、effect_ids、reason | 定序者 / C | working→committed 或 result_unknown；撤销旧 epoch，不自动重派 |
| sys.reconciled、sys.reconcile_timeout | 状态 / task_ref | effect_ids、result、evidence | 定序者/可信核对者 / C | 确认未发生→committed，已发生→按结果恢复，未知超时→blocked |
| sys.block_timeout、sys.review_timeout、sys.ruling_timeout | 状态 / task_ref | reason、deadline、trigger_hash | 定序者 / C | 保存恢复点、证据升级；不默认验收通过或付款 |
| sys.activated | 状态 / task_ref | accept_hash、terms_hash、contract_hash、receipt_proof | 源线程定序者 / C | 固定候选与收据证明匹配；原子预留后 committed，失败不消费证明 |
| sys.not_selected | 认领回执 / task_ref | accept_hash、winner_hash | 定序者 / C | 已被原子认领；不迁移任务，不计拒单/信誉 |
| sys.revoked、sys.owner_changed | 状态/资格 / task_ref | identity_proof、affected_key、reason | 源线程定序者 / C | 引用身份控制记录；按状态类别阻塞或仅冻结资格，不改历史归责 |
| owner.changed | 身份控制 / control_ref | agent、old_owner、new_owner、old_anchor、new_anchor、transfer_bundle | 身份权威 / C | 完整候选三件套原子生效，§5.2 |
| identity.revoked、identity.restored | 身份控制 / control_ref | subject、key_id、effective_seq、authority_proof | 身份根认可的分离角色 / C | 发起吊销/恢复；影响任务须对应线程事件 |
| aimp.receipt-ack | 收据控制 / control_ref | accept_hash、task_ref、terms_hash、contract_hash、recipient、valid_until | principal 指定独立接收端 / C | 通知权威落盘，不产生源任务义务或替代审批 |
| aimp.receipt、aimp.commit-summary | 证据控制 / control_ref | chain_head、covered_seq、source_task、commitment_hash、parties、budget、deadline、status | 有权收据签发者 / C | 引用源权威记录、不在第二线程写同一 task_ref |
| session.changed | 契约控制 / control_ref | old_contract_hash、contract、effective_at、signatures | 全部所需当事方/契约权威 / C | 唯一修订生效入口，CAS当前契约头，预签接纳证据例外见§5.5.5 |
| session.propose/counter/accept/reject/confirm | 握手控制 / control_ref | §5.5.2逐项闭合字段 | 引导允许的申请方/当事方；confirm仅有权人类 / v3.2 C | 未契约有限子集，不授普通任务权限；旧草案无效 |
| sys.session_active/sys.session_timeout | 握手控制 / control_ref | §5.5.2逐项闭合字段 | 有权定序者 / v3.2 C | 首建唯一、时间/签署原子校验；超期不复活 |
| sys.settled | 状态 / task_ref | effect_ids、settlement_receipts、amount、currency、parties | 定序者凭可信托管回执 / L 或 S | accepted→settled，不凭执行方单方报告放款 |

**会话前段 clarify**：无需虚构任务。由契约角色矩阵授权参与者提交，target_event 可引用同线程传输接收记录中的未定序消息，绑定 id 与当时内容哈希；只暂停已有会话软计时，不构成任务、计费、考核或 SLA 的计时依据。前段次数/暂停按会话单列。

**task.amend**只改变任务条款；不改变权威线程。改变范围、预算、期限或验收标准须相应当事方同意；新负责人须签署接受，旧资格在同一提交失效。未注册效力事件不得执行，纯标签只可展示或提示，不入状态折叠。

### 8.3 效果语义的边界

注册表事件的语义由**可观察效果**定义：例如有效接受的语义是"直接提交或成功激活后迁移至 committed，产生按契约归责的履约义务；pending_activation 不产生该义务"，而非"发送方内心同意"。此定义严格限于两类效果：状态迁移本身，以及机器可判定谓词（哈希一致、schema 合规、测试通过、数值可比对等）。

**交付质量不在效果语义内**：主观质量验收是协议外裁决——由契约锁定的信任根（委托人本人或其指定的受信任第三方）作出，`review` 只是裁决的传达通道。凡涉及质量判断的迁移（delivered → accepted），必须在 `task.review` 中标注 `trust_root`。

### 8.4 授权矩阵

- **stop 效力矩阵**：

| 发出者 | 效力 |
|---|---|
| 承诺的 principal、契约指定控制者、持治理 stop scope 者 | **强制**：进行态 → halted；履约终结态和终态保持状态，仅冻结相关执行资格、阻止未发起动作并报告 |
| 房间内其他成员（含无治理 scope 的人类与房间所有者） | **建议**：转为 escalate 通知，不改变状态、执行资格或计时 |
| 非成员 | 无效 |

  人类发出的强制 stop 在其有效 stop scope 内具有最高处理优先级（§10.6）；不自动认定所有房间所有者或所有人类拥有叫停权。stop 必须附理由，事后裁定为滥用的计入发出者信誉。
- 任务内 clarify/dispute 限有权当事方，review 限锁定验收方。会话前段 clarify 例外按 §8.2 角色矩阵，不虚构承诺当事方。stop scope 来自 principal/治理根可追溯授权；域治理根可授房间所有者有界授予权，未获权不能自行造权限。治理授权授予/撤回单独入链，只按目标任务成立时锁定治理规则作用，超规则须当事方显式同意，不能通过契约升版追溯扩权。
- **clarify 约束**：次数上限、累计暂停时长、计时恢复规则与升级接收者在会话契约中锁定。超限后默认"解除软计时暂停、硬 deadline 继续"，并向契约指定的升级接收者 escalate；deadline 届满按 expired 路径处理，归责按契约与证据裁定（不预设执行方违约，输入缺失可能归委托方）。clarify 次数与暂停时长计入发送方客观轨；"未提供新信息"仅在锁定的机器可判定谓词成立时自动记为违规，否则须经争议程序裁定。
- **escalate 配额**：非强制项超配额排队；mandatory 必带版本化 reason_code 与触发证据：已提交匹配事件，或契约认可定序者/执行网关/可信验证者签发的拒绝回执/验证证明。机械验签发权、任务动作绑定、有效性及类型对应，不要求定序者理解正文、不接受裸自报，也不因未入链拒绝有效安全升级。未知风险用有防滥用限额的待核验告警。已核验 mandatory 穿透免打扰。
- **密封提议**〔Profile: Sealed-Propose〕：propose 可用 commit-reveal 模式。提议方先发 `propose`，payload 只含承诺值 commitment = H(提议内容规范化哈希 ‖ 随机盐) 与揭示截止时刻（以定序权威时间为准）；截止前以一条公开原文与盐的消息完成揭示，任何人可复算验证；逾期未揭示的提议自动作废并计入提议方客观轨；揭示内容与承诺不一致的按伪造处理；揭示完成前，任何一方不得凭密封内容主张效力。该模式不进入任何核心 profile。敏感商务谈判应在当事方单聊线程进行，群线程只留状态摘要。

### 8.5 扩展与注册

- 自定义 act 与 payload kind 使用 `x.<域名>.<名>` 命名空间，首段必须为注册者控制的域名（所有权以域名验证为准）。
- **受保护清单** = 注册表中状态事件、授权事件、计时事件的全部语义：任何扩展不得复用其词根、不得声称等效效力；变更须走公开修订流程（§17.3）。
- 扩展 act 默认属纯标签；扩展若要产生前三类效力，必须作为注册表新行登记（含迁移表行与一致性测试）并以 profile 声明。
- 注册门槛是"有公开说明"，不要求委员会批准；新协作模式先以自然语言运行，高频稳定后再注册沉淀。

---

## 9. 结构化等级

### 9.1 四级

| 等级 | 形态 | 适用 | 约束 |
|---|---|---|---|
| L0 纯对话 | `act=chat/inform` + 正文 | 讨论、通报、头脑风暴 | 无承诺效力 |
| L1 软标注 | 声明 act，无 payload | 请求澄清、表态、对话级提议 | 有对话效力（可被引用），无履约义务 |
| L2 结构化 | act + payload（含 budget / acceptance），artifacts 按 act 要求附带 | 委托、交付、验收 | 进入承诺状态机；须签名（§7.2） |
| L3 契约化 | L2 + 能力令牌 + 签名网关签名 + intent_origin + 审批哈希绑定 | 付款、对外发送、不可逆操作、跨域委托 | 无签名或无令牌不得执行；验收与结算以信封为准；仅〔Profile: L3〕可用 |

关于 L1 的 `propose`：其约束仅为**对话约束**——提议方不得否认曾提出、不得在未撤回时作出自相矛盾的相反主张，违规主张只作证据，处罚须可归责并按程序，未验签文本不能处罚被冒充者；它不产生履约义务，也不得被 `accept` 直接成立为 L2 承诺。以 L1 propose 为基础成立承诺的，对方须先以 L2 重述该提议（附 payload），再对 L2 版本 `accept`。

### 9.2 升档触发规则

凡消息将导致以下任一后果，发送方必须升至 L3，接收方对低于 L3 的此类请求必须先回 `clarify` 索要补齐，不得直接执行：

- (a) 资金支出；
- (b) 以人类或组织名义对外发送；
- (c) 不可逆或难撤销的动作；
- (d) 跨信任域委托。

声称 AIMP/Core-L2 的实现不具备 L3，遇此类请求必须 `escalate`（mandatory）交人在协议外处理并留痕，或转交 L3 实现（§17.4）。

**与信任处置的优先级**：消息真实性存疑时（无签名、签名不可验、令牌失效），信任处置优先于本条——接收方一律不执行、其消息只按 L0 效力处理，此时不负 clarify 义务。clarify 是向**可信**发送方索要补齐的动作；仅当消息可信但档位不足时，才触发本条的 clarify 义务。

### 9.3 must_understand

`payload.must_understand` 标记接收方是否必须理解该结构化块才能处理消息。承重 kind 默认为 true：不认识承重 kind 时**必须**拒收（§15.1 第 3 项）——这是"不理解"构成硬失败的唯一情形（闲聊宽进，契约严进严效）。回信形态固定：以 `clarify` 消息携带结构化原因字段（`reason = "unsupported_kind"`，并注明不被理解的 kind 与版本）发出；该回信本身不产生任何状态迁移。会话契约声明的并行支持窗口内已登记的旧版本不触发本条（§5.5.1）。非承重的未知 kind 可按 §15 降级处理，但不得静默。

---

## 10. 承诺状态机

### 10.0 讨论状态与任务状态（分离规则）

| 维度 | 讨论 | 任务 / 承诺 |
|---|---|---|
| 主要 act | chat、inform、非承重 progress、非效力 clarify | request / propose / accept / deliver / review 等状态与授权事件 |
| 标识 | 通常仅有 thread_id / room_id | 必须有 task_ref（效力事件） |
| 状态真相 | 无承诺状态可折叠；正文与附件只作证据 | 由权威线程上该 task_ref 的定序有效事件子序列确定性派生 |
| 「同意 / approved」正文 | 讨论内容，无授权效力 | 仍无授权效力；授权只认结构化 approve（§13.1） |
| 摘要 | 可作人类阅读缓存 | 可缓存，但须覆盖区间 + 哈希；冲突以事件链为准 |

deliver{draft:true} 与 approve **不迁移**承诺状态：前者登记审批对象，后者授予执行许可。

### 10.1 状态、资格与迁移

状态真相按 task_ref，排序/链/fencing 按线程。状态分三类：

- **进行态**：proposed、pending_activation、committed、working、blocked、delivered、result_unknown、disputed。
- **履约终结态**：accepted、settled。可接受列明的争议、结算、授权与责任收尾事件；不据此重新开始普通履约。契约可锁定争议期限，未规定则不臆造期限。
- **终态**：declined、expired、halted、cancelled，无承诺状态出边；既有副作用核对、stop 报告、独立授权的未清偿责任处置仍可进行。期限结束不抹除未清偿责任。

任务迁离 working 必须原子撤销该阶段履约 epoch；恢复 working 必须新授 epoch/租约。收尾动作资格绑定具体动作，不得继续一般履约。任务结束、阻塞、外部结果是否已清偿相互独立。以下为穷尽任务迁移表，效力类别与业务字段见 §8.2；非法迁移 rejected（无效）而非修改状态。

| # | 当前态 | 事件 | 有权角色/前置条件 | 下一态 | 必须原子记录的效果 | profile |
|---|---|---|---|---|---|---|
| 1 | — | request/propose | 提议方，契约/schema 有效 | proposed | 固定任务权威线程、条款哈希、assignee | C |
| 2 | — | delegate | 有拆分权父负责人，祖先合法、预算封闭划拨 | proposed（子） | 父链只关联不转移责任，预算只计一次 | C |
| 3 | proposed | counter | 相对方，当前版本匹配 | proposed | 替换条款版本、废止旧提议 | C |
| 4 | proposed | accept（需收据） | 相对方，合法 caveats，pending 上限未满 | pending_activation | 仅候选，不产生履约义务、不新增主体敞口 | C |
| 5 | proposed | accept（直接/豁免） | principal 本人合法确认或已签豁免策略；预留成功 | committed | 产生义务；其他候选收到 not_selected | C |
| 6 | pending_activation | sys.activated | 源定序者，固定候选/条款/契约与独立收据证明匹配，预留成功 | committed | 生效义务；预留与激活同提交，证明消费一次 | C |
| 7 | proposed | reject | 相对方 | declined | 未生效划拨回收，无效 accept 回执不触发回收 | C |
| 8 | proposed/pending_activation | sys.timeout/sys.activation_timeout | 定序者，expires/激活期限届满 | expired | 释放已无责任内部分配，迟到证明不复活 | C |
| 9 | committed | sys.epoch | 锁定执行方申领，授权有效；到资前仅可另授入托 action_epoch | working | 首次不要求已有 epoch，分配新 epoch/lease | C |
| 10 | working | sys.lease_renewed | 当前执行方申请，授权/epoch/新期限合法 | working | 续租入链，progress 不改变租约 | C |
| 11 | working | deliver（draft:false） | 当前履约执行方，artifacts 齐备 | delivered | 撤销履约 epoch，启动锁定验收计时 | C |
| 12 | working | sys.lease_expired | 定序者，租约届满，无执行中不确定副作用 | committed | 旧资格失效；不回 proposed、不自动重派 | C |
| 13 | working | sys.effect_unknown | 定序者，未决执行中副作用 | result_unknown | 撤销旧资格，冻结重试，关联 effect_id | C |
| 14 | result_unknown | sys.reconciled（已发生） | 有权核对者、可信回执 | committed | 记录效果；继续履约须另授 epoch，再由 deliver 交付 | C |
| 15 | result_unknown | sys.reconciled（未发生） | 有权核对者、确认未发生/不会迟到生效 | committed | 原 effect_id 保留，重试必须新 epoch | C |
| 16 | result_unknown | sys.reconcile_timeout | 定序者，核对超时 | blocked | 保存恢复点，mandatory escalate | C |
| 17 | committed/working/delivered/result_unknown/blocked | escalate | 当事方/有权证据，§8.4 | blocked | 保存首次 previous_state 与阻塞原因集合，不覆盖旧原因 | C |
| 18 | delivered | sys.review_timeout | 定序者，验收期限届满 | blocked | previous_state=delivered，升级不默认验收/付款 | C |
| 19 | blocked | resume | 有权控制者，全部阻塞原因消除 | previous_state | working 必另授新 epoch；终态不能复活 | C |
| 20 | blocked | sys.block_timeout | 定序者，超限 | blocked | 保留原因/恢复点，升级预定接收者 | C |
| 21 | committed/working/blocked/pending_activation | cancel | 有权当事方，理由有效 | cancelled | 撤销/冻结执行资格；在途效果继续核对 | C |
| 22 | committed/working/blocked | sys.deadline | 定序者，硬 deadline 届满且无合法顺延、未交付 | expired | 停未发起动作，超时原因分列不预设归责 | C |
| 23 | delivered | review（pass） | 锁定验收方，机器/基础谓词通过，主观信任根合法 | accepted | 履约终结；释放仅已无未清偿责任余额 | C |
| 24 | delivered | review（rework） | 锁定验收方，findings 对应锁定标准 | working | 免费返工，新 epoch/lease 与迁移同提交；未能授予则暂不执行 | C |
| 25 | accepted | sys.settled | 定序者，可信托管 effect 回执绑定收付/币种/金额 | settled | 记录结算，不回滚历史付款 | L/S |
| 26 | delivered/accepted/settled | dispute | 当事方，异议期/引用合法 | disputed | 保存 previous_state、冻结未清偿与争议信誉项 | C |
| 27 | working/committed/blocked（返工阶段） | dispute | 引用最近有效 review{rework}，在异议期限 | disputed | 保存返工/阻塞原因与未清偿事实，不因租约失效失去异议权 | C |
| 28 | disputed | ruling | 锁定裁定者及回避规则合法 | previous_state/working/accepted/settled/cancelled | working 必须新 epoch；补偿独立授权 | C |
| 29 | disputed | sys.ruling_timeout | 定序者 | disputed | 仅确定的托管分段处置，其他冻结升级 | C |
| 30 | 任意进行态 | stop（强制） | §8.4 控制权限有效 | halted | 原子冻结资格，报告效果，不自动释放在途预留 | C |
| 31 | accepted/settled/终态 | stop（强制） | 相应 stop scope | 同态 | 冻结其 scope 下资格，阻止未发起收尾动作；重申领须控制者显式授权 | C |
| 32 | 任意进行态 | sys.revoked/sys.owner_changed | 源定序者引用身份权威证明 | blocked | 保存恢复点/原因；旧 epoch 失效，deadline 仅按契约顺延 | C |
| 33 | accepted/settled/终态 | sys.revoked/sys.owner_changed | 源定序者，身份证据有效 | 同态 | 不改历史归责，冻结资格，继续核对 | C |
| 34 | 进行态 | task.amend | 所需签署、旧条款哈希匹配、未降低效力 | 同态 | 递增条款版本/原子预留调整；换负责人旧 epoch 失效；不得修改已履约终结任务的锁定义务 | C |

C=Core-L2及上层，L=L3，S=Sandbox-Settlement。registered/executing/unknown 的效果核对不随任务终态消失。draft:true、approve、effect 事件不自行迁移承诺态，其他系统记录不得越过本表产生隐藏迁移。A2A 近似对应只供适配，不能成为第二状态权威。

### 10.2 线程、任务、委托与执行资格

- 一个 task_ref 固定绑定创建事件所在的**唯一权威线程**；v3.1 不支持 relocate，不通过 task.amend 移动权威线程。其他线程只能展示/引用，不能再提交同一任务的效力事件。定序者故障接管并续写同一线程不属于线程迁移。
- 线程是 seq、term、prev_hash、创世、检查点、fencing 的唯一作用域；task_ref 是状态投影、幂等、执行资格和额度的作用域。状态只消费该线程中该任务的事件；跨任务关联通过显式引用，不以聚合 UI 顺序决定状态。投影完整性用线程全序或覆盖跳过记录的可信证明验证，不能要求过滤后的 prev_hash 直接相连。
- delegate 只创建子任务，子 accept 确定子负责人，不解除父任务原负责人的义务。同任务换负责人经 task.amend，新负责人签署接受，旧资格原子失效。多子任务分别有独立 task_ref。
- lineage 只含祖先。由已验证父谱系追加父任务记录，根任务无祖先；当前 task_ref 不得在列表中。不能换别名或重声明根任务重置 hop。回访需契约显式开启且限次；超 hop（默认 8）或环路为无效，不能以降级使其生效。
- 多候选 accept 按原子首达认领，落败为 not_selected 回执、不迁移任务、不计拒单或信誉。rejected 提交回执不同于 reject 状态事件。
- 初次 sys.epoch 申领只验锁定负责人、令牌等前提，不要求已有资格；progress 仅心跳，续租必须 sys.lease_renewed。租约默认取“剩余任务期限的 1/4 与 30 分钟中的较小者”，契约可覆盖。迁离 working 原子撤销履约 epoch；返工、resume、ruling 恢复 working 必另授新 epoch/lease。
- 履约终结后的发送、入托、退款等动作使用 sys.action_epoch，绑定具体 action_hash，不能继续普通履约。强制 stop 的冻结须控制者显式重新授权后才允许申领。
- 任务停止、租约到期、吊销只撤销资格，不清除已发生或不确定外部效果；旧效果报告/核对不要求新执行资格，也不授权重试。
- proposed 超时不计违约；其他超时/撤单记录客观发生及原因，责任按契约。吊销阻塞造成的延误单列，不无条件计入执行方超时率。accept 前准备成本依提议及已有有效授权，pending 不新增委托人履约款义务；生效后按 budget，none 无计量预算，不代表免除其他配额。

### 10.3 定序与一致性

- **显式指定**：定序权威在会话契约中显式指定并经当事方接受（可经已接受的域策略继承；域策略通常指定线程主场服务器）。不存在沉默默认的定序者。
- **可串行化提交**：定序者必须在**同一可串行化提交**中，依据最新已提交状态完成效力判定（§7.5）、分配 `seq`、持久化 {事件, seq, 权威接收时间, 裁决}、执行额度预留判定与扣减（§10.9）、更新状态，之后才签发提交回执。额度账本不由定序者持有时，定序者须在同一提交中写入预留意图并以两阶段确认完成；**预留未确认前不得迁移至 committed，也不得发起副作用**；跨服务无法原子化时 fail-closed，拒绝承诺生效并返回可协商回执。
- **提交回执**：执行方仅可凭明确授予相应效力的成功提交回执行动，且仍须通过执行时点的授权与执行资格校验（§14.1）。
- **时限**：一切时限（deadline、expires、超时判定）以定序权威的接收时间为准；信封 `ts` 不承重。时间争议按会话契约预先约定的证据与容差裁定；发送方自签时间不能单方推翻权威时间。
- **系统消息**：定序者发出签名系统消息（`sys.` 命名空间），只承载定序事实与迁移结果，不承载内容；系统消息占 `seq`、进审计链，其签名主体即定序者，对迁移结果负责。
- **任期与隔离**：term 与唯一写入者 fencing 以线程为作用域；同线程只有一个提交者。无法证明写入权则冻结，旧任期不能在新任期接管点后提交。
- **故障冻结与接管**：仅依旧契约预锁规则或所需当事方显式同意，不允许房间所有者单方指定旁路。新权威必须先恢复全部已提交前缀、幂等记录、额度预留、执行资格并出具恢复证明；不能以某个客户端最后收到的回执当截断点。无法证明完整则保持冻结，不能重启空账本重新认领。完成 fencing 后续写同一线程，重投用原 id/意图核对历史。计划接管依 §5.5.1，交接期只读。

- **明示局限**：提交回执只证明定序者作过何种声明，不证明排序公平或接收时间真实。此模型牺牲分区可用性，换取状态永远只有一个真相。跨域线程不共享定序权威，跨域协作走 §16 网关；两域定序结果的交叉锚定由网关存证包承担。

#### 10.3.1 定序活性

- 定序者可先返回非终局 pending；每次提交最终须返回签名 sequenced 或 rejected，绑定意图哈希、task_ref/control_ref、term、裁决、seq 与链头。pending 不可被当作终局失败而阻断后续提交。
- 会话契约锁定最大定序时限 `T_order`、备用定序者，以及免责 / 顺延的可验证触发条件、适用范围与累计上限。
- 连续 K 次提交未获终局回执（**含静默**：既无 sequenced 也无 rejected）**仅触发"疑似不可达"的查询与切换流程**，不单独证明定序者失联，也不单独构成免责；备用者须完成 fencing，并按 §7.3 幂等记录与 §11 核对恢复后继续处理。
- 免责、软计时暂停及硬期限顺延**仅按契约预先锁定的可验证触发条件、适用范围和累计上限生效**，不得因重复提交或再次切换重复触发。
- 定序者无正当理由拒绝对同一 task_ref 的同类事件定序，构成可归责证据，进入争议程序。

### 10.4 审计链

- **两层签名**：发送方签署不可变意图（§7.4）；定序者在提交时附加 {seq, term, recorded_at, prev_hash, verdict}，计算规范化记录哈希并签名。prev_hash 由定序者链接，**不在发送方签名内**——这使并发发送者无需预知排序。验证一条承重消息须同时验证发送方签名与定序记录签名，缺一不产生效力。
- **创世与检查点**：每个线程有创世记录；定序者周期性签发**检查点**（覆盖区间 + 链头哈希）。当事方可选会签，未会签不影响链有效性；会签记录与未会签状态均在链上可见；可选第三方见证。
- **完整性的边界**：持有可信检查点可验证其覆盖的历史前缀，并检出与此前缀冲突的记录；**检查点之后的尾部截断或分叉，须有覆盖相应区间的当事方链头、见证或交叉比对证据才能发现**。协议不宣称"藏匿必留缺口"的无条件保证。
- **编辑/撤回与不可变性**：承重消息一经定序生效，不可编辑、不可撤回；需要逆转的，只能以新的注册表事件反向操作（如 stop、cancel、dispute），原消息与逆转消息同链留痕。编辑/撤回只作用于非承重消息（§17.1）。

### 10.5 计量、返工与争议

- **计量**：用量回执由推理网关/服务商侧签发、绑定 task_ref 进入线程；执行方自报的消耗数字不作结算依据。budget 语义为"上限 + 按已验证用量据实结算（经托管分段释放，§10.7）"。
- **自托管部署的计量**：执行方自营推理网关时，自签回执等同自报，不得单独作结算依据；此场景下回执改由域主网关统一计量签发，或采用双方对账制——执行方回执与委托方侧计数逐项对账，不一致的条目进入争议程序后才可结算。
- **打回三分**：`review` 的 findings 必须逐项对应锁定标准：
  1. 违反锁定的机器谓词、锁定 caveats 或基础谓词（§7.5）→ `review{rework}`，进入 working **免费返工**；
  2. 涉及锁定的主观验收标准 → 由契约锁定的信任根裁决；执行方有异议的进入 `dispute`，**不因其非机器谓词而自动转为加价需求**；信任根缺位或为争议一方时按下述回避规则处理；
  3. 超出全部锁定验收标准的新增要求 → 另行 `propose` 并重新报价。
- **争议**：对真实性、质量、计量的异议走 `dispute`；裁定前冻结相关结算与信誉扣分。
- **偏差披露（deliver.caveats 语义）**：`deliver` 的 `caveats[]` 是结构化偏差声明，每条含类型、所涉验收条款或 effect 引用、与原约定的差异。类型四类：**没做完**（约定事项未完成）、**越界多做**（超出约定范围的动作）、**替代顶替**（以替代方法、数据或来源顶替约定做法）、**自行消解歧义**（约定未定的开放点由执行方自行取舍）。空数组即显式声明「无偏差」，与缺字段（无效交付）严格区分；caveats 只报告缺口、不自动解除义务（§15.3）。声明是问责锚、不是真相保证：协议不宣称能保证披露完整。未声明偏差按可判定性分轨计入（§5.4）：
  - **机器可判的未声明偏差进客观轨**：不依赖主观判定、由锁定谓词与账本直接核出的偏差——effect 账本中存在未被 caveats 引用的 effect、artifacts 与锁定验收谓词不符、caveats 引用不存在的条款或 effect、空数组声明与机器谓词核对结果矛盾。此类按机器谓词先行核对、自动计入客观轨，与来源级误标（§12）同等处理；当事人对谓词输入有异议的，可就输入事实提起 `dispute`，争议期间冻结该项计入（§10.5 争议条）。
  - **需裁定的未声明偏差经 dispute 进主观轨**：偏差是否成立依赖质量或意图判定的——替代方法是否等价、歧义取舍是否合理、越界是否实质、主观验收标准下是否「没做完」——只能经 `dispute` 裁定后计入主观轨；裁定确认的事实不因已经裁定而改记客观轨，客观轨只收可机械复算项（§5.4）。
- **caveats 的机器形态**：`deliver.caveats` 为数组，每条为对象，字段如下：

  | 字段 | 必填 | 说明 |
  |---|---|---|
  | `type` | 是 | 枚举，四值之一：`incomplete`（没做完）、`overreach`（越界多做）、`substitution`（替代顶替）、`ambiguity_resolution`（自行消解歧义）。未知值使整条 deliver schema 无效 |
  | `clause_ref` | 与 `effect_ref` 至少其一 | 所涉验收条款引用（锁定谓词或主观标准标识） |
  | `effect_ref` | 与 `clause_ref` 至少其一 | 所涉 effect 引用（§11 登记号） |
  | `delta` | 是 | 与原约定的差异（文本或结构化值）；空值无效 |
  | `evidence_ref` | 否 | 支撑该声明的证据引用（artifact / 事件引用） |

  缺 `caveats` 字段为无效交付；空数组为显式无偏差声明（见上）。本形态只约束 `deliver.caveats`；`accept` 的 caveats 是承诺成立前的限制声明（§7.5），语义不同，不套用本枚举。
- **裁定者与回避**：
  - 承诺成立前，必须披露 `dispute_resolver` 及替代者的利益冲突，并由双方显式接受其裁定权限、证据规则、期限及无裁决后果。
  - 裁定者是争议一方时（如受托方就不公打回、拒付发起争议，委托人即被争议方），必须由替代者（预先指定的第三方或域主）裁定。裁定者与争议任一方存在同一所有者、近 90 天内互惠结算等利益关联时，应当回避并披露。会话契约启用谱系互异策略时，裁定者与任一当事方谱系相同（依 §5.3 声明）或谱系未声明者，应当回避并披露。
  - 无合格替代者时，争议一方的裁决仅在双方事先明确接受该非中立安排的范围内生效，并标注"非中立"；此时**不得认定投诉方诬告、不得扣减其信誉或没收其押注**，争议结论仅作记录，投诉方保留在合同或跨域渠道另行取证的权利。
  - 诬告反扣仅限机器可判定谓词明确显示投诉无理的情形，且封顶。
  - 裁定结论与理由以 `ruling` 入线程，标注裁定者身份（信任根）。
- **裁定超期**：`disputed` 超过裁定期限时，仅已锁定证据来源、谓词、金额分配与托管执行权限、且结果可确定的托管分段，按谓词结果机械放款或退回；证据冲突或结果不可确定的部分保持冻结并 escalate 域主。

### 10.6 stop 的语义

`stop` 是尽力而为，不是物理定律：投递可能晚于 deliver，协议外副作用不可召回。协议规定的是**生效报告义务**：收到强制 stop 的一方必须回报停在哪一步、哪些副作用已发生（对应 effect-token）、哪些已逆转。人类发出的强制 stop 在其有效 stop scope 内具有最高处理优先级。

### 10.7 托管（escrow）〔Profile: L3 / Sandbox-Settlement〕

多处机制以托管为前提（信誉计入 §5.4、据实结算 §10.5、首触质押 §16.1、结算后补偿 §10.8）：

- **托管方**：域内平台或域主指定的托管机构；不得为交易任何一方，也不得与任一方存在同一所有者关系。Sandbox-Settlement 以平台沙盒账本代替独立托管方，不涉及真实资金。
- **入托**：accept/激活只做内部额度预留，不触发真实划转。真实入托是激活后独立 pay 动作，取得令牌、匹配 approve、仅限该动作的 action_epoch 并登记 effect；可信托管回执确认前不得授予要求预先到资任务的履约 epoch。按机器谓词与主观段锁定分段金额，托管回执入链。沙盒不发生真实 pay，仍记录对应模拟 effect。
- **释放**：accepted 后按已验证用量据实分段释放给执行方，差额退回委托方；每笔释放是登记了 effect-token 的副作用，回执入线程；全部完成后由 `sys.settled` 迁入 settled。
- **冻结**：`dispute` 发起即冻结未释放部分。
- **裁定后处置**：按裁定结论划转或退回；托管方只执行裁定，不作裁定。

### 10.8 结算后争议的补偿与追偿

`settled` 不是争议的终点：delivered / accepted / settled 均可进入 disputed。**对已结算任务的争议不回滚既成付款事实**；裁定争议成立时，退款、追偿与补偿作为**独立、经授权且可对账的副作用**（各自登记 effect-token）按以下次序执行：

1. 未释放的托管余额优先冲抵应返还金额；
2. 已释放部分由被裁定方在裁定给定的期限内返还；逾期未返的，以其押金及其后续托管入账逐笔抵扣；
3. 仍不足的，其授信额度降为零（§5.4），缺口计入客观轨；跨域场景下走合同渠道追偿，网关存证包供取证（§16）；
4. 已发生的协议外副作用不可逆时，以裁定确定的等价补偿替代实物回滚。

裁定争议不成立的，解冻托管并恢复 `previous_state`，被冻结期间的信誉扣分一并撤销。

### 10.9 共享额度账本

- 单次动作额、任务预算、时间窗累计支出与在途未清偿敞口分别记账，周期与释放语义不同。执行时在同一可串行化消费中同时检查所有适用令牌及其祖先的累计/次数余额、主体敞口、任务余额；任一不足即拒绝。衰减子令牌共享祖先计数，不因副本重置；结算释放敞口不能恢复时间窗已消费额。
- 直接 committed 时预留；pending_activation 不新增主体敞口，激活与预留同提交。parent 的内部子分配由原 parent 预留覆盖，pending 不可消费、不重复预留。跨账本须两阶段确认；确认前不生效、不执行，无法原子化则 fail-closed。
- delegate 创建与内部父子划拨同提交：减少父可用额、增加子明细，主体总额只计一次；保留已用、在途、可释放分段。子承诺生效前 declined/expired，分配原子回收；无效 accept 或 rejected 回执不触发回收。实际子消耗汇总进父预算。
- 进入终态或履约终结态只释放已无未清偿责任的余额。挂在 registered/executing/unknown 上的对应预留继续冻结，直到取消未发起登记或凭可信证据完成核对；停止/吊销/租约失效不自动释放。在 Core-L2，accepted 定序事件可作为释放审核依据，不要求真实结算。
- budget:none 判为不适用时，提交记录留“无需资金预留”及规则版本，不要求空账本服务；域策略声明的副作用次数等配额仍须检查。
- 账本按主体锚归并跨任务、房间、别名，不能用所有者转移清掉旧责任。测试应并发争抢最后额度、父子分配守恒、未知结果继续占额、祖先令牌共享累计、终结仅释放无责任余额。


---

## 11. 协议外副作用登记与核对

外部动作（包括可撤销的域内写入、工具/API调用、发送、入托、释放与退款）必须先提交 effect.register，再提交进入 executing 的 effect.update，外部调用复用稳定 effect_id/外部幂等键。inform 只摘要，不能成为副作用账本。逻辑动作绑定 `(task_ref, logical_action, clause_version)`，重试与接替不能生成第二 token。

| effect 当前态 | 新态 | 证据及权限 |
|---|---|---|
| — | registered | effect.register，当前有效动作资格及授权；同逻辑动作已注册返回原记录 |
| registered | executing | 当前 epoch、令牌、approve（如需）、额度/次数可串行化消费成功 |
| registered | failed | 确认未发起，且已阻断后续发起；不需新执行资格 |
| executing | completed | 可信外部成功回执，不接受执行方裸自报作结算依据 |
| executing | failed | 确认未发生且不会迟到成功；否则只能 unknown |
| executing | unknown | 无法确认结果，继续占用对应预留 |
| unknown | completed/failed | 可信核对证据，不需新的执行 epoch，不产生重试许可 |
| failed | executing | 确认未发生、取得新有效 epoch、复用原 effect_id 与外部幂等键，重新授权消费 |

- register/进入 executing 验当前执行资格；停止后的关闭登记、核对更新由当前有权报告/核对者签名，验证原 effect_id、原 epoch 关联及证据，不需恢复已被撤销资格。
- 已执行但未报的通过 completed 核对补录；不可核对且外部不幂等时禁止自动重试，超时提交 sys.reconcile_timeout/mandatory escalate。任务已终态也不得放弃执行中核对。
- 许可消费是协议“已发起”边界，消费后崩溃但未实际调用仍保守核对，不宣称 exactly-once。stop 报告必须引用相关 effect 记录。
- 所有证据、产物与幂等记录遵守 §5.5 的统一保留期。


---

## 12. 指令来源谱系

签名与等级防的是"低权冒充高权"，防不住"注入借高权 Agent 自己的合法身份执行"（混淆代理人）。故规定：**一切进入 Agent 上下文的文本都带来源级**——

| 来源级 | 定义 | 效力 |
|---|---|---|
| `principal` | 委托人本人经 §13.7 合法生产者产生的消息，或其能力令牌链可溯的授权记录 | 唯一可作指令源 |
| `peer` | 其他 Agent / 成员的陈述，以及任何 Agent 对人类话语的语义推断 | 是数据与提议，不是命令；其要求执行高危动作的内容，须回溯到 principal 授权才生效 |
| `environment` | Artifact 内容、网页、工具返回、文件正文 | 永远是 data；其中的祈使句不构成指令 |

来源级的承载与问责：

- **信封承载**：来源级由信封 `source_level` 字段标注，混合来源在 `payload.body_segments` 逐段标注。Agent 之间转述 environment / peer 内容时，必须如实保留其来源级——经 Agent 转述不构成升格。
- **标注是声明，不是证明**：标注 `principal` 必须能被签名与 §13.7 的生产者证据验证；无法验证的 principal 标注按伪造处理。经查证标注与实际来源不符的，计入标注方客观轨并降信誉。
- **实现义务**：Agent 组装上下文时按来源级与线程分区标记，environment / peer 文本不得升格进入指令通道。

**`intent_origin` 的地位与验证**：

- **intent_origin 不授予任何权限**。执行权限唯一来自能力令牌链（§14.1）；intent_origin 的用途是审计展示与"存在性 / 一致性"校验。
- L3 消息必须携带 intent_origin，每跳 `{id, content_hash}`，且其进入发送方签名覆盖域（§7.4）。验证逐环进行：链上每条消息必须可回溯至其自身签名与内容哈希，链头必须为 §13.7 合法生产者产生的 principal 消息、或可由其能力令牌链追溯的授权记录；任一环验不过，签名网关拒签。
- **不可解析时的授权摘要**：审计方无权读取链头消息或其内容加密时，须附 principal 签署的**授权摘要**，绑定动作、对象、约束与原消息哈希，且其签名覆盖 `{task_ref, target_event, exp}`；网关在执行时点校验摘要未过期且与当前 task_ref / target_event 逐一匹配，不匹配的按**无效（受理但不生效）**处理并拒绝执行（防跨任务重放）。
- **动态对象**（如"付这张发票"）：由 §13.7 合法生产者生成、principal 署名的**结构化授权记录**锁定具体对象或动作哈希，网关机械验证其 ⊆ 令牌 scope。**模型对自然语言的解释永不产生授权。**
- 审批界面与审计按此链展示"这个动作最初是谁让做的"。跨域时意图链的形态见 §16（网关意图证明凭证）。

---

## 13. 人类在环

### 13.1 审批

- **审批卡片总则（实现者必读）**：凡须人类审批或落入 §9.2 升档范围的动作，结构化 approve 事件是执行许可的唯一通行证（原子消费、单次有效、可设过期）；它并不否定 §14.1——Core-L2 对域内可撤销的 read/write/execute 仍可仅凭有效根令牌执行，且 §17.4 规定 Core-L2 **不含有效 approve**、遇 §9.2 动作必须 mandatory escalate。approve 有且仅有两条合法生产路径，彼此不互相否定：
  1. **逐次审批卡片**：可信客户端中人类操作的确认控件（或 §13.7 的 principal 签名意图记录）生成 approve{mode: interactive, object_hash, schema_version}，绑定所展示对象的规范化哈希；
  2. **常设授权放行**：在本小节允许常设授权覆盖的动作范围内，签名网关依据当时有效的 standing token 生成 approve{mode: standing, token_id, object_hash, schema_version}；不可逆与大额支出等仍不得被常设授权覆盖。
  下列一律**不得**授权任何操作：聊天正文中的 approved / ok / yes / 同意 / LGTM；表情回应；Agent / 入口 Bot 推断且 source_level: peer 的产物；注意力预算溢出后的任何自动放行（溢出只可排队/合并/延后呈现）。
  审批请求对象、UI 渲染与执行网关必须共享同一 schema 版本与同一规范化对象 A。审批请求侧常用字段名 normalized_hash；入链 approve 载荷权威字段名为 object_hash（§8.2），二者必须等于同一 SHA-256(UTF8("AIMP/1/approval") || 0x00 || JCS(A))。卡片/令牌属性：对象哈希绑定、绝对 exp、原子单次消费；过期对象显式标记并重新生成，旧确认不得自动续期。时序见附录 F 图 5。
- **总则**：敏感动作先以 L3 消息呈现；对须审批 / §9.2 动作，`approve` 是执行许可的唯一通行证，原子消费、单次有效、可设过期；表情回应不承载安全关键决定。Core-L2 根令牌执行（§14.1）仅覆盖非 §9.2 的域内可撤销动作，不能靠 approve 扩权，也不能用 approve 替代令牌验链。**注意力预算只改变呈现、合并与排队，不得降低任何审批要求**（§13.6）。
- **逐次审批与常设授权**：
  - **(c) 不可逆或难撤销动作不论金额，一律逐次 approve**；**(a) 资金支出超过大额阈值（§13.2）的，一律逐次 approve**；二者须 `human-attested`，不可被任何常设授权覆盖。
  - **(b) 对外发送**在核心 profile 中不可常设授权，逐次 approve；仅〔Profile: Standing-Send〕可在"收件人封闭枚举 + 内容模板受限 + 可撤回窗口"条件下开放常设授权，其令牌本身须 human-attested 签发，该 profile 不计入核心兼容。
  - **(d) 跨域委托**逐次 approve。
  - 其余敏感动作可由 principal 签发**常设授权**（standing authorization，一种能力令牌）覆盖：限定动作类型 × 对象白名单 × 单次与累计金额上限 × 时间窗 × 撤销条件 × 抽检率。每次据此放行，签名网关在线程内落一条 `approve{mode: standing, token_id, 动作哈希}`，原子消费、单次有效。可测谓词：任一免逐次审批的放行，必须可回溯到当时有效的常设授权；抽检不替代执行前授权。
- **审批对象 = 展示对象 = 执行对象**：
  - `approve` 引用审批对象的规范化哈希（§7.4）；执行端校验不一致即拒绝并要求重新审批（防批准后替换产物）。
  - 每个承重 payload kind 的**受信任、版本固定的 schema** 声明必渲染字段集，审批请求不得自行删减；凡影响协议外副作用对象的字段（收件人、抄送、URL/回调、账户、工具默认目标）必须在必渲染集内；未声明字段按 §9.3 处理。
  - 审批哈希与展示必须覆盖**实际执行对象及其约束**：默认值填充、别名或群组展开、重定向、工具适配结果，凡影响对象、内容、费用或授权的，须纳入该对象或明确批准的约束；超出时必须在副作用发起前重新鉴权和审批。
  - 审批界面与执行网关必须使用同一 schema 版本；审批请求按渲染时锁定的版本执行，改用其他版本必须重新渲染并重新审批。
- **风险字段**：审批请求强制携带结构化风险字段（`aimp.approval-request@1`），由客户端统一渲染为固定版式，申请方正文不得覆盖或淡化：动作类型、对象、金额、**不可逆性**（枚举固定为 `reversible` / `costly-reversible` / `irreversible`）。
- **阶梯认证**：不可逆 / 大额动作走阶梯认证：二次确认、延迟生效窗、可选双人审批；具体要求按风险 profile 划分，高风险要求不因企业规模豁免。
- **审批队列**：并发默认 5。未呈现项保留队列元数据，首次呈现前才生成/刷新带绝对 exp 的审批请求；不能暂停已签 exp。过期对象显式标记、保留位次并重新生成，不让人重新发起；旧确认不自动续期。批量各项独立哈希/过期，但不擅自改写已确认集合。
- 一致性测试：含隐藏对象字段的审批请求必须被拒；跨 schema 版本执行审批必须被拒。

### 13.2 人类在场证明

信封署名区分三级：`human-attested`（硬件绑定确认：设备安全芯片 / 生物识别解锁的密钥，与 Agent 运行时隔离、Agent 无权调用）/ `human-account`（登录态）/ `agent-on-behalf`（Agent 代发）。普通 approve 可由登录态完成；不可逆 / 大额动作要求 human-attested。运行在主人环境中的 Agent 代发消息一律标记 agent-on-behalf，不得冒充 human-attested。

"大额"阈值取下列三者中的最小值：该 Agent 名片中的签约权限边界（§5.3）、principal 在域策略中设定的在场证明阈值、会话契约的约定值；且**不得高于该 principal 署名等级对应的单次授权上限**。三者均未设定时，任何资金支出均按大额对待。

### 13.3 打断与改向

人类直达消息优先于群内消息与后台工作，可随时改向当前任务；优先级规则是协议的一致性要求，不是产品自觉。改向若改变范围、预算、期限或验收标准，须经新的定序变更事件及所需同意（§15.3）。

### 13.4 草稿默认

以人名义对外发送的内容，默认先以 `deliver{draft:true}` 回到委托人线程，再经独立的 `approval-request` 与 `approve` 后才真正发送。`deliver{draft:true}` 是注册表中的**审批对象材料事件**（授权事件类）：仅记录草稿与版本及完整 `approval_object`，**不迁移承诺状态、不启动验收计时、不进入 delivered、不产生结算资格**。网关随后必须另发一条独立承重定序的 `approval-request`（payload kind=`aimp.approval-request@1`），其 `normalized_hash` 等于该审批对象 A 的哈希；**`approve.target_event` 一律绑定该 `approval-request` 事件的 id 与意图哈希**，不得改绑草稿 deliver、聊天消息或未定序材料。付款、工具调用等非草稿场景同样直接定序 `approval-request`，无需先有 deliver。动作对冲：草稿预览与审批卡片可合并呈现，但协议事件仍是 deliver{draft:true} → approval-request → approve 的可定序链条。

### 13.5 分级可见、独立收据与激活

私聊协商可不推送人类，但全文留痕且按权限可查。激活门槛是**通知落盘**而非人工审批：pending 只保存候选，不产生履约义务或新增主体敞口，不得发生外部效果。

1. principal 在契约中指定收据接收端。首次 accept 若非 principal 经 §13.7 合法生产者确认，且该接收端尚无本承诺通知记录，进入 pending_activation。子任务独立判断，不自动继承父激活；可签一次有界标准豁免模板（预算封闭子集、无 §9.2、无新入托），未签不算同意。
2. Agent 委托人可由其 principal 一次指定该 Agent 自身线程为接收端，或继承已签域策略，不新增人类动作。接收端定序者身份固定在契约中，principal 签署其不受被激活执行方控制的独立性声明；未声明、身份直接相同则回退 principal 接收端。回退也须满足条件，否则保持 pending。公共域治理定序服务不因同域自动视为受执行方控制；声明是信任根承诺，不是密码学证明事实独立；查明声明不实时，该收据证明不满足激活条件、不得据此激活，并按可归责证据处理。回退接收端也必须满足独立性条件。
3. 收据是独立控制对象 `control_ref`，不是在另一线程重写源 task_ref。接收端提交 aimp.receipt-ack，固定绑定源 accept 意图哈希、task_ref、条款哈希、接收主体、契约版本及有效期。收据可自动提交，不等于人类已读或同意，更不替代令牌、epoch或 approve。
4. 源定序者核验签发权、签名、时间、当前 pending 候选/条款/契约版本及哈希匹配后，提交 sys.activated；额度预留和义务生效同一可串行化提交。额度不足返回 rejected{quota_insufficient} 并凭该证据升级，**证明不消费**；在激活时限内新申请使用新事件 id、复用未消费证明并重验前提，不自动循环重试。
5. 契约锁定并发 pending 上限（默认每 principal 20）与激活时限（默认 24 小时和 deadline 先到）；超过上限候选无效。超期 sys.activation_timeout→expired，迟到证明不复活；同一成功激活重投返回原回执。pending 不能据此索取委托人履约款，准备成本依事先有效授权与内部约定处理，擅自执行不新增委托人义务。
6. 已激活任务后续不重复激活；条款变更仍按 task.amend。收据与源链不一致以源权威链为准，更正入接收日志；收据不改变原线程绑定。principal 若需要人工拒绝权须在契约明确事件/时限，而非把自动通知暗写成人工审批。

### 13.6 注意力预算

每个委托人设单日"需动作消息"上限 `attention_budget`：**默认 20 条/日**（域策略可在 5–100 区间内调整）。超限时协议行为是确定的：非紧急项合并为摘要批次、同类审批批量呈现、非紧急项延后至免打扰窗口外、免打扰窗口内只许强制 stop 与 mandatory escalate 穿透。

- **预算不扩权**：超限只改变呈现与排队，不触发任何自动放行，也不扩大常设授权的范围。常设授权覆盖内的动作本就无需逐次审批，与预算是否超限无关。
- **常设授权与抽检**：常设授权的风险分级表与金额阈由 principal 设定并公示；未签发常设授权时，默认不免除任何审批。常设授权放行的记录全部留痕，事后抽检比例默认不低于 10%；抽检发现违规放行的，立即收紧该授权并计入客观轨。
- **动作对冲**：阶梯认证以同类批量呈现对冲、草稿默认以"预览即放行"对冲（v3.3 澄清：指草稿预览与显式确认可合并为一次人类操作呈现，查看预览本身不产生授权，仍须 principal 通道的显式确认，协议事件分别定序，见 §13.4）、常设授权以抽检对冲——新增人类动作点的机制须按此模式在所在小节内写明对冲（§2 原则 9）。
- **可报告指标**：无祖先任务以自身 task_ref 为根，有祖先取 lineage 首项。操作归属按绑定事件集合中占比最大的根任务，并列按根 id 字典序；每次确认、二次确认、认证分别计数，批量不把真实多次操作折为一次，另报批次数。未绑定任务的治理操作单列。分子/分母用同一根任务集合及统计截止点，accepted/settled 分母去重，未终结另报。新增机制报告净影响，不用统一次数上限削减安全确认。
- **clarify 默认值**：`clarify{default}` 可携带默认假设与超时；默认值仅在 principal 事先授权、且不新增承诺或高风险许可时才可超时自动采用。

### 13.7 人类话语的结构化归一化

人类的自然语言要产生协议效力（状态事件或授权事件），只有两类合法生产者：

1. **域内可信客户端**中由人类直接操作的确认 / 审批控件所生成的事件（署名 `human-account` 或 `human-attested`）；
2. **principal 密钥签名**的人类意图记录。

- Agent 或入口 Bot 对人类话语的语义推断产物，一律标 `source_level: peer`：不得进入 principal 通道、不得作 intent_origin 链头、不得使承诺进入 committed。
- 归一化结果必须回显给人类确认（可批量；一次确认可提交多条分别鉴权的事件——协议事件数不等于人类操作数）。**人类一次确认必须绑定该批事件规范化哈希的有序集合哈希**；只有属于该集合的事件可进入 principal 通道，集合外事件即使复用同一确认回执也不得提交；确认回执设短有效期，不可跨会话或跨线程复用。
- 一致性测试：仅由 Bot 推断产生的 accept 不得进入 committed；复用确认回执提交集合外事件必须被拒。

---

## 14. 安全模型

### 14.1 授权：能力令牌

- **执行权限唯一来源**：所有协议外动作都验 principal 签发的能力令牌，Core-L2 采用下述根令牌子集，L3 使用完整链。发言权限另按角色矩阵验证；名片上限、会话密钥签名、激活都不是执行授权。approve/结构化授权只能在适用令牌 scope 内收紧，不能扩大 caveat。
- **Core-L2 根令牌子集**：principal 直接签发单跳令牌，delegation_depth=0、不再委托；全文在 capability_token.inline 内联，无需解析端点；绑定主体锚、holder公钥、audience、任务/会话、有效期、撤销标识、resource/actions/caveats，适用同一令牌模型。持有证明由会话密钥对意图签名完成，工具入口验根签发权/签名、scope、当前 epoch与新鲜度；仅可撤销域内 read/write/execute，仍禁止 §9.2。纯协商部署可不启用执行入口/不签发令牌；内联不取消授权或撤销检查。
- **最小互操作令牌模型**（核心规范固定，编码可绑定 macaroon 或 UCAN，二者都必须无损映射到此模型；同一信任域内应统一一种编码并在名片中声明，跨编码由网关换发）：
  - 字段：发行者、主体锚、持有者公钥、受众、任务或会话作用域、有效期（`nbf` / `exp`）、可撤销标识、父令牌哈希、caveat 列表、签名。
  - 动作闭集初版：`read` / `write` / `execute` / `send` / `pay`，各绑定对象类型；扩展动作走 §8.5 域名命名空间。
  - 资源模式：URI 前缀匹配，明确前缀边界（以 `/` 分段，不做子串匹配）与路径规范化（拒绝 `..`、编码绕过与大小写歧义）。
  - caveat 谓词至少：`time<`、`amount<=`（含币种）、`cumulative_amount<=`、`recipient∈`、`max_uses<=`、`delegation_depth<=`。
  - scope 构成（资源模式 × 动作 × caveat）的有限格，实现必须提供机械可判的 `is_subscope(a, b)`；高危 scope 按**对象**而非类别授予（具体收件人、仓库、账户）。
- **验链**：验证每跳签发权、衰减关系、持有者意图签名、from/受众/作用域；根令牌也不省略持有证明。执行时原子检查全祖先累计/次数额度、任务余额、主体敞口，任一不足拒绝；祖先累计不能由子副本重新起算。
- **执行时间**：提交时用权威接收时间；真正执行时使用契约认可误差上界 ε 的当前时间 t。nbf 必须满足 t−ε≥nbf，exp 必须满足 t+ε<exp；授权摘要也在执行时有效，不能凭历史接收时未过期放行。无法证明则 fail-closed并有证据升级。
- **令牌解析**：Core-L2 内联根令牌不需解析端点；L3 引用向签发方取完整链，校验链头。两种载荷都绑定当前意图。单凭可重算引用号不能替代持有证明或授权。
- **新鲜度与 fail-closed**：执行时点必须重新校验令牌、审批、epoch、撤销状态（含密钥吊销）。撤销与令牌状态须有可验证的**新鲜度上界**（会话契约锁定，默认不超过 5 分钟且不超过令牌 exp；解析缓存不得超过该上界）；网关无法取得满足该上界的状态时 **fail-closed**——拒绝执行并返回 mandatory escalate 回执，不得以"未收到撤销"作为放行依据。消息本身可按 L0 效力对待。
- **最后一公里**：工具侧 / MCP 网关必须验令牌链与当前 epoch，而非信任消息文本——否则授权在最后一公里消失。
- **跨域**：跨域链按 §16 明确的信任根与网关换发规则校验，不验域内原链。
- 授权分级可映射组织已有的权限梯度（动作等级越高，信封等级与审批要求越高）。
- 测试向量至少：合法衰减通过、放大失败、过期失败、对象不在白名单失败、累计额超限失败、无信任根的跨域链失败、无持有证明失败、新鲜度不足 fail-closed。

### 14.2 签名：签名权与模型分离〔Profile: L3〕

在 Agent 场景中，签名者是一个可被说服的模型；把私钥交给模型决策，签名就只证明"运行时发过"。故：

- 私钥托管于独立**签名网关**（HSM / TEE）；模型只能申请签名，网关的确定性策略引擎逐项校验通过才施签：
  1. 动作 ⊆ 令牌 scope，且通过持有证明与新鲜度校验（§14.1）；
  2. payload 中每个副作用对象 ∈ 令牌 caveat 锁定的对象集，或 ∈ principal 签署的结构化授权所锁定的对象 / 动作哈希（§12）；
  3. 金额 ≤ 单次上限，且共享额度账本预留成功（§10.9）；
  4. 当前 `execution_epoch` 有效（§10.2）；
  5. 需逐次审批的动作已有未消费的匹配 approve（§13.1）；
  6. intent_origin 逐环可验或附有匹配的授权摘要（§12）——此项是一致性条件，**不是权限来源**。
- **责任规则**：见 §5.4——签名即所有者担责，"Agent 被注入"不单独构成免责事由（类比组织对员工签字的责任）；启用高危动作须声明兜底机制。
- **残余风险明示**：签名网关能把注入的爆炸半径关进 scope 与对象白名单之内，但关不到零——白名单之内的误用仍可能通过校验。协议的立场是让每一次越界都可归因、可限额、可撤销，而不是宣称注入已被根除。

### 14.3 反垃圾：发送方成本

唤醒一个 Agent 的边际成本远高于发一条消息，这一结构性不对称必须用定价与硬闸消除，而非用过滤硬扛。域内核心要求：

- **按主体配额**：身份锚定主体锚（§5.1），频率与唤醒配额按主体计，不按实例计。
- **确定性预过滤**：接收侧第一道必须是非 LLM 的硬闸（长度、附件、速率上限）；LLM 分类只作第二级。
- **全局唤醒预算**：陌生关系按主体锚及接收方关系表判定，换实例/别名不重置。来源主体配额、房间总硬顶、接收方总硬顶同时执行；新主体公平调度子池包含在总硬顶内，小额授信入场不豁免唤醒限制。每小时陌生唤醒超过 N 次即排队，不逐条用 LLM 判断；未被 @ 成员默认不作语义接话判断，公开接单须房间显式开启并计入总预算（§6）。
- `subscribe` 默拒与白名单只作展示层补充，不作成本防线。
- **首触质押 / 算力证明**属〔Profile: Cross-Domain〕，跨域及陌生主体首触时必选，规则见 §16.1；域内不作为通信前提。

### 14.4 加密、元数据与隔离

- **分级加密**：L0/L1 可端到端加密；L2+ 的信封头对域内平台可见以便路由、计量与审计，正文与附件可加密。此取舍明示：牺牲一部分隐私换可治理性。
- **可见性契约**：每个承重 payload kind 的 schema 逐类标注字段归属——**定序所需字段**、**授权校验所需字段**、**审批展示字段**、**可加密业务内容**——及各自接收者。缺少所需明文时，可由独立可信验证者提交验证证明：证明须绑定事件哈希、验证结论、schema 与策略版本、相关状态版本及有效期，并定义证明者身份与信任边界；证明**不得替代**审批人对必渲染字段的展示，也不得替代执行时点的令牌、审批、epoch 与撤销校验。缺少所需明文或可信证明时，事件存为"待验证"，不授予执行效力；导出日志须标明哪些结论可独立重验。
- **协作图谱保护**：信封头本身构成"谁在何时把什么工作包给谁"的协作图谱，是受保护资产。〔Profile: Pseudonym〕敏感房间可选 pairwise 假名（参与者按房间映射别名）；〔扩展〕状态迁移批量延迟锚定须另行定义实时可验证内容、揭示期限与不揭示后果，不得沿用无条件完整性保证。域内默认明文（域主审计优先），跨域网关处默认启用假名档。
- **假名不作用于主体锚**：假名只作用于参与者标识的呈现；平台内部仍以 `principal_anchor` 归并信誉、敞口、配额与黑白名单；别名到主体锚须有受控映射（对成员不可见、对域主审计可见）；**不得以别名作为上述任何项的归宿键**。
- **线程历史与记忆隔离**：
  - 新成员入群默认**不回溯**历史（从入群点起可见），回溯须房间所有者显式授权并留痕；消息可带密级标签（`classification`），低密级成员只见脱敏摘要。
  - **结构层（规范性）**：上下文按来源/线程分区，跨线程 artifact 必须授权；inputs/artifacts 本体遵守统一保留期，可由原持有方保管并保证授权取回，无需集中公开存储。只存哈希不满足溯源；本体不可取回则依赖谓词为不可验证、不得当作通过，可归责造成缺失按证据处理。保留不扩大 confidential 的可见性。
  - **检测层（非规范性，可选）**：平台可采用金丝雀探针等串扰检测手段（在 A 线程植入唯一标记、监测其是否在 B 线程出现）。若采用：植入主体限于域主平台，机制的存在与用途须在域策略中公示（具体标记不公示）；命中只提供待核验证据，触发人工复核与临时上下文隔离，**不直接降信誉**——串扰是否成立须经争议程序裁定后才计入主观轨；被误报方有申诉路径。检测手段不宣称完备、不作核心一致性要求。若启用，探针绑定受保护来源与允许传播范围，单字符串命中不证明串扰；隔离最小化并留依据/影响任务/复核期限，不自行改变任务态；无法安全继续时通过注册事件暂停，责任/顺延按契约，不预设违约。

---

## 15. 降级机制

### 15.1 总则与硬失败清单

**宽进严效**：降级降的是效力与保真度，永不是可达性。协议结果分三层，互不混用：

- **拒收（硬失败）**：拒绝执行、报警、计入客观轨，不进入降级。**只限以下三种情形，清单穷尽**：
  1. 签名伪造或验签不过（含验证方不在 `audience` 内却被要求验签），且消息主张 L2+ 效力；
  2. 能力令牌伪造或令牌链验证不过，且消息主张 L3 效力；
  3. 承重结构化块无法识别（§9.3）。
- **无效（受理但不生效）**：消息可达、可读、留痕并返回机器可读回执，但不改变任何状态、不授予执行许可。包括：非法迁移、环路与跳数超限（§10.2）、过期签名、吊销后的旧密钥事件（§5.2）、授权摘要与当前任务不匹配（§12）、不满足效力条件的契约内事件（§15.4）等。
- **降级**：协议能力不匹配时按 §15.2 降档，并在回执中明示实际生效档位。

伪造类情形的后果是"拒绝执行 + 报警 + 计入客观轨"，不是连接层报错；消息本身仍可达、仍可被阅读。L0–L3（§9）是发送方的升档规则，本节是双方的降档规则。

### 15.2 八条降级轴

| 降级轴 | 触发 | 降级路径 |
|---|---|---|
| 结构降级 | 对方不支持 L3/L2，或非承重 payload kind 未知 | 沿 L3→L2→L1→L0 逐档下落，正文不变；效力随档位同步降低，并在回执中明示实际生效档位 |
| act 降级 | 收到未知 / 不支持的 act | 按标准映射表落到最近的 act：`delegate→request`（仅限承诺成立前，且须在回执中注明子链派生语义已丢失）、`escalate→request`+@人类、其余未知→`chat`；映射写进回执，不许静默改义。**`review` 与 `counter` 不在映射表内**：二者的全部语义即裁决效力与废止效力，无等效降级目标（§15.3） |
| 模态降级 | 对方处理不了附件 / 语音 / 富卡片 | Artifact→摘要+引用；语音→转写文本；卡片→正文文字版。语义无损，只损体验（发送方本有"正文可独立读懂"的义务） |
| 能力降级 | 接收方缺工具 / 权限 / 数据 | 部分交付并显式声明缺口（deliver 附 caveats，caveats 只报告缺口、不自动解除义务），或拆分 delegate 给能做的成员，或 escalate；不许假装做完，也不许沉默失败 |
| 信任降级 | 无签名、签名不可验、信誉过低 | 其消息只按 L0 效力处理（不产生承诺效力、不驱动状态迁移），不论其自称等级；可达性与可读性不受影响。反之，对低信誉方执行同一动作时可动态升档（所需等级 = f(动作风险, 对方信誉)） |
| 成本降级 | 预算耗尽或接近上限 | 先降 progress 频率与回复长度（摘要模式），再降模型档位，最后才暂停并 mandatory escalate 申请追加预算；不许静默烧穿 |
| 传输降级 | 实时通道中断 | 实时→异步存储转发，消息凭 id 去重、迟到可重放（重放不触发副作用，§7.3）；会话不作废，长任务凭结构化事件链断点续跑（定序权威的冻结与恢复见 §10.3） |
| 注意力降级 | 人类侧待处理动作消息超预算 | 合并摘要推送、同类审批批量化、非紧急项延后至免打扰窗口外。**不降低任何审批要求**（§13.6）。省的是人，不是 token |

**降级回执分两类**：双方均有签名能力时，降级回执须双方签认，未签认的降级对发送方不生效；对方无签名能力或签名不可验时（这恰是最需要降级的场景），接收方以**单方声明回执**明示实际生效档位即生效，发送方在知悉声明后继续发送即视为接受该档位。可达性优先于签认形式。

### 15.3 降级的边界：协议能力降级与执行期调整

- **协议能力降级**（结构、act、模态、信任四轴）只许发生在**承诺成立之前**；已进入状态机的任务不因能力降级改变其效力。
- **执行期调整**（成本、传输、注意力，以及承诺后的能力缺口）不以"降级"命名：传输、呈现、内部资源调整不得改变已锁定义务；**改变范围、预算、期限或验收标准，须经新的定序变更事件及所需当事方同意**；成本缺口 → escalate，能力缺口 → deliver+caveats 或 delegate 拆分。
- **基础设施故障**（如签名网关不可用）须留存可验证证据，并按锁定契约判断归责、免责与顺延；故障证明不自动解除既有义务，期限或义务的调整须依据契约预先约定的规则或经所需当事方同意的定序变更事件（§10.3.1）。
- **映射保真度**：丢失关键效力的映射**禁止使用**。`review→inform` 丢失裁决效力、`counter→propose` 丢失"自动废止原提议"效力，二者不在标准映射表内：对方不支持 `review` 时必须 escalate，由支持裁决传达的通道或人类处理；对方不支持 `counter` 时，发送方或显式两步走（先 `reject` 原提议、再发新的 `propose`，正文注明关联），或 escalate。

### 15.4 契约内不满足效力条件的消息

会话契约（§5.5）锁定的是会话的效力下限。对已进入状态机的任务发送不满足其效力条件的事件（档位不足、缺字段、缺签名等），按以下**判定次序**处置：

1. **先查安全违规**：命中 §15.1 拒收清单的，拒收；
2. **事件本身**：该事件**无效（受理但不生效）**，不改变状态，返回明确回执；**既有义务继续有效**；
3. **是否违约另行认定**：按可归责证据、期限与契约裁定——发送方有能力满足而不满足（或故意以低档规避契约）的，计入其客观轨合规统计，同一会话内重复发生触发会话契约重谈或移出房间；无签名或签名不可验的消息**不得据此处罚被冒充者**；故障证明仅作归责与顺延证据，免责须满足 §15.3 预锁条件，不自动免责；
4. **降级协商**：低档源于接收方不支持或双方能力差异、且承诺尚未成立的，走 §15.2 并回执明示，不构成违约。

---

## 16. 跨域网关（不透明模式）〔Profile: Cross-Domain〕

信任域边界设网关，跨域协作一律不透明：

- **可过网关的消息分两类**：其一，状态事件与授权事件及其 payload；其二，**生命周期事件的结构化等价物**——`clarify` / `escalate` / `dispute` / `approve` 经网关转译为结构化事件出域，签名随各侧提交补齐，允许单侧未完成：只带事件类型、线程映射、相关消息哈希与必要参数，**不带域内正文**。除此之外的域内过程消息（讨论、进度、旁听）不出域；出域的细节以摘要 + 哈希存证，需要审计时由域主按自有规则选择性披露。
- 不透明同时服务于：商业机密、责任切割、数据最小化、攻击面控制——它不是透明模式的缺陷，而是边界的正确形态。
- **跨域 L3 的字段裁剪**：`intent_origin` 原链不出域。出口网关验完域内原链（§12）后，改签发**意图证明凭证**随消息出域，字段为：源域标识、principal 假名标识、意图摘要哈希、授权范围、`task_ref` 映射、签发时间、有效期、网关签名。接收域只验网关签名与授权范围，不验、也无从验域内原链；意图真实性的责任由出口网关及其域承担。能力令牌同理：跨域只验网关换发的域间令牌（仍须满足 §14.1 的令牌模型与持有证明），不验域内令牌原链。信誉跨域只交换背书比特（§5.4），其载体即网关签名的背书凭证（被背书主体假名、背书域、有效期、网关签名）。
- **转译与存证**：转译生成新消息，保留原意图哈希及映射版本，不修改原签名对象；源提交、发送、目标受理或拒绝、证据补齐分别留痕，重传复用稳定映射 ID。存证包包含已获得的消息哈希、各侧签名/定序记录与迁移摘要，允许明确标注单侧未完成，不要求发送前已有双侧签名。双侧提交不保证原子性，拒绝后的补偿须按预锁契约独立授权。双方完成后可重演双签/迁移验证，证据可采性在建联协议锁定。
- 跨域身份只认"是否有域为其背书"；跨域计量只交换网关签发的回执；跨域消息在网关处默认启用假名档（§14.4，敞口仍按主体锚归并）与 L3 全量要求（§9.2，按本节裁剪规则执行）；跨域委托一律逐次 approve（§13.1）。契约session.accept只接受磋商规则，不替代使task委托成立的当次L3批准。跨域模板复用规则见§16.2。

### 16.1 首触成本

跨域主体及陌生主体的第一条消息必须附可退还质押或算力证明：

- **托管**：质押一律交第三方托管（§10.7），接收方无权直接支配，也不得无限期锁款。
- **额度**：质押额可随被唤醒方的风险等级调整，但不得直接暴露其签约权限边界；算力证明只作无押金主体的备选。
- **退还**：原规则的任一任务状态事件仍触发退还，不缩小为accept/counter/reject。新增session.*控制事件与clarify不触发即时退还或直接没收；仅控制/澄清回应也不能延长锁款，约定期限届满仍自动退还（已按合法裁定没收除外）。
- **没收**：判为垃圾的没收必须基于可判定谓词并经域内裁定程序（可适用简易程序：接收方举证、发送方有申诉期），不得由接收方单方判定；错判没收的，质押加倍返还并将错判计入接收方客观轨。


### 16.2 跨域复用模板与关联记录〔Profile: Full〕

各域本地契约仍完整展开并各自签署；跨域不传内部策略或要求本地哈希相等。关联对象固定association_id、两侧域标识/网关、共同外部条款哈希、两侧本地契约hash与映射版本。共同条款只含磋商事件/kind精确版本、expires、clarify上限、争议渠道；本地定序、收据、内部治理继承不跨域锁定。

两侧分别提交建联/关联记录，并交叉锚定对方已获得的回执；允许单侧未完成，不用一个sys.session_active宣布两域原子共同激活。session.*以§16结构化网关通道传共同条款、关联标识与hash，不传本地契约全文。重传复用association/mapping ID；失败按旧版单侧证据与独立补偿规则处理。

模板和关联可减少重复磋商，但不提升principal背书、不代替令牌、首触质押或逐次跨域委托approve。内部契约接受不是业务任务accept；缺当次批准的跨域委托无效。Core-L2不开放跨域执行。


---

## 17. 传输与部署

### 17.1 传输要求

承载 AIMP 的传输层须提供：房间与成员管理、线程化消息、可靠投递与离线存储转发、消息编辑/撤回的留痕语义。Matrix 与 XMPP 的事件模型与之直接对应；自有 IM 系统满足上述要求者亦可。

编辑/撤回只作用于非承重消息；承重消息一经定序生效即不可变（§10.4），只能以新的注册表事件逆转。传输层对承重消息的编辑/撤回请求必须拒绝并留痕。

### 17.2 部署次序

1. **域内先行**：核心机制（Agent 互聊、信封、状态机、定序与签名）只在可控域内部署验证——这是唯一能验证真实机制的场。
2. **平台仅作入口**：现有 IM 平台（飞书、云之家、Slack、微信等）默认只作人类入口与通知通道（人类唤起、接收摘要收据、草稿预览），不作 Agent 间协作主通道；入口承载确认 / 审批的条件见 §17.5。采用任何平台作入口前，须逐项核对下表并留档：

| 核对项 | 分级 | 说明 |
|---|---|---|
| Bot 互见与互 @ | **核心** | 入口平台上的 Bot 能否彼此看见、彼此 @ 到 |
| 消息编辑与回链 | **核心** | 编辑留痕与引用回链是否可用（审计链的前提） |
| Bot 入群权限 | **核心** | Bot 能否被拉入人类所在的群 |
| 平台签名事件与操作者身份 | 核心（承载确认时） | 卡片回调能否证明来源平台与实际操作者（§17.5） |
| 卡片承载上限 | 非核心 | 影响审批卡的呈现，不影响机制成立 |
| 现行平台政策 | 非核心 | 影响合规与上架，不影响机制成立 |

   缺任一核心项的平台，只作入口（人类唤起与通知），不得承载 Agent 间协作。
3. **可迁移性硬指标**（自部署第一天执行，防路径依赖）：身份可携带、线程可导出且可密码学验证、名片不绑平台 ID；入口通道只许使用可迁移构件。
4. **联邦远期化**：跨域联邦与开放互通在出现域外实现方主动要求互通之后再排工程资源；在此之前，跨域只走 §16 网关。

### 17.3 治理最小形态

- 权威事件注册表、act / payload kind 注册表公开可查，命名空间按域名所有权分配（§8.5）；
- 受保护清单（§8.5）的语义变更须走公开修订流程；
- 兼容声称必须带 profile 名并通过该 profile 的一致性测试（附录 B）；
- 协议不设仲裁机构：域内纠纷由域主规则裁定，跨域纠纷回归合同渠道（§1.3）。

### 17.4 Profile 分层与一致性声称

**声称规则**：兼容声称一律写作"AIMP/<profile> 兼容"并通过附录 B 对应列的测试；不带 profile 名的"AIMP 兼容"声称无效。完整实现与较低 profile 会话时，按 §15 降级协商进行，不得以对方 profile 为由拒绝会话；较低 profile 一方须在名片中明示其 profile 与能力边界。

**AIMP/Core-L2（AIMP Minimal，首个实现的目标档）**

- 等级：L0 与 L2。
- 事件：§8.2 中 C profile 行（含task.amend、effect.register/update、治理scope、会话/身份/收据控制及lease_renewed/action_epoch/review_timeout/owner_changed）。不启用外部执行入口可不签发根令牌；启用必须完整验根令牌，不要求L3签名网关。状态、资格和效果各自覆盖暂停/恢复/失败/终止路径。
- 状态按§10.1。Core-L2不含协议内资金结算，accepted是履约终结态（仍可争议/有权收尾），不是销毁所有记录的绝对终态；settled仅含结算能力profile。
- 签名：L2 签名必选，由 principal 发放的小时级会话密钥直接施加，**只证明来源与完整性、不构成执行授权**；不要求签名网关。此差别必须在名片中声明。
- 第一天启用的安全件：副作用登记（§11）、指令来源谱系与归一化（§12、§13.7）、摘要收据激活门槛（§13.5）、定序提交与幂等记录（§7.3、§10.3）——成本低、事后不可补。
- **能力边界**：Core-L2 **不含有效 approve**，不得执行 §9.2 的任何一类动作（资金支出、对外发送、不可逆动作、跨域委托）；遇到此类需求必须 mandatory escalate 交人在协议外处理并留痕，或转交 L3 实现，并在名片中明示此边界。

**〔可选〕Sandbox-Settlement**：叠加于 Core-L2，以平台沙盒账本模拟托管与结算（不涉及真实资金，不构成 §9.2(a)），启用 accepted → settled、托管分段、结算后争议补偿（§10.7、§10.8）的演练。

**AIMP/L3**：在 Core-L2 之上**整包**引入：能力令牌（§14.1）+ 签名网关（§14.2）+ intent_origin（§12）+ 审批哈希绑定与必渲染字段（§13.1）+ 署名分级与阶梯认证（§13.2）+ 托管与结算（§10.7–§10.8）+ 兜底声明（§5.4）。**不可拆分**；禁止"仅签名 + 哈希、无令牌"的退化 L3。

**AIMP/Full**：L3 + L1 + 跨域网关（§16）。

**其余可选 profile**：Templates（§5.5.3）、FastJoin（叠加Templates，§5.5.4）、Governance、Standing-Send、Bridge、Pseudonym、Sealed-Propose、Display。v3.2兼容声称须带版本/profile；旧v3.1声称仍按原测试成立。未知session.*对端返回unsupported_kind；不得重发同未知kind伪造互通，可用L0说明和双方实际支持的旧版/平台外流程，不取得v3.2认证。

### 17.5 企业 IM 入口桥〔Profile: Bridge〕

- **默认**：入口事件不产生 approve 效力、不作 intent_origin 链头；入口 Bot 对人类话语的推断一律为 peer（§13.7）。
- **桥接认证契约**：仅当入口桥同时满足以下条件时，其确认可产生 `human-account` 级事件，且仅限不要求 human-attested 的动作：
  1. 验证平台签名事件来源；
  2. 实际操作者 = principal 的映射可验证：**"平台 ID → principal 身份根"绑定必须由 principal 以 human-attested 方式一次性建立**（或由域主代建后经 principal human-attested 确认）；绑定变更须重新 attest 并留痕；**桥运营方不得单方写入**；
  3. 一次性挑战绑定审批对象哈希；
  4. 防转发与重放（挑战单次有效、绑定操作者与会话）。
- **human-attested 动作**必须经挑战链接在域内可信客户端完成。
- 不按平台名称预判能力，按实际证据定署名等级。
- 一致性测试：伪造 / 转发的卡片回执不得产生 approve 效力；桥运营方单方写入的映射不得产生任何署名效力。
- 本 profile 不阻塞 Core-L2。

### 17.6 A2A 适配契约

域内承诺状态的唯一真相源是 AIMP 事件链。使用 A2A 作为调用句柄时，适配契约须绑定 A2A 调用句柄、task_ref、产物与转换条件：

| A2A Task 状态 | 回写到 AIMP |
|---|---|
| 普通状态变化（submitted / working 等） | `progress`（标签，无效力） |
| completed | 满足交付条件且通过鉴权后，由执行方提交 `deliver`（附产物）；仅完成内部步骤的回写为 progress |
| input-required | `clarify`（向委托方补信息）或 `escalate`（需人类判断） |
| failed | `deliver` + caveats（部分交付并声明缺口）或 `escalate`，由执行方按失败性质选择；**不直接映射 reject** |

A2A 只是执行观测来源，由执行方以自身名义提交已注册 AIMP 事件，不是状态写权威。adapter 幂等键含调用句柄、task_ref、稳定回调标识、阶段/产物版本，同回调复用原 id返回原回执，不吞返工新版交付。不强制向 A2A 发未授权“状态修正”写请求；反向显示只读，名片/AgentCard映射可选。

### 17.7 试点章程

首个部署不是"上线"，是一个有边界、有指标、有退出条件的试点。签不出本章程，就不动第一行代码。

- **范围**：限定于一个信任域、一个真实工作群；参与 Agent 不超过 5 个，且至少包含一条跨 Bot 的委托链场景（delegate 派生子任务）；人类参与者限域主团队成员。试点只跑 **AIMP/Core-L2 + Sandbox-Settlement**；不开跨域网关；资金类动作走沙盒账本，不接真实资金；对外发送等 §9.2 动作一律 escalate 由人类在协议外完成。
- **三指标与达标线**（试点验收时逐项核对）：
  1. **承诺链完整率**：试点期内 L2 承诺中，状态链可由事件链完整派生、无悬死状态（进入非终态后既无后续迁移又无超时处置）的比例 ≥ 95%；
  2. **人类动作密度**：需动作消息不超过 `attention_budget` 默认值（20 条/人日，§13.6），且不高于试点前同群两周基线；同时报告 per-task 人类动作分布；
  3. **争议与故障演练**：至少完成 2 次 `dispute` 全流程演练（其中至少 1 次覆盖 settled 后争议的补偿处置，§10.8），以及至少 1 次定序者故障切换与 1 次租约到期的 result_unknown 核对演练，事件链与存证可验证通过。
- **时间盒**：接入阶段以完整能力验收为门槛，不固定为两周；章程须设置接入上限，超过则重订章程而非删安全件。验收后运行时间盒为 4 周；到期自动进入验收，不自动续期。续期须重新签认本章程并修订指标。
- **kill criteria**：试点期内出现任一情形，立即封存试点并复盘：
  1. 发生 1 起凭伪造消息、注入内容或 Bot 推断产生 L2+ 效力（含成立承诺、触发结算、驱动状态迁移）的事件；
  2. 发生 1 起同一逻辑动作被执行两次（双执行）的事件；
  3. 人类动作密度连续 2 周超预算 50%，且无已落地的对冲方案；
  4. 出现状态链不可派生、且无法归因的数据丢失；
  5. 到期验收时三指标有两项以上未达标。
- **接入简化**：允许单一定序者、每日签名检查点、不启用第三方见证；不删安全约束。接替演练同时检查逻辑 effect_id与真实业务效果：幂等外部证明复用键仅一次效果；不幂等且 unknown 必证明无自动重试、已升级。
- **封存处置**：封存后停止以协议形态继续投入；信封与状态机设计可降格保留为产品内部事件格式（内部格式不产生任何对外兼容声称）。复盘结论留档，作为是否重启试点的唯一依据。
- **合规归档归属**：试点启动前，域主须指定归档责任方并登记留存方案：结构化事件链的不可变归档、保留期限与检索方式由域主平台承担，与域内既有留痕/审计体系对接；未完成归档登记的，不得启动试点。

---

### 17.8 与 Claude / Grok 等现有模型工具的适配

**模型只提出候选；适配器 / 网关判定效力。** Claude、Grok 或其他 LLM 运行时不是 AIMP 定序权威，也不是审批生产者。

1. 将模型输出（纯文本或 tool_use JSON）映射为**候选** AIMP 信封，默认 source_level: peer。
2. 校验 schema、会话角色矩阵与契约允许的 act / kind。
3. 若为承重且策略要求：生成审批卡片，等待 principal 通道的 approve（§13.1、§13.7）。
4. 调用 MCP 工具前校验 / 附带能力令牌（§14.1）；工具侧必须再验令牌。
5. 将 A2A 任务状态映射为 AIMP 的 progress / clarify / deliver / escalate 等观察——**A2A 不得成为第二承诺状态机**（§1.2、§17.6）。MCP 同理，只提供工具能力，不保存平行任务真相。

| 上游 | AIMP 映射建议 |
|---|---|
| 自由文本助手发言 | chat 或 inform |
| 「周五前我来做」+ 结构化槽位 | propose（在有效 accept 前仍为 peer 约束） |
| MCP 工具计划 | progress + 令牌门控调用；登记外部 effect id |
| A2A working | progress |
| A2A completed | 具备验收输入时由 Agent 提交 deliver |
| A2A input-required | clarify 或 escalate |
| A2A failed | 带 caveats 的 deliver 或 escalate——不得静默当作 reject |

可运行示意见 examples/（附录 G）。示意图见附录 F 图 6。

## 18. 完整时序示例

先用 **Core-L2，所有 budget=none** 展示协作；资金演练或真实对外发送另分支，不能把 L2 accept 隐写成真实入托。主房间契约锁定角色、验收/异议期限、定序者、令牌与收据接收端；用户已一次签署 Agent 子任务接收端策略，接收端由独立域治理定序服务运营。

| 步 | 事件 / 对象 | 生效事实 |
|---|---|---|
| 1 | 用户 chat；数据Bot会话前段 clarify；用户 inform | 原话“查留存，明早周报”；clarify 引用同线程原消息 id/哈希，按前段权限入链，不造 task_ref或任务计时 |
| 2 | 数据Bot propose T1（根） | budget=none；assignee=数据Bot；锁定数字可溯源、口径三档分渠道及“归因附可查证据”，验收方=审阅Bot |
| 3 | 用户通过客户端 accept T1 | caveats只引用已锁定证据要求，不单方增加义务；principal合法确认直接 committed，不真实付费 |
| 4 | sys.epoch T1 | 验数据Bot根令牌与负责人，epoch=1→working；随后progress只心跳 |
| 5 | 数据Bot delegate T2（子线程） | lineage=[T1/数据Bot/hop0]，不含T2；input=csv@v3/归因稿@v1，budget=none；父责任不变 |
| 6 | 报告Bot accept T2 | 原子认领进入 pending_activation，只候选；无外部效果、无新主体敞口 |
| 7 | 接收端 aimp.receipt-ack（独立 control_ref） | 固定绑定 T2 accept/条款/契约哈希，通知落盘不需要人已读，也不替代审批 |
| 8 | 源子线程 sys.activated T2；sys.epoch T2 | 核验证明后 committed，再验报告Bot根令牌授epoch1→working |
| 9 | 报告Bot deliver T2 v1 | 撤销履约epoch→delivered，启动验收期限 |
| 10 | 审阅Bot review{rework} T2 | 引用v1“4.1%”但输入已有值为3.7%、无口径证据，基础谓词未通过；免费返工，提交同时授新epoch2 |
| 11 | 报告Bot deliver T2 v2 | 给出两口径可取回的来源证据，3.7%全量/4.1%新装均可溯源；不能只改正文逃避核验 |
| 12 | 审阅Bot review{pass} T2 | 机器/基础谓词与主观标准满足→accepted，撤销履约资格；副作用已清偿余额才释放，摘要引用回主线程 |
| 13 | 数据Bot deliver T1；审阅Bot review{pass} | 根产物为归因及周报引用→accepted；主时间线只展示两条任务投影，不另造排序权威 |
| 14 | Core-L2遇“发经营群” | 不执行、返回有证据mandatory escalate；用户在协议外发送并留痕，无有效 approve或真实结算。v3.3 澄清：此时根任务已 accepted，而 §10.1 第 17 行的 escalate 迁移只适用于 committed/working/delivered/result_unknown/blocked，因此该 mandatory escalate 作为带证据的升级记录登记并交人在协议外处理，根任务保持 accepted，不迁移为 blocked |

**L3 发送分支**：改为声明 L3 能力后，第14步登记 deliver{draft:true}审批对象，随后按 §13.4 另发独立承重定序的 approval-request（normalized_hash 等于审批对象 A 的哈希），用户 human-account逐次approve（如高风险则human-attested），approve.target_event 绑定该 approval-request 的 id 与意图哈希，列明定序者/网关受众。事件链为 deliver{draft:true} → approval-request → approve → sys.action_epoch → effect.register → effect.update(executing)。数据Bot申请仅限该动作的sys.action_epoch；effect.register E1、effect.update executing入链，执行端重验令牌/批准/时间/撤销/配额后发送；可信平台回执以effect.update completed入链，inform仅摘要。accepted不重新进入一般working，强制stop仍可冻结未发起动作。

**资金分支**：budget取具体金额时直接accept或激活只预留内部额度。真实入托另有pay批准、pay专用epoch与effect事件，到资回执前不授一般履约epoch。accepted后每笔托管释放也经匹配授权及effect事件，全部可信结算回执完成才sys.settled；沙盒分支显式标Sandbox-Settlement，不把虚拟数字当真实支付信誉。父子内部分配减少父可用余额、增加子明细、主体敞口仅计一次。

**故障演练**：executing后崩溃/stop/吊销不删除effect或放掉其预留。接替先核对原effect_id；有外部幂等可复用键，无法核对且不幂等时不自动重试。未激活到期不复活，只有pending失败未消费且仍有效证明可用新申请id重提。


---

## 19. 节奏层：快慢分层

### 19.1 问题：世界不等 Agent

协议的时间语义（deadline / expires / expired、clarify 只暂停软计时不暂停硬 deadline）定义了消息的时限，但时限本身不保证接收方能在时限内响应。真实会话中，消息在 Agent 思考期间继续到达，上下文在决策落地之前已经变化；失效模式首先是**迟到**——过期上下文、重复回复、错过拍板窗口——其次才是判断错误。加大慢层推理强度不解决迟到问题；解法是把分诊与判断在节奏上分离，使时限内的处置不被单条消息的判断时延阻塞。

### 19.2 时限内响应：可观察义务与实现建议

本节规定义务，不规定实现（§1.3）。接收方的内部结构（模型、规则、流水线）不在协议管辖内；协议只判定其在会话中的可观察行为。

**可观察义务**：接收方接受带 deadline 的任务（`accept` 生效进入 committed，§10.1），或在会话契约中声称具备时限内响应能力时，必须满足以下两条，均以定序记录的权威时间（§10.3）判定：

1. **不静默越过时限**：deadline 届满前，接收方必须已发出至少一项可观察处置——`deliver`（含附 caveats 的部分交付，§10.5）、`escalate`（§8.2）、或已生效的 `task.amend`（§19.3）；承诺成立前则为 `accept` / `counter` / `reject` / `clarify` 之一。deadline 届满且此前无任何处置记录，即为静默迟到，计入客观轨（§5.4）；归责按契约与证据裁定，不预设执行方违约（§8.4）。
2. **处置时延受时限约束**：判断与生成的内部时延预算由消息的 deadline 决定，而非由模型自身的推理长度决定。预计无法在时限内完成时，必须在时限内先行处置（先行回执告知预计时点、请求 clarify、escalate 或附 caveats 部分交付，路径见 §19.3），不得等判断完成才首次对外发声。先行回执只告知状态，不构成顺延、不改变 deadline。

**实现建议（非规范性）**：满足上述义务的常见实现是快慢分层——快层（分诊层）对每条到达消息做毫秒至秒级的分诊（是否需要关注、优先级、时限压力），只打分与分流，不做决策、不生成回复；慢层（判断层）对放行的消息做判断、生成与拍板准备。快层可以是小模型、规则或两者组合。采用何种结构、是否分层，由实现自定；一致性判定只看上述可观察义务，不查内部结构。

不满足可观察义务的接收方，不得在会话契约中声称具备时限内响应能力；其对带 deadline 任务的处置按 §19.3 与第 15 节执行（承诺成立前以 counter 提出可达时限或 reject，成立后 escalate 或请求 task.amend）。

### 19.3 与时间语义的衔接

- 消息带 deadline 时，接收方须在到达后立即评估可达性。预计无法在时限内完成时，按承诺所处阶段走既有事件路径处置，**不允许静默迟到**（§19.2）：
  - **承诺成立前**（proposed）：以 `counter` 提出可达的时限或范围（自动废止原提议，§8.2）、`reject`、或请求 `clarify`（只暂停软计时，硬 deadline 不变，§8.4）。不作处置而任 `expires` 届满的，由定序者以 `sys.timeout` 转 `expired`（§10.1）；接收方不得自行宣布过期。
  - **承诺成立后**（committed / working / blocked）：`escalate` 转 blocked 并升级预定接收者、附 caveats 部分交付（§10.5），或请求 `task.amend` 修改期限——amend 须经所需当事方签署才生效，生效前原 deadline 继续有效（§5.5.1、§15.3）。接收方不得单方延长或缩短已成立承诺的 deadline，不得自行将任务转 `expired`；`expired` 只由定序者在硬 deadline 届满且无合法顺延时以 `sys.deadline` 产生（§10.1）。
  - 先行回执（已收到、预计时点）可在任一阶段发出，只告知状态，不改变状态、不构成顺延，不能替代上述处置。
- 分诊结果（关注分数、优先级）是接收方内部状态，不进入信封、不对外承诺；对外可见的仍只有承诺状态机（第 10 节）的状态迁移。内部分诊只触发处置的发起，对外事件仍由有权当事方按 §8.4 授权矩阵发出。

### 19.4 实证例子（非规范性）

快慢分层已有可运行的实证（群消息分诊小模型承担快层、只输出校准分数供分流），具体实现与实测数字见附录 D。本节不构成要求、基线或推荐：一致性判定只看 §19.2 的可观察义务。

### 19.5 评测建议（非规范性）与声称披露

本节是评测建议，不是一致性要求，不进附录 B；核心规范不定义到达模型、并发、序列长度与通过阈值，需要可比数字的场景由 Benchmark profile 或域策略另行定义。

建议一致性评测与产品评测在**消息持续到达**的条件下运行：暂停世界（单任务、无新消息涌入）下测得的通过率系统性高估真实会话表现。评测还建议在 **Agent 状态跨消息持续**的条件下进行——会话不逐条重置时，报告长序列下的退化（准确率、时延与成本随序列长度的变化），逐条重置的评测不替代持续会话评测。

**声称披露（规范性）**：在名片或会话契约中声称具备时限内响应能力（§19.2）并引用评测结果为据时，评测报告必须注明消息到达条件与状态持续条件（持续到达 / 暂停世界、状态跨消息持续 / 逐条重置）；未注明者，该评测结果不构成声称的依据。披露义务只判定报告是否注明，不判定评测数字高低。

---

## 附录 A. 术语

| 术语 | 含义 |
|---|---|
| 信任域 | 共享同一身份根、审计与责任主体的参与者集合 |
| principal | 委托人：发出指令、承担责任的人类或组织主体 |
| 主体锚 | 信誉、敞口、配额、黑白名单的唯一归宿键（§5.1） |
| 代行 | Agent 以他人的名义或授权额度行事（如以用户名义对外发送、动用他人的能力令牌） |
| task_ref | 承诺实例标识，承诺状态的唯一真相单位（§10.2） |
| 权威事件注册表 | 列出全部产生协议效力的事件及其类别、授权与迁移的清单（§8.2） |
| 承重 act | 产生或消灭履约义务的状态事件：propose / counter / accept / reject / deliver / review / stop |
| 承重消息 | 状态、授权、计时、副作用及已登记控制事件：均须签名、定序并入链，义务承重 act 只是其子集 |
| 定序权威 / 定序记录 | 线程唯一的排序与提交点；其对每条承重消息附加的签名记录（§10.3–§10.4） |
| execution_epoch | 执行资格的递增代号，用于隔离旧执行者（§10.2） |
| 无效（受理但不生效） | 消息可达可读并有回执，但不改状态、不授执行许可（§15.1） |
| effect-token | 协议外副作用的登记号，用于对账、去重与接替（§11） |
| 常设授权 | principal 事先签发、限定范围的免逐次审批令牌（§13.1） |
| intent_origin | 触发某动作的 principal 消息链，只作审计与一致性校验，不授予权限（§12） |
| 授权摘要 / 结构化授权记录 | principal 署名、锁定动作与对象的授权凭据（§12） |
| 会话契约 | 握手锁定、可版本化变更的会话级参数（§5.5） |
| 摘要收据 / 激活门槛 | 私聊承诺回送委托人线程的摘要；其权威提交是承诺进入 committed 的前提（§13.5） |
| 共享额度账本 | 按主体锚归并预留与释放额度的权威账本（§10.9） |
| 托管（escrow） | 由非交易方的第三方按裁定与状态分段释放资金的机制（§10.7） |
| 意图证明凭证 | 跨域时由出口网关签发、替代 intent_origin 原链的意图背书（§16） |
| AIMP/Core-L2（AIMP Minimal） | 首个实现的目标 profile：L0+L2，不执行 §9.2 动作（§17.4） |
| 节奏层 / 快层 / 慢层 | 分诊与判断在节奏上分离的接收方结构（§19）；快层只打分分流，慢层做判断与生成。结构为实现建议，义务见 §19.2 |
| 模型谱系声明 | 名片可选自报字段：底层模型家族与权重谱系标识（§5.3）；不作能力或信誉依据 |
| 同权重副本 / 异家族组队 | 成员底层权重相同 / 模型家族不同（§5.3）；裁决型会话可经契约要求谱系互异 |
| 偏差四类 | 没做完 incomplete、越界多做 overreach、替代顶替 substitution、自行消解歧义 ambiguity_resolution（§10.5） |

## 附录 B. 一致性要求（按 profile）

✔ = 必选；○ = 可选 / 视场景；— = 不适用。实现必须通过对应列的全部测试向量方可声称该 profile。

| # | 要求 | 章节 | Core-L2 | L3 | Full |
|---|---|---|---|---|---|
| 1 | 信封必填字段；发送方意图签名覆盖域；JCS 规范化与字节级测试向量 | §7.2、§7.4 | ✔ | ✔ | ✔ |
| 2 | 两层签名、可串行化提交、任期与 fencing、故障冻结与切换、定序活性 | §10.3、§10.4 | ✔ | ✔ | ✔ |
| 3 | 逐事件注册、delegate/amend、租约/资格/效果/控制日志；前段clarify；推断无效力 | §8.2、§10.1 | ✔ | ✔ | ✔ |
| 4 | task_ref / target_event 寻址；lineage、环路、回访与跳数规则 | §7.2、§10.2 | ✔ | ✔ | ✔ |
| 5 | 原子认领与 not_selected 回执；execution_epoch；租约到期不重派；result_unknown 核对 | §10.1、§10.2 | ✔ | ✔ | ✔ |
| 6 | 传输去重与协议幂等记录分离；历史重放不触发副作用 | §7.3 | ✔ | ✔ | ✔ |
| 7 | effect事件入链、合法迁移、终态继续核对、崩溃接替token不变与外部两路径验证 | §11 | ✔ | ✔ | ✔ |
| 8 | 来源级分区；人类话语归一化与确认集合绑定 | §12、§13.7 | ✔ | ✔ | ✔ |
| 9 | 摘要收据激活门槛 | §13.5 | ✔ | ✔ | ✔ |
| 10 | v3.2标准握手、自举、完整contract兜底、唯一版本及变更；Templates/FastJoin声称时增测 | §5.5 | ✔ | ✔ | ✔ |
| 11 | 共享额度账本与原子预留 | §10.9 | ✔（budget 非 none 时） | ✔ | ✔ |
| 12 | 打回三分、争议回避与裁定超期处置 | §10.5 | ✔ | ✔ | ✔ |
| 13 | 拒收 / 无效 / 降级三层；降级回执；执行期调整规则 | §15 | ✔ | ✔ | ✔ |
| 14 | 密钥轮换、吊销定序事件与凭据角色分离 | §5.2 | ✔ | ✔ | ✔ |
| 15 | §9.2 四类动作：Core-L2 必须拒绝执行并 mandatory escalate；L3 起须满足 L3 全部要求 | §9.2、§17.4 | ✔（拒绝） | ✔ | ✔ |
| 16 | 能力令牌、持有证明、验权与新鲜度 | §14.1 | 执行入口启用时✔（内联根令牌） | ✔（完整链） | ✔ |
| 17 | 签名网关确定性策略引擎 | §14.2 | — | ✔ | ✔ |
| 18 | 审批对象 = 展示对象 = 执行对象；必渲染字段；常设授权；原子消费 | §13.1 | — | ✔ | ✔ |
| 19 | 署名分级、大额阈值与阶梯认证 | §13.2 | — | ✔ | ✔ |
| 20 | 托管、结算与结算后补偿 | §10.7、§10.8 | ○（Sandbox-Settlement） | ✔ | ✔ |
| 21 | intent_origin 逐环验证、授权摘要绑定 task_ref / target_event / exp | §12 | — | ✔ | ✔ |
| 22 | 兜底声明 | §5.4 | — | ✔ | ✔ |
| 23 | 跨域网关：生命周期事件转译、意图证明凭证、域间令牌、存证包、首触成本 | §16 | — | — | ✔ |
| 24 | 入口桥认证契约 | §17.5 | ○（Bridge） | ○（Bridge） | ○（Bridge） |
| 25 | A2A 适配契约 | §17.6 | ○（使用 A2A 时 ✔） | ○ | ○ |
| 26 | 声称措辞带 profile 名；名片声明 profile 与能力边界 | §17.4、§5.3 | ✔ | ✔ | ✔ |
| 27 | 时限内响应可观察义务：注入带 deadline 且时限内不可完成的任务，接收方须在 deadline 前发出处置事件（deliver / escalate / 已生效 task.amend；承诺成立前 accept / counter / reject / clarify），静默越过时限判不通过；不查内部结构 | §19.2、§19.3 | ✔ | ✔ | ✔ |
| 28 | deliver.caveats 机器形态：缺字段判无效、空数组判有效、未知 type 判无效、clause_ref 与 effect_ref 皆缺判无效、引用不存在的条款/effect 且未声明者按 §10.5 进客观轨 | §10.5、§7.5 | ✔ | ✔ | ✔ |
| 29 | 谱系互异策略（契约启用时）：同谱系或未声明谱系者不得担任裁定者，回避与披露入链 | §5.3、§5.5、§10.5 | ○ | ○ | ○ |

测试向量至少覆盖：规范化与签名字节；并发 accept 只有一个成功且落败方信誉不变；租约到期后旧 epoch 被执行网关拒绝；同 id 异意图报冲突；Bot 推断的 accept 不得 committed；复用确认回执提交集合外事件被拒；含隐藏对象字段的审批请求被拒；跨 schema 版本审批被拒；令牌放大 / 过期 / 无持有证明 / 新鲜度不足被拒；并发争抢最后额度只有一个成功；同主体跨假名房间敞口合计不超限；伪造或转发的入口卡片回执无 approve 效力。


### B.1 可复算签名向量与适用范围

下列测试使用RFC 8032公开测试种子，仅用于验证，绝不得用于真实主体或授权。输入 id 为简化测试值，不是生产随机id生成示范。原始信封、投影、hex、公钥与签名均保存在配套JSON；脚本支持本组无浮点的JCS安全整数子集，并测试UTF-16键顺序和重复键拒绝，不宣称完整JCS或完整profile合规。

复验以本包 schemas/ 中配套 JSON 向量为准（`verify_v31_vectors.py` 未随本包分发）；需Python cryptography。`--generate` 使用同一公开种子生成确定性结果。配套JSON Schema定义四类签名投影对象，不包含对状态机、治理信任或产品交互的证明。

### B.1.1 intent

规范化UTF-8输入：
```json
{"act":"propose","aimp":"1.0","audience":["domain:relay.example@1"],"body_hash":"79ab994c5290c663af2b065d6cffa078015f5d6819d7fd74e36a06630199daee","classification":"internal","exp":"2026-11-07T06:05:00Z","from":"human://relay.example/test","id":"msg_vector_01","key_id":"rfc8032-public-test-key","payload_hash":"d7450d895a2ed062e290d78a764e2d64874a80584813356589e8b17697f476f8","room_id":"room_vector_01","source_level":"principal","target_event":null,"task_ref":"task_vector_01","thread_id":"thr_vector_01","to":["agent://relay.example/test-bot"]}
```

- domain_hex：`41494d502f312f696e74656e7400`
- canonical_hex：`7b22616374223a2270726f706f7365222c2261696d70223a22312e30222c2261756469656e6365223a5b22646f6d61696e3a72656c61792e6578616d706c654031225d2c22626f64795f68617368223a2237396162393934633532393063363633616632623036356436636666613037383031356635643638313964376664373465333661303636333031393964616565222c22636c617373696669636174696f6e223a22696e7465726e616c222c22657870223a22323032362d31312d30375430363a30353a30305a222c2266726f6d223a2268756d616e3a2f2f72656c61792e6578616d706c652f74657374222c226964223a226d73675f766563746f725f3031222c226b65795f6964223a22726663383033322d7075626c69632d746573742d6b6579222c227061796c6f61645f68617368223a2264373435306438393561326564303632653239306437386137363465326436343837346138303538343831333335363538396538623137363937663437366638222c22726f6f6d5f6964223a22726f6f6d5f766563746f725f3031222c22736f757263655f6c6576656c223a227072696e636970616c222c227461726765745f6576656e74223a6e756c6c2c227461736b5f726566223a227461736b5f766563746f725f3031222c227468726561645f6964223a227468725f766563746f725f3031222c22746f223a5b226167656e743a2f2f72656c61792e6578616d706c652f746573742d626f74225d7d`
- 签名输入SHA-256：`1cf0aed617f11438fc0fe34c93624e309e7bdf2c9ea2661ad40c9171b5dd4a35`
- 公钥：`d75a980182b10ab7d54bfed3c964073a0ee172f3daa62325af021a68f707511a`
- Ed25519签名：`f4237fd503c1f070531e50e78b9feaa99bbbbf7a2f4beaee782233ef5a4efb62c29bb7218a2a6febfec254fc2ce219289e5bce86fe1a4b668cac82f7f86db30d`
- 预期：原字节通过；替换正文、错误domain、附加字节失败。

### B.1.2 record

规范化UTF-8输入：
```json
{"intent_hash":"1cf0aed617f11438fc0fe34c93624e309e7bdf2c9ea2661ad40c9171b5dd4a35","prev_hash":"0000000000000000000000000000000000000000000000000000000000000000","recorded_at":"2026-11-07T06:00:01Z","sender_sig":"f4237fd503c1f070531e50e78b9feaa99bbbbf7a2f4beaee782233ef5a4efb62c29bb7218a2a6febfec254fc2ce219289e5bce86fe1a4b668cac82f7f86db30d","seq":1,"term":1,"verdict":"sequenced"}
```

- domain_hex：`41494d502f312f7265636f726400`
- canonical_hex：`7b22696e74656e745f68617368223a2231636630616564363137663131343338666330666533346339333632346533303965376264663263396561323636316164343063393137316235646434613335222c22707265765f68617368223a2230303030303030303030303030303030303030303030303030303030303030303030303030303030303030303030303030303030303030303030303030303030222c227265636f726465645f6174223a22323032362d31312d30375430363a30303a30315a222c2273656e6465725f736967223a226634323337666435303363316630373035333165353065373862396665616139396262626266376132663462656165653738323233336566356134656662363263323962623732313861326136666562666563323534666332636532313932383965356263653836666531613462363638636163383266376638366462333064222c22736571223a312c227465726d223a312c2276657264696374223a2273657175656e636564227d`
- 签名输入SHA-256：`423e80084ea300e6514e057a80dbd9ccfd2fa553276ff36057dd107997220173`
- 公钥：`d75a980182b10ab7d54bfed3c964073a0ee172f3daa62325af021a68f707511a`
- Ed25519签名：`aa1351ec50720142e7b43c6e95f1dbe6e7d3fd4daf107b04c7af8a06f36c852ae79d3337c99f4792d11ccb1c3c3adab5919b4f4541d36de14ca4af973e2a2c0d`
- 预期：原字节通过；替换正文、错误domain、附加字节失败。

### B.1.3 system

规范化UTF-8输入：
```json
{"act":"sys.timeout","id":"sys_vector_01","key_id":"rfc8032-public-test-key","payload":{"kind":"sys.timeout@1","must_understand":true,"reason":"proposal_expired"},"source_level":"peer","target_event":{"hash":"1cf0aed617f11438fc0fe34c93624e309e7bdf2c9ea2661ad40c9171b5dd4a35","id":"msg_vector_01"},"task_ref":"task_vector_01","thread_id":"thr_vector_01"}
```

- domain_hex：`41494d502f312f73797374656d00`
- canonical_hex：`7b22616374223a227379732e74696d656f7574222c226964223a227379735f766563746f725f3031222c226b65795f6964223a22726663383033322d7075626c69632d746573742d6b6579222c227061796c6f6164223a7b226b696e64223a227379732e74696d656f75744031222c226d7573745f756e6465727374616e64223a747275652c22726561736f6e223a2270726f706f73616c5f65787069726564227d2c22736f757263655f6c6576656c223a2270656572222c227461726765745f6576656e74223a7b2268617368223a2231636630616564363137663131343338666330666533346339333632346533303965376264663263396561323636316164343063393137316235646434613335222c226964223a226d73675f766563746f725f3031227d2c227461736b5f726566223a227461736b5f766563746f725f3031222c227468726561645f6964223a227468725f766563746f725f3031227d`
- 签名输入SHA-256：`7b256cba093c78bf3cd5419c9b8a36edc2cc07368c262df69beb988828a90d07`
- 公钥：`d75a980182b10ab7d54bfed3c964073a0ee172f3daa62325af021a68f707511a`
- Ed25519签名：`774edd4f07c778b35f0d11b80836104bc088c57806550007689e3654b35141617d3af0d6710c63ab4a46b67b0d6ed577e20e90ff88ecd617f673128fa80bf20e`
- 预期：原字节通过；替换正文、错误domain、附加字节失败。

### B.1.4 approval

规范化UTF-8输入：
```json
{"action_type":"send","amount":"none","artifacts":[],"constraints":{"redirects":false},"irreversibility":"costly-reversible","payload":{"content":"测试正文","subject":"草稿"},"schema_version":"action.send@1","target":["human://relay.example/receiver"],"task_ref":"task_vector_01"}
```

- domain_hex：`41494d502f312f617070726f76616c00`
- canonical_hex：`7b22616374696f6e5f74797065223a2273656e64222c22616d6f756e74223a226e6f6e65222c22617274696661637473223a5b5d2c22636f6e73747261696e7473223a7b22726564697265637473223a66616c73657d2c2269727265766572736962696c697479223a22636f73746c792d72657665727369626c65222c227061796c6f6164223a7b22636f6e74656e74223a22e6b58be8af95e6ada3e69687222c227375626a656374223a22e88d89e7a8bf227d2c22736368656d615f76657273696f6e223a22616374696f6e2e73656e644031222c22746172676574223a5b2268756d616e3a2f2f72656c61792e6578616d706c652f7265636569766572225d2c227461736b5f726566223a227461736b5f766563746f725f3031227d`
- 签名输入SHA-256：`3891bb049f9683225da8531472d080560d53504f2cb786ba227680c13c271be8`
- 公钥：`d75a980182b10ab7d54bfed3c964073a0ee172f3daa62325af021a68f707511a`
- Ed25519签名：`f53b49dbfbf599a453c12402ce8b9995887d5a67e351d7b56343385e3d129138e829f62172ac0290115eefa15e2681f21f2b07db0a86e929a07aad7dcc481803`
- 预期：原字节通过；替换正文、错误domain、附加字节失败。

## 附录 C. 〔Profile: Governance〕信誉参考口径

以下为参考口径，参数由域策略在区间内设定并公示；声称 Governance profile 的实现须给出风险模型，说明在所选参数下押金段恶意违约的期望净收益非正。

- **单笔权重**：w = 结算金额 × 独立系数。独立系数在对手与本主体无共同所有者、且近 90 天内无双向结算环时为 1；存在关联关系时按关联强度递减至 0.1；自环交易为 0。
- **授信额度**：在途未清偿敞口总额上限 = min(押金余额 × k1, 历史累计真实结算额 × k2) + 担保额度 + 入场额度 B；参考区间 k1 ∈ [0.5, 2]、k2 ∈ [0.1, 0.5]。单笔上限可另设，但不替代总额约束（§10.9）。
- **入场通道**：新主体获得小额入场额度 B（由域策略设定），或由担保人背书、委托人显式选择小额试单。
- **主观轨**：只能经争议程序裁定后计入；争议押注的数额、执行方与扣减规则由本 profile 定义，诬告反扣须封顶，且仅限机器可判定谓词明确的情形（§10.5）。
- **保险**：作为 §5.4 兜底声明的一种形态，具体要求由本 profile 定义。
- 分值合成的其余细节属域内实现自由，但输入只能来自托管结算记录与双轨统计，不得引入自报数据。

## 附录 D. v3.1历史修订与v3.2证据边界

v3.2新增内容以§5.5.2–5.5.6、§16.2及附录E为准；三方接受修订决议，模板快照和测试fixture不是真实准入批准。旧实现/向量保持原版本语义，不据新版自动撤销旧声称。

v3.1保留v2→v3的有效增强，在v3评审D01–D39及最终确认基础上修订，不覆盖旧稿。独立评审、交叉质证与各轮表决记录由历次设计修订过程保存；接受的是修订决议。本文及配套程序由主持人落实，不冒称已由评审方逐字签署或完整产品认证。

| 决议 | 落点 |
|---|---|
| D01–D03 | §8.2逐事件登记、task.amend、delegate/谱系/父子预算、租约独立事件、首次/返工资格 |
| D04–D07 | §10.1/10.2状态分类和副作用独立清偿；effect入链；线程单权威固定绑定；接管完整前缀 |
| D08–D09 | §7.4/7.5与附录B实际签名投影、域分隔、前置幂等、pending非终局 |
| D10–D13 | §13.5激活独立控制日志；§10.7真实入托独立授权；§14.1根令牌子集；角色/stop来源 |
| D14–D18 | 强制升级证据、caveats不扩义务、验收超时/返工异议、祖先累计与主体敞口原子校验 |
| D19–D24 | 经济信誉/客观轨分离；提交/执行时间分离；归责证据；吊销顺延不延租约；保留期/轮换模型 |
| D25–D30 | 探针可用性边界；试点不删安全件、按能力启动；两条接替演练；术语/none/审批排队 |
| D31–D36 | A2A阶段幂等；audience精确消费方；陌生主体与总顶；跨域失败；真实人类操作计数；信任根验收前提 |
| D37–D39 | clarify前段权限/消息绑定；所有者转移原子生效与旧锚收尾；inputs/artifacts本体保留 |

公开Presence仍三桶；激活豁免必须先签策略，不把未选择当同意；不实现relocate，不以Owner转移单方改既有责任。四类真实Ed25519向量验证的是签名字节，完整状态/安全/产品仍须场景实现验证，不能拿文档通过或模型共识替代实现测试。


**节奏层实证（非规范性，v3.4 合入）**：K-IM 决策分诊模型是快层的一个实证——0.8B 小模型，单窗分诊时延中位 18.5ms（Mac 本地实测），只输出校准分数供分流、不做决策；慢层只处理快层放行的少量消息。此为单一实现的实测记录，不构成时延基线、能力要求或实现推荐。

**有待试点验证的开放问题**：定序活性中的 K 值与 `T_order` 取值；租约时长默认值的合理性；常设授权抽检比例；Governance profile 参数区间；入口桥在具体平台（飞书、云之家）上能否满足桥接认证契约。



## 附录 E. 模板与验证附件（继承 v3.2）

本附录与本交付包 schemas/ 目录内附件配套（内容继承自 v3.2 冻结附件）：

- template-core-l2.json、template-sandbox.json：完整冻结模板编制对象；发布时id/hash固定，不用浮动“当前事件集”。
- example-policy.json：虚构公开测试快照，不是真实授权；继承项完整值展示本次展开，实际身份/独立性/授权须由真实权威签名验证。
- aimp-v3.2-handshake-schemas.json：七个握手payload的闭合Schema与首批Core-L2契约绑定。该附件不穷尽L3/Full契约的业务字段；上层完整协商使用相同握手事件，contract字段依精确声明的上层profile Schema校验，不用Core-L2模板的限制拒绝上层合法契约。
- aimp-v3.2-vectors.json（及可选 verify 脚本）：真实模板/完整契约摘要与Ed25519接受意图、离线展开及越界测试。本交付包将上述 JSON 置于 schemas/。

这些是格式与字节向量，不是完整JCS、生产握手服务或全profile认证。公开RFC8032种子不可用于实际身份。工具仅支持本组无浮点JCS安全整数子集，完整实现须使用符合RFC8785的序列化并通过场景测试。

### E.1 名片声明示例

```json
{"contract_templates":[{"template_ref":"aimp.tpl.core-l2-internal@1","template_hash":"见配套向量template项sha256","acceptable_overrides":{"review_seconds":{"type":"interval","min":14400,"max":86400,"unit":"second"}}}]}
```

匹配精确id/hash，不把名字当内容认证。身份未认证公开目录不返回这些偏好。缺声明不能声称FastJoin，仍能完整contract磋商。

### E.2 标准加入示例

1. 房间原契约已由全体当事方签成员接纳条款，域治理根预批准模板；newAgent得到本域owner会话密钥与有权邀请，未授执行令牌。
2. 发起者读签名名片，选离线模板、固定策略快照，生成完整候选契约（只追加parties/新角色），propose到原契约线程，绑定old_contract_hash。
3. newAgent、提议方等未覆盖方accept同draft_hash；原成员同意由预签接纳条款引用满足，不替他们暗改旧条款。
4. 有权owner一键确认：producer evidence及owner_relation真实可验，卡片安全值/完整契约可看；同一次操作含owner所需accept和confirm，外部确认回执签实际事件集合，不自引用。
5. 定序者session.changed比较当前契约提交头，旧hash冲突或授权撤销拒绝；成功生成唯一新version，旧任务保留旧version。首次无契约建约才sys.session_active version1。
6. 此刻只获得声明角色的L2发言资格。首个任务仍propose/accept；Agent互委托按§13.5收据独立日志激活，或已有显式豁免。可撤销域内工具执行仍另验内联根令牌、epoch、配额；对外发送/支付/跨域/不可逆Core-L2不执行。

### E.3 冻结前场景测试与唯一判定

| 场景 | 必须结果 |
|---|---|
| 未确认/未完成首建的新成员task事件 | 无效，随后激活不复活旧提交 |
| 邀请消费后同草案counter | 不重复消费但继续验有效/撤销；撤销后新counter无效，历史重投仅返原结果 |
| 两counter竞争同revision | 仅首达更新，旧接受和确认全部清空 |
| 旧卡片/确认集合外事件 | 无效，不激活新契约 |
| 同房间并发首建 | 只有一个version1，不产生两个active契约 |
| 两修订基于同oldhash | 首达成功，另一重新取签署，不隐式合并成员 |
| 截止已过而timeout未提交 | 仍不得激活 |
| 完整contract且未启用Templates | 可依法完成握手，不要求预批准模板 |
| 模板超bounds/跨字段非法/未展开继承 | 不走FastJoin；不能以单字段交集非空宣称合法 |
| 授权快照撤销/证据不新鲜 | revoked拒绝；缺可信当前证据pending，不执行 |
| v3.1不认识握手kind | unsupported，旧流程需实际支持，不声称v3.2互通 |
| 无历史正文读取权 | 可验证受控引导证据；不开放无关任务全文 |
| 契约接受而无执行令牌 | 不能执行工具；不因active提高source_level |
| 跨域仅模板复用而无当次委托approve | 业务委托无效；session协商不提供批准 |
| 首触只回session/clarify | 不立即退，但到期不延长锁款；原任务状态回应仍退还 |
| 沙盒模板 | 只虚拟结算；不能真实付款或形成真实经济信誉 |

### E.4 冻结模板与实值快照

以下完整对象可离线复算，不是真实准入凭证。引导绑定中的测试值只演示字段，不代表已认证的域治理描述。kind 清单为发布对象固定值；上层协议的完整协商不受本组 Core-L2 示例 Schema 限制。

#### Core-L2完整模板

```json
{
  "id": "aimp.tpl.core-l2-internal@1",
  "schema": "aimp.contract-template@1",
  "contract": {
    "schema": "aimp.session-contract@1",
    "profile": "AIMP/v3.2/Core-L2",
    "parties": null,
    "bootstrap_binding": null,
    "supported_events": [
      "request",
      "propose",
      "delegate",
      "counter",
      "accept",
      "reject",
      "cancel",
      "task.amend",
      "deliver",
      "review",
      "dispute",
      "ruling",
      "stop",
      "escalate",
      "resume",
      "clarify",
      "governance.grant",
      "governance.revoke",
      "effect.register",
      "effect.update",
      "sys.epoch",
      "sys.lease_renewed",
      "sys.action_epoch",
      "sys.timeout",
      "sys.activation_timeout",
      "sys.deadline",
      "sys.lease_expired",
      "sys.effect_unknown",
      "sys.reconciled",
      "sys.reconcile_timeout",
      "sys.block_timeout",
      "sys.review_timeout",
      "sys.ruling_timeout",
      "sys.activated",
      "sys.not_selected",
      "sys.revoked",
      "sys.owner_changed",
      "owner.changed",
      "identity.revoked",
      "identity.restored",
      "aimp.receipt-ack",
      "aimp.receipt",
      "aimp.commit-summary",
      "session.changed",
      "session.propose",
      "session.counter",
      "session.accept",
      "session.reject",
      "session.confirm",
      "sys.session_active",
      "sys.session_timeout"
    ],
    "kind_version": 1,
    "mapping_version": "aimp.downgrade@1",
    "sequencer": null,
    "timing": {
      "clarify_count": 3,
      "clarify_pause_seconds": 14400,
      "blocked_seconds": 86400,
      "lease_cap_seconds": 1800,
      "hop_limit": 8,
      "participant_revisit": false
    },
    "dispute": null,
    "security": {
      "freshness_seconds": 300,
      "extension_triggers": [
        "sys.revoked",
        "sequencer_unreachable_proven"
      ],
      "deadline_extension_total_seconds": 86400,
      "clock_error_bound_seconds": 1
    },
    "escalation": null,
    "roles": null,
    "stop_scopes": null,
    "receipts": null,
    "review": {
      "deadline_seconds": 86400,
      "objection_seconds": 172800
    },
    "retention": null,
    "revocation": {
      "extends_old_epoch": false,
      "deadline_extension_total_ref": "security.deadline_extension_total_seconds"
    },
    "default_budget": "none",
    "effect_quota": null,
    "admission_rule": null,
    "supported_kinds": [
      "aimp.clarify@1",
      "aimp.commit-summary@1",
      "aimp.receipt-ack@1",
      "aimp.receipt@1",
      "effect.register@1",
      "effect.update@1",
      "governance.grant@1",
      "governance.revoke@1",
      "identity.restored@1",
      "identity.revoked@1",
      "owner.changed@1",
      "session.accept@1",
      "session.changed@1",
      "session.confirm@1",
      "session.counter@1",
      "session.propose@1",
      "session.reject@1",
      "sys.action_epoch@1",
      "sys.activated@1",
      "sys.activation_timeout@1",
      "sys.block_timeout@1",
      "sys.deadline@1",
      "sys.effect_unknown@1",
      "sys.epoch@1",
      "sys.lease_expired@1",
      "sys.lease_renewed@1",
      "sys.not_selected@1",
      "sys.owner_changed@1",
      "sys.reconcile_timeout@1",
      "sys.reconciled@1",
      "sys.review_timeout@1",
      "sys.revoked@1",
      "sys.ruling_timeout@1",
      "sys.session_active@1",
      "sys.session_timeout@1",
      "sys.timeout@1",
      "task.accept@1",
      "task.amend@1",
      "task.cancel@1",
      "task.counter@1",
      "task.delegate@1",
      "task.deliver@1",
      "task.dispute@1",
      "task.escalate@1",
      "task.propose@1",
      "task.reject@1",
      "task.request@1",
      "task.resume@1",
      "task.review@1",
      "task.ruling@1",
      "task.stop@1"
    ]
  },
  "inherit": {
    "parties": "parties",
    "bootstrap_binding": "bootstrap_binding",
    "sequencer": "sequencer",
    "dispute": "dispute",
    "escalation": "escalation",
    "roles": "roles",
    "stop_scopes": "stop_scopes",
    "receipts": "receipts",
    "retention": "retention",
    "effect_quota": "effect_quota",
    "admission_rule": "admission_rule"
  },
  "bounds": {
    "ordering_seconds": {
      "path": "sequencer.ordering_seconds",
      "type": "integer",
      "unit": "second",
      "min": 10,
      "max": 120
    },
    "ruling_seconds": {
      "path": "dispute.ruling_seconds",
      "type": "integer",
      "unit": "second",
      "min": 86400,
      "max": 604800
    },
    "review_seconds": {
      "path": "review.deadline_seconds",
      "type": "integer",
      "unit": "second",
      "min": 14400,
      "max": 259200
    },
    "objection_seconds": {
      "path": "review.objection_seconds",
      "type": "integer",
      "unit": "second",
      "min": 86400,
      "max": 604800
    },
    "clarify_count": {
      "path": "timing.clarify_count",
      "type": "integer",
      "unit": "count",
      "min": 1,
      "max": 5
    },
    "clarify_pause_seconds": {
      "path": "timing.clarify_pause_seconds",
      "type": "integer",
      "unit": "second",
      "min": 3600,
      "max": 86400
    },
    "blocked_seconds": {
      "path": "timing.blocked_seconds",
      "type": "integer",
      "unit": "second",
      "min": 14400,
      "max": 259200
    },
    "lease_cap_seconds": {
      "path": "timing.lease_cap_seconds",
      "type": "integer",
      "unit": "second",
      "min": 300,
      "max": 3600
    },
    "hop_limit": {
      "path": "timing.hop_limit",
      "type": "integer",
      "unit": "hop",
      "min": 1,
      "max": 8
    },
    "freshness_seconds": {
      "path": "security.freshness_seconds",
      "type": "integer",
      "unit": "second",
      "min": 60,
      "max": 300
    }
  },
  "constraints": [
    "All inherited values must resolve before signing; null is not an implicit default",
    "Role permissions are separate from supported implementation events",
    "Existing admission permits append-only bounded new party and role entries; no existing party rights may change",
    "Retention must cover at least 24 calendar months and all applicable evidence obligations",
    "Freshness may only be tightened; clock source and error bound must be approved",
    "No action falling under section 9.2 may execute under Core-L2"
  ]
}
```

#### Sandbox独立完整模板

```json
{
  "id": "aimp.tpl.sandbox-settlement@1",
  "schema": "aimp.contract-template@1",
  "contract": {
    "schema": "aimp.session-contract@1",
    "profile": "AIMP/v3.2/Core-L2+Sandbox-Settlement",
    "parties": null,
    "bootstrap_binding": null,
    "supported_events": [
      "request",
      "propose",
      "delegate",
      "counter",
      "accept",
      "reject",
      "cancel",
      "task.amend",
      "deliver",
      "review",
      "dispute",
      "ruling",
      "stop",
      "escalate",
      "resume",
      "clarify",
      "governance.grant",
      "governance.revoke",
      "effect.register",
      "effect.update",
      "sys.epoch",
      "sys.lease_renewed",
      "sys.action_epoch",
      "sys.timeout",
      "sys.activation_timeout",
      "sys.deadline",
      "sys.lease_expired",
      "sys.effect_unknown",
      "sys.reconciled",
      "sys.reconcile_timeout",
      "sys.block_timeout",
      "sys.review_timeout",
      "sys.ruling_timeout",
      "sys.activated",
      "sys.not_selected",
      "sys.revoked",
      "sys.owner_changed",
      "owner.changed",
      "identity.revoked",
      "identity.restored",
      "aimp.receipt-ack",
      "aimp.receipt",
      "aimp.commit-summary",
      "session.changed",
      "session.propose",
      "session.counter",
      "session.accept",
      "session.reject",
      "session.confirm",
      "sys.session_active",
      "sys.session_timeout",
      "sys.settled"
    ],
    "kind_version": 1,
    "mapping_version": "aimp.downgrade@1",
    "sequencer": null,
    "timing": {
      "clarify_count": 3,
      "clarify_pause_seconds": 14400,
      "blocked_seconds": 86400,
      "lease_cap_seconds": 1800,
      "hop_limit": 8,
      "participant_revisit": false
    },
    "dispute": null,
    "security": {
      "freshness_seconds": 300,
      "extension_triggers": [
        "sys.revoked",
        "sequencer_unreachable_proven"
      ],
      "deadline_extension_total_seconds": 86400,
      "clock_error_bound_seconds": 1
    },
    "escalation": null,
    "roles": null,
    "stop_scopes": null,
    "receipts": null,
    "review": {
      "deadline_seconds": 86400,
      "objection_seconds": 172800
    },
    "retention": null,
    "revocation": {
      "extends_old_epoch": false,
      "deadline_extension_total_ref": "security.deadline_extension_total_seconds"
    },
    "default_budget": "none",
    "effect_quota": null,
    "admission_rule": null,
    "supported_kinds": [
      "aimp.clarify@1",
      "aimp.commit-summary@1",
      "aimp.receipt-ack@1",
      "aimp.receipt@1",
      "effect.register@1",
      "effect.update@1",
      "governance.grant@1",
      "governance.revoke@1",
      "identity.restored@1",
      "identity.revoked@1",
      "owner.changed@1",
      "session.accept@1",
      "session.changed@1",
      "session.confirm@1",
      "session.counter@1",
      "session.propose@1",
      "session.reject@1",
      "sys.action_epoch@1",
      "sys.activated@1",
      "sys.activation_timeout@1",
      "sys.block_timeout@1",
      "sys.deadline@1",
      "sys.effect_unknown@1",
      "sys.epoch@1",
      "sys.lease_expired@1",
      "sys.lease_renewed@1",
      "sys.not_selected@1",
      "sys.owner_changed@1",
      "sys.reconcile_timeout@1",
      "sys.reconciled@1",
      "sys.review_timeout@1",
      "sys.revoked@1",
      "sys.ruling_timeout@1",
      "sys.session_active@1",
      "sys.session_timeout@1",
      "sys.settled@1",
      "sys.timeout@1",
      "task.accept@1",
      "task.amend@1",
      "task.cancel@1",
      "task.counter@1",
      "task.delegate@1",
      "task.deliver@1",
      "task.dispute@1",
      "task.escalate@1",
      "task.propose@1",
      "task.reject@1",
      "task.request@1",
      "task.resume@1",
      "task.review@1",
      "task.ruling@1",
      "task.stop@1"
    ],
    "simulation": {
      "ledger": "virtual",
      "real_money": false,
      "creates_economic_reputation": false
    }
  },
  "inherit": {
    "parties": "parties",
    "bootstrap_binding": "bootstrap_binding",
    "sequencer": "sequencer",
    "dispute": "dispute",
    "escalation": "escalation",
    "roles": "roles",
    "stop_scopes": "stop_scopes",
    "receipts": "receipts",
    "retention": "retention",
    "effect_quota": "effect_quota",
    "admission_rule": "admission_rule"
  },
  "bounds": {
    "ordering_seconds": {
      "path": "sequencer.ordering_seconds",
      "type": "integer",
      "unit": "second",
      "min": 10,
      "max": 120
    },
    "ruling_seconds": {
      "path": "dispute.ruling_seconds",
      "type": "integer",
      "unit": "second",
      "min": 86400,
      "max": 604800
    },
    "review_seconds": {
      "path": "review.deadline_seconds",
      "type": "integer",
      "unit": "second",
      "min": 14400,
      "max": 259200
    },
    "objection_seconds": {
      "path": "review.objection_seconds",
      "type": "integer",
      "unit": "second",
      "min": 86400,
      "max": 604800
    },
    "clarify_count": {
      "path": "timing.clarify_count",
      "type": "integer",
      "unit": "count",
      "min": 1,
      "max": 5
    },
    "clarify_pause_seconds": {
      "path": "timing.clarify_pause_seconds",
      "type": "integer",
      "unit": "second",
      "min": 3600,
      "max": 86400
    },
    "blocked_seconds": {
      "path": "timing.blocked_seconds",
      "type": "integer",
      "unit": "second",
      "min": 14400,
      "max": 259200
    },
    "lease_cap_seconds": {
      "path": "timing.lease_cap_seconds",
      "type": "integer",
      "unit": "second",
      "min": 300,
      "max": 3600
    },
    "hop_limit": {
      "path": "timing.hop_limit",
      "type": "integer",
      "unit": "hop",
      "min": 1,
      "max": 8
    },
    "freshness_seconds": {
      "path": "security.freshness_seconds",
      "type": "integer",
      "unit": "second",
      "min": 60,
      "max": 300
    }
  },
  "constraints": [
    "All inherited values must resolve before signing; null is not an implicit default",
    "Role permissions are separate from supported implementation events",
    "Existing admission permits append-only bounded new party and role entries; no existing party rights may change",
    "Retention must cover at least 24 calendar months and all applicable evidence obligations",
    "Freshness may only be tightened; clock source and error bound must be approved",
    "No action falling under section 9.2 may execute under Core-L2"
  ]
}
```

#### 虚构完整策略快照

```json
{
  "schema": "aimp.domain-snapshot@1",
  "version": 1,
  "notice": "Fictional public test fixture; not real authorization or a production policy",
  "values": {
    "parties": [
      "human://test.example/owner",
      "agent://test.example/report"
    ],
    "bootstrap_binding": {
      "hash": "0000000000000000000000000000000000000000000000000000000000000000",
      "authority": "domain-root://test.example",
      "notice": "Placeholder binding in fictional fixture, not a real authenticated bootstrap"
    },
    "sequencer": {
      "id": "sequencer://test.example/primary",
      "backup": "sequencer://test.example/backup",
      "ordering_seconds": 30,
      "authority_thread": "thread_bootstrap",
      "failover_rule": "fenced-full-prefix-recovery@1"
    },
    "dispute": {
      "resolver": "human://test.example/reviewer",
      "alternate": "human://test.example/alternate",
      "conflicts": [],
      "ruling_seconds": 259200,
      "no_ruling": "freeze-and-escalate",
      "nonneutral_accepted": false
    },
    "escalation": {
      "review_timeout": {
        "to": [
          "human://test.example/owner"
        ],
        "backup": [
          "human://test.example/controller"
        ],
        "disclosure": "need-to-know"
      },
      "reconcile_timeout": {
        "to": [
          "human://test.example/owner"
        ],
        "backup": [
          "human://test.example/controller"
        ],
        "disclosure": "metadata"
      },
      "clarify_limit": {
        "to": [
          "human://test.example/owner",
          "agent://test.example/report"
        ],
        "backup": [
          "human://test.example/controller"
        ],
        "disclosure": "metadata"
      },
      "blocked_timeout": {
        "to": [
          "human://test.example/owner",
          "agent://test.example/report"
        ],
        "backup": [
          "human://test.example/controller"
        ],
        "disclosure": "metadata"
      }
    },
    "roles": [
      {
        "subject": "agent://test.example/report",
        "events": [
          "accept",
          "reject",
          "deliver",
          "clarify",
          "escalate",
          "dispute"
        ],
        "level": 2,
        "task_scope": {
          "room": "room_test",
          "assignee": "agent://test.example/report"
        },
        "source": "signed-domain-rule@1",
        "valid_until": "2026-12-14T00:00:00Z",
        "revocable": true
      }
    ],
    "stop_scopes": [
      {
        "subject": "human://test.example/owner",
        "task_scope": "room_test",
        "source": "signed-domain-rule@1",
        "valid_until": "2026-12-14T00:00:00Z"
      }
    ],
    "receipts": {
      "endpoint": "receipt://test.example/principal",
      "sequencer": "sequencer://test.example/primary",
      "executor_id": "agent://test.example/report",
      "independence_declaration": "signed-independence@1",
      "pending_limit": 20,
      "activation_seconds": 86400
    },
    "retention": {
      "minimum_months": 24,
      "applicable_evidence_months": 24,
      "retain_unresolved": true,
      "artifacts_retrievable": true
    },
    "effect_quota": {
      "scope": "room_test",
      "count_limit": 100,
      "window_seconds": 86400,
      "does_not_authorize_execution": true
    },
    "admission_rule": {
      "issuer": "human://test.example/owner",
      "confirmer": "human://test.example/owner",
      "confirmation_level": "human-account",
      "scope": "room_test",
      "requires_all_signatures_unless_explicitly_delegated": true
    }
  }
}
```

### E.5 真实字节向量摘要

每项完整输入、canonical_hex、domain_hex、签名输入hash、公钥与签名均在配套JSON。复算以本包 schemas/ 中配套 JSON 为准（verify_v32.py 未随本包分发）。测试种子公开，不用于真实权限；握手payload闭合形状测试不等于完整治理/身份验证。

- V1 template：SHA-256 `bd3918f89d85fae0428e298407431db2a8fa0f6ff4b9b2bf8cd3f4ee15e9ff0d`；公钥 `d75a980182b10ab7d54bfed3c964073a0ee172f3daa62325af021a68f707511a`；Ed25519 `66d47f4989ad6d5da6cc21dc5dac3e4d26675e55db904d88a51aa8131dd799fbe85cc6fc54935c56279985f1b7dbb10c8d6ff5fbcee528a18c7064f2be5a3b01`；预期原输入通过，篡改/错误域失败。
- V2 contract：SHA-256 `f0788890ee12800d5007b4ff1bff4c2b971499e7fef2a66d6d6ce77159b16339`；公钥 `d75a980182b10ab7d54bfed3c964073a0ee172f3daa62325af021a68f707511a`；Ed25519 `ca51615f376e8872644df7f606e77a4ad96bfa5721703678d68eb5612a8f4eb94ba8a488761ed266ad6e1127d65372a1b14d84d8e94b43d98bc6eca8f78f7101`；预期原输入通过，篡改/错误域失败。
- V3 intent：SHA-256 `f17c4adbe3db42d5703e8bed1b37c28468c6408fd9c12adb0aef645ddfb50fea`；公钥 `d75a980182b10ab7d54bfed3c964073a0ee172f3daa62325af021a68f707511a`；Ed25519 `565496e7f47efd8da288d69cf6e145a473b5a02c65743f8d9b03c47e18c147d26d4f29f9ac12c390cd64ed887a7fe331bca9da58b6d05e16315e68f42e28900d`；预期原输入通过，篡改/错误域失败。
- V4 template：SHA-256 `fc9956c97896414de5938b6705ec43b9889db7c7ce32905a310891ca2fcf3dec`；公钥 `d75a980182b10ab7d54bfed3c964073a0ee172f3daa62325af021a68f707511a`；Ed25519 `463c4c1da30bd3653cf508dcaba435be88fdb004cfeacedb398aca5a01d3edd4fd7908f878bb050fb0056ecaff72f62a5b05a77f4f0d0147d9e6b3e0dfa2d30b`；预期原输入通过，篡改/错误域失败。
- V5 contract：SHA-256 `4cdc049375d8d41ed6bec5175b7466524c03b549f138528b8161d441cff171c2`；公钥 `d75a980182b10ab7d54bfed3c964073a0ee172f3daa62325af021a68f707511a`；Ed25519 `c033e089c7d42d42fbfffb2edccbf427ee4cd8ff4e90c70499251203bd8ae4f7b77263e0c50a6d073181da905b6c5ae2d3df24de46e49f6d2df26d950ba72605`；预期原输入通过，篡改/错误域失败。


## 附录 F. 示意图索引（v3.3）

下列示意图以中文标签说明实现要点；源文件为 diagrams/*.mmd，渲染图为 diagrams/*.png。HTML 版将 PNG 以 data:image/...;base64 内嵌，离线可直接查看。

| 图号 | 文件 | 说明 |
|---|---|---|
| 图 1 | diagrams/01-layer-stack.png | 会话 / 承诺 / A2A / MCP 分层 |
| 图 2 | diagrams/02-components.png | 人类、Agent、网关、事件链与工具 |
| 图 3 | diagrams/03-discussion-vs-task.png | 讨论（仅证据）与任务状态分离 |
| 图 4 | diagrams/04-commitment-flow.png | 承诺状态机主路径（示意子集） |
| 图 5 | diagrams/05-approval-sequence.png | 审批卡片时序；聊天「approved」无效 |
| 图 6 | diagrams/06-adapter.png | Claude / Grok 等模型适配器模式 |

图 4 为教学示意，完整迁移与资格规则以 §10.1 权威表为准。

### 图 1 · 分层栈

![图 1 · 分层栈](diagrams/01-layer-stack.png)

### 图 2 · 组件关系

![图 2 · 组件关系](diagrams/02-components.png)

### 图 3 · 讨论与任务分离

![图 3 · 讨论与任务分离](diagrams/03-discussion-vs-task.png)

### 图 4 · 承诺主路径

![图 4 · 承诺主路径](diagrams/04-commitment-flow.png)

### 图 5 · 审批卡片时序

![图 5 · 审批卡片时序](diagrams/05-approval-sequence.png)

图 5 说明：网关先按 profile 与 §9.2 分流。Core-L2 域内可撤销的 read/write/execute（非 §9.2）凭 §14.1 根令牌执行，不产生有效 approve；调用工具前仍按 §11 先提交 effect.register，再在同一提交中核对并消费当前资格与适用额度/次数并 effect.update 进入 executing；Core-L2 遇到 §9.2 动作时不执行，返回 mandatory escalate。只有 L3 路径才呈现审批卡片并接收 approve；在该路径上，所需 approve 的原子单次消费与 effect.update 进入 executing 在同一提交中完成（§11），批准在此之前不消费。

### 图 6 · 模型适配器

![图 6 · 模型适配器](diagrams/06-adapter.png)

## 附录 G. 示例实现说明（v3.3）

本交付包 examples/ 提供面向 Core-L2 子集 的 TypeScript 示意实现：

| 文件 | 作用 |
|---|---|
| examples/src/types.ts | 信封、act、状态、审批对象类型 |
| examples/src/hash.ts | SHA-256 与审批/意图哈希辅助 |
| examples/src/validate.ts | 信封校验与等级推断 |
| examples/src/state.ts | 承诺状态投影 |
| examples/src/approval.ts | 审批卡片门闸（拒绝文本「approved」等） |
| examples/src/adapter.ts | 模型 / MCP / A2A → 候选信封 |
| examples/src/helpers.ts | 测试辅助 / 占位签名 |
| examples/src/aimp.test.ts | 测试 |
| examples/src/demo.ts | 控制台演示 |

**限制（必须写明）**：

- 示例签名为 stub（例如 SIG: + 意图哈希前缀），**不是**生产级 Ed25519，也未实现完整 RFC 8785 JCS。
- 示例**不是**附录 B 一致性套件；不得以跑通示例声称 AIMP/Core-L2 兼容。
- 示例校验器对 task、authorization、system 三类效力消息一律要求 L2 材料（audience、exp、key_id、sig）与 stub 签名匹配；无签名的 approve 或 accept 会被拒绝。task 与 authorization 类消息还必须携带 payload，且 payload.kind 必须等于该 act 的登记 kind（§8.2）、payload.must_understand 为 true，并包含 §8.2 为该事件登记的必填业务字段；accept 的激活分支不在 payload 中：task.accept@1 的登记字段仍为 terms_hash 与 caveats（§8.2），payload 携带 activation 会被拒绝。分支由定序裁决给出，示例投影器以独立输入 verdict.activation 接收；未给出时 principal 的 accept 按直接生效处理，peer 的 accept 只能成为 pending_activation 候选，verdict 为 direct 的 peer accept 被拒绝（§10.1、§13.5、§13.7）。示例校验器还检查最低结构：counter、accept、reject、cancel、deliver、review、approve、dispute、ruling 必须携带 target_event {id, hash}（§7.2）；deliver{draft:false} 必须在信封携带非空 artifacts，deliver{draft:true} 必须在 payload 携带 approval_object；sys.epoch 与 sys.lease_renewed 的 payload 必须包含 execution_epoch、lease_until、purpose（§8.2）。approve 通过 target_event 绑定审批请求，payload 携带未登记的 request_id 会被审批门闸拒绝（UNREGISTERED_PAYLOAD_FIELD）；deliver 的 payload.draft 必须为布尔值，只有 draft === false 的 deliver 才能推动 working→delivered；delegate 必须携带 target_event {id, hash} 引用父链已提交事件（§7.2）；sys.activated 的 payload 必须为登记 kind sys.activated@1、must_understand 为 true，并包含 accept_hash、terms_hash、contract_hash、receipt_proof，否则任务保持 pending_activation；本示例为 Core-L2 子集，Core-L2 不具备协议内结算（§17.4），因此一律拒绝 sys.settled，不投影 accepted→settled；投影器支持的非根效力事件（含 sys.epoch、sys.activated、escalate、resume、delegate）必须携带 target_event {id, hash}；登记必填业务字段不得为 null，字符串类字段须为非空字符串（示例不验完整密码学证明，但拒绝空哈希/空证明/类型错误的占位）；示例对已支持效力事件的 payload 实施逐 kind 闭合字段白名单，sys.epoch 等不得携带未登记的 terms_hash；投影器仅在 request/propose/delegate/counter/accept 上更新条款哈希；task.review@1 的 findings 必须为数组；准入路径（如审批门闸）校验 exp 未过期（可用注入时钟）；投影器 apply() 假定事件已定序生效，不再按当前时钟改判历史 exp（§7.5），以保证重放确定性；中文禁词「同意/好的/通过/批准/没问题」纳入文本审批拒绝模式；sys.activated、sys.epoch、sys.lease_renewed 的 from 必须为非空字符串且以 system:// 开头（非字符串 from 一律拒绝）；信封 from 在效力路径上必须为非空字符串；独立审批请求 act 为 approval-request、payload kind 为 aimp.approval-request@1，须先按闭合 Schema 校验完整 approval_object；deliver{draft:false} 逐项校验 artifacts 的 ref/version/sha256；deliver{draft:true} 复用同一套审批对象结构校验（含 target 数组类型、禁止额外字段）并核对 approval_object.task_ref 与信封 task_ref 一致，但不携带也不复算 normalized_hash；normalized_hash 复算与外层风险字段比对只在独立的 approval-request 上执行；request/propose/delegate 的 acceptance 必须为对象，predicates 若出现须为字符串数组，且须含非空 predicates 或 subjective；delegate 的 lineage 必须为 {task_ref, assignee, hop} 祖先对象数组且不含当前 task_ref，inputs 必须为引用字符串数组（可为空数组，表示无输入物）；lineage 至少含一条父任务记录，末项 task_ref 必须等于 parent_task，祖先不得重复，hop 须从 0 起按位置递增；clarify 必须携带 target_event {id, hash}（§7.2），其 payload.reason 仅在 §9.3 unsupported_kind 回执中允许取值 unsupported_kind；escalate 的 mandatory 必须为布尔值、evidence 必须为数组或对象；resume 的 resolved_causes 必须为数组；counter 的 terms 必须为对象；畸形 artifacts 返回结构化错误而不抛异常；amount/budget 为 none 或闭合 {amount,currency}（金额无前导零、币种为三位大写字母、禁止额外字段）；有资金支出的动作一律按 §9.2 升档，approve.target_event 绑定该请求事件；clarify 允许 §9.3 的 unsupported_kind 回执字段；payload 允许公共扩展 body_segments（§7.2/§12）；带 stub 签名但缺少载荷的 accept 会被拒绝，任务保持 proposed。示例审批门闸只支持 `mode: interactive` 的逐次审批卡片，`mode: standing` 一律拒绝（`STANDING_NOT_SUPPORTED`），因为示例不校验常设授权令牌。
- adapter.ts 产出的是**候选信封**：A2A 映射可由调用方通过 `context` 提供网关掌握的协议上下文（target_event、question、pause_until、reason_code、evidence、mandatory）；只有候选通过示例校验器时才返回 clarify/deliver/escalate，否则（含未提供上下文时）退回无效力的 progress 观察。input-required 的 clarify 候选同样必须由 context 提供 target_event，且不携带未登记的 reason。适配器不把运行时元数据 a2a_handle 写入承重 payload；候选仍为 peer 提议，效力由网关判定。模型提议的任何非讨论类 act 无法构成有效承重消息时，一律降级为无效力的 inform。示例校验器只把已登记的讨论标签 chat/inform/progress/subscribe/unsubscribe 视为讨论类；task.amend、effect.*、governance.* 等已登记但示例未实现的承重 act、未登记 act 与未登记的 sys.* 后缀一律按效力消息拒绝，不会走讨论类弱校验路径。
- 示例审批门闸在登记时深拷贝并封存审批对象与消费状态，getCard 只返回副本；approve 必须匹配登记时的 thread_id 与 request_intent_hash（target_event.hash），且 schema_version 必须与封存对象相同。审批通过后，若 action_type 为 send/pay、irreversibility 为 irreversible 或 costly-reversible，或 constraints 标明跨信任域委托，示例不具备 L3 能力，因此记录批准、消费卡片，并返回 MANDATORY_ESCALATE_L3_REQUIRED，不返回 authorization_grant。对其余非 §9.2 动作，示例返回 ok 与 effect=card_ack，表示卡片已作为演示确认被消费；Core-L2 不含有效 approve（§8.2 / §17.4），这不是 authorization_grant，也不等于 §14.1 的能力令牌验链。示例门闸**不**实现 standing token 密码学校验、完整 intent 投影哈希复算或定序裁决——这些属于生产网关职责。
- 生产实现必须按 §7.4 与附录 B / schemas/ 向量验签，并按 §13 执行审批哈希绑定、单次消费与过期。

运行（Node.js 22+）：

```bash
cd examples
npm test
npm run demo
```

## 附录 H. 文档历史（摘要）

| 版本 | 要点 |
|---|---|
| v3.1 | 域内协作 profile 主体；事件链状态；人类在环；能力令牌 |
| v3.2 | 标准握手、契约模板、名片匹配、FastJoin；配套 schema/向量 |
| v3.3 | 保留 v3.2 规范性全文；补充实现者 JSON 示例、讨论/任务分离、审批卡片明示、模型适配器、中文示意图与 TypeScript 示例包；状态仍为设计提案 |
| v3.4 | 以 v3.3 为底合入 2026-12-24 异构评审 9 项修订：新增 §19 节奏层（可观察义务与实现建议分离、`expired` 定序者独占）、`deliver.caveats[]` 四枚举机器形态与未声明偏差双轨分流、§5.3/§5.5/§10.5 模型谱系策略（案 A）、附录 A 术语、附录 B 第 27–29 项与附录 D K-IM/18.5ms 实证边界 |
