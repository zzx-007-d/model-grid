import type { ClientSurface, RenderElement } from 'claude-code'

import type { Choice } from '../types'
import { EFFORTS, MODELS, labelOf } from './options'

// The layout is in pixels and is converted to the surface's character cells.
// shortcut: cell size measured on Desktop at 100% zoom, which scales it with the rest;
// read it from the engine if the panel looks stretched.
const CELL_X = 7.8
const CELL_Y = 16
// Desktop reported 14 rows of room above the prompt: a taller panel is cut.
const OPEN_ROWS = 13
const CLOSED_ROWS = 2
const OPEN_COLUMNS = 32
const CLOSED_COLUMNS = 24

const WIDTH = OPEN_COLUMNS * CELL_X
const HEIGHT = OPEN_ROWS * CELL_Y
const PANEL_HEIGHT = 176
const BUTTON_HEIGHT = 26
const BUTTON_TOP = HEIGHT - BUTTON_HEIGHT
const MAX_BUTTON_WIDTH = CLOSED_COLUMNS * CELL_X
// The middle of the first level, and the distance between levels and models.
const X0 = 92
const Y0 = 53
const STEP_X = 32
const STEP_Y = 33
const NAMES_LEFT = 18
const NAMES_RIGHT = 72
// Coming from the levels, a name is taken only this far in: a hand that goes a
// little past the first level stays on it.
const NAMES_DEEP = 48
// Between the names and the levels: the ball's place while the effort is unknown.
const NO_EFFORT_X = 76
// How far past the panel's edges a release still picks.
const MARGIN = 48
// The largest circle: a 'round' border turns no more than 24 pixels into one.
const BALL = 24
// How far the ball goes past the outer levels, in steps.
const SLACK = 0.35
// How far past the middle between two levels the pointer goes before the other
// one is taken, in steps: a hand at rest there does not make it flicker.
const STICKY = 0.05
// What is left of a jump after each frame: it is over in about a fifth of a second.
const FADE = 0.68
const FRAME_MS = 16
// How long the panel waits for a pointer that went off it.
const AWAY_MS = 2000

// Read off the app's dark theme: the bar and the message box above and below the button.
const DARK = {
  PANEL: '#252525',
  EDGE: '#404040',
  BUTTON: '#303030',
  BUTTON_LIT: '#3c3c3c',
  DOT: '#707070',
  DOT_NEAR: '#a0a0a0',
  MUTED: '#a8a8a8',
  BRIGHT: '#efefef',
  CLAY: '#d97757',
  CLAY_TEXT: '#d97757',
  CLAY_FAR: '#ad6048',
  LANDING: '#5a3b30',
  SHADOW: '#00000050',
}
const LIGHT: typeof DARK = {
  PANEL: '#ffffff',
  EDGE: '#d6d5d1',
  BUTTON: '#ffffff',
  BUTTON_LIT: '#f0efeb',
  DOT: '#94928c',
  DOT_NEAR: '#75736d',
  MUTED: '#6b6963',
  BRIGHT: '#1f1e1d',
  CLAY: '#d97757',
  // Darker than the ball, to be readable on white.
  CLAY_TEXT: '#b04f2f',
  CLAY_FAR: '#cc7f63',
  LANDING: '#f3d8cd',
  SHADOW: '#00000030',
}

// A model and a level, by their place in the lists.
type Spot = { model: number; effort: number }
type Point = { x: number; y: number }
// Where the ball is: on the current choice, under the pointer, in the column of
// the current level beside the names, or carried off the panel.
type Grip = 'home' | 'free' | 'name' | 'off'
// What is still to be covered after a jump, fading to nothing: by the ball, by
// the place it lands on, and by the button's dot after a pick.
type Slip = { ball: Point; landing: Point; pop: number }
type Local = {
  isOpen: boolean
  // 'opening' until the press that opened the panel is released. While 'none'
  // the selection follows the pointer all the same, and a click picks.
  press: 'none' | 'opening' | 'open'
  // What the panel shows as selected, and so the only thing a release can pick;
  // null on the current choice. On a name its effort is not used: see selected.
  over: Spot | null
  grip: Grip
  // The pointer, kept to where the ball may go; null while the ball is home.
  hand: Point | null
  // Set while something is still moving, and a timer runs for as long.
  slip?: Slip
  isLit?: boolean
  // Set while the pointer is off the panel; a new one each time.
  away?: object
  // Whether the window had the focus when last drawn.
  hadFocus?: boolean
}

const HOME = { over: null, grip: 'home', hand: null } as const
const CLOSED: Local = { isOpen: false, press: 'none', ...HOME }
const STILL: Slip = { ball: { x: 0, y: 0 }, landing: { x: 0, y: 0 }, pop: 0 }

const step = (position: number, count: number, before: number | undefined) => {
  const inside = Math.min(count - 1, Math.max(0, position))

  return before !== undefined && Math.abs(inside - before) < 0.5 + STICKY ? before : Math.round(inside)
}

const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value))
const free = (position: number, count: number) => clamp(position, -SLACK, count - 1 + SLACK)
const place = (spot: Spot): Point => ({ x: X0 + spot.effort * STEP_X, y: Y0 + spot.model * STEP_Y })
const isKnown = (spot: Spot) => spot.model >= 0 && spot.effort >= 0
const plus = (a: Point, b: Point): Point => ({ x: a.x + b.x, y: a.y + b.y })
const minus = (a: Point, b: Point): Point => ({ x: a.x - b.x, y: a.y - b.y })

// One frame on; undefined once nothing is left that a person could see.
function faded({ ball, landing, pop }: Slip): Slip | undefined {
  const left = Math.max(Math.abs(ball.x), Math.abs(ball.y), Math.abs(landing.x), Math.abs(landing.y), pop * 10)
  if (left < 0.4) return undefined
  const fade = (p: Point) => ({ x: p.x * FADE, y: p.y * FADE })

  return { ball: fade(ball), landing: fade(landing), pop: pop * FADE }
}

const between = (from: number, to: number, share: number) => from + (to - from) * share

function mix(from: string, to: string, share: number) {
  const channel = (at: number) =>
    Math.round(between(parseInt(from.slice(at, at + 2), 16), parseInt(to.slice(at, at + 2), 16), share))
      .toString(16).padStart(2, '0')

  return `#${channel(1)}${channel(3)}${channel(5)}`
}

export default function Grid(
  { current, isLight }: { current: Choice; isLight: boolean },
  surface: ClientSurface<Local>,
) {
  const { Box, Text } = surface.elements
  const {
    PANEL, EDGE, BUTTON, BUTTON_LIT, DOT, DOT_NEAR, MUTED, BRIGHT, CLAY, CLAY_TEXT, CLAY_FAR, LANDING, SHADOW,
  } = isLight ? LIGHT : DARK
  const chosen = {
    effort: EFFORTS.findIndex(e => e.id === current.effort),
    model: MODELS.findIndex(m => m.id === current.model),
  }
  // The id of a model not in the list is shortened, to leave room for the effort.
  const modelLabel = labelOf(MODELS, current.model).replace(/^claude-|-\d{8}$/g, '') || 'Model'
  const effortLabel = labelOf(EFFORTS, current.effort) || '–'
  const buttonWidth = Math.min(MAX_BUTTON_WIDTH, 42 + (modelLabel.length + 1 + effortLabel.length) * CELL_X)

  const buttonDot = { x: WIDTH - buttonWidth + 17, y: BUTTON_TOP + BUTTON_HEIGHT / 2 }
  const nameX = chosen.effort < 0 ? NO_EFFORT_X : place(chosen).x
  // On a name the effort is the current one, even if it changed since the pointer came.
  const selected = (l: Local): Spot =>
    l.over ? { model: l.over.model, effort: l.grip === 'name' ? chosen.effort : l.over.effort } : chosen
  // Where the ball is going; it starts from the button's dot.
  const ballOf = (l: Local) => {
    if (l.isOpen && l.hand) return l.grip === 'name' ? { x: nameX, y: l.hand.y } : l.hand

    return l.isOpen && isKnown(chosen) ? place(chosen) : buttonDot
  }

  const hadFocus = surface.isWindowFocused
  if (surface.state === undefined) surface.setState({ ...CLOSED, hadFocus })
  // Only losing the focus closes the panel: the click that opens it may be the one
  // that brings the window back, and come before the news of its focus.
  else if (surface.state.hadFocus !== hadFocus)
    surface.setState({ ...(hadFocus ? surface.state : { ...CLOSED, slip: surface.state.slip }), hadFocus })
  // Set again on every draw, so that it knows the current choice.
  surface.onPointer(e => {
    const local = surface.state ?? CLOSED
    // The region grows up and left, so only distances from its bottom right
    // corner stay the same when the panel opens under the pointer.
    const x = WIDTH - (surface.columns - (e.fine?.x ?? e.x + 0.5)) * CELL_X
    const y = HEIGHT - (surface.rows - (e.fine?.y ?? e.y + 0.5)) * CELL_Y
    const isOnButton = y >= BUTTON_TOP && x >= WIDTH - buttonWidth
    // On a model's name the effort stays as it is, known or not. From the button down,
    // or well past its other edges, there is nothing to pick.
    const isOnName = x < (local.grip === 'free' ? NAMES_DEEP : NAMES_RIGHT)
    const isOff = y >= BUTTON_TOP || y < -MARGIN || x < -MARGIN || x > WIDTH + MARGIN
    const spot = isOff ? null : {
      model: step((y - Y0) / STEP_Y, MODELS.length, local.over?.model),
      effort: isOnName ? chosen.effort : step((x - X0) / STEP_X, EFFORTS.length, local.over?.effort),
    }
    const held = (press: Local['press']): Pick<Local, 'over' | 'grip' | 'hand'> =>
      spot ? {
        over: spot,
        grip: isOnName ? 'name' : 'free',
        hand: place({
          effort: isOnName ? chosen.effort : free((x - X0) / STEP_X, EFFORTS.length),
          model: free((y - Y0) / STEP_Y, MODELS.length),
        }),
      }
      // Not held, the last selection stays on show: only a click picks.
      : press === 'none' ? { over: local.over, grip: local.grip, hand: local.hand }
      : { over: null, grip: 'off', hand: { x: clamp(x, 12, WIDTH - 12), y: clamp(y, 12, HEIGHT - 12) } }

    // Shows the next state; what jumps on the way there glides instead.
    const go = (next: Local, pop = 0) => {
      const before = local.slip ?? STILL
      const isJump = next.isOpen && (local.grip !== next.grip || !local.isOpen)
      const slip = surface.isMotionReduced ? undefined : faded({
        ball: isJump ? minus(plus(ballOf(local), before.ball), ballOf(next)) : before.ball,
        landing: isKnown(selected(local)) && isKnown(selected(next))
          ? minus(plus(place(selected(local)), before.landing), place(selected(next)))
          : STILL.landing,
        pop: pop || before.pop,
      })
      // A running timer finds nothing left and stops by itself.
      surface.setState({ ...next, hadFocus: local.hadFocus, slip: slip ?? (local.slip && STILL) })
      if (!slip || local.slip) return
      const stop = surface.every(FRAME_MS, () => {
        const now = surface.state
        const rest = now?.slip && faded(now.slip)
        if (!rest) stop()
        if (now) surface.setState({ ...now, slip: rest })
      })
    }

    // Clicks and typing elsewhere in the app are not heard here, so time closes the panel.
    const waitAway = (shown: Pick<Local, 'over' | 'grip' | 'hand'>) => {
      const away = {}
      go({ isOpen: true, press: 'none', over: shown.over, grip: shown.grip, hand: shown.hand, away })
      const stop = surface.every(AWAY_MS, () => {
        stop()
        const now = surface.state
        if (now?.away === away) surface.setState({ ...CLOSED, hadFocus: now.hadFocus, slip: now.slip })
      })
    }

    if (!local.isOpen) {
      if (e.type === 'down' && e.button === 'left' && isOnButton) {
        go({ isOpen: true, press: 'opening', ...held('opening') })
        surface.post({ type: 'open' })
      } else if (e.type === 'move' || e.type === 'leave') {
        const isLit = e.type === 'move' && isOnButton
        if (isLit !== (local.isLit ?? false)) go({ ...CLOSED, isLit })
      }
    } else if (e.type === 'down' && e.button === 'left') {
      if (isOnButton) go({ ...CLOSED, isLit: true })
      else if (spot) go({ isOpen: true, press: 'open', ...held('open') })
    } else if (e.type === 'move') {
      go({ isOpen: true, press: local.press, ...held(local.press) })
    } else if (e.type === 'up' && e.button === 'left' && local.press !== 'none') {
      // Outside the region no 'leave' may follow: the pointer is already gone.
      if (!spot && (x < 0 || x > WIDTH || y < 0 || y > HEIGHT)) return waitAway(HOME)
      // Released below the panel: the click that opened, or a drag called off.
      // What is picked is what is drawn as selected, never a spot not shown yet.
      if (!spot || !local.over)
        return go({ isOpen: true, press: 'none', ...(spot ? held('none') : HOME) })
      const { model, effort } = selected(local)
      // The effort shown may be older than the app's: on a name none is sent.
      surface.post({ type: 'pick', model: MODELS[model]!.id, effort: local.grip === 'name' ? '' : EFFORTS[effort]?.id ?? '' })
      go(CLOSED, 1)
    } else if (e.type === 'leave' && local.press === 'none') {
      waitAway(local)
    }
  })

  const local = surface.state ?? CLOSED

  // Desktop rounds only a box with a border: 'single' by 8 pixels, 'round' by 12.
  const box = (
    left: number, top: number, width: number, height: number,
    color: string, borderColor = color, borderStyle = 'single',
  ) => (
    <Box
      position="absolute"
      left={left / CELL_X}
      top={top / CELL_Y}
      width={width / CELL_X}
      height={height / CELL_Y}
      padding={0}
      backgroundColor={color}
      borderStyle={borderStyle}
      borderColor={borderColor}
    />
  )
  const label = (
    left: number, middle: number, width: number, text: RenderElement,
    justifyContent: 'flex-start' | 'center' = 'flex-start',
  ) => (
    <Box
      position="absolute"
      left={left / CELL_X}
      top={(middle - CELL_Y / 2) / CELL_Y}
      width={width / CELL_X}
      height={1}
      justifyContent={justifyContent}
    >
      {text}
    </Box>
  )

  const circle = (at: Point, size: number, color: string, borderColor = color) =>
    box(at.x - size / 2, at.y - size / 2, size, size, color, borderColor, 'round')

  const slip = local.slip ?? STILL

  const button = (right: number, top: number, color: string, dot: number, dotColor: string) => {
    const left = right - buttonWidth
    const middle = top + BUTTON_HEIGHT / 2

    return [
      box(left, top, buttonWidth, BUTTON_HEIGHT, color, EDGE),
      circle({ x: left + 17, y: middle }, dot, dotColor),
      label(left + 31, middle, buttonWidth - 40, (
        <Text color={BRIGHT} wrap="truncate-end">
          {modelLabel} <Text color={MUTED}>{effortLabel}</Text>
        </Text>
      )),
    ]
  }

  if (!local.isOpen)
    return (
      <Box width={CLOSED_COLUMNS} height={CLOSED_ROWS}>
        {button(
          MAX_BUTTON_WIDTH, CLOSED_ROWS * CELL_Y - BUTTON_HEIGHT, local.isLit ? BUTTON_LIT : BUTTON,
          8 + Math.max(0, chosen.effort) + slip.pop * 8, CLAY,
        )}
      </Box>
    )

  const shown = selected(local)
  const ball = plus(ballOf(local), slip.ball)
  const landing = plus(place(shown), slip.landing)
  // The ball weighs more the more effort it is over, and a little more in the hand.
  const ballSize = (local.press === 'none' ? 15 : 17) + clamp((ball.x - X0) / STEP_X, 0, EFFORTS.length - 1) * 1.5

  return (
    <Box width={OPEN_COLUMNS} height={OPEN_ROWS}>
      {box(0, 0, WIDTH, PANEL_HEIGHT, PANEL, EDGE, 'round')}
      {label(NAMES_LEFT, 21, 50, <Text color={MUTED}>Effort</Text>)}
      {isKnown(shown) && label(landing.x - 27, 21, 54, (
        <Text bold color={CLAY_TEXT}>{EFFORTS[shown.effort]!.label}</Text>
      ), 'center')}
      {isKnown(shown) && circle(landing, BALL, LANDING)}
      {MODELS.map((model, m) => {
        const isRow = m === shown.model
        const middle = Y0 + m * STEP_Y
        // How much of the ball this row feels: all on it, nothing a row away.
        const share = clamp(1 - Math.abs(ball.y - middle) / STEP_Y, 0, 1)
        const lift = share * share * (3 - 2 * share)

        return [
          label(NAMES_LEFT, middle, 54, (
            <Text bold={isRow} color={mix(MUTED, BRIGHT, lift)}>{model.label.split(' ')[0]}</Text>
          )),
          EFFORTS.map((_, e) => {
            const x = X0 + e * STEP_X
            const far = Math.abs(ball.x - x) / STEP_X
            const near = lift * Math.exp(-far * far)
            // Under the ball a level sinks into it, and comes out as it leaves.
            const sunk = lift * Math.exp(-((far * 2.6) ** 2))
            const rest = 5.5 + e
            const width = between(rest, 8, lift)
            const height = between(between(rest, 8 + e * 4 + near * 3, lift), 8, sunk)
            const color = isRow && e <= shown.effort ? mix(CLAY_FAR, CLAY, near)
              // The current choice stays marked while another is selected.
              : m === chosen.model && e === chosen.effort ? BRIGHT
              : mix(DOT, DOT_NEAR, lift)

            return box(x - width / 2, middle - height / 2, width, height, color)
          }),
        ]
      })}
      {/* Open, the ball is off the button and in the hand. */}
      {button(WIDTH, BUTTON_TOP, BUTTON_LIT, 6, DOT)}
      {circle(plus(ball, { x: 0, y: 1.5 }), Math.min(BALL, ballSize + 3), SHADOW, '#00000000')}
      {circle(ball, ballSize, CLAY)}
    </Box>
  )
}
