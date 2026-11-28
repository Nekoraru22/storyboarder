/* global describe it */
const assert = require('assert')

const StrokeStabilizer = require('../../src/js/window/storyboarder-sketch-pane/stroke-stabilizer')

const pt = (x, y, pressure = 0.5) => ({ x, y, pressure, pointerType: 'pen', tiltX: 0, tiltY: 0 })

const close = (actual, expected, epsilon = 1e-9) =>
  assert.ok(Math.abs(actual - expected) < epsilon, `expected ${actual} to be close to ${expected}`)

// run a full stroke through the stabilizer, returning everything it emits
const run = (stabilizer, points) => {
  let out = [stabilizer.begin(points[0])]
  for (let p of points.slice(1, -1)) {
    let result = stabilizer.push(p)
    if (result) out.push(result)
  }
  return out.concat(stabilizer.end(points[points.length - 1]))
}

describe('StrokeStabilizer', () => {
  describe('strength', () => {
    it('clamps and rounds strength to 0..100', () => {
      assert.equal(new StrokeStabilizer({ strength: -10 }).strength, 0)
      assert.equal(new StrokeStabilizer({ strength: 250 }).strength, 100)
      assert.equal(new StrokeStabilizer({ strength: 42.4 }).strength, 42)
      assert.equal(new StrokeStabilizer({ strength: undefined }).strength, 0)
      assert.equal(new StrokeStabilizer({ strength: 'abc' }).strength, 0)
    })

    it('maps strength to radius', () => {
      assert.equal(StrokeStabilizer.radiusForStrength(0), 0)
      assert.equal(StrokeStabilizer.radiusForStrength(100), StrokeStabilizer.MAX_RADIUS)
      close(StrokeStabilizer.radiusForStrength(50), StrokeStabilizer.MAX_RADIUS / 4)
    })

    it('is disabled at 0 and enabled above', () => {
      assert.equal(new StrokeStabilizer({ strength: 0 }).isEnabled(), false)
      assert.equal(new StrokeStabilizer({ strength: 1 }).isEnabled(), true)
    })
  })

  describe('with strength 0', () => {
    it('returns every input point unchanged (same objects)', () => {
      let s = new StrokeStabilizer({ strength: 0 })
      let input = [pt(0, 0, 0.1), pt(0.3, 0.1, 0.9), pt(5, 7, 0.4), pt(100, -3, 0.2), pt(101, -3, 0)]
      let output = run(s, input)
      assert.equal(output.length, input.length)
      input.forEach((p, i) => assert.strictEqual(output[i], p))
    })
  })

  describe('pulled string', () => {
    it('begin returns the first point unchanged', () => {
      let s = new StrokeStabilizer({ strength: 50 })
      let p = pt(10, 20)
      assert.strictEqual(s.begin(p), p)
    })

    it('ignores movement inside the radius', () => {
      let s = new StrokeStabilizer({ strength: 50 }) // radius 20
      s.begin(pt(0, 0))
      assert.equal(s.push(pt(5, 5)), null)
      assert.equal(s.push(pt(-10, 10)), null)
      assert.equal(s.push(pt(20, 0)), null)
    })

    it('trails the pointer at exactly `radius` once outside', () => {
      let s = new StrokeStabilizer({ strength: 50 }) // radius 20
      s.begin(pt(0, 0))
      let a = s.push(pt(50, 0))
      close(a.x, 30)
      close(a.y, 0)

      let b = s.push(pt(30, 40)) // distance from (30,0) is 40
      close(b.x, 30)
      close(b.y, 20)
      close(Math.hypot(30 - b.x, 40 - b.y), 20)
    })

    it('removes jitter from a noisy straight line', () => {
      let s = new StrokeStabilizer({ strength: 60 })
      let input = [pt(0, 0)]
      for (let i = 1; i <= 200; i++) {
        input.push(pt(i * 3, (i % 2 ? 1 : -1) * 4)) // zig-zag ±4px
      }
      s.begin(input[0])
      // only the stabilized points (not the catch-up tail, which goes to the real last point)
      let output = input.slice(1).map(p => s.push(p)).filter(Boolean)
      let maxDeviation = Math.max(...output.map(p => Math.abs(p.y)))
      assert.ok(output.length > 10)
      assert.ok(maxDeviation < 1.5, `deviation ${maxDeviation} should be well below the 4px jitter`)
    })

    it('emits at most one point per input point', () => {
      let s = new StrokeStabilizer({ strength: 30 })
      s.begin(pt(0, 0))
      for (let i = 1; i < 50; i++) {
        let r = s.push(pt(i * 10, i * 7))
        assert.ok(r === null || typeof r.x === 'number')
      }
    })

    it('keeps the extra pointer fields of the latest input point', () => {
      let s = new StrokeStabilizer({ strength: 50 })
      s.begin(pt(0, 0))
      let r = s.push({ x: 100, y: 0, pressure: 0.5, pointerType: 'pen', tiltX: 12, tiltY: -7 })
      assert.equal(r.pointerType, 'pen')
      assert.equal(r.tiltX, 12)
      assert.equal(r.tiltY, -7)
    })

    it('does not leak internal state through returned points', () => {
      let s = new StrokeStabilizer({ strength: 50 })
      s.begin(pt(0, 0))
      let r = s.push(pt(100, 0))
      r.x = 9999
      let r2 = s.push(pt(200, 0))
      close(r2.x, 180)
    })
  })

  describe('pressure smoothing', () => {
    it('smooths sudden pressure changes', () => {
      let s = new StrokeStabilizer({ strength: 100 })
      s.begin(pt(0, 0, 0.2))
      let r = s.push(pt(200, 0, 1.0))
      assert.ok(r.pressure > 0.2 && r.pressure < 0.4, `pressure ${r.pressure} should move only a little towards 1.0`)
    })

    it('converges to a steady pressure', () => {
      let s = new StrokeStabilizer({ strength: 100 })
      s.begin(pt(0, 0, 0.2))
      let r
      for (let i = 1; i <= 60; i++) r = s.push(pt(i * 100, 0, 0.8))
      close(r.pressure, 0.8, 1e-3)
    })

    it('stronger stabilization smooths pressure more', () => {
      let weak = new StrokeStabilizer({ strength: 10 })
      let strong = new StrokeStabilizer({ strength: 90 })
      weak.begin(pt(0, 0, 0))
      strong.begin(pt(0, 0, 0))
      let w = weak.push(pt(500, 0, 1))
      let st = strong.push(pt(500, 0, 1))
      assert.ok(w.pressure > st.pressure)
    })

    it('keeps the pressure monotonic for a monotonic input ramp', () => {
      let s = new StrokeStabilizer({ strength: 70 })
      s.begin(pt(0, 0, 0))
      let prev = 0
      for (let i = 1; i <= 100; i++) {
        let r = s.push(pt(i * 5, 0, i / 100))
        if (r) {
          assert.ok(r.pressure >= prev)
          prev = r.pressure
        }
      }
    })
  })

  describe('catch-up at the end of the stroke', () => {
    it('ends exactly on the last real point', () => {
      let s = new StrokeStabilizer({ strength: 80 })
      let last = pt(300, 120, 0)
      let output = run(s, [pt(0, 0), pt(100, 40), pt(200, 80), last])
      assert.strictEqual(output[output.length - 1], last)
    })

    it('fills the gap between the trailing tip and the end point', () => {
      let s = new StrokeStabilizer({ strength: 100 }) // radius 80
      s.begin(pt(0, 0))
      s.push(pt(200, 0)) // tip at 120
      let tail = s.end(pt(200, 0))
      assert.ok(tail.length >= 2 && tail.length <= StrokeStabilizer.MAX_CATCH_UP_STEPS)
      // strictly advancing towards the end point
      let xs = [120].concat(tail.map(p => p.x))
      for (let i = 1; i < xs.length; i++) assert.ok(xs[i] > xs[i - 1])
      assert.equal(tail[tail.length - 1].x, 200)
    })

    it('catches up even if the pointer never left the radius', () => {
      let s = new StrokeStabilizer({ strength: 100 })
      s.begin(pt(0, 0))
      assert.equal(s.push(pt(30, 0)), null)
      let tail = s.end(pt(30, 0))
      assert.equal(tail[tail.length - 1].x, 30)
    })

    it('ramps catch-up pressure towards the last move pressure, not the pointerup pressure', () => {
      let s = new StrokeStabilizer({ strength: 100 })
      s.begin(pt(0, 0, 0.5))
      s.push(pt(200, 0, 0.5))
      let tail = s.end(pt(200, 0, 0)) // pointerup reports 0 pressure for pens
      for (let p of tail.slice(0, -1)) close(p.pressure, 0.5, 1e-9)
      assert.equal(tail[tail.length - 1].pressure, 0)
    })

    it('returns only the end point when already there', () => {
      let s = new StrokeStabilizer({ strength: 50 })
      let p = pt(0, 0)
      s.begin(p)
      let end = pt(0, 0)
      assert.deepStrictEqual(s.end(end), [end])
    })

    it('resets so the next stroke starts fresh', () => {
      let s = new StrokeStabilizer({ strength: 50 })
      s.begin(pt(0, 0))
      s.push(pt(100, 0))
      s.end(pt(100, 0))
      s.begin(pt(500, 500))
      assert.equal(s.push(pt(505, 505)), null)
      let r = s.push(pt(600, 500))
      close(r.x, 580)
    })
  })
})
