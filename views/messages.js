/**
 * Trajectory — message tables (zh-CN / en).
 *
 * The host does not localize plugin-owned UI: `manifest.i18n` only covers
 * name / description / safetyNotes, and the docked view draws itself. So every
 * user-visible string in this panel lives here, in both languages, and
 * trajectory.js picks one at runtime from `app.getAppearance().locale`.
 *
 * Rules:
 *   - Keys are `domain.meaning`, never the Chinese sentence.
 *   - Both tables carry the SAME key set. A missing key falls back to zh-CN,
 *     then to the key itself (so a typo is visible, not silent).
 *   - `{name}` placeholders are interpolated by `t(key, vars)`.
 *   - English needs plurals; zh-CN does not. `tn(key, n, vars)` picks
 *     `<key>_one` / `<key>_other` when they exist, otherwise `<key>`.
 */
globalThis.TrajectoryMessages = {
  "zh-CN": {
    // ---------------------------------------------------------------- chrome
    "app.title": "Trajectory 会话轨迹",
    "app.heading": "Trajectory 会话轨迹",
    "filter.placeholder": "过滤记录…",
    "filter.label": "过滤记录",
    "inspector.label": "检查器",
    "inspector.empty": "选择一条记录查看详情。",

    // ----------------------------------------------------------- diagnostics
    "diag.scriptError": "脚本错误",
    "diag.rejection": "未处理的 Promise 拒绝",
    "diag.loading": "正在读取当前会话…",
    "diag.noBridge": "桥不可用",
    "diag.noBridgeDetail": "window.pluginBridge 不存在",
    "diag.noInvokeDetail": "pluginBridge.invoke 不是函数",
    "diag.invokeUnavailable": "pluginBridge.invoke 不可用",
    "diag.channelTimeout": "通道 {channel} 超时 {ms}ms（插件进程未响应 onPanelInvoke？）",
    "diag.timeout": "{label} 超时",

    // ---------------------------------------------------------------- status
    "status.projecting": "正在投影会话…",
    "status.loading": "载入中…",
    "status.projectFailed": "投影失败：{message}",
    "status.noMessages": "这个会话没有消息。",
    "status.noSession": "没有正在查看的会话。打开一个对话后这里会显示它的轨迹。",
    "status.unnamed": "(未命名会话)",

    // -------------------------------------------------------------- identity
    "identity.messages": "{n} 条",

    // ----------------------------------------------------------------- facts
    "facts.records": "{n} 条记录",
    "facts.tools": "{n} 次工具调用",
    "facts.turns": "{n} 个轮次",
    "facts.input": "输入 {n} tok",
    "facts.output": "输出 {n} tok",
    "facts.toolDuration": "工具耗时 {value}",
    "facts.prompts": "{n} 份 prompt 快照",
    "facts.compactions": "{n} 次压缩",
    "count.total": " (共 {n})",

    // ----------------------------------------------------------------- pager
    "pager.label": "第 {page} / {pages} 页 · 记录 {from}–{to}",
    "pager.first": "首页",
    "pager.prev": "上一页",
    "pager.next": "下一页",
    "pager.last": "末页",
    "pager.firstTitle": "跳到第一页",
    "pager.prevTitle": "上一页",
    "pager.nextTitle": "下一页",
    "pager.lastTitle": "跳到最后一页",

    // ----------------------------------------------------------------- kinds
    "kind.user": "用户",
    "kind.assistant": "模型",
    "kind.tool": "工具",
    "kind.system": "系统",
    "kind.compacted": "压缩",

    // -------------------------------------------------------------- timeline
    "lane.user": "输入",
    "lane.assistant": "模型",
    "lane.tool": "工具",
    "group.tooltip": "{label} · 累计 {total} · {start} → {end}（点击展开明细）",
    "group.tooltipSingle": "{label} · {total} · {start} → {end}",
    "group.meta": "累计 {total} · {start} → {end}",
    "group.collapse": "收起",
    "timeline.note": "时间跨度 {span}{concurrency}；工具轨道按真实起止绘制，点方块跳到对应记录。",
    "timeline.concurrency": " · 峰值 {peak} 个并发",

    // ------------------------------------------------------------- inspector
    "inspector.record": "记录",
    "field.index": "序号",
    "field.type": "类型",
    "field.time": "时间",
    "field.turn": "轮次",
    "field.recordId": "记录 id",
    "inspector.toolCall": "工具调用",
    "field.name": "名称",
    "field.status": "状态",
    "field.duration": "耗时",
    "inspector.args": "入参",
    "inspector.result": "出参",
    "inspector.messageUsage": "本条消息用量",
    "field.response": "响应耗时",
    "field.model": "模型",
    "usage.input": "输入",
    "usage.output": "输出",
    "usage.cacheRead": "缓存读",
    "usage.cacheWrite": "缓存写",
    "usage.reasoning": "推理",
    "unit.tok": "{n} tok",
    "inspector.thinking": "思考",
    "inspector.error": "错误",
    "inspector.content": "内容",
    "inspector.emptyContent": "(空)",
    "inspector.contentTruncated": "宿主按 contentLimit 截断了这条内容。",
    "inspector.turnUsage": "所属轮次用量",
    "inspector.turnMissing": "找不到匹配的轮次记录（usage 可能未覆盖该时间窗）。",
    "inspector.prompt": "Prompt 解剖",
    "field.snapshot": "快照",
    "field.length": "长度",
    "field.chars": "{n} 字符",
    "inspector.section": "{label} · {n} 字符",

    // ----------------------------------------------------------------- notes
    "note.usageTruncated": "usage 只覆盖了最新的 {turns} 个轮次，更早的轮次没有逐轮计数。",
    "note.usageUnavailable": "usage 不可用：{message}",
    "note.fileUnreadable": "会话文件读取失败：{message}",
    "note.truncated": "会话超过设置的上限（{max} 条），只投影了最早的 {kept} 条。",
    "note.detailUnavailable": "会话文件不可读：逐条耗时与 prompt 解剖不可用，仅显示逐轮统计。",
  },

  en: {
    // ---------------------------------------------------------------- chrome
    "app.title": "Trajectory",
    "app.heading": "Trajectory",
    "filter.placeholder": "Filter records…",
    "filter.label": "Filter records",
    "inspector.label": "Inspector",
    "inspector.empty": "Select a record to inspect it.",

    // ----------------------------------------------------------- diagnostics
    "diag.scriptError": "Script error",
    "diag.rejection": "Unhandled promise rejection",
    "diag.loading": "Reading the current session…",
    "diag.noBridge": "Bridge unavailable",
    "diag.noBridgeDetail": "window.pluginBridge is missing",
    "diag.noInvokeDetail": "pluginBridge.invoke is not a function",
    "diag.invokeUnavailable": "pluginBridge.invoke is unavailable",
    "diag.channelTimeout": "Channel {channel} timed out after {ms}ms (the plugin process did not answer onPanelInvoke)",
    "diag.timeout": "{label} timed out",

    // ---------------------------------------------------------------- status
    "status.projecting": "Projecting the session…",
    "status.loading": "Loading…",
    "status.projectFailed": "Projection failed: {message}",
    "status.noMessages": "This session has no messages.",
    "status.noSession": "No session in view. Open a conversation to see its trajectory.",
    "status.unnamed": "(untitled session)",

    // -------------------------------------------------------------- identity
    "identity.messages": "{n} messages",
    "identity.messages_one": "{n} message",

    // ----------------------------------------------------------------- facts
    "facts.records": "{n} records",
    "facts.records_one": "{n} record",
    "facts.tools": "{n} tool calls",
    "facts.tools_one": "{n} tool call",
    "facts.turns": "{n} turns",
    "facts.turns_one": "{n} turn",
    "facts.input": "{n} input tok",
    "facts.output": "{n} output tok",
    "facts.toolDuration": "tool time {value}",
    "facts.prompts": "{n} prompt snapshots",
    "facts.prompts_one": "{n} prompt snapshot",
    "facts.compactions": "{n} compactions",
    "facts.compactions_one": "{n} compaction",
    "count.total": " (of {n})",

    // ----------------------------------------------------------------- pager
    "pager.label": "Page {page} of {pages} · records {from}–{to}",
    "pager.first": "First",
    "pager.prev": "Previous",
    "pager.next": "Next",
    "pager.last": "Last",
    "pager.firstTitle": "Go to the first page",
    "pager.prevTitle": "Previous page",
    "pager.nextTitle": "Next page",
    "pager.lastTitle": "Go to the last page",

    // ----------------------------------------------------------------- kinds
    "kind.user": "user",
    "kind.assistant": "model",
    "kind.tool": "tool",
    "kind.system": "system",
    "kind.compacted": "compact",

    // -------------------------------------------------------------- timeline
    "lane.user": "user",
    "lane.assistant": "model",
    "lane.tool": "tools",
    "group.tooltip": "{label} · {total} total · {start} → {end} (click to expand)",
    "group.tooltipSingle": "{label} · {total} · {start} → {end}",
    "group.meta": "{total} total · {start} → {end}",
    "group.collapse": "Collapse",
    "timeline.note": "Span {span}{concurrency}; tool lanes use real start and end times — click a block to jump to its record.",
    "timeline.concurrency": " · peak {peak} concurrent",

    // ------------------------------------------------------------- inspector
    "inspector.record": "Record",
    "field.index": "#",
    "field.type": "Type",
    "field.time": "Time",
    "field.turn": "Turn",
    "field.recordId": "Record id",
    "inspector.toolCall": "Tool call",
    "field.name": "Name",
    "field.status": "Status",
    "field.duration": "Duration",
    "inspector.args": "Arguments",
    "inspector.result": "Result",
    "inspector.messageUsage": "Message usage",
    "field.response": "Response time",
    "field.model": "Model",
    "usage.input": "input",
    "usage.output": "output",
    "usage.cacheRead": "cache read",
    "usage.cacheWrite": "cache write",
    "usage.reasoning": "reasoning",
    "unit.tok": "{n} tok",
    "inspector.thinking": "Thinking",
    "inspector.error": "Error",
    "inspector.content": "Content",
    "inspector.emptyContent": "(empty)",
    "inspector.contentTruncated": "The host truncated this content at contentLimit.",
    "inspector.turnUsage": "Turn usage",
    "inspector.turnMissing": "No matching turn record (usage may not cover this time window).",
    "inspector.prompt": "Prompt anatomy",
    "field.snapshot": "Snapshot",
    "field.length": "Length",
    "field.chars": "{n} chars",
    "inspector.section": "{label} · {n} chars",

    // ----------------------------------------------------------------- notes
    "note.usageTruncated": "usage covers only the newest {turns} turns; earlier turns have no per-turn counters.",
    "note.usageUnavailable": "usage unavailable: {message}",
    "note.fileUnreadable": "session file unreadable: {message}",
    "note.truncated": "The session exceeds the configured limit ({max}); only the oldest {kept} messages were projected.",
    "note.detailUnavailable": "The session file is unreadable: per-message timing and prompt anatomy are unavailable; only per-turn counters are shown.",
  },
};
