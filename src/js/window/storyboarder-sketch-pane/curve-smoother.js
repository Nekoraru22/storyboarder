// Curve smoother (quadratic B-spline through the midpoints of the input)
//
// The SketchPane fits a Catmull-Rom spline that passes exactly through every
// input point. When the input is sparse (fast strokes; on Windows, Chromium
// only sees the pen samples it reads before the OS merges them), that spline
// flattens each span and concentrates the curvature at the samples, so curves
// look like they were drawn in straight segments.
//
// This filter instead uses each input point as the control point of a
// quadratic Bezier that goes from the midpoint before it to the midpoint after
// it. The result is tangent-continuous and, for evenly spaced samples, has
// almost constant curvature, so curves stay round even with few samples.
// Each piece is subdivided into short steps before reaching the SketchPane.
//
// - the stroke starts exactly on the first point and ends exactly on the last
//   one (the last half span is a straight line, like the ends of any
//   B-spline)
// - pressure (and any other numeric field we interpolate) follows the same
//   curve, so it changes smoothly too
// - when the input is dense (points a few pixels apart) the output is
//   practically the same as the input
//
// Coordinates are expected in screen (client) pixels.

const DEFAULT_STEP = 3 // px between emitted points
const DEFAULT_MAX_STEPS = 24 // per input point

const lerp = (a, b, t) => a + (b - a) * t

const quad = (a, b, c, t) => {
  let u = 1 - t
  return u * u * a + 2 * u * t * b + t * t * c
}

const midpoint = (a, b) => ({
  ...b,
  x: (a.x + b.x) / 2,
  y: (a.y + b.y) / 2,
  pressure: a.pressure != null && b.pressure != null
    ? (a.pressure + b.pressure) / 2
    : b.pressure
})

const distance = (a, b) => Math.hypot(b.x - a.x, b.y - a.y)

class CurveSmoother {
  constructor ({ step = DEFAULT_STEP, maxSteps = DEFAULT_MAX_STEPS } = {}) {
    this.step = step
    this.maxSteps = maxSteps
    this.reset()
  }

  reset () {
    this.active = false
    // where the next curve piece starts (the previous midpoint)
    this.start = null
    // the last input point (control point of the next piece)
    this.control = null
  }

  // start a stroke; returns the points to send to the SketchPane
  begin (point) {
    this.active = true
    this.start = point
    this.control = point
    return [point]
  }

  // add a point; returns the (possibly empty) list of points to send
  push (point) {
    if (!this.active) return this.begin(point)

    // ignore repeated positions (e.g.: pressure-only updates), but remember
    // the latest values for the next piece
    if (point.x === this.control.x && point.y === this.control.y) {
      this.control = { ...this.control, ...point }
      return []
    }

    let end = midpoint(this.control, point)
    let result = this._curve(this.start, this.control, end)

    this.start = end
    this.control = point
    return result
  }

  // end the stroke at `point`; the last item returned is always `point` itself
  end (point) {
    if (!this.active) {
      this.reset()
      return [point]
    }

    let result = this.push(point)

    // last half span: straight line from the last midpoint to the end point
    let from = this.start
    let length = distance(from, point)
    let steps = Math.min(this.maxSteps, Math.ceil(length / this.step))
    for (let i = 1; i < steps; i++) {
      let t = i / steps
      result.push({
        ...point,
        x: lerp(from.x, point.x, t),
        y: lerp(from.y, point.y, t),
        pressure: from.pressure != null && point.pressure != null
          ? lerp(from.pressure, point.pressure, t)
          : point.pressure
      })
    }
    result.push(point)

    this.reset()
    return result
  }

  // points along the quadratic a -> c with control b, excluding a, including c
  _curve (a, b, c) {
    let length = distance(a, b) + distance(b, c)
    let steps = Math.max(1, Math.min(this.maxSteps, Math.ceil(length / this.step)))
    let hasPressure = a.pressure != null && b.pressure != null && c.pressure != null

    // the first piece of a stroke has its control point on its start point:
    // it is a straight line, and a linear parameter spaces the points evenly
    let isLine = a.x === b.x && a.y === b.y
    let f = isLine
      ? (p0, p1, p2, t) => lerp(p0, p2, t)
      : quad

    let result = []
    for (let i = 1; i <= steps; i++) {
      let t = i / steps
      result.push({
        ...c,
        x: f(a.x, b.x, c.x, t),
        y: f(a.y, b.y, c.y, t),
        pressure: hasPressure ? f(a.pressure, b.pressure, c.pressure, t) : c.pressure
      })
    }
    return result
  }
}

CurveSmoother.DEFAULT_STEP = DEFAULT_STEP
CurveSmoother.DEFAULT_MAX_STEPS = DEFAULT_MAX_STEPS

module.exports = CurveSmoother
