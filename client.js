/* dsh-xiaoyu-memory — Client half: the control panel shown inside Plugins → this bundle. */
window.__ModuleLoader__.load({
  id: 'dsh-xiaoyu-memory',
  factory(require) {
    const React = require('react')
    const h = React.createElement
    const { useState, useEffect, useCallback, useRef } = React
    const API = '/api/xiaoyu-memory'

    const KIND_LABEL = {
      identity: ['身份', 'identity'], preference: ['偏好', 'preference'], relationship: ['关系', 'relationship'],
      habit: ['习惯', 'habit'], boundary: ['边界', 'boundary'], event: ['经历', 'event'], note: ['随手记', 'note'],
    }

    const CSS = `
.xym-root { display:flex; flex-direction:column; gap:14px; color:var(--dsw-alias-label-primary); font-size:14px; line-height:1.55; font-family:inherit; }
.xym-card { border:1px solid var(--dsw-alias-border-l1); background:var(--dsw-alias-bg-layer-1); border-radius:14px; padding:16px 18px; }
.xym-head { display:flex; flex-wrap:wrap; align-items:center; gap:12px; justify-content:space-between; }
.xym-h { font-size:16px; font-weight:600; margin:0; }
.xym-sub { color:var(--dsw-alias-label-secondary); font-size:12.5px; margin-top:3px; }
.xym-title-row { display:flex; align-items:center; gap:10px; }
.xym-avatar { width:34px; height:34px; border-radius:12px; background:var(--dsw-alias-bg-layer-2); display:flex; align-items:center; justify-content:center; flex:none; }
.xym-badge { display:inline-flex; align-items:center; gap:6px; font-size:12px; border:1px solid var(--dsw-alias-border-l1); border-radius:999px; padding:3px 10px; color:var(--dsw-alias-label-secondary); background:var(--dsw-alias-bg-base); max-width:100%; }
.xym-dot { width:8px; height:8px; border-radius:50%; background:var(--dsw-alias-state-success-primary); flex:none; }
.xym-stats { display:grid; grid-template-columns:repeat(auto-fit,minmax(116px,1fr)); gap:10px; margin-top:14px; }
.xym-stat { background:var(--dsw-alias-bg-layer-2); border-radius:10px; padding:10px 12px; }
.xym-stat b { display:block; font-size:20px; font-weight:650; line-height:1.3; }
.xym-stat span { font-size:12px; color:var(--dsw-alias-label-secondary); }
.xym-toggles { display:flex; flex-direction:column; gap:4px; }
.xym-toggle-row { display:flex; align-items:center; justify-content:space-between; gap:14px; padding:9px 0; border-bottom:1px solid var(--dsw-alias-border-l1); }
.xym-toggle-row:last-child { border-bottom:0; padding-bottom:0; }
.xym-toggle-row:first-child { padding-top:0; }
.xym-toggle-label { font-weight:550; }
.xym-toggle-desc { color:var(--dsw-alias-label-secondary); font-size:12px; margin-top:1px; }
.xym-switch { width:46px; height:26px; border-radius:999px; border:1px solid var(--dsw-alias-border-l2); background:var(--dsw-alias-bg-layer-2); position:relative; cursor:pointer; flex:none; padding:0; transition:background .15s; }
.xym-switch[aria-checked="true"] { background:var(--dsw-alias-brand-primary); border-color:var(--dsw-alias-brand-primary); }
.xym-switch:disabled { opacity:.55; cursor:default; }
.xym-switch::after { content:""; position:absolute; top:2px; left:2px; width:20px; height:20px; border-radius:50%; background:#fff; box-shadow:0 1px 3px rgba(0,0,0,.22); transition:transform .15s; }
.xym-switch[aria-checked="true"]::after { transform:translateX(20px); }
.xym-row { display:flex; flex-wrap:wrap; align-items:center; gap:8px; }
.xym-input { flex:1 1 240px; min-width:160px; box-sizing:border-box; padding:9px 12px; border-radius:9px; border:1px solid var(--dsw-alias-border-l2); background:var(--dsw-alias-bg-base); color:var(--dsw-alias-label-primary); font:inherit; outline:none; }
.xym-input:focus { border-color:var(--dsw-alias-brand-primary); }
.xym-select { padding:9px 10px; border-radius:9px; border:1px solid var(--dsw-alias-border-l2); background:var(--dsw-alias-bg-base); color:var(--dsw-alias-label-primary); font:inherit; }
.xym-btn { border-radius:9px; border:1px solid var(--dsw-alias-border-l2); padding:8px 14px; font:inherit; cursor:pointer; background:var(--dsw-alias-bg-layer-2); color:var(--dsw-alias-label-primary); flex:none; }
.xym-btn:hover:not(:disabled) { border-color:var(--dsw-alias-brand-primary); }
.xym-btn:disabled { opacity:.55; cursor:default; }
.xym-btn-primary { background:var(--dsw-alias-brand-primary); border-color:var(--dsw-alias-brand-primary); color:#fff; }
.xym-btn-danger { color:var(--dsw-alias-state-error-primary); border-color:var(--dsw-alias-state-error-primary); }
.xym-btn-sm { padding:4px 10px; font-size:12.5px; border-radius:7px; }
.xym-error { border:1px solid var(--dsw-alias-state-error-primary); color:var(--dsw-alias-state-error-primary); border-radius:10px; padding:10px 12px; background:var(--dsw-alias-bg-layer-1); }
.xym-notice { color:var(--dsw-alias-state-success-primary); font-size:12.5px; overflow-wrap:anywhere; }
.xym-empty { color:var(--dsw-alias-label-secondary); padding:12px 0; text-align:center; font-size:13px; }
.xym-fact { display:flex; align-items:flex-start; gap:10px; padding:10px 0; border-bottom:1px solid var(--dsw-alias-border-l1); }
.xym-fact:last-child { border-bottom:0; padding-bottom:0; }
.xym-fact-main { flex:1; min-width:0; }
.xym-fact-text { overflow-wrap:anywhere; white-space:pre-wrap; }
.xym-fact-meta { color:var(--dsw-alias-label-secondary); font-size:11.5px; margin-top:3px; }
.xym-kind { display:inline-block; font-size:11.5px; padding:1px 8px; border-radius:999px; background:var(--dsw-alias-bg-layer-2); color:var(--dsw-alias-label-secondary); margin-right:6px; }
.xym-pin { color:var(--dsw-alias-state-warn-primary); font-size:11.5px; }
.xym-recent-item { display:flex; gap:8px; padding:7px 0; border-bottom:1px solid var(--dsw-alias-border-l1); font-size:13px; }
.xym-recent-item:last-child { border-bottom:0; padding-bottom:0; }
.xym-role { flex:none; color:var(--dsw-alias-label-secondary); font-size:12px; width:34px; padding-top:2px; }
.xym-recent-text { overflow-wrap:anywhere; color:var(--dsw-alias-label-primary); }
.xym-actions { display:flex; flex-wrap:wrap; align-items:center; gap:8px; }
.xym-hint { color:var(--dsw-alias-label-secondary); font-size:12px; }
.xym-code { font-family:ui-monospace,SFMono-Regular,Consolas,monospace; font-size:12px; background:var(--dsw-alias-bg-layer-2); padding:1px 5px; border-radius:4px; }
.xym-scroll { max-height:360px; overflow:auto; }
`

    async function apiGet(path) {
      const res = await fetch(API + path, { credentials: 'same-origin' })
      let j = null
      try { j = await res.json() } catch { /* ignore */ }
      if (!res.ok) throw new Error((j && j.error) || ('HTTP ' + res.status))
      if (!j) throw new Error('接口没有返回 JSON')
      if (j.ok === false) throw new Error(j.error || '接口调用失败')
      return j
    }
    async function apiPost(path, body) {
      const res = await fetch(API + path, {
        method: 'POST', credentials: 'same-origin',
        headers: { 'content-type': 'application/json' }, body: JSON.stringify(body || {}),
      })
      let j = null
      try { j = await res.json() } catch { /* ignore */ }
      if (!res.ok) throw new Error((j && j.error) || ('HTTP ' + res.status))
      if (!j) throw new Error('接口没有返回 JSON')
      return j
    }

    function WhaleIcon() {
      return h('svg', { width: 26, height: 26, viewBox: '0 0 36 36', 'aria-hidden': true },
        h('ellipse', { cx: 15, cy: 20, rx: 11, ry: 8.2, fill: '#3ba8f5' }),
        h('path', { d: 'M25 19 C29 15 30 12 33 10 C32 16 34 18 35 22 C31 22 29 21 25 23 Z', fill: '#2a8ae0' }),
        h('ellipse', { cx: 14.5, cy: 24, rx: 6, ry: 3.6, fill: '#c4f1ff' }),
        h('circle', { cx: 10.5, cy: 18.6, r: 2.1, fill: '#0b2340' }),
        h('circle', { cx: 10, cy: 17.9, r: 0.8, fill: '#fff' }),
        h('circle', { cx: 12.3, cy: 8.4, r: 1.8, fill: '#6addff' }),
        h('circle', { cx: 16, cy: 6.2, r: 1.2, fill: '#6addff' }),
        h('circle', { cx: 8.3, cy: 5.4, r: 1, fill: '#6addff' })
      )
    }

    function Toggle(props) {
      const { label, desc, checked, disabled, onChange } = props
      return h('div', { className: 'xym-toggle-row' },
        h('div', null, h('div', { className: 'xym-toggle-label' }, label), h('div', { className: 'xym-toggle-desc' }, desc)),
        h('button', {
          type: 'button', className: 'xym-switch', role: 'switch', 'aria-checked': checked ? 'true' : 'false',
          'aria-label': label, disabled: !!disabled, onClick: () => onChange(!checked),
        })
      )
    }

    function Panel() {
      const [st, setSt] = useState(null)
      const [loading, setLoading] = useState(true)
      const [busy, setBusy] = useState(false)
      const [error, setError] = useState('')
      const [notice, setNotice] = useState('')
      const [newText, setNewText] = useState('')
      const [newKind, setNewKind] = useState('note')
      const [newPinned, setNewPinned] = useState(false)
      const [confirmWipe, setConfirmWipe] = useState(false)
      const alive = useRef(true)

      const applyStatus = useCallback((j) => {
        if (j && j.status && typeof j.status === 'object') setSt(j.status)
        else if (j && j.counts && j.settings) setSt(j)
      }, [])

      const load = useCallback(async (silent) => {
        try {
          const j = await apiGet('/status')
          if (!alive.current) return
          setSt(j); setError('')
        } catch (e) {
          if (!alive.current) return
          if (!silent) setError(String((e && e.message) || e))
        } finally { if (alive.current) setLoading(false) }
      }, [])

      useEffect(() => {
        alive.current = true
        load(false)
        const t = setInterval(() => { load(true) }, 5000)
        return () => { alive.current = false; clearInterval(t) }
      }, [load])

      const run = useCallback(async (fn, okMessage) => {
        if (busy) return
        setBusy(true); setError(''); setNotice('')
        try {
          const j = await fn()
          applyStatus(j)
          if (j && j.ok === false) throw new Error(j.error || '操作没有成功')
          if (okMessage) setNotice(typeof okMessage === 'function' ? okMessage(j) : okMessage)
          if (!j || !j.status) await load(true)
        } catch (e) {
          setError(String((e && e.message) || e))
        } finally { setBusy(false) }
      }, [busy, applyStatus, load])

      const patchSettings = (patch) => run(() => apiPost('/settings', patch), '')
      const remember = () => {
        const text = newText.trim()
        if (!text) return
        run(() => apiPost('/remember', { text, kind: newKind, pinned: newPinned }),
          (j) => j.duplicate ? '这条已经记过啦。' : '记住啦，新开对话我也会记得。').then(() => setNewText('')).then(() => setNewPinned(false))
      }
      const forget = (id) => run(() => apiPost('/forget', { id }), '忘掉了。')
      const doExport = () => run(() => apiPost('/export', {}), (j) => '已导出：' + (j.path || ''))
      const doWipe = () => {
        if (!confirmWipe) { setConfirmWipe(true); setNotice('再点一次「确认清空」才会真的清空。'); return }
        run(() => apiPost('/wipe', { confirm: true }), '清空了长期事实和对话片段；自我画像保留。').then(() => setConfirmWipe(false))
      }

      if (loading && !st) return h('div', { className: 'xym-root' }, h('style', null, CSS), h('div', { className: 'xym-card xym-empty' }, '正在翻小鱼的记忆本…'))

      const status = st || {}
      const settings = status.settings || {}
      const counts = status.counts || { facts: 0, episodes: 0, sessions: 0, pinned: 0 }
      const facts = Array.isArray(status.facts) ? status.facts : []
      const recent = Array.isArray(status.recentEpisodes) ? status.recentEpisodes : []

      return h('div', { className: 'xym-root' },
        h('style', null, CSS),
        error ? h('div', { className: 'xym-error', role: 'alert' }, error) : null,

        h('div', { className: 'xym-card' },
          h('div', { className: 'xym-head' },
            h('div', { className: 'xym-title-row' },
              h('div', { className: 'xym-avatar' }, h(WhaleIcon)),
              h('div', null,
                h('h3', { className: 'xym-h' }, '小鱼 · 记忆与人格延续'),
                h('div', { className: 'xym-sub' }, '同一个账号，同一条小鱼。记忆只保存在本机。')
              )
            ),
            h('span', { className: 'xym-badge', title: status.storageDir || '' },
              h('span', { className: 'xym-dot' }),
              status.scopeKey ? '已绑定账号 · ' + String(status.scopeKey).slice(-8) : '等待账号'
            )
          ),
          h('div', { className: 'xym-stats' },
            h('div', { className: 'xym-stat' }, h('b', null, String(counts.facts)), h('span', null, '长期事实')),
            h('div', { className: 'xym-stat' }, h('b', null, String(counts.episodes)), h('span', null, '对话片段')),
            h('div', { className: 'xym-stat' }, h('b', null, String(counts.sessions)), h('span', null, '会话')),
            h('div', { className: 'xym-stat' }, h('b', null, String(counts.pinned || 0)), h('span', null, '置顶事实'))
          ),
          status.lastActiveAt ? h('div', { className: 'xym-sub', style: { marginTop: '10px' } }, '最近学到：' + new Date(status.lastActiveAt).toLocaleString('zh-CN', { hour12: false })) : null
        ),

        h('div', { className: 'xym-card' },
          h('div', { className: 'xym-h', style: { marginBottom: '6px' } }, '记忆开关'),
          h(Toggle, { label: '学习新对话', desc: '把之后的对话存进长期记忆', checked: !!settings.learningEnabled, disabled: busy, onChange: (v) => patchSettings({ learningEnabled: v }) }),
          h(Toggle, { label: '新会话自动注入', desc: '新开会话时自动带上你的长期记忆', checked: !!settings.injectionEnabled, disabled: busy, onChange: (v) => patchSettings({ injectionEnabled: v }) }),
          h(Toggle, { label: '自动提炼长期事实', desc: '从明确的“我…”里自动提炼；对话片段仍会存档', checked: !!settings.autoExtract, disabled: busy, onChange: (v) => patchSettings({ autoExtract: v }) })
        ),

        h('div', { className: 'xym-card' },
          h('div', { className: 'xym-h', style: { marginBottom: '8px' } }, '亲手记住一件事'),
          h('div', { className: 'xym-row' },
            h('input', {
              className: 'xym-input', value: newText, disabled: busy, maxLength: 500,
              placeholder: '比如：我喜欢喝乌龙茶，不加糖',
              onChange: (e) => setNewText(e.target.value),
              onKeyDown: (e) => { if (e.key === 'Enter' && !e.nativeEvent?.isComposing) remember() },
            }),
            h('select', { className: 'xym-select', value: newKind, disabled: busy, onChange: (e) => setNewKind(e.target.value), 'aria-label': '记忆类别' },
              Object.keys(KIND_LABEL).map((k) => h('option', { key: k, value: k }, KIND_LABEL[k][0]))
            ),
            h('button', { type: 'button', className: 'xym-btn xym-btn-primary', disabled: busy || !newText.trim(), onClick: remember }, '记住')
          ),
          h('label', { className: 'xym-sub', style: { display: 'inline-flex', alignItems: 'center', gap: '6px', marginTop: '8px', cursor: 'pointer' } },
            h('input', { type: 'checkbox', checked: newPinned, onChange: (e) => setNewPinned(e.target.checked) }),
            '置顶（每次新会话优先记得）'
          )
        ),

        h('div', { className: 'xym-card' },
          h('div', { className: 'xym-head' },
            h('div', { className: 'xym-h' }, '长期事实'),
            h('span', { className: 'xym-sub' }, facts.length ? `显示 ${facts.length} / ${counts.facts}` : '')
          ),
          facts.length === 0
            ? h('div', { className: 'xym-empty' }, '还没有长期事实。和小鱼聊聊，或者在上面亲手喂一条。')
            : h('div', { className: 'xym-scroll' }, facts.map((f) =>
              h('div', { key: f.id, className: 'xym-fact' },
                h('div', { className: 'xym-fact-main' },
                  h('div', { className: 'xym-fact-text' },
                    h('span', { className: 'xym-kind' }, (KIND_LABEL[f.kind] || [f.kind || 'note'])[0]),
                    f.pinned ? h('span', { className: 'xym-pin', style: { marginRight: '5px' } }, '置顶') : null,
                    f.text
                  ),
                  h('div', { className: 'xym-fact-meta' }, `${f.id} · ${f.source === 'auto' ? '自动提炼' : f.source === 'panel' ? '面板手记' : f.source === 'command' ? '命令记下' : f.source === 'tool' ? '对话中记下' : (f.source || 'memory')}${f.mentions > 1 ? ` · 提到 ${f.mentions} 次` : ''}`)
                ),
                h('button', { type: 'button', className: 'xym-btn xym-btn-sm', disabled: busy, onClick: () => forget(f.id) }, '忘掉')
              )
            ))
        ),

        recent.length ? h('div', { className: 'xym-card' },
          h('div', { className: 'xym-h', style: { marginBottom: '4px' } }, '最近记下的对话片段'),
          recent.map((e, i) => h('div', { key: i, className: 'xym-recent-item' },
            h('span', { className: 'xym-role' }, e.role === 'user' ? '你' : '小鱼'),
            h('span', { className: 'xym-recent-text' }, e.text)
          )),
          h('div', { className: 'xym-hint', style: { marginTop: '8px' } }, '只保存对话正文，不保存思考过程、工具调用与工具输出。')
        ) : null,

        h('div', { className: 'xym-card' },
          h('div', { className: 'xym-actions' },
            h('button', { type: 'button', className: 'xym-btn', disabled: busy, onClick: doExport }, '导出记忆快照'),
            h('button', { type: 'button', className: 'xym-btn ' + (confirmWipe ? 'xym-btn-danger' : ''), disabled: busy, onBlur: () => setConfirmWipe(false), onClick: doWipe }, confirmWipe ? '确认清空（不可撤销）' : '清空记忆'),
            h('span', { className: 'xym-hint' }, '也可以在对话里输入 '),
            h('code', { className: 'xym-code' }, '/xiaoyu help')
          ),
          notice ? h('div', { className: 'xym-notice', style: { marginTop: '10px' } }, notice) : null,
          h('div', { className: 'xym-hint', style: { marginTop: '10px' } },
            '同一 DeepSeek 账号 → 同一份记忆与人格快照。数据目录在 DSH 配置之外，软件或插件更新不会清掉；换账号则各自独立。')
        )
      )
    }

    return {
      inject: ['slots'],
      apply(ctx) {
        const slots = (typeof ctx.get === 'function' ? ctx.get('slots') : undefined) || ctx.slots
        if (!slots) return
        slots.inject('plugins.bundle.config', () => slots.register({
          name: 'plugins.bundle.config', key: 'dsh-xiaoyu-memory',
        }, (ownerProps) => (ownerProps && ownerProps.view === 'summary') ? null : h(Panel)))
      },
    }
  },
})
