// Stroke stabilizer ("pulled string" / lazy brush)
//
// Filters pointer input (x, y, pressure) before it reaches the SketchPane.
//
// The brush tip is attached to the pointer by an imaginary string of length
// `radius`. While the pointer moves inside that radius the brush tip stays
// still (jitter is ignored). When the pointer moves further away, the tip is
// pulled along the line towards the pointer, so it always trails at exactly
// `radius` pixels.
//
// Why a pulled string (and not a moving average of the last N points):
// - it is distance-based, not time/event-count based. Chromium aligns
//   pointermove events to animation frames, so the event rate depends on how
//   fast the renderer is (it differs between the High Quality engine and
//   Efficiency Mode). A distance-based filter feels the same in both modes.
// - it emits at most one point per input event, so it never multiplies the
//   per-event drawing work done by the SketchPane.
// - the SketchPane already fits a Catmull-Rom spline through the points, which
//   rounds off the polyline produced by the string.
//
// Coordinates are expected in screen (client) pixels, so the feel does not
// change with the canvas zoom level.
//
// With strength 0 the stabilizer is a pass-through: every input point is
// returned unchanged (same object).

const MAX_STRENGTH = 100
const MIN_STRENGTH = 0

// string length, in screen pixels, at strength 100
const MAX_RADIUS = 80

// pressure smoothing factor (per emitted point) at strength 100
// 1 = no smoothing, closer to 0 = heavier smoothing
const MIN_PRESSURE_ALPHA = 0.15

// maximum number of points emitted when catching up at the end of a stroke
const MAX_CATCH_UP_STEPS = 4

const clampStrength = value =>
  Math.min(Math.max(Math.round(Number(value) || 0), MIN_STRENGTH), MAX_STRENGTH)

// quadratic curve, so low values give fine control over small radii
const radiusForStrength = strength => {
  let t = clampStrength(strength) / MAX_STRENGTH
  return MAX_RADIUS * t * t
}

const pressureAlphaForStrength = strength => {
  let t = clampStrength(strength) / MAX_STRENGTH
  return 1 - (1 - MIN_PRESSURE_ALPHA) * t
}

const lerp = (a, b, t) => a + (b - a) * t

class StrokeStabilizer {
  constructor ({ strength = 0 } = {}) {
    this.setStrength(strength)
    this.reset()
  }

  setStrength (strength) {
    this.strength = clampStrength(strength)
    this.radius = radiusForStrength(this.strength)
    this.pressureAlpha = pressureAlphaForStrength(this.strength)
  }

  isEnabled () {
    return this.strength > 0
  }

  reset () {
    this.active = false
    // the stabilized brush tip
    this.anchor = null
    // the last raw input point we received
    this.lastInput = null
  }

  // start a stroke at the given (raw) point
  // returns the point to send to the SketchPane
  begin (point) {
    this.active = true
    this.lastInput = point
    this.anchor = { ...point }
    return point
  }

  // add a (raw) point
  // returns the point to send to the SketchPane, or null if nothing should be drawn yet
  push (point) {
    if (!this.isEnabled()) return point
    if (!this.active) return this.begin(point)

    this.lastInput = point

    let dx = point.x - this.anchor.x
    let dy = point.y - this.anchor.y
    let distance = Math.hypot(dx, dy)

    // still inside the string radius: the brush tip does not move
    if (distance <= this.radius) return null

    // pull the tip towards the pointer until it is `radius` away
    let t = (distance - this.radius) / distance

    let pressure = this.anchor.pressure != null && point.pressure != null
      ? lerp(this.anchor.pressure, point.pressure, this.pressureAlpha)
      : point.pressure

    this.anchor = {
      ...point,
      x: this.anchor.x + dx * t,
      y: this.anchor.y + dy * t,
      pressure
    }

    return { ...this.anchor }
  }

  // end the stroke at the given (raw) point
  // returns the list of points needed to bring the brush tip to the real end
  // of the stroke ("catch-up"). The last item is always `point` itself
  // (unchanged), so the stroke ends exactly where the pointer was released.
  end (point) {
    if (!this.isEnabled() || !this.active) {
      this.reset()
      return [point]
    }

    let result = []

    let from = this.anchor
    let distance = Math.hypot(point.x - from.x, point.y - from.y)

    if (distance > 0.5) {
      // pressure of the last real move event
      // (on pointerup, pen pressure is usually reported as 0, so we don't
      //  ramp the catch-up segment towards it; the final point keeps its own value)
      let targetPressure = this.lastInput && this.lastInput.pressure != null
        ? this.lastInput.pressure
        : from.pressure

      let stepLength = Math.max(this.radius / 2, 1)
      let steps = Math.min(MAX_CATCH_UP_STEPS, Math.ceil(distance / stepLength))

      for (let i = 1; i < steps; i++) {
        let t = i / steps
        result.push({
          ...point,
          x: lerp(from.x, point.x, t),
          y: lerp(from.y, point.y, t),
          pressure: from.pressure != null && targetPressure != null
            ? lerp(from.pressure, targetPressure, t)
            : point.pressure
        })
      }
    }

    result.push(point)

    this.reset()
    return result
  }
}

StrokeStabilizer.MAX_STRENGTH = MAX_STRENGTH
StrokeStabilizer.MIN_STRENGTH = MIN_STRENGTH
StrokeStabilizer.MAX_RADIUS = MAX_RADIUS
StrokeStabilizer.MAX_CATCH_UP_STEPS = MAX_CATCH_UP_STEPS
StrokeStabilizer.clampStrength = clampStrength
StrokeStabilizer.radiusForStrength = radiusForStrength
StrokeStabilizer.pressureAlphaForStrength = pressureAlphaForStrength

module.exports = StrokeStabilizer
