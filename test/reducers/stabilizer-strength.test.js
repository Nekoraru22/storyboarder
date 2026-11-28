/* global describe it */
const assert = require('assert')

const toolbar = require('../../src/js/shared/reducers/toolbar')
const preferences = require('../../src/js/shared/reducers/preferences')

const init = () => toolbar(undefined, { type: '@@INIT' })

describe('reducers: stabilizerStrength', () => {
  it('defaults to 0 (off)', () => {
    assert.equal(init().stabilizerStrength, 0)
  })

  it('TOOLBAR_STABILIZER_STRENGTH_SET clamps to 0..100', () => {
    let state = init()
    assert.equal(toolbar(state, { type: 'TOOLBAR_STABILIZER_STRENGTH_SET', payload: 37.6 }).stabilizerStrength, 38)
    assert.equal(toolbar(state, { type: 'TOOLBAR_STABILIZER_STRENGTH_SET', payload: 300 }).stabilizerStrength, 100)
    assert.equal(toolbar(state, { type: 'TOOLBAR_STABILIZER_STRENGTH_SET', payload: -5 }).stabilizerStrength, 0)
  })

  it('INC / DEC step by 10, snapping to the grid', () => {
    let state = init()
    state = toolbar(state, { type: 'TOOLBAR_STABILIZER_STRENGTH_INC' })
    assert.equal(state.stabilizerStrength, 10)
    state = toolbar(state, { type: 'TOOLBAR_STABILIZER_STRENGTH_SET', payload: 37 })
    assert.equal(toolbar(state, { type: 'TOOLBAR_STABILIZER_STRENGTH_INC' }).stabilizerStrength, 40)
    assert.equal(toolbar(state, { type: 'TOOLBAR_STABILIZER_STRENGTH_DEC' }).stabilizerStrength, 30)
    state = toolbar(state, { type: 'TOOLBAR_STABILIZER_STRENGTH_SET', payload: 100 })
    assert.equal(toolbar(state, { type: 'TOOLBAR_STABILIZER_STRENGTH_INC' }).stabilizerStrength, 100)
    state = toolbar(state, { type: 'TOOLBAR_STABILIZER_STRENGTH_SET', payload: 0 })
    assert.equal(toolbar(state, { type: 'TOOLBAR_STABILIZER_STRENGTH_DEC' }).stabilizerStrength, 0)
  })

  it('is restored from preferences', () => {
    let state = toolbar(init(), {
      type: 'TOOLBAR_MERGE_FROM_PREFERENCES',
      payload: { toolbar: { tools: {}, stabilizerStrength: 60 } }
    })
    assert.equal(state.stabilizerStrength, 60)

    // older prefs files without the key keep the default
    state = toolbar(init(), {
      type: 'TOOLBAR_MERGE_FROM_PREFERENCES',
      payload: { toolbar: { tools: {} } }
    })
    assert.equal(state.stabilizerStrength, 0)
  })

  it('is saved to preferences', () => {
    let toolbarState = toolbar(init(), { type: 'TOOLBAR_STABILIZER_STRENGTH_SET', payload: 70 })
    let prefs = preferences(undefined, { type: 'PREFERENCES_MERGE_FROM_TOOLBAR', payload: toolbarState })
    assert.equal(prefs.toolbar.stabilizerStrength, 70)

    // strength 0 is saved too (not treated as missing)
    toolbarState = toolbar(toolbarState, { type: 'TOOLBAR_STABILIZER_STRENGTH_SET', payload: 0 })
    prefs = preferences(prefs, { type: 'PREFERENCES_MERGE_FROM_TOOLBAR', payload: toolbarState })
    assert.equal(prefs.toolbar.stabilizerStrength, 0)
  })
})
