
"use strict";

// --- diagnostics: any silent failure must become visible in the panel ------
(function () {
  const show = (label, detail) => {
    const host = document.getElementById("main-status");
    if (!host) return;
    host.hidden = false;
    host.className = "empty status-error";
    host.textContent = label + ": " + detail;
  };
  window.addEventListener("error", (event) =>
    show("脚本错误", (event.message || "unknown") + " @" + (event.filename || "?") + ":" + (event.lineno || 0)),
  );
  window.addEventListener("unhandledrejection", (event) =>
    show("未处理的 Promise 拒绝", String((event.reason && event.reason.message) || event.reason)),
  );
  const host = document.getElementById("main-status");
  if (host) {
    host.hidden = false;
    host.className = "empty";
    host.textContent = "正在请求会话列表…";
  }
  if (!window.pluginBridge) show("桥不可用", "window.pluginBridge 不存在");
  else if (typeof window.pluginBridge.invoke !== "function") show("桥不可用", "pluginBridge.invoke 不是函数");
})();

      const DEFAULT_PAGE_SIZE = 250;
      const ROW_HEIGHT = 30;
      const OVERSCAN = 8;
      const KIND_LABEL = {
        user: "user",
        assistant: "model",
        tool: "tool",
        system: "system",
        compacted: "compact",
      };

      const bridge = window.pluginBridge;
      const INVOKE_TIMEOUT_MS = 8000;
      const invoke = (channel, payload) => {
        if (!window.pluginBridge || typeof window.pluginBridge.invoke !== "function") {
          return Promise.reject(new Error("pluginBridge.invoke 不可用"));
        }
        const call = Promise.resolve().then(() => window.pluginBridge.invoke(channel, payload));
        const timeout = new Promise((_, reject) =>
          setTimeout(() => reject(new Error("通道 " + channel + " 超时 " + INVOKE_TIMEOUT_MS + "ms（插件进程未响应 onPanelInvoke？）")), INVOKE_TIMEOUT_MS),
        );
        return Promise.race([call, timeout]);
      };

      const el = (id) => document.getElementById(id);
      const app = el("app");
      const rowsHost = el("rows");
      const rowsSpacer = el("rows-spacer");
      const timelineHost = el("timeline");
      const mainStatus = el("main-status");
      const inspector = el("inspector");
      const filterInput = el("filter");

      // One conversation per view. `activeSessionId` is the only session this
      const sessionIdentity = el("session-identity");
      // page will ever project; there is no cross-session list.
      const state = {
        activeSessionId: null,
        snapshot: null,
        filter: "",
        matched: [],
        filtered: [],
        page: 0,
        pageCount: 1,
        pageRange: [0, 0],
        groups: [],
        expandedGroup: null,
        selectedRecordId: null,
        renderedRange: [-1, -1],
        stamp: null,
      };

      // ---------------------------------------------------------------- theme
      const applyAppearance = (appearance) => {
        const base = appearance?.base;
        document.documentElement.dataset.base =
          base === "light" || base === "dark"
            ? base
            : window.matchMedia("(prefers-color-scheme: light)").matches
              ? "light"
              : "dark";
      };
      bridge?.on?.("appearance:changed", applyAppearance);
      bridge?.invoke?.("app.getAppearance").then(applyAppearance).catch(() => applyAppearance(null));

      // ----------------------------------------------------------- responsive
      const applyWidth = () => {
        app.classList.toggle("narrow", app.clientWidth < 900);
        renderRows(true);
      };
      new ResizeObserver(applyWidth).observe(app);

      // -------------------------------------------------------- view subject
      // A docked view receives the session the user is looking at as `location`
      // through the entry URL (?piViewOpen=) and live `view:open` pushes. Every
      // other entry point simply starts on the session list.
      function readLocation() {
        // The shell writes the subject as a PLAIN string: viewEntryUrl() does
        // url.searchParams.set("piViewOpen", location) with no JSON encoding.
        try {
          const raw = new URLSearchParams(window.location.search).get("piViewOpen");
          if (raw === null) return undefined;
          const value = raw.trim();
          if (value === "") return undefined;
          // Tolerate a JSON-encoded subject from any other entry point.
          if (value.startsWith("{") || value.startsWith('"')) {
            try {
              const parsed = JSON.parse(value);
              if (typeof parsed === "string") return parsed.trim() || undefined;
              if (typeof parsed?.sessionId === "string") return parsed.sessionId.trim() || undefined;
              if (typeof parsed?.location === "string") return parsed.location.trim() || undefined;
            } catch {
              // fall through and use the raw string
            }
          }
          return value;
        } catch {
          return undefined;
        }
      }

      // ------------------------------------------------------------- helpers
      function fmtTime(value) {
        if (!value) return "";
        const date = new Date(value);
        if (Number.isNaN(date.getTime())) return "";
        return date.toLocaleTimeString([], { hour12: false });
      }
      function fmtDateTime(value) {
        if (!value) return "";
        const date = new Date(value);
        if (Number.isNaN(date.getTime())) return "";
        return date.toLocaleString([], { hour12: false });
      }
      function fmtDuration(ms) {
        if (!Number.isFinite(ms) || ms <= 0) return "—";
        if (ms < 1000) return `${Math.round(ms)}ms`;
        if (ms < 60000) return `${(ms / 1000).toFixed(1)}s`;
        const minutes = Math.floor(ms / 60000);
        const seconds = Math.round((ms % 60000) / 1000);
        return `${minutes}m${String(seconds).padStart(2, "0")}s`;
      }
      function fmtNumber(value) {
        return typeof value === "number" && Number.isFinite(value) ? value.toLocaleString() : "—";
      }
      function node(tag, props = {}, children = []) {
        const element = document.createElement(tag);
        for (const [key, value] of Object.entries(props)) {
          if (key === "class") element.className = value;
          else if (key === "text") element.textContent = value;
          else if (key.startsWith("on")) element.addEventListener(key.slice(2).toLowerCase(), value);
          else if (value !== undefined && value !== null) element.setAttribute(key, value);
        }
        for (const child of [].concat(children)) {
          if (child !== undefined && child !== null) element.append(child);
        }
        return element;
      }

      // --------------------------------------------------------- current session
      // There is deliberately no session picker: this view projects exactly one
      // conversation — the one the user is looking at.
      // The header line IS the identity: one title, one subtitle. No second copy.
      function renderIdentity() {
        const snapshot = state.snapshot;
        if (snapshot === null) return;
        const where = snapshot.header.projectPath;
        el("title").textContent = snapshot.header.title || snapshot.header.sessionId || "(未命名会话)";
        sessionIdentity.textContent = `${fmtNumber(snapshot.header.messageCount)} 条 · ${
          snapshot.header.originKind || "—"
        }${typeof where === "string" && where !== "" ? ` · ${where}` : ""}`;
      }

      // ------------------------------------------------------------- snapshot
      async function openSession(sessionId, options) {
        const quiet = options?.quiet === true;
        // Early-return only for an explicit user re-open. A refresh (quiet) must
        // always re-project, otherwise turnEnded and the stamp poll do nothing.
        if (!quiet && state.activeSessionId === sessionId && state.snapshot) return;
        const switching = state.activeSessionId !== sessionId;
        if (switching) {
          state.activeSessionId = sessionId;
          state.selectedRecordId = null;
          state.filter = "";
          state.page = 0;
          state.expandedGroup = null;
          filterInput.value = "";
        }
        if (!quiet) {
          el("session-identity").replaceChildren();
          mainStatus.hidden = false;
          mainStatus.className = "empty";
          mainStatus.textContent = "正在投影会话…";
          rowsSpacer.replaceChildren();
          timelineHost.replaceChildren();
          el("count").textContent = "";
          el("title").textContent = "载入中…";
          el("facts").textContent = "";
          el("notes").replaceChildren();
          renderInspector();
        }
        try {
          const snapshot = await invoke("traj.snapshot", { sessionId });
          state.snapshot = snapshot;
          state.stamp = snapshot.stamp ?? null;
          applySnapshotMeta(snapshot);
          renderIdentity();
          recompute();
        } catch (error) {
          if (quiet) return;
          state.snapshot = null;
          mainStatus.className = "empty status-error";
          mainStatus.textContent = `投影失败：${error?.message ?? error}`;
        }
      }

      // --------------------------------------------------------------- refresh
      //
      // Refresh policy, in order of authority:
      //
      //   1. `session:turnEnded` — the shell broadcasts it to every loaded view
      //      with { sessionId, turnId, reason }. One turn settles at a time, so
      //      this is the precise moment the ledger gained its new rows.
      //   2. `session:activated` — the user moved to another conversation.
      //   3. A guarded fallback while this tab is visible and idle: stat the
      //      session file (`traj.stamp`, no parse) and re-project only when size
      //      or mtime moved. Covers mid-turn streaming and a missed event without
      //      repainting anything when nothing changed.
      //
      // 800ms probe, but it only costs a `stat`: a re-projection happens solely
      // when the session file actually grew. pi appends a line per settled message
      // or tool call, so this tracks the agent as it works, without repainting
      // anything while nothing is being written.
      const POLL_INTERVAL_MS = 800;
      const IDLE_AFTER_INPUT_MS = 1500;
      let pollTimer = null;
      let lastInteractionAt = 0;

      function noteInteraction() {
        lastInteractionAt = Date.now();
      }

      function isVisible() {
        return document.visibilityState !== "hidden";
      }

      async function refreshIfChanged() {
        const sessionId = state.activeSessionId;
        if (sessionId === null || !isVisible()) return;
        try {
          const result = await invoke("traj.stamp", { sessionId });
          const next = result?.stamp ?? null;
          if (next === null) return;
          const previous = state.stamp;
          const changed =
            previous === null ||
            previous === undefined ||
            previous.size !== next.size ||
            previous.mtimeMs !== next.mtimeMs;
          if (!changed) return;
          await openSession(sessionId, { quiet: true });
        } catch {
          // A probe failure must never disturb what is already on screen.
        }
      }

      function startPolling() {
        if (pollTimer !== null) return;
        pollTimer = setInterval(() => {
          if (!isVisible()) return;
          if (Date.now() - lastInteractionAt < IDLE_AFTER_INPUT_MS) return;
          void refreshIfChanged();
        }, POLL_INTERVAL_MS);
      }

      function stopPolling() {
        if (pollTimer === null) return;
        clearInterval(pollTimer);
        pollTimer = null;
      }

      document.addEventListener("visibilitychange", () => {
        if (!isVisible()) return;
        noteInteraction();
        void refreshIfChanged();
      });
      for (const eventName of ["wheel", "keydown", "pointerdown", "input"]) {
        document.addEventListener(eventName, noteInteraction, { passive: true });
      }

      function applySnapshotMeta(snapshot) {
        // Title + identity are rendered once by renderIdentity(); this function
        // only renders the aggregate facts, so the title cannot appear twice.
        const facts = [
          `${fmtNumber(snapshot.totals.records)} 条记录`,
          `${fmtNumber(snapshot.totals.tools)} 次工具调用`,
          `${fmtNumber(snapshot.totals.turns)} 个轮次`,
        ];
        if (snapshot.totals.turns > 0) {
          facts.push(`输入 ${fmtNumber(snapshot.totals.usage.input)} tok`);
          facts.push(`输出 ${fmtNumber(snapshot.totals.usage.output)} tok`);
        }
        if (snapshot.totals.toolDurationMs > 0) {
          facts.push(`工具耗时 ${fmtDuration(snapshot.totals.toolDurationMs)}`);
        }
        if (snapshot.totals.prompts > 0) {
          facts.push(`${fmtNumber(snapshot.totals.prompts)} 份 prompt 快照`);
        }
        if (snapshot.totals.compactions > 0) {
          facts.push(`${fmtNumber(snapshot.totals.compactions)} 次压缩`);
        }
        el("facts").textContent = facts.join(" · ");
        mainStatus.hidden = snapshot.records.length > 0;
        if (snapshot.records.length === 0) {
          mainStatus.className = "empty";
          mainStatus.textContent = "这个会话没有消息。";
        }
        const notesHost = el("notes");
        const notes = [];
        if (Array.isArray(snapshot.notes)) notes.push(...snapshot.notes);
        if (snapshot.truncated === true) {
          notes.push(
            `只读到会话的前 ${fmtNumber(snapshot.totals.records)} 条消息（paging 上限）；调高设置里的 pageSize 可以读更多。`,
          );
        }
        notesHost.replaceChildren(
          ...notes.map((text) => node("div", { class: "note", text })),
        );
      }

      // ------------------------------------------------------------- filtering
      function recompute() {
        const snapshot = state.snapshot;
        if (!snapshot) return;
        const needle = state.filter.trim().toLowerCase();
        state.matched = snapshot.records.filter((record) => {
          if (needle === "") return true;
          return (
            record.summary.toLowerCase().includes(needle) ||
            record.kind.toLowerCase().includes(needle) ||
            (record.tool?.name ?? "").toLowerCase().includes(needle) ||
            (record.turnId ?? "").toLowerCase().includes(needle)
          );
        });

        // Paginate the matched set. Without this a long session squeezes every
        // record into one timeline whose blocks are sub-pixel and unclickable.
        const pageSize = Math.max(1, Number(snapshot.pageSize) || DEFAULT_PAGE_SIZE);
        state.pageCount = Math.max(1, Math.ceil(state.matched.length / pageSize));
        if (state.page > state.pageCount - 1) state.page = state.pageCount - 1;
        if (state.page < 0) state.page = 0;
        const from = state.page * pageSize;
        state.filtered = state.matched.slice(from, from + pageSize);
        state.pageRange = [from, from + state.filtered.length];

        el("count").textContent =
          `${fmtNumber(state.filtered.length)} / ${fmtNumber(state.matched.length)}` +
          (snapshot.records.length !== state.matched.length ? ` (共 ${fmtNumber(snapshot.records.length)})` : "");
        renderPager();
        renderTimeline();
        renderRows(true);
      }

      /** Page controls. Shown only when the matched set needs more than one page. */
      function renderPager() {
        const host = el("pager");
        if (state.pageCount <= 1) {
          host.replaceChildren();
          host.hidden = true;
          return;
        }
        host.hidden = false;
        const button = (label, enabled, delta, title) =>
          node("button", {
            type: "button",
            text: label,
            title,
            ...(enabled ? {} : { disabled: "disabled" }),
            onclick: () => {
              if (!enabled) return;
              state.page = Math.min(state.pageCount - 1, Math.max(0, state.page + delta));
              recompute();
            },
          });
        const label = node("span", {
          class: "pager-label",
          text: `第 ${fmtNumber(state.page + 1)} / ${fmtNumber(state.pageCount)} 页 · 记录 ${fmtNumber(
            state.pageRange[0] + 1,
          )}–${fmtNumber(state.pageRange[1])}`,
        });
        host.replaceChildren(
          button("首页", state.page > 0, -state.page, "跳到第一页"),
          button("上一页", state.page > 0, -1, "上一页"),
          label,
          button("下一页", state.page < state.pageCount - 1, 1, "下一页"),
          button("末页", state.page < state.pageCount - 1, state.pageCount - 1 - state.page, "跳到最后一页"),
        );
      }

      // ------------------------------------------------------------- timeline
      /** Append one lane's blocks and the lane itself to the timeline. */
      function appendLane(track, laneEl, blocks) {
        if (blocks.length > 0) track.append(...blocks);
        timelineHost.append(laneEl);
      }

      /**
       * Collapse runs of consecutive same-tool calls into groups.
       *
       * "Consecutive" means adjacent in dispatch order with no other tool in
       * between, which is exactly the shape of a batch of parallel reads or a
       * burst of Edits. A group keeps every span, so expanding it still lists
       * each call and each record stays selectable.
       */
      function groupSpans(spans) {
        const groups = [];
        for (const span of spans) {
          const last = groups[groups.length - 1];
          // Consecutive only: a different tool in between starts a new group, so
          // "Read ×140" cannot swallow interleaved Bash/Edit calls.
          if (last !== undefined && last.name === span.name && span.start >= last.end - 1) {
            last.spans.push(span);
            last.start = Math.min(last.start, span.start);
            last.end = Math.max(last.end, span.end);
            last.totalMs += span.durationMs;
            last.lanes = Array.from(new Set(last.spans.map((s) => s.lane))).sort((a, b) => a - b);
            continue;
          }
          groups.push({
            id: `g${groups.length}`,
            name: span.name,
            start: span.start,
            end: span.end,
            totalMs: span.durationMs,
            spans: [span],
            lanes: [span.lane],
          });
        }
        for (const group of groups) {
          group.maxLane = Math.max(...group.lanes);
          group.count = group.spans.length;
        }
        return groups;
      }

      /** One timeline block for a group; click expands its per-call list. */
      function renderGroup(group, start, span) {
        const left = ((group.start - start) / span) * 100;
        const width = Math.max(0.9, ((group.end - group.start) / span) * 100);
        const label = group.count > 1 ? `${group.name} ×${group.count}` : group.name;
        const expanded = state.expandedGroup === group.id;
        const block = node("button", {
          type: "button",
          class: "lane-block lane-block-span lane-block-group",
          title:
            group.count > 1
              ? `${label} · 累计 ${fmtDuration(group.totalMs)} · ${fmtTime(group.start)} → ${fmtTime(group.end)}（点击展开明细）`
              : `${label} · ${fmtDuration(group.totalMs)} · ${fmtTime(group.start)} → ${fmtTime(group.end)}`,
          style: `left:${left.toFixed(3)}%;width:${width.toFixed(3)}%`,
          onclick: (event) => {
            event.stopPropagation();
            if (group.count === 1) {
              selectRecord(group.spans[0].recordId, true);
              return;
            }
            state.expandedGroup = expanded ? null : group.id;
            renderTimeline();
          },
        });
        if (expanded) block.setAttribute("aria-current", "true");
        else if (group.spans.some((s) => s.recordId === state.selectedRecordId)) {
          block.setAttribute("aria-current", "true");
        }
        return block;
      }

      /** Per-call list for the expanded group: every record stays clickable. */
      function renderGroupDetail() {
        const host = el("group-detail");
        if (host === null) return;
        const groups = Array.isArray(state.groups) ? state.groups : [];
        const group = groups.find((g) => g.id === state.expandedGroup);
        if (group === undefined) {
          host.hidden = true;
          host.replaceChildren();
          return;
        }
        host.hidden = false;
        const head = node("div", { class: "group-detail-head" }, [
          node("span", { class: "group-detail-title", text: `${group.name} ×${group.count}` }),
          node("span", {
            class: "group-detail-meta",
            text: `累计 ${fmtDuration(group.totalMs)} · ${fmtTime(group.start)} → ${fmtTime(group.end)}`,
          }),
          node("button", {
            type: "button",
            text: "收起",
            onclick: () => {
              state.expandedGroup = null;
              renderTimeline();
            },
          }),
        ]);
        const items = group.spans.map((s, index) => {
          const row = node("button", {
            type: "button",
            class: "group-detail-item",
            title: `${s.name} · ${fmtDuration(s.durationMs)} · ${fmtTime(s.start)} → ${fmtTime(s.end)}`,
            onclick: () => selectRecord(s.recordId, true),
          }, [
            node("span", { class: "gd-index", text: `#${index + 1}` }),
            node("span", { class: "gd-name", text: s.name }),
            node("span", { class: "gd-dur", text: fmtDuration(s.durationMs) }),
            node("span", { class: "gd-time", text: `${fmtTime(s.start)} → ${fmtTime(s.end)}` }),
          ]);
          if (s.recordId === state.selectedRecordId) row.setAttribute("aria-current", "true");
          return row;
        });
        host.replaceChildren(head, node("div", { class: "group-detail-list" }, items));
      }

      function renderTimeline() {
        const snapshot = state.snapshot;
        timelineHost.replaceChildren();
        if (!snapshot || snapshot.records.length === 0) {
          // Nothing to draw: drop any open group detail too, so it cannot linger
          // above an empty timeline.
          state.groups = [];
          renderGroupDetail();
          return;
        }

        // The timeline covers THIS PAGE, not the whole session. With the full
        // range a 100-minute conversation collapses every block to sub-pixel;
        // scoping it to the page makes the same records wide enough to click.
        const pageTimes = state.filtered.map((record) => record.timestamp).filter((value) => value > 0);
        const times = pageTimes.length >= 2
          ? pageTimes
          : snapshot.records.map((record) => record.timestamp).filter((value) => value > 0);
        if (times.length < 2) return;
        const start = Math.min(...times);
        const end = Math.max(...times);
        const span = end - start || 1;

        const lanes = [
          { id: "user", label: "输入", match: (record) => record.kind === "user" },
          { id: "assistant", label: "模型", match: (record) => record.kind === "assistant" },
        ];

        for (const lane of lanes) {
          const track = node("div", { class: "lane-track" });
          const laneEl = node("div", { class: `lane lane-${lane.id}` }, [
            node("span", { class: "lane-label", text: lane.label }),
            track,
          ]);
          const blocks = state.filtered.filter(lane.match).map((record) => {
            const offset = ((record.timestamp - start) / span) * 100;
            const block = node("button", {
              type: "button",
              class: "lane-block",
              title: `${KIND_LABEL[record.kind] ?? record.kind} · ${fmtTime(record.timestamp)} · ${record.summary}`,
              style: `left:${offset.toFixed(3)}%;width:${Math.max(0.35, 100 / Math.max(20, span / 1000)).toFixed(3)}%`,
              onclick: (event) => {
                event.stopPropagation();
                selectRecord(record.recordId, true);
              },
            });
            if (record.recordId === state.selectedRecordId) block.setAttribute("aria-current", "true");
            return block;
          });
          appendLane(track, laneEl, blocks);
        }

        // Tool lane: consecutive calls of the same tool collapse into one group.
        //
        // A busy turn can run the same tool dozens of times back to back; drawing
        // each one as its own sub-pixel block produced a solid band that said
        // nothing. A group keeps the real span and the call count, and expanding
        // it lists every call so each record stays reachable.
        const spans = Array.isArray(snapshot.totals?.toolSpans) ? snapshot.totals.toolSpans : [];
        const visibleTools = new Set(state.filtered.filter((r) => r.kind === "tool").map((r) => r.recordId));
        const shownSpans = spans
          .filter((s) => visibleTools.has(s.recordId))
          .sort((left, right) => left.start - right.start);
        const groups = groupSpans(shownSpans);
        state.groups = groups;
        const laneCount = groups.reduce((max, g) => Math.max(max, (g.maxLane ?? 0) + 1), 0);
        if (laneCount > 0) {
          const toolEl = node("div", { class: "lane lane-tool lane-tool-parallel" }, [
            node("span", { class: "lane-label", text: "工具" }),
          ]);
          const rows = new Map();
          for (const group of groups) {
            const laneIndex = group.lanes.length === 1 ? group.lanes[0] : 0;
            if (!rows.has(laneIndex)) {
              const track = node("div", { class: "lane-track lane-track-tool" });
              rows.set(laneIndex, track);
              toolEl.append(track);
            }
            rows.get(laneIndex).append(renderGroup(group, start, span));
          }
          timelineHost.append(toolEl);
        }
        renderGroupDetail();

        const peak = snapshot.totals?.peakToolConcurrency ?? 0;
        const concurrencyNote = peak > 1 ? ` · 峰值 ${peak} 个并发` : "";

        timelineHost.append(
          node("div", {
            id: "timeline-note",
            text: `时间跨度 ${fmtDuration(span)}${concurrencyNote}；工具轨道按真实起止绘制，点方块跳到对应记录。`,
          }),
        );
      }

      // -------------------------------------------------------- virtual table
      function renderRows(force) {
        const rows = state.filtered;
        rowsSpacer.style.height = `${rows.length * ROW_HEIGHT}px`;
        if (rows.length === 0) {
          rowsSpacer.replaceChildren();
          state.renderedRange = [-1, -1];
          return;
        }
        const viewport = rowsHost.clientHeight || 320;
        const scrollTop = rowsHost.scrollTop;
        let startIndex = Math.max(0, Math.floor(scrollTop / ROW_HEIGHT) - OVERSCAN);
        let endIndex = Math.min(rows.length, Math.ceil((scrollTop + viewport) / ROW_HEIGHT) + OVERSCAN);
        if (!force && startIndex === state.renderedRange[0] && endIndex === state.renderedRange[1]) return;
        state.renderedRange = [startIndex, endIndex];

        const slice = rows.slice(startIndex, endIndex).map((record, offset) => {
          const index = startIndex + offset;
          const row = node("button", {
            type: "button",
            class: "row",
            style: `top:${index * ROW_HEIGHT}px`,
            title: record.summary,
            onclick: () => selectRecord(record.recordId, false),
          }, [
            node("span", { class: "cell idx", text: String(record.index) }),
            node("span", { class: "cell time", text: fmtTime(record.timestamp) }),
            node("span", { class: `cell kind kind-${record.kind}`, text: KIND_LABEL[record.kind] ?? record.kind }),
            node("span", { class: "cell", text: record.summary }),
          ]);
          if (record.recordId === state.selectedRecordId) row.setAttribute("aria-current", "true");
          return row;
        });
        rowsSpacer.replaceChildren(...slice);
      }

      rowsHost.addEventListener("scroll", () => renderRows(false));

      // ----------------------------------------------------------- inspector
      function selectRecord(recordId, scrollIntoView) {
        state.selectedRecordId = recordId;
        if (scrollIntoView) {
          const index = state.filtered.findIndex((record) => record.recordId === recordId);
          if (index >= 0) {
            rowsHost.scrollTop = Math.max(0, index * ROW_HEIGHT - rowsHost.clientHeight / 2);
          }
        }
        renderRows(true);
        renderTimeline();
        renderInspector();
      }

      function renderInspector() {
        const snapshot = state.snapshot;
        const record =
          snapshot === null
            ? undefined
            : snapshot.records.find((candidate) => candidate.recordId === state.selectedRecordId);
        if (record === undefined) {
          inspector.replaceChildren(node("div", { class: "empty", text: "选择一条记录查看详情。" }));
          return;
        }
        const turn = snapshot.turns.find((candidate) => candidate.turnId === record.turnId);
        const parts = [];

        parts.push(node("h2", { text: "记录" }));
        const kv = node("dl", { class: "kv" }, [
          node("dt", { text: "序号" }), node("dd", { text: String(record.index) }),
          node("dt", { text: "类型" }), node("dd", { text: KIND_LABEL[record.kind] ?? record.kind }),
          node("dt", { text: "时间" }), node("dd", { text: fmtDateTime(record.timestamp) }),
          node("dt", { text: "轮次" }), node("dd", { text: record.turnId ?? "—" }),
          node("dt", { text: "记录 id" }), node("dd", { text: record.recordId }),
        ]);
        parts.push(kv);

        if (record.tool !== undefined) {
          parts.push(node("h2", { text: "工具调用" }));
          parts.push(node("dl", { class: "kv" }, [
            node("dt", { text: "名称" }), node("dd", { text: record.tool.name ?? "—" }),
            node("dt", { text: "状态" }), node("dd", { text: record.tool.status ?? "—" }),
            node("dt", { text: "耗时" }), node("dd", { text: fmtDuration(record.tool.durationMs) }),
            node("dt", { text: "callId" }), node("dd", { text: record.tool.callId ?? "—" }),
          ]));
          if (record.tool.args !== null && record.tool.args !== undefined) {
            parts.push(node("h2", { text: "入参" }), node("pre", { text: pretty(record.tool.args) }));
          }
          if (record.tool.result !== null && record.tool.result !== undefined) {
            parts.push(node("h2", { text: "出参" }), node("pre", { text: pretty(record.tool.result) }));
          }
        }

        // Per-message facts come from the session JSONL, not the host API.
        if (record.durationMs !== null || record.usage !== null) {
          parts.push(node("h2", { text: "本条消息用量" }));
          const rows = [];
          if (record.durationMs !== null) {
            rows.push(node("dt", { text: "响应耗时" }), node("dd", { text: fmtDuration(record.durationMs) }));
          }
          if (record.modelId) {
            rows.push(
              node("dt", { text: "模型" }),
              node("dd", { text: record.providerId ? `${record.providerId}/${record.modelId}` : record.modelId }),
            );
          }
          if (record.usage !== null) {
            const u = record.usage;
            rows.push(
              node("dt", { text: "输入" }), node("dd", { text: `${fmtNumber(u.input)} tok` }),
              node("dt", { text: "输出" }), node("dd", { text: `${fmtNumber(u.output)} tok` }),
              node("dt", { text: "缓存读" }), node("dd", { text: `${fmtNumber(u.cacheRead)} tok` }),
              node("dt", { text: "缓存写" }), node("dd", { text: `${fmtNumber(u.cacheWrite)} tok` }),
              node("dt", { text: "推理" }), node("dd", { text: `${fmtNumber(u.reasoning)} tok` }),
            );
          }
          parts.push(node("dl", { class: "kv" }, rows));
        }

        if (typeof record.thinking === "string" && record.thinking !== "") {
          parts.push(node("h2", { text: "思考" }), node("pre", { text: record.thinking }));
        }
        if (record.error !== null && record.error !== undefined) {
          parts.push(node("h2", { text: "错误" }), node("pre", { text: pretty(record.error) }));
        }

        parts.push(node("h2", { text: "内容" }));
        parts.push(node("pre", { text: record.content === "" ? "(空)" : record.content }));
        if (record.contentTruncated) {
          parts.push(node("div", {
            class: "note",
            text: "宿主按 contentLimit 截断了这条内容。",
          }));
        }

        parts.push(node("h2", { text: "所属轮次用量" }));
        parts.push(
          turn === undefined
            ? node("div", { class: "empty", text: "找不到匹配的轮次记录（usage 可能未覆盖该时间窗）。" })
            : node("dl", { class: "kv" }, [
                node("dt", { text: "耗时" }), node("dd", { text: fmtDuration(turn.durationMs) }),
                node("dt", { text: "模型" }), node("dd", { text: turn.model ?? "—" }),
                node("dt", { text: "输入" }), node("dd", { text: `${fmtNumber(turn.usage.input)} tok` }),
                node("dt", { text: "输出" }), node("dd", { text: `${fmtNumber(turn.usage.output)} tok` }),
                node("dt", { text: "缓存读" }), node("dd", { text: `${fmtNumber(turn.usage.cacheRead)} tok` }),
                node("dt", { text: "缓存写" }), node("dd", { text: `${fmtNumber(turn.usage.cacheWrite)} tok` }),
                node("dt", { text: "推理" }), node("dd", { text: `${fmtNumber(turn.usage.reasoning)} tok` }),
              ]),
        );

        // Prompt anatomy: the system prompt in force for this record, plus each
        // named section. Only available when the session JSONL was readable.
        const prompts = Array.isArray(snapshot.prompts) ? snapshot.prompts : [];
        if (prompts.length > 0) {
          let active = undefined;
          for (const prompt of prompts) {
            if (prompt.timestamp <= record.timestamp) active = prompt;
          }
          if (active === undefined) active = prompts[0];
          parts.push(node("h2", { text: "Prompt 解剖" }));
          parts.push(node("dl", { class: "kv" }, [
            node("dt", { text: "快照" }),
            node("dd", { text: `${fmtNumber(prompts.indexOf(active) + 1)} / ${fmtNumber(prompts.length)}` }),
            node("dt", { text: "长度" }),
            node("dd", { text: `${fmtNumber(active.length)} 字符` }),
            node("dt", { text: "时间" }),
            node("dd", { text: fmtDateTime(active.timestamp) }),
          ]));
          if (Array.isArray(active.sections) && active.sections.length > 0) {
            for (const section of active.sections) {
              const details = node("details", {}, [
                node("summary", { text: `${section.label} · ${fmtNumber(section.length)} 字符` }),
                node("pre", { text: section.content }),
              ]);
              parts.push(details);
            }
          } else {
            parts.push(node("pre", { text: active.prompt }));
          }
        }

        inspector.replaceChildren(...parts);
      }

      function pretty(value) {
        try {
          return JSON.stringify(value, null, 2);
        } catch {
          return String(value);
        }
      }

      // -------------------------------------------------------------- wiring
      filterInput.addEventListener("input", () => {
        state.filter = filterInput.value;
        state.page = 0;
        state.expandedGroup = null;
        recompute();
      });
      async function resolveCurrentSession() {
        try {
          const active = await withTimeout(invoke("session.getActive"), 4000, "session.getActive");
          if (active !== null && typeof active?.sessionId === "string" && active.sessionId !== "") {
            selectSession(active.sessionId);
            return true;
          }
        } catch {
          // handled by the caller
        }
        return false;
      }

      // ---------------------------------------------------------- entry points
      //
      // Two ways in, and the SECOND one is the common case:
      //
      //   1. `?piViewOpen=` / `view:open` — an explicit subject, e.g. the
      //      `trajectory.openView` command (`pi.ui.revealView({location})`).
      //      The shell writes a plain string into the query and sends
      //      `{ path: <location> }` for live retargets.
      //   2. No subject at all — clicking the work-panel tab directly. Then the
      //      view asks the host which session the user is looking at via the
      //      `session.getActive` bridge channel (no extra permission), and keeps
      //      following `session:activated`.
      //
      // Reading the list first and stopping there was the bug: with no subject the
      // panel just showed every conversation.
      const initialLocation = readLocation();

      function extractSubject(payload) {
        const candidate =
          typeof payload === "string"
            ? payload
            : typeof payload?.path === "string"
              ? payload.path
              : typeof payload?.location === "string"
                ? payload.location
                : typeof payload?.sessionId === "string"
                  ? payload.sessionId
                  : undefined;
        return typeof candidate === "string" ? candidate.trim() : "";
      }

      function withTimeout(promise, ms, label) {
        return Promise.race([
          Promise.resolve(promise),
          new Promise((_, reject) => setTimeout(() => reject(new Error(label + " timed out")), ms)),
        ]);
      }

      function selectSession(sessionId) {
        if (typeof sessionId !== "string") return;
        const id = sessionId.trim();
        if (id === "" || id === state.activeSessionId) return;
        openSession(id);
      }

      void (async () => {
        if (initialLocation !== undefined && initialLocation !== "") {
          selectSession(initialLocation);
          return;
        }
        // Clicking the work-panel tab carries no subject; ask which conversation
        // the user is looking at. This view never lists other conversations.
        if (await resolveCurrentSession()) return;
        mainStatus.hidden = false;
        mainStatus.className = "empty";
        mainStatus.textContent = "没有正在查看的会话。打开一个对话后这里会显示它的轨迹。";
      })();

      // Live retarget: the shell pushed a new subject to this already-loaded view.
      bridge?.on?.("view:open", (payload) => {
        const next = extractSubject(payload);
        if (next !== "") selectSession(next);
      });

      // Follow the session the user switches to, so the panel keeps up without
      // the user hunting through the picker.
      bridge?.on?.("session:activated", (payload) => {
        if (typeof payload?.sessionId === "string") selectSession(payload.sessionId);
      });

      // Primary refresh signal: one turn settled, so the ledger has new rows.
      bridge?.on?.("session:turnEnded", (payload) => {
        const sessionId = state.activeSessionId;
        if (sessionId === null) return;
        if (typeof payload?.sessionId === "string" && payload.sessionId !== sessionId) return;
        void openSession(sessionId, { quiet: true });
      });

      // A model switch changes every following record's model, so re-project.
      bridge?.on?.("session:modelChanged", (payload) => {
        const sessionId = state.activeSessionId;
        if (sessionId === null) return;
        if (typeof payload?.sessionId === "string" && payload.sessionId !== sessionId) return;
        void openSession(sessionId, { quiet: true });
      });

      startPolling();
    