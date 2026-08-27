# Agent Note: Web 工具行中可展开的 bash 终端卡片

Status: implemented

[English](2026-08-27-bash-terminal-card-display.md) | 中文

## 问题

Web 对话里 keyed 的 `bash` 工具行折叠后只有一行摘要；展开后的终端卡片会用省略号截断长命令，对超长输出会把每一行都渲染进 DOM，而且除了终端自带的退出码 pill 之外，没有可读的耗时或完成状态。因此长 `bash` 命令没有完整的输入视图，巨量输出可能占据消息流，读者不离开对话就无法知道一次调用花了多久。

## 决策

`BashRow`（`packages/client/ui-tool/src/client/tool/toolviews/bash-sample.tsx`）现在展开为一个终端风格的卡片，并展示以下信息：

- 整行摘要仍然是展开开关；已结束调用的墙钟耗时（`tool/result` 时间减去配对的 `tool/call` 时间）也会显示在折叠行中、位于会被省略的命令摘要之外。
- `TerminalBlock` 对命令启用软换行（`white-space: pre-wrap; overflow-wrap: anywhere`），完整命令在 banner 的纵向滚动内可见，不再被省略号截断。这是共享原语的行为，因此所有终端卡片都受益。
- 输出以 `BASH_TERMINAL_MAX_LINES = 200` 挂载。不超过上限的结果完整渲染；更大的结果先显示有界的头尾切片，并保留 TerminalBlock 已有的“展开其余”控件，全量 DOM 需要用户显式展开。输出滚动区从 224px 提高到 320px。
- 卡片下方的 meta 行显示可读状态（运行中 / 失败 / 已停止 / 已完成）和本地化耗时。
- 完整记录参数放在原生 `details` 折叠块中，标签为 `bash.input`，使用与 IN/OUT 回退一致的 pre-wrap + 有界滚动处理。
- 执行错误时的通用 IN/OUT 回退保持原有行为，并获得相同的状态/耗时 meta 行。

本地化文案沿用 `duration.*` 键，并新增两个 conversation 键：`bash.duration`（`用时 {duration}` / `Ran {duration}`）和 `bash.input`（`完整输入` / `Full input`）。

## 考虑过的替代方案

- **保留 `maxLines={Infinity}`，只提高 CSS 最大高度。**用户可以滚动，但超长输出的每一行都会立即解析并挂载；有限上限加显式展开让病态输出变成按需渲染。
- **在 `tool.call.toolview` 之外另建一个社区插件。**已随产品发布的 keyed `bash` 注册者已经占用该 seat；第二个插件会遮蔽它，并分叉 bash 行的交互模型。
- **把完整参数作为常开的 JSON 区块渲染。**完整输入无需再点一次即可见，但它会重复终端命令并让普通卡片变高；`details` 折叠块在不挤占终端空间的前提下保留完整数据。
- **只在展开时显示耗时。**折叠行已经有状态点；在折叠行也显示耗时，让扫读时无需展开即可看到时间。

## 后果

长 bash 命令在终端 banner 内完整可读；超长输出不再在聊天行中无界挂载 DOM：超过 200 行的结果先折叠为头尾切片，仅在用户请求时展开。bash 调用现在在折叠行和展开行都显示可读状态与耗时。共享的 `TerminalBlock` 命令换行改动也修复了 `terminal_send`、持久化 bash/pwsh 以及任何第三方终端 presenter 的同类截断问题。

行为由 `packages/client/ui-tool/tests/terminal-card.client.spec.tsx` 固定（耗时/状态 meta、205 行的头尾上限、完整参数折叠块），并由既有的聚焦客户端测试套件覆盖。没有模型可见文本、会话事件或线格式变化。
