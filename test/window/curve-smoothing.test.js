/* global describe it */
const assert = require('assert')

const CurveSmoother = require('../../src/js/window/storyboarder-sketch-pane/curve-smoother')

const pt = (x, y, pressure = 0.5) => ({ x, y, pressure, pointerType: 'pen', tiltX: 0, tiltY: 0 })

const run = (smoother, points) => {
  let out = smoother.begin(points[0]).slice()
  for (let p of points.slice(1, -1)) out = out.concat(smoother.push(p))
  return out.concat(smoother.end(points[points.length - 1]))
}

const arc = (n, r = 150) => {
  let pts = []
  for (let i = 0; i <= n; i++) {
    let a = -Math.PI / 2 + Math.PI * i / n
    pts.push(pt(Math.cos(a) * r, Math.sin(a) * r))
  }
  return pts
}

// discrete curvature along a polyline, sampled over a window of `w` points
const curvatures = (pts, w = 3) => {
  let k = []
  for (let i = w; i < pts.length - w; i++) {
    let a = pts[i - w], b = pts[i], c = pts[i + w]
    let d = Math.atan2(c.y - b.y, c.x - b.x) - Math.atan2(b.y - a.y, b.x - a.x)
    while (d > Math.PI) d -= 2 * Math.PI
    while (d < -Math.PI) d += 2 * Math.PI
    k.push(Math.abs(d) / (Math.hypot(b.x - a.x, b.y - a.y) + Math.hypot(c.x - b.x, c.y - b.y)))
  }
  return k
}

const distanceToSegment = (p, a, b) => {
  let dx = b.x - a.x, dy = b.y - a.y
  let t = Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / (dx * dx + dy * dy || 1)))
  return Math.hypot(p.x - (a.x + t * dx), p.y - (a.y + t * dy))
}

describe('CurveSmoother', () => {
  it('starts on the first point and ends on the last one (same objects)', () => {
    let s = new CurveSmoother()
    let input = [pt(0, 0), pt(50, 10), pt(100, 60), pt(120, 140)]
    let out = run(s, input)
    assert.strictEqual(out[0], input[0])
    assert.strictEqual(out[out.length - 1], input[input.length - 1])
  })

  it('emits a single start point for a tap', () => {
    let s = new CurveSmoother()
    let p = pt(10, 10)
    assert.deepStrictEqual(s.begin(p), [p])
    let end = pt(10, 10, 0)
    let tail = s.end(end)
    assert.strictEqual(tail[tail.length - 1], end)
    tail.forEach(q => { assert.equal(q.x, 10); assert.equal(q.y, 10) })
  })

  it('subdivides sparse input into short steps', () => {
    let s = new CurveSmoother({ step: 3 })
    let out = run(s, arc(6))
    for (let i = 1; i < out.length; i++) {
      let d = Math.hypot(out[i].x - out[i - 1].x, out[i].y - out[i - 1].y)
      // the quadratic parameter is not exactly arc-length, allow some slack
      assert.ok(d <= 3 * 1.5, `step ${d} too long`)
    }
  })

  it('caps the number of points emitted per input point', () => {
    let s = new CurveSmoother({ step: 1, maxSteps: 10 })
    s.begin(pt(0, 0))
    s.push(pt(1000, 0))
    assert.ok(s.push(pt(2000, 500)).length <= 10)
  })

  it('removes the curvature spikes of sparse input (round curves)', () => {
    let s = new CurveSmoother()
    let out = run(s, arc(6))
    // ignore the straight half spans at both ends
    let middle = out.slice(Math.floor(out.length * 0.2), Math.ceil(out.length * 0.8))
    let k = curvatures(middle)
    let mean = k.reduce((a, b) => a + b) / k.length
    assert.ok(Math.max(...k) / mean < 1.3, `peak curvature ${Math.max(...k) / mean} x mean`)
  })

  it('stays close to dense input', () => {
    let s = new CurveSmoother()
    let input = arc(200)
    let out = run(s, input)
    let worst = 0
    for (let p of out) {
      let best = Infinity
      for (let i = 1; i < input.length; i++) best = Math.min(best, distanceToSegment(p, input[i - 1], input[i]))
      worst = Math.max(worst, best)
    }
    assert.ok(worst < 0.2, `max distance ${worst}`)
  })

  it('interpolates pressure smoothly without overshooting', () => {
    let s = new CurveSmoother()
    let input = [pt(0, 0, 0.2), pt(60, 0, 0.9), pt(120, 0, 0.3), pt(180, 0, 0.6)]
    let out = run(s, input).slice(0, -1) // last point keeps its own pressure
    for (let p of out) assert.ok(p.pressure >= 0.2 - 1e-9 && p.pressure <= 0.9 + 1e-9)
    for (let i = 1; i < out.length; i++) {
      assert.ok(Math.abs(out[i].pressure - out[i - 1].pressure) < 0.1, 'no pressure jumps')
    }
  })

  it('ignores repeated positions but keeps their latest pressure', () => {
    let s = new CurveSmoother()
    s.begin(pt(0, 0, 0.1))
    s.push(pt(30, 0, 0.5))
    assert.deepStrictEqual(s.push(pt(30, 0, 0.9)), [])
    let out = s.push(pt(60, 0, 0.9))
    // the piece ends on the midpoint (45, 0) with the updated pressure
    let last = out[out.length - 1]
    assert.equal(last.x, 45)
    assert.ok(Math.abs(last.pressure - 0.9) < 1e-9)
  })

  it('keeps the extra fields of the latest input point', () => {
    let s = new CurveSmoother()
    s.begin(pt(0, 0))
    s.push({ x: 50, y: 0, pressure: 0.5, pointerType: 'pen', tiltX: 20, tiltY: 5 })
    let out = s.push({ x: 100, y: 0, pressure: 0.5, pointerType: 'pen', tiltX: 30, tiltY: 6 })
    assert.equal(out[out.length - 1].tiltX, 30)
    assert.equal(out[out.length - 1].pointerType, 'pen')
  })

  it('resets between strokes', () => {
    let s = new CurveSmoother()
    run(s, [pt(0, 0), pt(100, 0), pt(200, 50)])
    let first = s.begin(pt(500, 500))
    assert.equal(first[0].x, 500)
    let out = s.push(pt(510, 500))
    out.forEach(p => assert.ok(p.x >= 500 && p.x <= 505))
  })
})
