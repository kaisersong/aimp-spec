# AIMP v3.3 对抗性评审与处置摘要（脱敏）

本文件是评审记录的脱敏摘要，用于随交付包分发。原始评审会话日志、评审简报与运行时状态文件不随本包分发。

评审方：两个相互独立的评审代理（下称评审方 A、评审方 B），均以只读方式评审。

## 轮次与主要发现及处置

| 轮次 | 主要发现 | 处置 |
|---|---|---|
| 1–3 | 审批表述冲突、示例字段、门闸绑定、打包混入工具目录 | 已修 |
| 4 | 运行时状态目录与原始日志 | 分发包排除原始日志，review/ 仅保留本摘要 |
| 5–8 | 无签名效力消息、L3 演示、空载荷 accept、卡片确认呈现、门闸封存、投影可变 | 已修 |
| 9 | 图 5 审批消费时序与 Core-L2 分流 | 已修 |
| 10 | 图 5 的 Core-L2 分支未画出 §11 副作用登记 | 已修 |
| 11 | 评审方 A：无阻塞项。评审方 B：示例强制 accept 携带未登记字段 activation | 已修：activation 移出 payload，携带该字段的 accept 被拒绝；激活分支改为投影器的独立输入 verdict.activation（定序裁决），缺省时 principal 直接生效、peer 只能成为 pending_activation 候选；附录 G 同步 |
| 12 | 评审方 A：无阻塞项。评审方 B：审批示例仍使用未登记的 payload.request_id；示例允许不满足必填结构的事件（缺少 target_event 的 accept、缺少登记字段的 sys.epoch、缺少 artifacts 的 deliver{draft:false}、缺少 approval_object 的 deliver{draft:true}）推动状态迁移 | 已修：approve 只通过 target_event 绑定审批请求，payload 携带 request_id 被拒绝；校验器增加上述最低结构检查；投影器不再从 accept payload 读取 assignee；正向夹具、演示与测试补齐登记结构，并新增相应的拒绝测试；附录 G 同步 |
| 13 | 评审方 A：无阻塞项。评审方 B：示例允许缺少登记字段的 sys.activated 使 pending_activation 生效；Core-L2 示例允许 sys.settled 进入 settled；非布尔 draft 可绕过交付结构检查 | 已修：sys.activated 校验登记 kind、must_understand 及 accept_hash、terms_hash、contract_hash、receipt_proof；Core-L2 示例一律拒绝 sys.settled；draft 必须为布尔值且只有 draft === false 推动交付；补齐 delegate 的 target_event 检查与初始负责人记录；新增反向测试；正文与 README 中未随包脚本引用及 review/ 描述改为准确说明；附录 G 同步 |
| 14 | 评审方 A：无阻塞项。评审方 B：缺少 target_event 的系统效力事件（sys.epoch / sys.activated）及 escalate/resume 仍可推动迁移；必填业务字段可用 null 占位仍触发激活 | 已修：targetRequired 扩至 sys.epoch、sys.activated、escalate、resume、delegate；登记字段检查拒绝 null，字符串类字段须非空；正向夹具补齐 target_event；新增反向测试；附录 G 同步 |
| 15 | 评审方 A：无阻塞项，建议修非阻塞项（exp 时效、中文禁词等）。评审方 B：未登记 payload 字段可篡改条款哈希；非数组 findings 仍可使 review 进入 accepted | 已修：效力事件 payload 闭合字段白名单；投影器仅在登记条款事件上更新 terms_hash；findings 必须为数组；L2+ 校验 exp 未过期（可注入时钟）；中文禁词入文本审批拒绝模式；sys.activated 须 system:// 产生；新增反向测试；附录 G 同步 |
| 16 | 评审方 A：无阻塞项。评审方 B：投影器按当前时钟重判历史 exp 破坏确定性；非定序者 sys.epoch 仍可进入 working | 已修：apply() 对已定序事件不再重判 exp（准入仍检查）；sys.epoch / sys.lease_renewed / sys.activated 统一要求 system:// 来源；新增重放一致性与拒绝自报 epoch 测试；附录 G 同步 |
| 17 | 评审方 A：无阻塞项。评审方 B：系统事件来源检查可被非字符串 from 绕过；审批请求 aimp.approval-request@1 缺少 §8.2 完整登记与寻址定义 | 已修：from 必须为非空字符串；定序者事件要求 from 为 system:// 前缀（类型错误亦拒）；§8.1/§8.2 登记 approval-request；§7.6.3 增加请求/批准配对 JSON；§13.4 明确 approve.target_event 只绑定 approval-request；示例与测试同步；附录 G 同步 |
| 18 | 评审方 A：无阻塞项。评审方 B：approval-request 未落实对象一致性（空对象/错哈希/风险字段矛盾）；§8.2 闭合字段与 §9.3 unsupported_kind 回执及 §7.2 body_segments 冲突 | 已修：approval-request 校验完整对象、复算 normalized_hash、外层与对象风险字段/task_ref/schema 一致、要求 target_event 与有效 exp；clarify 登记 unsupported_kind 回执字段；payload 允许公共扩展 body_segments；新增反向测试；附录 G 与 §8.2 同步 |
| 19 | 评审方 A：无阻塞项。评审方 B：approval_object 结构校验可绕过（非数组 target 等）；amount/budget 字符串化错误且有资金 execute 未升档 | 已修：审批对象先做闭合 Schema 再比字段与哈希；amount/budget 支持 none|{amount,currency}；有资金支出一律 L3 升档；新增反向测试；附录 G 同步 |
| 20 | 评审方 A：无阻塞项。评审方 B：金额对象未落实 Schema（前导零、币种格式、额外字段） | 已修：isMoneyAmount 按 Schema 拒绝前导零、非三位大写币种与额外字段；新增三类反向测试；附录 G 同步 |
| 21 | 评审方 A：无阻塞项。评审方 B：无有效交付物的 deliver 仍可进入 delivered；草稿 approval_object 未做完整结构校验 | 已修：抽取共用审批对象校验；deliver{draft:false} 校验 artifact ref/version/sha256；deliver{draft:true} 复用完整对象校验；金额比较改为逐字段；新增反向测试；附录 G 同步 |
| 22 | 评审方 A：无阻塞项。评审方 B：A2A 适配器生成的 clarify/deliver/escalate 候选无法通过自身校验器（缺登记字段、携带 a2a_handle）；acceptance 与 lineage 可用错误类型占位并推动任务创建 | 已修：A2A 适配器接受网关上下文，候选仅在通过示例校验器时返回，否则退回无效力 progress；不再写入 a2a_handle；模型提议降级改为无效力 inform；acceptance、lineage、inputs、mandatory、evidence、resolved_causes、terms、claim 校验声明结构；畸形 artifacts 返回结构化错误；新增反向测试；附录 G 与 §13.6 措辞澄清同步 |
| 23 | 评审方 A：无阻塞项。评审方 B：A2A input-required 的 clarify 候选可缺少 target_event 并携带未登记的 reason；空 lineage 或末项不等于 parent_task 的 lineage 仍可创建子任务 | 已修：clarify 必须携带 target_event {id, hash}，payload.reason 仅允许 §9.3 的 unsupported_kind；A2A clarify 候选须由 context 提供 target_event，不再写入 reason；lineage 至少一条、末项须为 parent_task、祖先不重复、hop 按位置递增；模型提议的任何非讨论类无效候选统一降级为 inform；新增反向测试；附录 G 同步 |
| 24 | 评审方 A：HTML 的 §8.2 clarify 行缺少 MD 中的“unsupported_kind 回执本身不迁移状态”。评审方 B：§18 第 14 步在 accepted 后返回 mandatory escalate 与 §10.1 第 17 行的 escalate 适用状态不一致，L3 发送分支未写出独立 approval-request；task.amend、effect.register 等已登记承重 act 被归为讨论类，模型候选可未经校验原样返回 | 已修：HTML 补齐该子句；§18 第 14 步澄清该升级作为带证据记录登记、根任务保持 accepted，L3 分支补全 deliver{draft:true} → approval-request → approve → sys.action_epoch → effect.register → effect.update 链；只有讨论标签走弱校验，未实现或未登记的承重 act 与未登记 sys.* 后缀一律拒绝；新增反向测试；附录 G 同步 |

## 共识状态

截至第 24 轮，两个评审方尚未同时对同一清理后的分发包投票 ACCEPT_AS_IS。后续轮次由两个评审方独立复核；在双方都对同一分发包投票 ACCEPT_AS_IS 之前，不声称已达成共识。

## 已知限制

- 示例签名为 stub，不是真实 Ed25519，也未实现完整 RFC 8785 JCS。
- 示例不复算完整 intent 投影哈希，不实现定序与效力裁决；verdict.activation 由调用方代表定序裁决传入。
- 示例审批门闸只支持 interactive；card_ack 不是协议有效 approve。
- 本规范仍为设计提案，未经生产部署验证。
