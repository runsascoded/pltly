import { describe, it, expect } from 'vitest'
import { touchSequence, type TouchSequenceEnd } from './tap'

/** A touch event (as Node reads it: no `TouchEvent`, so `pointOf` takes `clientX` / `clientY`): the fingers still
 *  down, and the point that changed. */
const touch = (down: number, x: number, y = 0) =>
  ({ touches: { length: down }, clientX: x, clientY: y }) as unknown as TouchEvent

/** Runs `steps` (`['down' | 'up', fingers down after it, x]`) through one sequence: each `up`'s result. */
function run(steps: ['down' | 'up', number, number][]): (TouchSequenceEnd | undefined)[] {
  const seq = touchSequence()
  return steps.flatMap(([kind, down, x]) => kind === 'down' ? (seq.down(touch(down, x)), []) : [seq.up(touch(down, x))])
}

describe('touchSequence', () => {
  it('one finger: its start and end', () => {
    expect(run([['down', 1, 10], ['up', 0, 14]])).toEqual([{ start: { x: 10, y: 0 }, end: { x: 14, y: 0 }, multi: false }])
  })

  it('two fingers, one event per finger (as Chrome sends them): multi, decided when the last lifts', () => {
    // (A lands at 30, B at 50; A lifts at 50, where B landed)
    expect(run([['down', 1, 30], ['down', 2, 50], ['up', 1, 50], ['up', 0, 70]])).toEqual([
      undefined,
      { start: { x: 30, y: 0 }, end: { x: 70, y: 0 }, multi: true },
    ])
  })

  it('two fingers in one event; then a fresh one-finger sequence', () => {
    expect(run([['down', 2, 30], ['up', 0, 50], ['down', 1, 5], ['up', 0, 5]])).toEqual([
      { start: null, end: { x: 50, y: 0 }, multi: true },
      { start: { x: 5, y: 0 }, end: { x: 5, y: 0 }, multi: false },
    ])
  })

  it("a finger down off the target (not counted) still makes a second one multi", () => {
    const seq = touchSequence()
    seq.down(touch(1, 30), null)
    seq.down(touch(2, 50))
    expect([seq.up(touch(1, 50)), seq.up(touch(0, 70))]).toEqual([undefined, { start: null, end: { x: 70, y: 0 }, multi: true }])
  })
})
