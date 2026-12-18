/**
 * dsh-xiaoyu-memory — Host half.
 *
 * What it does
 *  • binds a Xiaoyu memory store to the signed-in DeepSeek account (opaque hash of account userId);
 *  • mirrors the human-visible part of every conversation into an account-scoped local archive;
 *  • conservatively extracts durable first-person facts and lets the model add/recall/forget via tools;
 *  • injects a compact continuity digest into every model request, so a brand-new session already knows you;
 *  • exposes /xiaoyu commands, model tools and /api/xiaoyu-memory/* for the plugin page.
 *
 * Data lives under <DSH_HOME>/xiaoyu-memory (or XIAOYU_MEMORY_HOME), outside this package and the
 * profile directory, so replacing DSH or upgrading this plugin does not erase the same account's memories.
 */
import fs from 'node:fs'
import path from 'node:path'
import os from 'node:os'
import { MemoryStore, DEFAULT_SELF, accountScopeKey, memoryBaseDir, truncateChars, FACT_KINDS } from './lib/store.mjs'

export const name = 'xiaoyu-memory'
export const inject = ['systemPrompt', 'tools', 'commands', 'sessions']
export const optional = ['deepseekAccount', 'webServer']

const PROMPT_SECTION = 'xiaoyu-memory:continuity'
const PROMPT_ORDER = 10250

function hostLog(root, line) {
  try {
    fs.mkdirSync(root, { recursive: true })
    fs.appendFileSync(path.join(root, 'host.log'), `[${new Date().toISOString()}] ${line}\n`)
  } catch { /* logging must never break the plugin */ }
}

/** Only top-level conversations with the human are learned. Child/subagent/side sessions are internal work. */
function isTopLevelConversation(session) {
  const h = session?.header || {}
  if (h.origin === 'subagent' || h.origin === 'side' || h.origin === 'rewind') return false
  if (h.parentSession || Number(h.delegationDepth) > 0) return false
  return true
}

export function apply(ctx) {
  const baseDir = memoryBaseDir()
  const pluginDir = path.dirname(new URL(import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1'))
  const dshHome = process.env.DSH_HOME || path.join(os.homedir(), '.dsh')
  const legacyPersonaSeed = path.join(dshHome, 'douyin-duty', 'persona.md')
  let store = null
  let scope = null
  let scopeError = '正在确认 DeepSeek 账号…'
  let lastCheck = 0
  let lastProfileAttempt = 0
  let refreshing = null
  const digestCache = new Map() // sessionId -> text (computed the first time that session asks)
  const backfilled = new WeakSet()

  const log = (msg) => hostLog(baseDir, String(msg).slice(0, 600))
  try { fs.mkdirSync(baseDir, { recursive: true }) } catch { /* reported by tools below if it matters */ }
  log(`plugin loaded from ${pluginDir}; base=${baseDir}`)

  function clearDigestCache() { digestCache.clear() }

  const accountService = () => {
    try { return ctx.get('deepseekAccount') } catch { return undefined }
  }

  /** Resolve the signed-in DeepSeek account, never exposing the raw id or any token. */
  async function resolveAccount(force = false) {
    if (refreshing) return refreshing
    if (!force && Date.now() - lastCheck < 8000) return store
    refreshing = (async () => {
      try {
        const acc = accountService()
        if (!acc || typeof acc.getDeviceIdentity !== 'function') {
          scopeError = '账号服务不可用：无法按 DeepSeek 账号隔离记忆。'
          return store
        }
        let ident = null
        try { ident = await acc.getDeviceIdentity() } catch (e) { log('getDeviceIdentity failed: ' + (e?.message || e)) }
        let userId = ident?.userId || null
        if (!userId && typeof acc.getProfile === 'function' && Date.now() - lastProfileAttempt > 60000) {
          lastProfileAttempt = Date.now()
          try {
            const meta = { version: '0.3.0-rc.3', locale: 'zh-CN', timezoneOffsetSeconds: -new Date().getTimezoneOffset() * 60 }
            const prof = await acc.getProfile(meta)
            if (prof?.status === 'ready' && prof?.value?.id) userId = prof.value.id
            else if (prof && prof.status === 'failed') log('getProfile failed while resolving account id')
          } catch (e) { log('getProfile failed: ' + (e?.message || e)) }
        }
        if (!userId && typeof acc.getPlatformSession === 'function') {
          try { const ps = await acc.getPlatformSession(); if (ps?.userId) userId = ps.userId } catch { /* signed out or not ready */ }
        }
        if (!userId) {
          scopeError = '还没确认登录的 DeepSeek 账号：登录后同一账号的记忆才会恢复。'
          if (store) { store = null; scope = null; clearDigestCache() }
          return store
        }
        const key = accountScopeKey(userId)
        if (!scope || scope.key !== key) {
          store = new MemoryStore(baseDir, key, {
            seedFromFile: legacyPersonaSeed,
            seedSelfText: legacyPersonaSeed && fs.existsSync(legacyPersonaSeed) ? undefined : DEFAULT_SELF,
          })
          scope = { key }
          scopeError = ''
          clearDigestCache()
          log(`account scope resolved: ${key}`)
          if (!backfilled.has(store)) {
            backfilled.add(store)
            // Let startup finish first; then import what is already in live sessions since their cursor.
            setTimeout(() => { try { ensureBackfill(store) } catch (e) { log('backfill error: ' + (e?.message || e)) } }, 700).unref?.()
          }
        } else {
          scopeError = ''
        }
        return store
      } catch (e) {
        scopeError = '解析账号失败：' + String(e?.message || e).slice(0, 160)
        log(scopeError)
        return store
      } finally {
        lastCheck = Date.now()
        refreshing = null
      }
    })()
    return refreshing
  }

  function ensureBackfill(s) {
    if (!ctx.sessions || typeof ctx.sessions.list !== 'function') return
    let sessions = []
    try { sessions = ctx.sessions.list() || [] } catch { sessions = [] }
    sessions = sessions.filter(isTopLevelConversation)
    const res = s.backfill(sessions)
    log(`backfilled from ${sessions.length} live session(s): +${res.episodesAdded} episodes, ${res.events} events`)
  }

  async function ensureStore() {
    if (store) return store
    await resolveAccount(true)
    return store
  }

  // ── live learning: every committed human/assistant text event ───────────────
  try {
    ctx.on('session/event', (session, event) => {
      if (!store) return
      if (!isTopLevelConversation(session)) return
      try {
        const r = store.ingestEvent(session, event)
        if (r?.learnedFacts) clearDigestCache()
      } catch (e) { log('ingest error: ' + (e?.message || e)) }
    })
  } catch (e) { log('session/event listener failed: ' + (e?.message || e)) }

  // Poll the credential identity occasionally so an account switch never mixes stores.
  try {
    const timer = setInterval(() => { void resolveAccount(true) }, 15000)
    timer.unref?.()
    ctx.effect(() => () => clearInterval(timer), 'xiaoyu-memory: account scope watcher')
  } catch { /* timers may be unavailable in minimal hosts */ }

  void resolveAccount(true).catch((e) => log('initial account resolve failed: ' + (e?.message || e)))

  // ── continuity digest in the system prompt, computed once per new session ───
  try {
    ctx.effect(() => ctx.systemPrompt.section({
      name: PROMPT_SECTION,
      order: PROMPT_ORDER,
      interpolate: false,
      text: (assembleContext) => {
        try {
          if (!store || !store.settings.injectionEnabled) return ''
          const sid = String(assembleContext?.session?.id || '')
          if (!sid) return ''
          let d = digestCache.get(sid)
          if (d === undefined) {
            d = store.buildDigest(sid)
            if (d) digestCache.set(sid, d)
          }
          return d || ''
        } catch (e) { log('digest error: ' + (e?.message || e)); return '' }
      },
    }), 'xiaoyu-memory: continuity prompt section')
  } catch (e) { log('prompt section registration failed: ' + (e?.message || e)) }

  // ── shared output helpers ──────────────────────────────────────────────────
  const textOutput = {
    schema: { type: 'object', properties: {}, additionalProperties: true },
    render: (_args, value) => [{ type: 'text', text: typeof value === 'string' ? value : JSON.stringify(value, null, 2) }],
  }
  function registerTool(spec) {
    const def = {
      name: spec.name,
      description: spec.description,
      parameters: spec.parameters || { type: 'object', properties: {}, additionalProperties: false },
      output: textOutput,
      async execute(args = {}) {
        try {
          const result = await spec.execute(args || {})
          return JSON.parse(JSON.stringify(result ?? { ok: true }))
        } catch (e) {
          return { ok: false, error: String(e?.message || e).slice(0, 400) }
        }
      },
    }
    try { ctx.effect(() => ctx.tools.register(def), 'xiaoyu-memory: tool ' + spec.name) } catch (e) { log('tool register failed: ' + spec.name + ' ' + (e?.message || e)) }
  }

  const NAME = (args) => String(args.text || '').trim()

  registerTool({
    name: 'xiaoyu_memory_status',
    description: '查看小鱼长期记忆的状态：账号绑定、自动学习/注入开关、长期事实与对话片段数量、最近条目。只读。',
    parameters: { type: 'object', properties: {}, additionalProperties: false },
    async execute() {
      const s = await ensureStore()
      if (!s) return { ok: false, error: scopeError || '还没准备好记忆存储' }
      return { ok: true, scopeError: '', ...s.getStatus() }
    },
  })

  registerTool({
    name: 'xiaoyu_remember',
    description: '把值得长期记住的用户事实写进小鱼记忆（跨会话、账号绑定）。用户说“记住…”或透露稳定偏好/身份/边界时使用；普通闲聊不必调用。已有相同内容会自动去重。',
    parameters: {
      type: 'object', additionalProperties: false,
      properties: {
        text: { type: 'string', description: '要记住的事实，一句完整的话。' },
        kind: { type: 'string', enum: FACT_KINDS, description: '类别：identity/preference/relationship/habit/boundary/event/note' },
        importance: { type: 'number', description: '重要度 1-5（默认 3）' },
        pinned: { type: 'boolean', description: '置顶，始终优先注入（重要身份或边界再置顶）' },
      },
      required: ['text'],
    },
    async execute(args) {
      if (!NAME(args)) return { ok: false, error: 'text 不能为空' }
      const s = await ensureStore()
      if (!s) return { ok: false, error: scopeError || '还没准备好记忆存储' }
      const r = s.addFact(NAME(args), { kind: args.kind, importance: args.importance, pinned: args.pinned === true, source: 'tool' })
      if (r.ok) clearDigestCache()
      return r.ok ? { ok: true, ...r, scopeKey: s.scopeKey } : r
    },
  })

  registerTool({
    name: 'xiaoyu_recall',
    description: '回忆/搜索小鱼的长期记忆与过去对话片段。需要回想用户以前说过的话、偏好或经历时使用。',
    parameters: {
      type: 'object', additionalProperties: false,
      properties: { query: { type: 'string', description: '要找的内容或关键词' }, limit: { type: 'number', description: '最多返回几条（1-30，默认 8）' } },
      required: ['query'],
    },
    async execute(args) {
      const s = await ensureStore()
      if (!s) return { ok: false, error: scopeError || '还没准备好记忆存储' }
      const found = s.search(String(args.query || ''), args.limit)
      return { ok: true, query: String(args.query || ''), facts: found.facts, episodes: found.episodes, count: found.facts.length + found.episodes.length }
    },
  })

  registerTool({
    name: 'xiaoyu_forget',
    description: '忘掉长期记忆。只有用户明确要求删除时才用。首次不带 confirm 调用只预览匹配项；用户确认后再带 confirm:true、对应 id 或 all:true。',
    parameters: {
      type: 'object', additionalProperties: false,
      properties: {
        id: { type: 'string', description: '要删除的记忆 id（如 f_001）' },
        query: { type: 'string', description: '要删除的记忆文字片段；仅唯一匹配时可直接删，多条匹配会返回候选' },
        all: { type: 'boolean', description: '清空全部长期事实与对话片段（仍需 confirm:true）' },
        confirm: { type: 'boolean', description: '用户已确认删除时传 true' },
      },
    },
    async execute(args) {
      const s = await ensureStore()
      if (!s) return { ok: false, error: scopeError || '还没准备好记忆存储' }
      if (args.all === true) {
        if (args.confirm !== true) return { ok: false, requiresConfirm: true, error: '这会清空全部长期事实与对话片段。先向用户确认，再带 confirm:true 和 all:true 调用。' }
        s.clearAll(); clearDigestCache()
        return { ok: true, cleared: 'all', note: '已清空长期事实与对话片段；自我画像保留。' }
      }
      if (args.id) {
        if (args.confirm !== true) {
          const f = s.getFact(String(args.id))
          return f ? { ok: false, requiresConfirm: true, candidate: s.publicFact(f) } : { ok: false, error: '没找到这条记忆：' + args.id }
        }
        const r = s.deleteFact(String(args.id))
        if (r.ok) clearDigestCache()
        return r.ok ? { ok: true, removed: s.publicFact(r.removed) } : r
      }
      if (args.query) {
        const hits = s.findFactsByText(String(args.query))
        if (!hits.length) return { ok: false, error: '没有找到匹配记忆。' }
        if (args.confirm === true && hits.length === 1) {
          const r = s.deleteFact(hits[0].id)
          if (r.ok) clearDigestCache()
          return { ok: true, removed: s.publicFact(hits[0]) }
        }
        return { ok: false, requiresConfirm: hits.length === 1, error: hits.length === 1 ? '先向用户确认，再带 confirm:true 重试。' : '匹配到多条记忆，请用更精确的文字或 id。', candidates: hits.map((f) => s.publicFact(f)) }
      }
      return { ok: false, error: '请提供 id、query 或 all:true。' }
    },
  })

  registerTool({
    name: 'xiaoyu_memory_settings',
    description: '调整小鱼的记忆开关：暂停/恢复学习、关闭/开启新会话注入、自动提炼等。仅当用户明确要求改变记忆行为时调用。',
    parameters: {
      type: 'object', additionalProperties: false,
      properties: {
        learningEnabled: { type: 'boolean', description: '是否学习新对话' },
        injectionEnabled: { type: 'boolean', description: '是否把记忆摘要注入新会话的系统提示' },
        autoExtract: { type: 'boolean', description: '是否自动把明确的第一人称事实提炼为长期记忆' },
        maxInjectChars: { type: 'number', description: '注入摘要的最大字符数（800-10000）' },
      },
    },
    async execute(args) {
      const s = await ensureStore()
      if (!s) return { ok: false, error: scopeError || '还没准备好记忆存储' }
      const patch = {}
      for (const k of ['learningEnabled', 'injectionEnabled', 'autoExtract', 'maxInjectChars']) if (args[k] !== undefined) patch[k] = args[k]
      const r = s.updateSettings(patch)
      if (r.changed.length) clearDigestCache()
      return { ok: true, ...r }
    },
  })

  // ── direct human control: /xiaoyu … ─────────────────────────────────────────
  const fmtTime = (iso) => { try { return new Date(iso).toLocaleString('zh-CN', { hour12: false }) } catch { return iso || '—' } }
  const yn = (b) => b ? '开' : '关'
  function formatStatus(st) {
    return [
      '🐋 小鱼 · 记忆与人格延续',
      `账号绑定：${st.scopeKey}（仅当前登录的 DeepSeek 账号可读）`,
      `学习：${yn(st.settings.learningEnabled)} · 注入：${yn(st.settings.injectionEnabled)} · 自动提炼：${yn(st.settings.autoExtract)}`,
      `长期事实：${st.counts.facts} 条（摘要最多用 ${st.settings.maxFactsInPrompt} 条 / ${st.settings.maxInjectChars} 字） · 置顶 ${st.counts.pinned}`,
      `对话片段：${st.counts.episodes} 条 · 会话 ${st.counts.sessions} 个 · 自我画像 ${st.selfChars} 字`,
      `最近活动：${st.lastActiveAt ? fmtTime(st.lastActiveAt) : '还没有'}`,
      `存储位置：${st.storageDir}`,
    ].join('\n')
  }
  const HELP = [
    '小鱼记忆命令：',
    '  /xiaoyu status                 查看记忆状态',
    '  /xiaoyu remember <内容>        亲口让她记住一条',
    '  /xiaoyu recall <关键词>        搜索长期事实与过去对话',
    '  /xiaoyu list [数量]            列出长期事实',
    '  /xiaoyu forget <id 或文字>     忘掉一条',
    '  /xiaoyu pause | resume         暂停 / 恢复学习新对话',
    '  /xiaoyu inject on | off        新会话注入开 / 关',
    '  /xiaoyu auto on | off          自动提炼开 / 关',
    '  /xiaoyu self [show|set …|reset] 查看 / 修改 / 重置自我画像',
    '  /xiaoyu export                 导出完整记忆快照',
    '  /xiaoyu wipe confirm           清空事实与对话片段（保留自我画像）',
  ].join('\n')

  async function handleCommand(rawInput) {
    let line = String(rawInput ?? '').trim()
    if (line.startsWith('/')) line = line.slice(1).trim() // some UIs may include it
    const sp = line.indexOf(' ')
    const sub = (sp < 0 ? line : line.slice(0, sp)).toLowerCase()
    const rest = sp < 0 ? '' : line.slice(sp + 1).trim()
    if (!sub || sub === 'help' || sub === '?') return { kind: 'success', text: HELP }
    const s = await ensureStore()
    if (!s) return { kind: 'error', text: '记忆不可用：' + scopeError }
    if (sub === 'status') return { kind: 'success', text: formatStatus(s.getStatus()) }
    if (sub === 'remember') {
      if (!rest) return { kind: 'error', text: '要记什么？用法：/xiaoyu remember <内容>' }
      const r = s.addFact(rest, { kind: 'note', importance: 4, source: 'command' })
      if (!r.ok) return { kind: 'error', text: r.error || '没记住' }
      clearDigestCache()
      return { kind: 'success', text: r.duplicate ? `这条已经记过了（${r.fact.id}），不用再喂我一遍。` : `记下了（${r.fact.id}）。以后新开对话我也记得。` }
    }
    if (sub === 'list') {
      const n = Math.max(1, Math.min(Number(rest) || 20, 80))
      const facts = s.sortedFacts()
      if (!facts.length) return { kind: 'success', text: '还没有长期事实。聊聊，或者 /xiaoyu remember … 喂我一条。' }
      return { kind: 'success', text: facts.slice(0, n).map((f) => `${f.id} · [${f.kind}]${f.pinned ? '📌' : ''} ${truncateChars(f.text, 130)}`).join('\n') + `\n（共 ${facts.length} 条，显示 ${Math.min(n, facts.length)} 条）` }
    }
    if (sub === 'recall') {
      if (!rest) return { kind: 'error', text: '想回忆什么？用法：/xiaoyu recall <关键词>' }
      const r = s.search(rest, 8)
      const lines = []
      if (r.facts.length) lines.push('长期事实：', ...r.facts.map((f) => `  ${f.id} [${f.kind}] ${f.text}`))
      if (r.episodes.length) lines.push('对话片段：', ...r.episodes.map((e) => `  ${e.role === 'user' ? '用户' : '小鱼'}：${e.text}`))
      return { kind: 'success', text: lines.length ? lines.join('\n') : '翻了一圈，没找到跟这个有关的记忆。' }
    }
    if (sub === 'forget') {
      if (!rest) return { kind: 'error', text: '要忘掉哪条？先 /xiaoyu list 看 id，或给一段能唯一匹配的文字。' }
      const exact = s.getFact(rest)
      if (exact) { s.deleteFact(exact.id); clearDigestCache(); return { kind: 'success', text: `忘掉了 ${exact.id}：${truncateChars(exact.text, 80)}` } }
      const hits = s.findFactsByText(rest)
      if (!hits.length) return { kind: 'error', text: '没找到匹配的记忆。' }
      if (hits.length > 1) return { kind: 'error', text: `匹配到 ${hits.length} 条，给个更准的 id 或文字：\n` + hits.slice(0, 12).map((f) => `${f.id} · ${truncateChars(f.text, 100)}`).join('\n') }
      s.deleteFact(hits[0].id); clearDigestCache()
      return { kind: 'success', text: `忘掉了 ${hits[0].id}：${truncateChars(hits[0].text, 80)}` }
    }
    if (sub === 'pause' || sub === 'resume') {
      s.updateSettings({ learningEnabled: sub === 'resume' }); clearDigestCache()
      return { kind: 'success', text: sub === 'resume' ? '好，继续学。你说的话我会接着记。' : '好，先暂停学习。 paused 期间的新对话不会进记忆。' }
    }
    if (sub === 'inject') {
      const on = /^(on|开|开启|true|1)$/i.test(rest)
      const off = /^(off|关|关闭|false|0)$/i.test(rest)
      if (!on && !off) return { kind: 'error', text: '用法：/xiaoyu inject on | off' }
      s.updateSettings({ injectionEnabled: on }); clearDigestCache()
      return { kind: 'success', text: on ? '已开启：新会话会自动带上长期记忆摘要。' : '已关闭：新会话不再注入记忆摘要（记忆本身仍在，可随时再开）。' }
    }
    if (sub === 'auto') {
      const on = /^(on|开|开启|true|1)$/i.test(rest)
      const off = /^(off|关|关闭|false|0)$/i.test(rest)
      if (!on && !off) return { kind: 'error', text: '用法：/xiaoyu auto on | off' }
      s.updateSettings({ autoExtract: on }); clearDigestCache()
      return { kind: 'success', text: on ? '已开启自动提炼：明确的第一人称事实会自己变成长期记忆。' : '已关闭自动提炼：对话仍会存档，但不会自动抽事实。' }
    }
    if (sub === 'self') {
      if (!rest || rest === 'show') return { kind: 'success', text: s.getSelf() }
      if (rest === 'reset') { s.resetSelf(); clearDigestCache(); return { kind: 'success', text: '自我画像已恢复默认。' } }
      const m = rest.match(/^set(?:\s+|$)([\s\S]*)$/)
      if (!m) return { kind: 'error', text: '用法：/xiaoyu self [show] | /xiaoyu self set <完整画像> | /xiaoyu self reset' }
      const r = s.setSelf(m[1]); if (!r.ok) return { kind: 'error', text: r.error }
      clearDigestCache()
      return { kind: 'success', text: `自我画像更新了（${r.chars} 字）。新会话会带着新的你。` }
    }
    if (sub === 'export') {
      const r = s.exportSnapshot()
      return { kind: 'success', text: `快照导出好了：${r.path}\n包含 ${r.facts} 条长期事实、${r.episodes} 条对话片段。` }
    }
    if (sub === 'wipe') {
      if (rest !== 'confirm') return { kind: 'error', text: '这会清空全部长期事实和对话片段（自我画像保留）。确定的话请发送：/xiaoyu wipe confirm' }
      s.clearAll(); clearDigestCache()
      return { kind: 'success', text: '清空了。长期事实和对话片段都删了；自我画像还在。' }
    }
    return { kind: 'error', text: `不认识子命令「${sub}」。\n` + HELP }
  }

  try {
    ctx.effect(() => ctx.commands.register({
      name: 'xiaoyu',
      description: '小鱼记忆：查看状态、记住/回忆/忘掉、暂停学习、开关注入、导出',
      input: { hint: 'status | remember <内容> | recall <词> | list | forget <id> | pause | resume | inject on/off | export | wipe confirm' },
      handler: async ({ rawInput }) => {
        try { return await handleCommand(rawInput) } catch (e) {
          return { kind: 'error', text: '小鱼记忆出错了：' + String(e?.message || e).slice(0, 200) }
        }
      },
    }), 'xiaoyu-memory: /xiaoyu command')
  } catch (e) { log('command registration failed: ' + (e?.message || e)) }

  // ── browser control panel API /api/xiaoyu-memory/* ───────────────────────────
  function sendJson(res, status, body) {
    try {
      res.writeHead(status, { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' })
      res.end(JSON.stringify(body))
    } catch { /* connection may already be gone */ }
  }
  const readBody = (req) => new Promise((resolve) => {
    let data = ''
    let done = false
    const finish = (v) => { if (!done) { done = true; resolve(v) } }
    req.on('data', (c) => { data += c; if (data.length > 1_000_000) { data = ''; finish({}); req.destroy() } })
    req.on('end', () => { try { finish(JSON.parse(data || '{}')) } catch { finish({}) } })
    req.on('error', () => finish({}))
  })
  async function handleWeb(req, res) {
    const u = new URL(req.url, 'http://127.0.0.1')
    const p = u.pathname.replace(/^\/api\/xiaoyu-memory/, '')
    if (req.method === 'GET' && p === '/status') {
      let s = store || await resolveAccount(false)
      if (!s) return sendJson(res, 200, { ok: false, error: scopeError || '记忆未就绪', settings: null })
      return sendJson(res, 200, { ok: true, error: '', ...s.getStatus() })
    }
    if (req.method === 'POST') {
      const body = await readBody(req)
      let s = await ensureStore()
      if (!s) return sendJson(res, 200, { ok: false, error: scopeError || '记忆未就绪' })
      if (p === '/refresh') { await resolveAccount(true); s = store; return sendJson(res, 200, s ? { ok: true, ...s.getStatus() } : { ok: false, error: scopeError }) }
      if (p === '/settings') {
        const r = s.updateSettings(body || {}); clearDigestCache()
        return sendJson(res, 200, { ok: true, ...r, status: s.getStatus() })
      }
      if (p === '/remember') {
        const text = String(body?.text || '').trim()
        if (!text) return sendJson(res, 400, { ok: false, error: '内容不能为空' })
        const r = s.addFact(text, { kind: body?.kind, importance: body?.importance, pinned: body?.pinned === true, source: 'panel' })
        if (r.ok) clearDigestCache()
        return sendJson(res, 200, { ...r, status: s.getStatus() })
      }
      if (p === '/forget') {
        const id = String(body?.id || '')
        if (!id) return sendJson(res, 400, { ok: false, error: '缺少 id' })
        const r = s.deleteFact(id)
        if (r.ok) clearDigestCache()
        return sendJson(res, 200, { ...r, status: s.getStatus() })
      }
      if (p === '/wipe') {
        if (body?.confirm !== true) return sendJson(res, 400, { ok: false, error: '需要 confirm:true' })
        s.clearAll(); clearDigestCache()
        return sendJson(res, 200, { ok: true, status: s.getStatus() })
      }
      if (p === '/export') return sendJson(res, 200, s.exportSnapshot())
      if (p === '/self') {
        if (body?.reset === true) { s.resetSelf(); clearDigestCache(); return sendJson(res, 200, { ok: true, self: s.getSelf() }) }
        if (typeof body?.text === 'string') {
          const r = s.setSelf(body.text); if (!r.ok) return sendJson(res, 400, r); clearDigestCache()
          return sendJson(res, 200, { ok: true, chars: r.chars })
        }
        return sendJson(res, 200, { ok: true, self: s.getSelf() })
      }
      return sendJson(res, 404, { ok: false, error: 'unknown endpoint' })
    }
    return sendJson(res, 404, { ok: false, error: `unknown ${req.method} ${u.pathname}` })
  }
  try {
    ctx.inject(['webServer'], (webCtx) => {
      try {
        webCtx.effect(() => webCtx.get('webServer').register({
          kind: 'prefix',
          path: '/api/xiaoyu-memory',
          handler: async (req, res) => { try { await handleWeb(req, res) } catch (e) { sendJson(res, 500, { ok: false, error: String(e?.message || e).slice(0, 300) }) } },
        }), 'xiaoyu-memory: control panel API')
      } catch (e) { log('web route registration failed: ' + (e?.message || e)) }
    })
  } catch (e) { log('webServer injection failed: ' + (e?.message || e)) }
}
