import { expect, mock, test } from 'claude-code/testing'
import type { Engine } from 'claude-code/testing'
import type { On } from 'claude-code'

const BESIDE = {
  plugin: 'model-grid',
  surface: 'desktop',
  component: 'BesidePrompt',
  props: { maxColumns: 0, floatRows: 14, floatColumns: 100, isWorking: false, view: {} },
} as const

type App = {
  session?: Record<string, unknown>
  // The reason a call is refused, if it is.
  refuse?: (tool: string) => string | undefined
  // Holds a call's answer back until the promise resolves.
  hold?: (tool: string) => Promise<void> | undefined
}

function fakeApp(on: On, app: App = {}) {
  const session = (app.session ??= { model: 'claude-opus-5-6', effort: 'high' })
  const calls: string[] = []
  on('turn.complete', () => ({ text: '' }))
  on('mcp.call', async (_, e) => {
    const args = e.args as Record<string, unknown>
    if (e.tool !== 'get_session') calls.push(`${e.tool} ${args.model ?? args.effort}`)
    const refusal = app.refuse?.(e.tool)
    if (!refusal && e.tool !== 'get_session') Object.assign(session, args)
    // What a slow call answers is what was true when it was asked.
    const text = refusal ?? JSON.stringify(session)
    await app.hold?.(e.tool)
    return { value: { isError: refusal !== undefined, content: [{ type: 'text', text }] } }
  })
  return calls
}

function toastsOf(on: On) {
  const toasts: string[] = []
  on('ui.toast', (_, e) => {
    toasts.push(String(e.text))
    return { value: undefined }
  })
  return toasts
}

function gate() {
  let open = () => {}
  const opened = new Promise<void>(resolve => { open = resolve })
  return { open, opened }
}

const HAIKU = { type: 'Text', text: /^Haiku$/, in: 'grid' } as const

// A pixel of the open panel, as the cells the surface reports.
const at = (x: number, y: number) =>
  ({ x: Math.floor(x / 7.8), y: Math.floor(y / 16), fine: { x: x / 7.8, y: y / 16 } })
const LOW_SONNET = at(95, 122)
const ON_BUTTON = at(160, 195)

async function open($: Engine, isReleased = true) {
  const ui = await $.ui.mount(BESIDE)
  // Lets the button read the session's current choice.
  await ui.post({ type: 'open' })
  await ui.resize({ columns: 24, rows: 2 })
  await ui.pointer({ type: 'down', x: 12, y: 1, button: 'left' })
  await ui.resize({ columns: 32, rows: 13 })
  if (isReleased) await ui.pointer({ type: 'up', ...ON_BUTTON, button: 'left' })
  return ui
}

test('click, move without holding, click: applies both and closes', async ($, on) => {
  const calls = fakeApp(on)
  const ui = await open($)
  expect(await ui.find({ type: 'Text', text: /^High$/, in: 'grid' })).toBeDefined()
  await ui.pointer({ type: 'move', ...LOW_SONNET })
  expect(await ui.find({ type: 'Text', text: /^Low$/, in: 'grid' })).toBeDefined()
  expect(calls).toEqual([])
  await ui.pointer({ type: 'down', ...LOW_SONNET, button: 'left' })
  await ui.pointer({ type: 'up', ...LOW_SONNET, button: 'left' })
  expect(calls).toEqual(['set_session_model claude-sonnet-5-6', 'set_session_effort low'])
  expect(await ui.find(HAIKU)).toBeUndefined()
  expect(await ui.find({ type: 'Text', text: /Sonnet 5\.6 Low/, in: 'grid' })).toBeDefined()
  await ui.unmount()
})

test('press, drag, release: applies both in one gesture', async ($, on) => {
  const calls = fakeApp(on)
  const ui = await open($, false)
  await ui.pointer({ type: 'move', ...LOW_SONNET, button: 'left' })
  await ui.pointer({ type: 'up', ...LOW_SONNET, button: 'left' })
  expect(calls).toEqual(['set_session_model claude-sonnet-5-6', 'set_session_effort low'])
  expect(await ui.find(HAIKU)).toBeUndefined()
  await ui.unmount()
})

test('a click on a model name changes the model alone', async ($, on) => {
  const calls = fakeApp(on)
  const ui = await open($)
  await ui.pointer({ type: 'down', ...at(30, 153), button: 'left' })
  await ui.pointer({ type: 'up', ...at(30, 153), button: 'left' })
  expect(calls).toEqual(['set_session_model claude-haiku-5-5'])
  await ui.unmount()
})

test('a double click on the button, or a drag back to it, changes nothing', async ($, on) => {
  const calls = fakeApp(on)
  let ui = await open($)
  await ui.pointer({ type: 'down', ...ON_BUTTON, button: 'left' })
  await ui.pointer({ type: 'up', ...ON_BUTTON, button: 'left' })
  expect(await ui.find(HAIKU)).toBeUndefined()
  await ui.unmount()
  ui = await open($, false)
  await ui.pointer({ type: 'move', ...LOW_SONNET, button: 'left' })
  await ui.pointer({ type: 'up', ...ON_BUTTON, button: 'left' })
  expect(await ui.find(HAIKU)).toBeDefined()
  expect(calls).toEqual([])
  await ui.unmount()
})

test('off the panel it waits, and closes only if the pointer stays away', async ($, on) => {
  const calls = fakeApp(on)
  const ui = await open($)
  await ui.pointer({ type: 'leave', x: 0, y: 5 })
  await ui.advance(1500)
  await ui.pointer({ type: 'move', ...LOW_SONNET })
  await ui.advance(3000)
  expect(await ui.find(HAIKU)).toBeDefined()
  await ui.pointer({ type: 'leave', x: 0, y: 5 })
  await ui.advance(2100)
  expect(await ui.find(HAIKU)).toBeUndefined()
  expect(calls).toEqual([])
  await ui.unmount()
})

test('a refusal by the app is shown, nothing else is tried, and the button goes back', async ($, on) => {
  const calls = fakeApp(on, { refuse: tool => (tool === 'get_session' ? undefined : 'declined') })
  const toasts = toastsOf(on)
  const ui = await $.ui.mount(BESIDE)
  await ui.post({ type: 'pick', model: 'claude-haiku-5-5', effort: 'low' })
  expect(calls).toEqual(['set_session_model claude-haiku-5-5'])
  expect(toasts).toEqual(['Change failed: declined'])
  expect(await ui.find({ type: 'Text', text: /Opus 5\.6 High/, in: 'grid' })).toBeDefined()
  await ui.unmount()
})

test('the button lines up with the right edge of the message box', async ($, on) => {
  fakeApp(on)
  const ui = await $.ui.mount(BESIDE)
  expect(JSON.stringify(await ui.drawn())).toMatch(/"right":1.3/)
  await ui.unmount()
})

const button = (label: string) =>
  ({ type: 'Text', text: new RegExp('^' + label.replace('.', '\\.') + '$'), in: 'grid' }) as const
const pick = (model: string, effort: string) => ({ type: 'pick', model, effort })
const TURN = { answer: '', durationMs: 1, isAborted: false, turnId: 't1', reason: 'answer' } as const

test('of picks made in a rush, the overtaken ones are never sent and the last one stands', async ($, on) => {
  const clock = mock.clock(on)
  const app: App = {}
  const calls = fakeApp(on, app)
  const ui = await $.ui.mount(BESIDE)
  const { open: answer, opened } = gate()
  app.hold = tool => (tool === 'set_session_model' ? opened : undefined)
  const first = ui.post(pick('claude-haiku-5-5', 'low'))
  await clock.settle()
  expect(calls).toEqual(['set_session_model claude-haiku-5-5'])
  // Shown before the app has answered.
  expect(await ui.find(button('Haiku 5.5 Low'))).toBeDefined()
  // One at a time: the engine merges messages sent at the same instant.
  const second = ui.post(pick('claude-sonnet-5-6', 'medium'))
  await clock.settle()
  const third = ui.post(pick('claude-fable-5-2', 'max'))
  await clock.settle()
  // A turn that ends meanwhile does not bring a half-made change to the button.
  await $.turn.complete(TURN)
  await clock.settle()
  expect(await ui.find(button('Fable 5.2 Max'))).toBeDefined()
  answer()
  await Promise.all([first, second, third])
  await clock.settle()
  expect(calls).toEqual([
    'set_session_model claude-haiku-5-5', 'set_session_effort low',
    'set_session_model claude-fable-5-2', 'set_session_effort max',
  ])
  expect(await ui.find(button('Fable 5.2 Max'))).toBeDefined()
  await ui.unmount()
})

test('a slow read does not bring an old choice back', async ($, on) => {
  const clock = mock.clock(on)
  const app: App = {}
  fakeApp(on, app)
  const ui = await $.ui.mount(BESIDE)
  const { open: answer, opened } = gate()
  app.hold = () => opened
  const slow = ui.post({ type: 'open' })
  await clock.settle()
  app.hold = undefined
  await ui.post(pick('claude-haiku-5-5', 'low'))
  answer()
  await slow
  await clock.settle()
  expect(await ui.find(button('Haiku 5.5 Low'))).toBeDefined()
  await ui.unmount()
})

test('a choice made elsewhere reaches the button when a turn ends and when the panel opens', async ($, on) => {
  const clock = mock.clock(on)
  const app: App = {}
  fakeApp(on, app)
  const ui = await $.ui.mount(BESIDE)
  app.session!.effort = 'max'
  await $.turn.complete(TURN)
  await clock.settle()
  expect(await ui.find(button('Opus 5.6 Max'))).toBeDefined()
  app.session!.effort = 'low'
  await ui.resize({ columns: 24, rows: 2 })
  await ui.pointer({ type: 'down', x: 20, y: 1, button: 'left' })
  await clock.settle()
  expect(await ui.find(button('Opus 5.6 Low'))).toBeDefined()
  await ui.unmount()
})

test('a model switched in the app reaches the button at once', async ($, on) => {
  const clock = mock.clock(on)
  const app: App = {}
  fakeApp(on, app)
  on('classic.PostModelSwitch', () => ({}))
  const ui = await $.ui.mount(BESIDE)
  app.session!.model = 'claude-haiku-5-5'
  await $.classic.PostModelSwitch({
    from_model: 'claude-opus-5-6', to_model: 'claude-haiku-5-5', requested_model: 'claude-haiku-5-5', source: 'sdk',
    context_tokens: 0, prompt_cache_warm: false, cache_ttl: '5m', estimated_cache_write_usd: 0, pricing: 'catalog',
  })
  await clock.settle()
  expect(await ui.find(button('Haiku 5.5 High'))).toBeDefined()
  await ui.unmount()
})

test('a change made by half is told as such', async ($, on) => {
  fakeApp(on, { refuse: tool => (tool === 'set_session_effort' ? 'declined' : undefined) })
  const toasts = toastsOf(on)
  const ui = await $.ui.mount(BESIDE)
  await ui.post(pick('claude-haiku-5-5', 'low'))
  expect(toasts).toEqual(['Model changed, effort not confirmed: declined'])
  expect(await ui.find(button('Haiku 5.5 High'))).toBeDefined()
  await ui.unmount()
})

test('when the app stops answering, the button shows the last thing it said', async ($, on) => {
  const app: App = {}
  fakeApp(on, app)
  const toasts = toastsOf(on)
  const ui = await $.ui.mount(BESIDE)
  await ui.post({ type: 'open' })
  app.refuse = () => 'gone'
  await ui.post(pick('claude-haiku-5-5', 'low'))
  expect(toasts).toEqual(['Change failed: gone'])
  expect(await ui.find(button('Opus 5.6 High'))).toBeDefined()
  // Both changes made, and only the check after them unanswered: not a failure.
  let reads = 0
  app.refuse = tool => (tool === 'get_session' && ++reads > 2 ? 'gone' : undefined)
  await ui.post(pick('claude-haiku-5-5', 'low'))
  expect(toasts.length).toBe(1)
  expect(await ui.find(button('Haiku 5.5 Low'))).toBeDefined()
  await ui.unmount()
})

test('while the effort is unknown, a click on a model name changes the model alone', async ($, on) => {
  const calls = fakeApp(on, { session: { model: 'claude-opus-5-6' } })
  const toasts = toastsOf(on)
  const ui = await open($)
  await ui.pointer({ type: 'down', ...at(30, 153), button: 'left' })
  await ui.pointer({ type: 'up', ...at(30, 153), button: 'left' })
  expect(calls).toEqual(['set_session_model claude-haiku-5-5'])
  expect(toasts).toEqual([])
  expect(await ui.find(button('Haiku 5.5 –'))).toBeDefined()
  await ui.unmount()
})

test('a pick on a name keeps an effort that is read while the pointer rests there', async ($, on) => {
  const clock = mock.clock(on)
  const app: App = {}
  const calls = fakeApp(on, app)
  const ui = await $.ui.mount(BESIDE)
  await ui.post({ type: 'open' })
  app.session!.effort = 'max'
  const { open: answer, opened } = gate()
  app.hold = () => opened
  await ui.resize({ columns: 24, rows: 2 })
  await ui.pointer({ type: 'down', x: 20, y: 1, button: 'left' })
  await ui.resize({ columns: 32, rows: 13 })
  await ui.pointer({ type: 'move', ...at(30, 153), button: 'left' })
  app.hold = undefined
  answer()
  await clock.settle()
  expect(await ui.find({ type: 'Text', text: /^Max$/, in: 'grid' })).toBeDefined()
  await ui.pointer({ type: 'up', ...at(30, 153), button: 'left' })
  await clock.settle()
  expect(calls).toEqual(['set_session_model claude-haiku-5-5'])
  await ui.unmount()
})

test('a call the app never answers is given up, and the next pick goes through', async ($, on) => {
  const clock = mock.clock(on)
  const app: App = {}
  const calls = fakeApp(on, app)
  const toasts = toastsOf(on)
  const ui = await $.ui.mount(BESIDE)
  let asked = 0
  app.hold = tool => (tool === 'set_session_model' && asked++ === 0 ? new Promise<void>(() => {}) : undefined)
  void ui.post(pick('claude-haiku-5-5', 'low'))
  await clock.settle()
  void ui.post(pick('claude-sonnet-5-6', 'max'))
  await clock.settle()
  expect(calls).toEqual(['set_session_model claude-haiku-5-5'])
  await clock.advance(121_000)
  await clock.settle()
  expect(toasts).toEqual(['Change failed: no answer from the app'])
  expect(calls.slice(1)).toEqual(['set_session_model claude-sonnet-5-6', 'set_session_effort max'])
  expect(await ui.find(button('Sonnet 5.6 Max'))).toBeDefined()
  await ui.unmount()
})

test('a quick pick on a name leaves alone an effort changed in the app and not read yet', async ($, on) => {
  const clock = mock.clock(on)
  const app: App = {}
  const calls = fakeApp(on, app)
  const ui = await $.ui.mount(BESIDE)
  await ui.post({ type: 'open' })
  app.session!.effort = 'max'
  const { open: answer, opened } = gate()
  app.hold = () => opened
  await ui.resize({ columns: 24, rows: 2 })
  await ui.pointer({ type: 'down', x: 20, y: 1, button: 'left' })
  await ui.resize({ columns: 32, rows: 13 })
  await ui.pointer({ type: 'move', ...at(30, 153), button: 'left' })
  await ui.pointer({ type: 'up', ...at(30, 153), button: 'left' })
  await clock.settle()
  // Until the app answers, the effort shown stays.
  expect(await ui.find(button('Haiku 5.5 High'))).toBeDefined()
  app.hold = undefined
  answer()
  await clock.settle()
  expect(calls).toEqual(['set_session_model claude-haiku-5-5'])
  expect(await ui.find(button('Haiku 5.5 Max'))).toBeDefined()
  await ui.unmount()
})

test('a pick without an effort keeps the one of a waiting pick it overtakes', async ($, on) => {
  const clock = mock.clock(on)
  const app: App = {}
  const calls = fakeApp(on, app)
  const ui = await $.ui.mount(BESIDE)
  const { open: answer, opened } = gate()
  app.hold = tool => (tool === 'set_session_model' ? opened : undefined)
  const picks = []
  for (const next of [pick('claude-fable-5-2', 'low'), pick('claude-sonnet-5-6', 'max'), pick('claude-haiku-5-5', '')]) {
    picks.push(ui.post(next))
    await clock.settle()
  }
  answer()
  await Promise.all(picks)
  await clock.settle()
  expect(calls).toEqual([
    'set_session_model claude-fable-5-2', 'set_session_effort low',
    'set_session_model claude-haiku-5-5', 'set_session_effort max',
  ])
  expect(await ui.find(button('Haiku 5.5 Max'))).toBeDefined()
  await ui.unmount()
})

test('a pick without an effort restores the one the app changed along with the model', async ($, on) => {
  const app: App = {}
  const calls = fakeApp(on, app)
  const ui = await $.ui.mount(BESIDE)
  app.hold = tool => {
    if (tool === 'set_session_model') app.session!.effort = 'medium'
    return undefined
  }
  await ui.post(pick('claude-haiku-5-5', ''))
  expect(calls).toEqual(['set_session_model claude-haiku-5-5', 'set_session_effort high'])
  expect(await ui.find(button('Haiku 5.5 High'))).toBeDefined()
  await ui.unmount()
})

test('while the app answers nothing at all, a pick is given up soon and the next one goes through', async ($, on) => {
  const clock = mock.clock(on)
  const app: App = { hold: () => new Promise<void>(() => {}) }
  const calls = fakeApp(on, app)
  const toasts = toastsOf(on)
  const ui = await $.ui.mount(BESIDE)
  void ui.post(pick('claude-haiku-5-5', 'low'))
  await clock.settle()
  // The read before the change, then the one after it.
  await clock.advance(11_000)
  await clock.settle()
  expect(toasts).toEqual(['Change failed: no answer from the app'])
  await clock.advance(11_000)
  await clock.settle()
  app.hold = undefined
  await ui.post(pick('claude-sonnet-5-6', 'max'))
  expect(calls).toEqual(['set_session_model claude-sonnet-5-6', 'set_session_effort max'])
  await ui.unmount()
})

test('a state write that fails does not stop later picks',async ($, on) => {
  const calls = fakeApp(on)
  let writes = 0
  // The second write is the one that ends the first pick.
  on('state.set', (_, e, next) => (++writes === 2 ? { deny: 'refused' } : next(e)))
  const ui = await $.ui.mount(BESIDE)
  await ui.post(pick('claude-haiku-5-5', 'low'))
  await ui.post(pick('claude-sonnet-5-6', 'max'))
  expect(calls.slice(2)).toEqual(['set_session_model claude-sonnet-5-6', 'set_session_effort max'])
  await ui.unmount()
})

test('what the app set instead is told in the words of the panel', async ($, on) => {
  const app: App = {}
  fakeApp(on, app)
  const toasts = toastsOf(on)
  const ui = await $.ui.mount(BESIDE)
  app.hold = tool => {
    if (tool === 'set_session_effort') app.session!.effort = 'xhigh'
    return undefined
  }
  await ui.post(pick('claude-haiku-5-5', 'max'))
  expect(toasts).toEqual(['Now set to Haiku 5.5, effort Extra'])
  await ui.unmount()
})

test('let go well outside the panel, a drag changes nothing and the panel closes by itself', async ($, on) => {
  const calls = fakeApp(on)
  for (const [x, y] of [[-60, 80], [310, 80], [120, -60], [160, 220]] as const) {
    const ui = await open($, false)
    await ui.pointer({ type: 'move', ...LOW_SONNET, button: 'left' })
    await ui.pointer({ type: 'move', ...at(x, y), button: 'left' })
    await ui.pointer({ type: 'leave', x: 0, y: 5 })
    await ui.pointer({ type: 'up', ...at(x, y), button: 'left' })
    expect(await ui.find(HAIKU)).toBeDefined()
    await ui.advance(2100)
    expect(await ui.find(HAIKU)).toBeUndefined()
    await ui.unmount()
  }
  expect(calls).toEqual([])
})

test('another button released during a drag picks nothing', async ($, on) => {
  const calls = fakeApp(on)
  const ui = await open($, false)
  await ui.pointer({ type: 'move', ...LOW_SONNET, button: 'left' })
  await ui.pointer({ type: 'up', ...LOW_SONNET, button: 'right' })
  expect(calls).toEqual([])
  await ui.pointer({ type: 'up', ...LOW_SONNET, button: 'left' })
  expect(calls).toEqual(['set_session_model claude-sonnet-5-6', 'set_session_effort low'])
  await ui.unmount()
})

test('between two levels the selection holds on a little', async ($, on) => {
  fakeApp(on)
  const ui = await open($)
  // Medium is at 124 and High at 156: halfway is 140, and a pixel and a half more hold.
  for (const [x, level] of [[124, 'Medium'], [141, 'Medium'], [143, 'High'], [139, 'High'], [137, 'Medium']] as const) {
    await ui.pointer({ type: 'move', ...at(x, 86) })
    expect(await ui.find({ type: 'Text', text: new RegExp(`^${level}$`), in: 'grid' })).toBeDefined()
  }
  await ui.unmount()
})

type Node = { type?: string; props?: Record<string, unknown>; children?: unknown }

function flat(tree: unknown, found: Node[] = []): Node[] {
  if (Array.isArray(tree)) for (const child of tree) flat(child, found)
  else if (tree !== null && typeof tree === 'object') {
    const node = tree as Node
    found.push(node)
    flat(node.children ?? node.props?.children, found)
  }
  return found
}

const NAMES = ['Fable', 'Opus', 'Sonnet', 'Haiku']
const LABELS = ['Low', 'Medium', 'High', 'Extra', 'Max']
const MODEL_IDS = ['claude-fable-5-2', 'claude-opus-5-6', 'claude-sonnet-5-6', 'claude-haiku-5-5']
const EFFORT_IDS = ['low', 'medium', 'high', 'xhigh', 'max']

const centerOf = (n: Node) => {
  const px = (side: string, cell: number) => Number(n.props?.[side]) * cell
  return { x: px('left', 7.8) + px('width', 7.8) / 2, y: px('top', 16) + px('height', 16) / 2, size: px('width', 7.8) }
}
const LANDING = '#d9775748'
const isClay = (n: Node) => {
  const color = String(n.props?.backgroundColor)
  return color.startsWith('#d97757') && color !== LANDING
}
const boxesIn = (tree: unknown) => flat(tree).filter(n => n.type === 'Box' && n.props?.backgroundColor)
const ballIn = (tree: unknown) => boxesIn(tree).filter(isClay).map(centerOf).find(b => b.size > 14)

// The selection as a person sees it, from the drawing alone: the bold name, the
// level's label, the filled bars and the place the ball lands on. Null unless
// all of them agree.
function shownIn(tree: unknown) {
  const bold = flat(tree).filter(n => n.type === 'Text' && n.props?.bold).map(n => [n.children].flat(9).join(''))
  const filled = boxesIn(tree).filter(isClay).map(centerOf).filter(b => b.size < 12)
  const landing = boxesIn(tree).filter(n => n.props?.backgroundColor === LANDING).map(centerOf)
  const model = NAMES.findIndex(n => bold.includes(n))
  const effort = LABELS.findIndex(l => bold.includes(l))
  if (bold.length !== 2 || landing.length !== 1 || filled.length !== effort + 1) return null
  const x = 92 + effort * 32
  const y = 53 + model * 33
  const agrees = Math.hypot(landing[0]!.x - x, landing[0]!.y - y) < 0.01
    && filled.every(b => Math.abs(b.y - y) < 0.01) && Math.abs(Math.max(...filled.map(b => b.x)) - x) < 0.01
  return agrees ? { model, effort } : null
}

test('the ball leaves the button, glides to the hand and stays under it', async ($, on) => {
  fakeApp(on)
  const ui = await open($, false)
  const see = async () => ballIn(await ui.drawn({ in: 'grid' }))
  await ui.pointer({ type: 'move', ...at(124, 86), button: 'left' })
  const start = (await see())!
  // On its way from the button, below, to the pointer.
  expect(start.y > 90 && start.y < 200).toBe(true)
  await ui.advance(400)
  const end = (await see())!
  expect(Math.hypot(end.x - 124, end.y - 86) < 0.01).toBe(true)
  // From here on it does not trail behind.
  await ui.pointer({ type: 'move', ...at(200, 140), button: 'left' })
  const next = (await see())!
  expect(Math.hypot(next.x - 200, next.y - 140) < 0.01).toBe(true)
  await ui.unmount()
})

test('with less motion asked for, the ball does not glide', async ($, on) => {
  fakeApp(on)
  const ui = await $.ui.mount(BESIDE)
  await ui.setMotionReduced(true)
  await ui.post({ type: 'open' })
  await ui.resize({ columns: 24, rows: 2 })
  await ui.pointer({ type: 'down', x: 20, y: 1, button: 'left' })
  await ui.resize({ columns: 32, rows: 13 })
  await ui.pointer({ type: 'up', ...ON_BUTTON, button: 'left' })
  const ball = ballIn(await ui.drawn({ in: 'grid' }))!
  expect(Math.hypot(ball.x - 156, ball.y - 86) < 0.01).toBe(true)
  await ui.unmount()
})

// In pixels; 1 tries every pixel, and takes minutes.
const STEP = 6

test('at every point of a drag, what is shown is what a release picks', { timeoutMs: 60_000 }, async ($, on) => {
  const calls = fakeApp(on)
  let session = { model: 1, effort: 2 }
  const wrong: string[] = []
  const reached = new Set<string>()
  const ui = await $.ui.mount(BESIDE)
  // Without the glides, which change nothing of what is picked.
  await ui.setMotionReduced(true)
  await ui.post({ type: 'open' })
  // Points are reached from four sides in turn, as the selection holds on a little.
  const sides = [[-32, 0], [32, 0], [0, -33], [0, 33]] as const
  for (let y = 0; y < 208; y += STEP)
    for (let x = 0; x < 250; x += STEP) {
      const [fromX, fromY] = sides[(x + y) / STEP % 4]!
      await ui.resize({ columns: 24, rows: 2 })
      await ui.pointer({ type: 'down', x: 20, y: 1, button: 'left' })
      await ui.resize({ columns: 32, rows: 13 })
      await ui.pointer({ type: 'move', ...at(x + fromX, y + fromY), button: 'left' })
      await ui.pointer({ type: 'move', ...at(x, y), button: 'left' })
      const tree = await ui.drawn({ in: 'grid' })
      const shown = shownIn(tree)
      const ball = ballIn(tree)
      calls.length = 0
      await ui.pointer({ type: 'up', ...at(x, y), button: 'left' })
      const expected: string[] = []
      if (shown && y < 182) {
        if (shown.model !== session.model) expected.push('set_session_model ' + MODEL_IDS[shown.model])
        if (shown.effort !== session.effort) expected.push('set_session_effort ' + EFFORT_IDS[shown.effort])
        const isNear = Math.abs(shown.model - Math.min(3, Math.max(0, (y - 53) / 33))) <= 0.6
          // Between 48 and 72 it depends on where the pointer came from.
          && (x < 48 ? shown.effort === session.effort : x < 72 && shown.effort === session.effort || Math.abs(shown.effort - Math.min(4, Math.max(0, (x - 92) / 32))) <= 0.6)
        const isOnBars = x >= 88 && x <= 224 && y >= 49 && y <= 156
        if (isOnBars && (!ball || Math.hypot(ball.x - x, ball.y - y) > 0.01)) wrong.push(`${x},${y}: the ball is not under the pointer`)
        if (!isNear) wrong.push(`${x},${y}: far from the pointer`)
        session = shown
        reached.add(shown.model + '-' + shown.effort)
      } else {
        // Below the panel the current choice is shown, and nothing changes.
        if (shown?.model !== session.model || shown?.effort !== session.effort) wrong.push(`${x},${y}: not the current choice`)
        await ui.pointer({ type: 'down', ...ON_BUTTON, button: 'left' })
        await ui.pointer({ type: 'up', ...ON_BUTTON, button: 'left' })
      }
      if (!shown) wrong.push(`${x},${y}: the drawing disagrees with itself`)
      if (JSON.stringify(calls) !== JSON.stringify(expected)) wrong.push(`${x},${y}: shown ${expected}, picked ${calls}`)
    }
  expect(wrong.slice(0, 5)).toEqual([])
  expect(reached.size).toBe(20)
  await ui.unmount()
})

test('the colors suit both themes: the app\'s own, clay or see-through', async ($, on) => {
  fakeApp(on)
  const ui = await open($)
  const nodes = flat(await ui.drawn({ in: 'grid' }))
  const colors = new Set(nodes.flatMap(n => [n.props?.color, n.props?.backgroundColor, n.props?.borderColor]).filter(Boolean).map(String))
  expect(colors.has('inverseText')).toBe(true)
  const themed = ['text', 'inverseText', 'inactive', 'promptBorder']
  const isSeeThrough = (color: string) => /^#[0-9a-f]{8}$/.test(color)
  expect([...colors].filter(c => !themed.includes(c) && c !== '#d97757' && c !== '#808080' && !isSeeThrough(c))).toEqual([])
  await ui.unmount()
})

async function rightClick(ui: Awaited<ReturnType<typeof open>>) {
  await ui.resize({ columns: 24, rows: 2 })
  await ui.pointer({ type: 'down', x: 20, y: 1, button: 'right' })
  await ui.pointer({ type: 'up', x: 20, y: 1, button: 'right' })
}

test('a right click on the button goes back to the choice before, and another returns', async ($, on) => {
  const calls = fakeApp(on)
  const ui = await $.ui.mount(BESIDE)
  await ui.post({ type: 'open' })
  await ui.post(pick('claude-fable-5-2', 'max'))
  expect(await ui.find(button('Fable 5.2 Max'))).toBeDefined()
  calls.length = 0
  await rightClick(ui)
  expect(calls).toEqual(['set_session_model claude-opus-5-6', 'set_session_effort high'])
  expect(await ui.find(button('Opus 5.6 High'))).toBeDefined()
  await rightClick(ui)
  expect(await ui.find(button('Fable 5.2 Max'))).toBeDefined()
  // The grid stayed closed.
  expect(await ui.find(HAIKU)).toBeUndefined()
  await ui.unmount()
})

test('a right click also goes back from a choice made in the app', async ($, on) => {
  const session: Record<string, unknown> = { model: 'claude-opus-5-6', effort: 'high' }
  fakeApp(on, { session })
  const ui = await $.ui.mount(BESIDE)
  await ui.post({ type: 'open' })
  Object.assign(session, { model: 'claude-sonnet-5-6', effort: 'low' })
  await ui.post({ type: 'open' })
  await rightClick(ui)
  expect(session).toEqual({ model: 'claude-opus-5-6', effort: 'high', session_id: 'self' })
  await ui.unmount()
})

test('an effort the app leaves out for a while does not count as a choice', async ($, on) => {
  const session: Record<string, unknown> = { model: 'claude-fable-5-2', effort: 'max' }
  const calls = fakeApp(on, { session })
  const ui = await $.ui.mount(BESIDE)
  await ui.post({ type: 'open' })
  for (const effort of [undefined, 'high', undefined, 'high']) {
    Object.assign(session, { model: 'claude-opus-5-6', effort })
    await ui.post({ type: 'open' })
  }
  await rightClick(ui)
  expect(calls).toEqual(['set_session_model claude-fable-5-2', 'set_session_effort max'])
  await ui.unmount()
})

test('a right click goes back even from a pick made before anything was read', async ($, on) => {
  const calls = fakeApp(on)
  const ui = await $.ui.mount(BESIDE)
  await ui.post(pick('claude-fable-5-2', 'max'))
  calls.length = 0
  await rightClick(ui)
  expect(calls).toEqual(['set_session_model claude-opus-5-6', 'set_session_effort high'])
  await ui.unmount()
})

test('going back to a model without effort levels sets the model alone', async ($, on) => {
  const session: Record<string, unknown> = { model: 'claude-haiku-4-5-20251001' }
  const calls = fakeApp(on, {
    session,
    refuse: tool => {
      // The app drops the effort along with the model that had it.
      if (tool === 'get_session' && session.model === 'claude-haiku-4-5-20251001') delete session.effort
      return tool === 'set_session_effort' && session.model === 'claude-haiku-4-5-20251001' ? 'no levels' : undefined
    },
  })
  const toasts = toastsOf(on)
  const ui = await $.ui.mount(BESIDE)
  await ui.post({ type: 'open' })
  await ui.post(pick('claude-opus-5-6', 'high'))
  calls.length = 0
  await rightClick(ui)
  expect(calls).toEqual(['set_session_model claude-haiku-4-5-20251001'])
  expect(toasts).toEqual([])
  await ui.unmount()
})

test('with no choice before, a right click changes nothing and says so', async ($, on) => {
  const calls = fakeApp(on)
  const toasts = toastsOf(on)
  const ui = await $.ui.mount(BESIDE)
  await ui.post({ type: 'open' })
  await rightClick(ui)
  expect(calls).toEqual([])
  expect(toasts).toEqual(['No earlier choice to go back to yet'])
  await ui.unmount()
})

test('a right click while a pick waits for the app is ignored', async ($, on) => {
  const { open: release, opened } = gate()
  let isHeld = false
  const calls = fakeApp(on, { hold: tool => (isHeld && tool === 'set_session_model' ? opened : undefined) })
  const ui = await $.ui.mount(BESIDE)
  await ui.post({ type: 'open' })
  await ui.post(pick('claude-fable-5-2', 'high'))
  isHeld = true
  await ui.post(pick('claude-sonnet-5-6', 'high'))
  await rightClick(ui)
  release()
  await ui.advance(100)
  expect(calls).toEqual(['set_session_model claude-fable-5-2', 'set_session_model claude-sonnet-5-6'])
  expect(await ui.find(button('Sonnet 5.6 High'))).toBeDefined()
  await ui.unmount()
})

test('nothing is added outside the desktop app', async ($, on) => {
  fakeApp(on)
  const ui = await $.ui.mount({ ...BESIDE, surface: 'terminal' })
  expect(JSON.stringify(await ui.drawn()) ?? '').not.toMatch(/grid/)
  await ui.unmount()
})

test('a model that is not in the list leaves room for the effort on the button', async ($, on) => {
  fakeApp(on, { session: { model: 'claude-haiku-4-5-20251001', effort: 'medium' } })
  const ui = await $.ui.mount(BESIDE)
  await ui.post({ type: 'open' })
  expect(await ui.find(button('haiku-4-5 Medium'))).toBeDefined()
  await ui.unmount()
})

test('after a reload, a pick the app does not answer goes back to the stored choice', async ($, on) => {
  fakeApp(on, { refuse: () => 'gone' })
  const toasts = toastsOf(on)
  // What the mod had stored before it was loaded again.
  let stored: unknown = { shape: 'current-1', value: { model: 'claude-opus-5-6', effort: 'high' } }
  let version = 1
  on('state.get', () => ({ value: { value: stored, version } }))
  on('state.set', (_, e) => {
    stored = e.value
    return { value: { isSet: true, version: ++version } }
  })
  const ui = await $.ui.mount(BESIDE)
  await ui.post(pick('claude-haiku-5-5', 'low'))
  expect(toasts).toEqual(['Change failed: gone'])
  expect(version).toBe(3)
  expect(stored).toEqual({ shape: 'current-1', value: { model: 'claude-opus-5-6', effort: 'high' } })
  await ui.unmount()
})

test('a little past the grid, the selection stays instead of jumping back', async ($, on) => {
  const calls = fakeApp(on)
  // Left of Low, below Haiku, and past the right and the top edge.
  for (const [from, to, level] of [
    [[95, 122], [60, 122], 'Low'], [[95, 150], [95, 179], 'Low'], [[218, 86], [290, 86], 'Max'], [[95, 53], [95, -40], 'Low'],
  ] as const) {
    const ui = await open($, false)
    await ui.pointer({ type: 'move', ...at(from[0], from[1]), button: 'left' })
    await ui.pointer({ type: 'move', ...at(to[0], to[1]), button: 'left' })
    expect(await ui.find({ type: 'Text', text: new RegExp(`^${level}$`), in: 'grid' })).toBeDefined()
    await ui.unmount()
  }
  expect(calls).toEqual([])
})

test('moving down to the button without holding keeps the selection, and a click there picks nothing', async ($, on) => {
  const calls = fakeApp(on)
  const ui = await open($)
  await ui.pointer({ type: 'move', ...at(95, 152) })
  for (const [x, y] of [[95, 181], [95, 184], [60, 200], [160, 195]] as const) {
    await ui.pointer({ type: 'move', ...at(x, y) })
    expect(await ui.find({ type: 'Text', text: /^Low$/, in: 'grid' })).toBeDefined()
  }
  await ui.pointer({ type: 'down', ...ON_BUTTON, button: 'left' })
  await ui.pointer({ type: 'up', ...ON_BUTTON, button: 'left' })
  expect(await ui.find(HAIKU)).toBeUndefined()
  expect(calls).toEqual([])
  await ui.unmount()
})

test('when the pointer leaves the open panel, the selection stays until the panel closes', async ($, on) => {
  const calls = fakeApp(on)
  const ui = await open($)
  await ui.pointer({ type: 'move', ...LOW_SONNET })
  await ui.pointer({ type: 'leave', x: 0, y: 5 })
  await ui.advance(1500)
  expect(await ui.find({ type: 'Text', text: /^Low$/, in: 'grid' })).toBeDefined()
  await ui.advance(600)
  expect(await ui.find(HAIKU)).toBeUndefined()
  expect(calls).toEqual([])
  await ui.unmount()
})

const START = { cwd: '/', surface: 'desktop', isInteractive: true } as const

function fakeStart(on: On) {
  on('session.start', (_, e) => ({ cwd: e.cwd }))
}

test('an effort changed in the app reaches the button without a turn or a click', async ($, on) => {
  const clock = mock.clock(on)
  const app: App = {}
  fakeApp(on, app)
  fakeStart(on)
  await $.session.start(START)
  const ui = await $.ui.mount(BESIDE)
  await clock.settle()
  app.session!.effort = 'max'
  await clock.advance(5100)
  await clock.settle()
  expect(await ui.find(button('Opus 5.6 Max'))).toBeDefined()
  await ui.unmount()
})

test('while a repeated read is unanswered no other one is sent, and after it they go on', async ($, on) => {
  const clock = mock.clock(on)
  const app: App = {}
  fakeApp(on, app)
  fakeStart(on)
  await $.session.start(START)
  const ui = await $.ui.mount(BESIDE)
  await clock.settle()
  const { open: answer, opened } = gate()
  let reads = 0
  app.hold = () => (reads++, opened)
  await clock.advance(5100)
  await clock.settle()
  await clock.advance(4000)
  await clock.settle()
  expect(reads).toBe(1)
  answer()
  app.hold = undefined
  await clock.settle()
  app.session!.effort = 'low'
  await clock.advance(5100)
  await clock.settle()
  expect(await ui.find(button('Opus 5.6 Low'))).toBeDefined()
  await ui.unmount()
})

test('the open panel closes when the window loses the focus, and opens again', async ($, on) => {
  const calls = fakeApp(on)
  mock.clock(on)
  const ui = await open($)
  await ui.pointer({ type: 'move', ...LOW_SONNET })
  await ui.setWindowFocused(false)
  expect(await ui.find(HAIKU)).toBeUndefined()
  // The click that brings the window back may come before the news of its focus.
  await ui.resize({ columns: 24, rows: 2 })
  await ui.pointer({ type: 'down', x: 20, y: 1, button: 'left' })
  expect(await ui.find(HAIKU)).toBeDefined()
  await ui.setWindowFocused(true)
  expect(await ui.find(HAIKU)).toBeDefined()
  expect(calls).toEqual([])
  await ui.unmount()
})

const OPUS_NAME = at(30, 86)

test('a newer model used in the session takes the row of its family', async ($, on) => {
  mock.store(on)
  const calls = fakeApp(on, { session: { model: 'claude-opus-5-7', effort: 'high' } })
  let ui = await open($)
  expect(await ui.find(button('Opus 5.7 High'))).toBeDefined()
  expect(shownIn(await ui.drawn({ in: 'grid' }))).toEqual({ model: 1, effort: 2 })
  await ui.pointer({ type: 'down', ...LOW_SONNET, button: 'left' })
  await ui.pointer({ type: 'up', ...LOW_SONNET, button: 'left' })
  await ui.unmount()
  calls.length = 0
  ui = await open($)
  await ui.pointer({ type: 'down', ...OPUS_NAME, button: 'left' })
  await ui.pointer({ type: 'up', ...OPUS_NAME, button: 'left' })
  expect(calls).toEqual(['set_session_model claude-opus-5-7'])
  await ui.unmount()
})

test('a newer model is remembered next to those other sessions found', async ($, on) => {
  const clock = mock.clock(on)
  const stored: Record<string, unknown> = { models: ['claude-haiku-6'] }
  on('store.get', (_, e) => ({ value: stored[e.key] }))
  on('store.set', (_, e) => {
    stored[e.key] = e.value
    return { value: undefined }
  })
  fakeApp(on, { session: { model: 'claude-opus-5-10', effort: 'high' } })
  const ui = await open($)
  await clock.settle()
  expect(stored).toEqual({ models: ['claude-fable-5-2', 'claude-opus-5-10', 'claude-sonnet-5-6', 'claude-haiku-6'] })
  await ui.unmount()
})

test('a remembered model is offered in a new session', async ($, on) => {
  mock.store(on, { models: ['claude-opus-5-7'] })
  const calls = fakeApp(on, { session: { model: 'claude-sonnet-5-6', effort: 'high' } })
  const ui = await open($)
  await ui.pointer({ type: 'down', ...OPUS_NAME, button: 'left' })
  await ui.pointer({ type: 'up', ...OPUS_NAME, button: 'left' })
  expect(calls).toEqual(['set_session_model claude-opus-5-7'])
  expect(await ui.find(button('Opus 5.7 High'))).toBeDefined()
  await ui.unmount()
})

test('an older model, an unknown family or a damaged memory takes no row', async ($, on) => {
  mock.store(on, { models: ['claude-opus-5-5', 'claude-opus-4-20250514', 7, null] })
  const app: App = { session: { model: 'claude-opus-4-8', effort: 'high' } }
  const calls = fakeApp(on, app)
  for (const model of ['claude-opus-4-8', 'claude-nova-9', 'opus']) {
    app.session!.model = model
    const ui = await open($)
    calls.length = 0
    await ui.pointer({ type: 'down', ...OPUS_NAME, button: 'left' })
    await ui.pointer({ type: 'up', ...OPUS_NAME, button: 'left' })
    expect(calls).toEqual(['set_session_model claude-opus-5-6'])
    await ui.unmount()
  }
})

test('a model whose row a newer one took keeps its name on the button', async ($, on) => {
  mock.store(on, { models: ['claude-opus-5-7'] })
  fakeApp(on)
  const ui = await $.ui.mount(BESIDE)
  await ui.post({ type: 'open' })
  expect(await ui.find(button('Opus 5.6 High'))).toBeDefined()
  await ui.unmount()
})

test('what another session finds meanwhile does not void a pick on the panel shown', async ($, on) => {
  const clock = mock.clock(on)
  const stored: Record<string, unknown> = { models: ['claude-haiku-5-6'] }
  on('store.get', (_, e) => ({ value: stored[e.key] }))
  on('store.set', (_, e) => {
    stored[e.key] = e.value
    return { value: undefined }
  })
  const app: App = {}
  const calls = fakeApp(on, app)
  const ui = await $.ui.mount(BESIDE)
  stored.models = ['claude-haiku-6']
  app.session!.model = 'claude-opus-5-7'
  await ui.post({ type: 'open' })
  await clock.settle()
  await ui.post(pick('claude-haiku-5-6', 'high'))
  expect(calls).toEqual(['set_session_model claude-haiku-5-6'])
  await ui.unmount()
})
