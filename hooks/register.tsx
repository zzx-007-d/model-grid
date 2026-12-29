import { atom, read, update } from 'claude-code'
import type { EngineInterface, Register } from 'claude-code'

import type { Choice } from '../types'
import { EFFORTS, MODELS, labelOf, withNewer } from './options'

const APP = 'ccd_session_mgmt'
// Long, as the app may be asking the person to approve the change.
const ANSWER_MS = 120_000
// A read asks nothing of anyone.
const READ_MS = 10_000
// The app does not tell a mod that the effort changed, so it is asked this often.
const POLL_MS = 5_000
const current = atom(
  { plugin: 'model-grid', key: 'current' } as const,
  { model: '', effort: '' },
  { shape: 'current-1' },
)

// The panel's models: a newer one takes its family's row once a session uses it.
let models = MODELS
// Where they are kept for the next sessions.
const STORED = 'models'
let recalled: Promise<void> | undefined

async function recall($: EngineInterface) {
  const ids = await $.store.get(STORED)

  return Array.isArray(ids) ? ids.map(String) : []
}

const withStored = (ids: string[]) => ids.reduce((rows, id) => withNewer(rows, id), models)

function learn($: EngineInterface, id: string) {
  const rows = withNewer(models, id)
  if (rows === models) return
  models = rows
  // Read again first, to keep what other sessions found meanwhile. The panel shown does
  // not have it, so it stays out of this session's list.
  void recall($).then(ids => $.store.set(STORED, withStored(ids).map(m => m.id))).catch(() => {})
}

async function callApp($: EngineInterface, tool: string, args: Record<string, unknown>) {
  let timer: { cancel: () => void } | undefined
  const late = new Promise<never>((_, reject) => {
    timer = $.clock.after(tool === 'get_session' ? READ_MS : ANSWER_MS, () => reject(new Error('no answer from the app')))
  })
  const result = await Promise.race([$.mcp.call(APP, tool, { session_id: 'self', ...args }), late])
    .finally(() => timer?.cancel())
  const text = result.content.map(b => (b.type === 'text' ? b.text : '')).join('')
  if (result.isError) throw new Error(text)

  return text
}

async function readApp($: EngineInterface): Promise<Choice> {
  const { model = '', effort = '' } = JSON.parse(await callApp($, 'get_session', {}))
  learn($, model)

  return { model, effort }
}

// What the app last said; the button goes back to it if the app stops answering.
let known: Choice = { model: '', effort: '' }
// The last choice the app settled on and the one before it, which a right click goes back to.
let settled: Choice = known
let before: Choice = known

function settle(now: Choice) {
  // The app may leave the effort out for a while: that is not another choice.
  const isSame = now.model === settled.model && (!now.effort || !settled.effort || now.effort === settled.effort)
  if (!isSame) before = settled
  if (!isSame || now.effort) settled = now
}

// Picks are applied one at a time, and one that a newer pick overtook is dropped.
let lastPick = 0
let settledPick = 0
// The effort the last pick asked for: one without an effort, made meanwhile, keeps it.
let wanted = ''
let queue = Promise.resolve()
let lastRead = 0

async function sync($: EngineInterface) {
  const id = ++lastRead
  const now = await readApp($)
  // A slow answer may be older than a pick or than a later read.
  if (id !== lastRead || lastPick !== settledPick) return
  known = now
  settle(now)
  const shown = await read($, current)
  if (shown.model === now.model && shown.effort === now.effort) return
  // A pick made during that look is newer than this answer.
  if (lastPick === settledPick) await update($, current, () => now)
}

// Set once the button is drawn: elsewhere than in the desktop app nothing is asked.
let isShown = false
let isPolling = false

async function poll($: EngineInterface) {
  if (!isShown || isPolling || lastPick !== settledPick) return
  isPolling = true
  await sync($).catch(() => {})
  isPolling = false
}

async function apply($: EngineInterface, pick: Choice) {
  if (!pick.effort && lastPick !== settledPick) pick = { ...pick, effort: wanted }
  wanted = pick.effort
  const id = ++lastPick
  // After a reload of the mod, only the stored choice is left to go back to.
  if (!known.model) {
    const stored = await read($, current).catch(() => known)
    if (!known.model) known = stored
  }
  // Shown at once; what the app then says replaces it.
  await update($, current, c => ({ model: pick.model, effort: pick.effort || c.effort })).catch(() => {})
  // A pick that fails must not stop the ones after it.
  queue = queue.then(() => (id === lastPick ? change($, pick, id) : undefined)).catch(() => {})
  await queue
}

// A pick without an effort keeps the one the app has, if any.
async function change($: EngineInterface, pick: Choice, id: number) {
  const isEffortAsked = pick.effort !== ''
  let failure = 'Change failed'
  try {
    known = await readApp($)
    // A pick made before anything was read: this is the choice before it.
    if (!settled.model) settle(known)
    pick = { ...pick, effort: pick.effort || known.effort }
    if (pick.model !== known.model) {
      await callApp($, 'set_session_model', { model: pick.model })
      known = { ...known, model: pick.model }
      failure = 'Model changed, effort not confirmed'
    }
    // Read again: the app may change the effort along with the model.
    known = await readApp($)
    // The new model has no levels: there is nothing to keep.
    if (!isEffortAsked && !known.effort) pick = { ...pick, effort: '' }
    if (pick.effort && pick.effort !== known.effort) {
      await callApp($, 'set_session_effort', { effort: pick.effort })
      known = { ...known, effort: pick.effort }
    }
    failure = ''
  } catch (error) {
    $.ui.toast(`${failure}: ${error instanceof Error ? error.message : error}`, { timeoutMs: 10000 })
  }
  known = await readApp($).catch(() => known)
  if (!failure && (known.model !== pick.model || (pick.effort && known.effort !== pick.effort)))
    $.ui.toast(`Now set to ${labelOf([...models, ...MODELS], known.model)}, effort ${labelOf(EFFORTS, known.effort) || 'not available'}`)
  if (id !== lastPick) return
  settledPick = id
  settle(known)
  // Reads still on their way started before this one.
  lastRead++
  await update($, current, () => known)
}

export const register: Register = on => {
  on('session.start', async ($, e, next) => {
    // The app's server may not be up yet: opening the grid reads again.
    void sync($).catch(() => {})
    $.clock.every(POLL_MS, () => void poll($))

    return next(e)
  })

  on('turn.complete', async ($, e, next) => {
    if (e.agentId === undefined) void sync($).catch(() => {})

    return next(e)
  })

  // A change made in the app's own menu.
  on('classic.PostModelSwitch', async ($, e, next) => {
    void sync($).catch(() => {})

    return next(e)
  })

  on('ui.message', async ($, e, next) => {
    const data = e.data as { type?: string; model?: string; effort?: string }
    if (data.type === 'open') await sync($).catch(() => {})
    // The panel may still show the model that a newer one has just replaced.
    const model = [...models, ...MODELS].find(m => m.id === data.model)?.id
    const effort = data.effort === '' ? '' : EFFORTS.find(x => x.id === data.effort)?.id
    // Not awaited: waiting for an earlier pick would use up this hook's time budget.
    if (data.type === 'pick' && model && effort !== undefined) void apply($, { model, effort })

    // While a pick waits for the app, the choice before is not known yet.
    if (data.type === 'back' && lastPick === settledPick) {
      if (before.model) void apply($, before)
      else $.ui.toast('No earlier choice to go back to yet')
    }

    return next(e)
  })

  on('ui.render', { component: 'BesidePrompt' }, async ($, e, next) => {
    if (e.surface !== 'desktop') return next(e)
    isShown = true
    await (recalled ??= recall($).then(ids => { models = withStored(ids) }).catch(() => {}))
    const { Box, Client } = $.ui.resolve(e)

    // A cell of width 0 takes no room beside the message box, and from it the
    // button floats above the prompt. The cell starts 10 pixels past the message
    // box, so 1.3 columns line the button up with the box's right edge.
    return (
      <Box width={0}>
        <Box position="absolute" anchor="above" right={1.3}>
          <Client key="grid" module="./grid.tsx" props={{ current: await read($, current), models }} />
        </Box>
      </Box>
    )
  })
}
