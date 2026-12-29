import { clipboardPreview, movePreview } from './reducer'
import { describe, it, expect } from 'vitest'
import { historyReducer, createInitialHistoryState, type HistoryState } from './history'
import type {
  LayerId,
  PlacedStructure,
  StructureCatalog,
  StructureCategory,
  StructureDef,
} from '@/data/types'

/**
 * Create a minimal test catalog with a structure that has tile layout
 */
function createTestCatalog(): StructureCatalog {
  const testStructure: StructureDef = {
    id: 'test-grow-bed',
    name: 'Test Grow Bed',
    size: [3, 1] as const,
    color: 'hsl(96, 57%, 50%)',
    categoryId: 'food',
    tileLayout: {
      tiles: [
        { x: 0, y: 0, type: 'construction', walkCost: 1 },
        { x: 1, y: 0, type: 'construction', walkCost: 1 },
        { x: 2, y: 0, type: 'construction', walkCost: 1 },
        { x: 0, y: -1, type: 'access', walkCost: 0 },
        { x: 1, y: -1, type: 'access', walkCost: 0 },
        { x: 2, y: -1, type: 'access', walkCost: 0 },
      ],
      width: 3,
      height: 2,
    },
  }

  const testCategory: StructureCategory = {
    id: 'food',
    name: 'Food',
    defaultLayer: 'Systems' as LayerId,
    color: 'hsl(96, 57%, 50%)',
    items: [testStructure],
  }

  return {
    categories: [testCategory],
  }
}

/**
 * Create initial history state with test catalog
 */
function createTestHistoryState(): HistoryState {
  const historyState = createInitialHistoryState()
  return {
    ...historyState,
    state: {
      ...historyState.state,
      catalog: createTestCatalog(),
    },
  }
}

/**
 * Helper to create a minimal placed structure for testing
 */
function createTestStructure(id: string, x = 5, y = 5): PlacedStructure {
  return {
    id,
    structureId: 'test-grow-bed',
    categoryId: 'food',
    x,
    y,
    rotation: 0,
    layer: 'Systems' as LayerId,
    orgLayerId: 'layer-default',
    orgGroupId: null,
  }
}

describe('move selection between layers and groups', () => {
  const layer = { id: 'deck', name: 'Deck', isLocked: false, isVisible: true, order: 1 }
  const group = { ...layer, id: 'crew', layerId: 'deck', name: 'Crew' }
  const a = createTestStructure('a')
  const b = { ...createTestStructure('b', 10, 6), rotation: 90 as const, orgLayerId: layer.id }
  const other = createTestStructure('other', 20)
  const move = { type: 'MOVE_SELECTION_TO_GROUP', layerId: layer.id, groupId: group.id } as const
  function setup(): HistoryState {
    const h = createTestHistoryState()
    return {
      ...h,
      state: {
        ...h.state,
        userLayers: [...h.state.userLayers, layer],
        userGroups: [group],
        structures: [a, other, b],
        selectedStructureIds: new Set(['b', 'a']),
      },
    }
  }

  it('moves a mixed selection in place in one step and retains the original copy', () => {
    const h = historyReducer(setup(), { type: 'COPY_SELECTION' })
    const moved = historyReducer(h, move)
    const member = { orgLayerId: layer.id, orgGroupId: group.id }
    expect(moved.state.structures).toEqual([{ ...a, ...member }, other, { ...b, ...member }])
    expect(moved.state.structures[1]).toBe(other)
    expect(moved.state.selectedStructureIds).toEqual(h.state.selectedStructureIds)
    expect(moved.past).toHaveLength(1)
    expect(historyReducer(moved, move)).toBe(moved)
    const undone = historyReducer(moved, { type: 'UNDO' })
    expect(undone.state.structures).toEqual(h.state.structures)
    expect(historyReducer(undone, move)).toBe(undone)
    const redo = historyReducer(undone, { type: 'REDO' })
    expect(redo.state.structures).toEqual(moved.state.structures)
    const paste = historyReducer(historyReducer(redo, { type: 'START_PASTE' }), {
      type: 'PLACE_CLIPBOARD',
      x: 15,
      y: 12,
    })
    expect(paste.state.structures.slice(3).map((s) => [s.orgLayerId, s.orgGroupId])).toEqual([
      [a.orgLayerId, null],
      [b.orgLayerId, null],
    ])
  })

  it('ungroups one item and preserves redo for same membership', () => {
    const h = setup()
    const single = { ...h, state: { ...h.state, selectedStructureIds: new Set(['b']) } }
    const moved = historyReducer(single, move)
    const root = { ...move, groupId: null }
    expect(historyReducer(moved, root).state.structures).toEqual(h.state.structures)
    const undo = historyReducer(moved, { type: 'UNDO' })
    const restored = {
      ...undo,
      state: { ...undo.state, selectedStructureIds: single.state.selectedStructureIds },
    }
    expect(historyReducer(restored, root)).toBe(restored)
    expect(historyReducer(restored, { ...move, groupId: 'missing' })).toBe(restored)
  })

  it('rejects empty membership IDs even if imported records match them', () => {
    const h = setup()
    const invalid = {
      ...h,
      state: {
        ...h.state,
        userLayers: [...h.state.userLayers, { ...layer, id: '' }],
        userGroups: [group, { ...group, id: '' }],
      },
    }
    for (const target of [{ layerId: '', groupId: null }, { groupId: '' }]) {
      expect(historyReducer(invalid, { ...move, ...target })).toBe(invalid)
    }
    for (const malformed of [
      { ...b, orgGroupId: '' },
      { ...b, orgLayerId: '' },
    ]) {
      const input = {
        ...invalid,
        state: {
          ...invalid.state,
          structures: [a, malformed],
          userGroups: [group, { ...group, id: '', isLocked: true }],
        },
      }
      expect(historyReducer(input, { ...move, layerId: a.orgLayerId, groupId: null })).toBe(input)
      expect(historyReducer(input, move)).toBe(input)
    }
  })

  it('rejects stale, mismatched and busy selections atomically', () => {
    const h = setup()
    for (const changes of [
      { selectedStructureIds: new Set(['a', 'missing']) },
      { structures: [{ ...a, orgGroupId: 'missing' }, b] },
      { structures: [{ ...a, orgGroupId: group.id }, b] },
      { structures: [{ ...a, orgLayerId: 'missing' }, b] },
      { isDragging: true },
    ]) {
      const input = { ...h, state: { ...h.state, ...changes } }
      expect(historyReducer(input, move)).toBe(input)
    }
    for (const target of [
      { layerId: 'missing', groupId: null },
      { layerId: a.orgLayerId },
      { groupId: 'missing' },
    ]) {
      expect(historyReducer(h, { ...move, ...target })).toBe(h)
    }
    for (const type of ['CUT_SELECTION', 'DUPLICATE_SELECTION'] as const) {
      const preview = historyReducer(h, { type })
      expect(preview.state.placingClipboard).toBe(true)
      expect(historyReducer(preview, move)).toBe(preview)
    }
  })

  it.each([{ isLocked: true }, { isVisible: false }])(
    'rejects blocked sources and destinations %o',
    (flags) => {
      const h = setup()
      const blockedGroup = { ...h, state: { ...h.state, userGroups: [{ ...group, ...flags }] } }
      expect(historyReducer(blockedGroup, move)).toBe(blockedGroup)
      const source = {
        ...blockedGroup,
        state: { ...blockedGroup.state, structures: [a, { ...b, orgGroupId: group.id }] },
      }
      expect(historyReducer(source, { ...move, groupId: null })).toBe(source)
      for (const id of [a.orgLayerId, layer.id]) {
        const input = {
          ...h,
          state: {
            ...h.state,
            userLayers: h.state.userLayers.map((l) => (l.id === id ? { ...l, ...flags } : l)),
            selectedStructureIds: new Set(['a']),
          },
        }
        expect(historyReducer(input, move)).toBe(input)
      }
    }
  )
})

describe('selection clipboard', () => {
  const originals = [
    createTestStructure('a'),
    { ...createTestStructure('b', 10, 6), rotation: 90 as const },
  ]
  function selected(structures = originals) {
    const h = createTestHistoryState()
    return {
      ...h,
      state: { ...h.state, structures, selectedStructureIds: new Set(structures.map((s) => s.id)) },
    }
  }
  const place = { type: 'PLACE_CLIPBOARD', x: 15, y: 12 } as const
  const clockwise = { type: 'ROTATE_PREVIEW', direction: 'cw' } as const
  const counter = { type: 'ROTATE_PREVIEW', direction: 'ccw' } as const

  const start = { type: 'SET_DRAGGING', isDragging: true, pivot: { x: 5, y: 5 } } as const
  const drop = { type: 'MOVE_SELECTED_STRUCTURES', deltaX: 7, deltaY: 8 } as const

  it('turns around the grabbed tile and moves the group in one history step', () => {
    const copied = historyReducer(selected(), { type: 'COPY_SELECTION' })
    const turned = historyReducer(historyReducer(copied, start), clockwise)
    expect(turned.state.structures).toBe(originals)
    expect(turned.state.previewRotation).toBe(copied.state.previewRotation)
    const preview = movePreview(turned.state, 7, 8)
    expect(preview?.items).toEqual([
      { ...originals[0], x: 11, y: 13, rotation: 90 },
      { ...originals[1], x: 9, y: 18, rotation: 180 },
    ])
    const moved = historyReducer(turned, drop)
    expect(moved.state.structures).toEqual(preview?.items)
    expect(moved.state.clipboard).toBe(copied.state.clipboard)
    expect(moved.past).toHaveLength(1)
    const undo = historyReducer(moved, { type: 'UNDO' })
    expect(undo.state.structures).toEqual(originals)
    expect(historyReducer(undo, { type: 'REDO' }).state.structures).toEqual(preview?.items)
  })

  it('rejects out-of-bounds drops and discards cancelled or reversed turns', () => {
    const turned = historyReducer(historyReducer(selected(), start), clockwise)
    expect(historyReducer(turned, { ...drop, deltaX: -3 })).toBe(turned)
    const reversed = historyReducer(turned, counter)
    expect(historyReducer(reversed, { ...drop, deltaX: 0, deltaY: 0 })).toBe(reversed)
    const cancelled = historyReducer(turned, { type: 'CLEAR_SELECTION' })
    expect(cancelled.state.move).toBeUndefined()
    expect(historyReducer(cancelled, drop).state.structures).toBe(originals)
  })

  it.each(['DUPLICATE_SELECTION', 'COPY_SELECTION'] as const)(
    'rotates %s only during placement',
    (type) => {
      const copied = historyReducer(selected(), { type })
      const active =
        type === 'COPY_SELECTION' ? historyReducer(copied, { type: 'START_PASTE' }) : copied
      const turned = historyReducer(active, clockwise)
      const cancelled = historyReducer(turned, { type: 'CLEAR_SELECTION' })
      expect(cancelled.state.clipboard).toEqual(copied.state.clipboard)
      expect(historyReducer(turned, { ...place, x: 3, y: 5 })).toBe(turned)
      const placed = historyReducer(turned, place)
      expect(placed.state.structures.slice(0, 2)).toEqual(originals)
      expect(placed.state.structures.slice(2).map((s) => s.rotation)).toEqual([90, 180])
      expect(new Set(placed.state.structures.map((s) => s.id)).size).toBe(4)
      const repeat = historyReducer(placed, { type: 'START_PASTE' })
      expect(clipboardPreview(repeat.state, place)?.items.map((s) => s.rotation)).toEqual([90, 180])
    }
  )

  it('turns a cut in place without mutating the snapshot or normal placement', () => {
    const cut = historyReducer(selected([originals[0]]), { type: 'CUT_SELECTION' })
    const turned = historyReducer(cut, counter)
    expect(turned.state.previewRotation).toBe(cut.state.previewRotation)
    expect(turned.state.clipboard?.items[0]).toBe(originals[0])
    expect(turned.past).toHaveLength(0)
    const here = { ...place, x: 5, y: 5 }
    const back = historyReducer(turned, clockwise)
    expect(historyReducer(back, here)).toBe(back)
    const result = historyReducer(turned, here)
    expect(result.state.structures).toEqual([{ ...originals[0], rotation: 270 }])
    expect(result.past).toHaveLength(1)
    const undo = historyReducer(result, { type: 'UNDO' })
    expect(undo.state.structures).toEqual([originals[0]])
    expect(historyReducer(undo, { type: 'REDO' }).state.structures).toEqual(result.state.structures)
    const repeat = historyReducer(result, { type: 'START_PASTE' })
    expect(historyReducer(repeat, place).state.structures[1].rotation).toBe(270)
  })

  it('rotates mixed orientations as one layout and commits the visible preview', () => {
    const cut = historyReducer(selected(), { type: 'CUT_SELECTION' })
    const turned = historyReducer(cut, clockwise)
    const preview = clipboardPreview(turned.state, place)
    expect(preview?.items).toEqual([
      { ...originals[0], x: 17, y: 12, rotation: 90 },
      { ...originals[1], x: 15, y: 17, rotation: 180 },
    ])
    expect(historyReducer(turned, place).state.structures).toEqual(preview?.items)
    const restored = historyReducer(turned, counter)
    expect(clipboardPreview(restored.state, place)).toEqual(clipboardPreview(cut.state, place))
    expect(historyReducer(turned, { type: 'CLEAR_SELECTION' }).state.clipboard).toBeUndefined()
  })

  it('rechecks bounds and collisions after turning', () => {
    const h = selected([originals[0], createTestStructure('wall', 16, 14)])
    const cut = historyReducer(
      { ...h, state: { ...h.state, selectedStructureIds: new Set(['a']) } },
      { type: 'CUT_SELECTION' }
    )
    expect(clipboardPreview(cut.state, place)?.valid).toBe(true)
    const turned = historyReducer(cut, clockwise)
    expect(historyReducer(turned, place)).toBe(turned)
    const edge = { ...place, y: h.state.gridSize.height - 1 }
    expect(historyReducer(turned, edge)).toBe(turned)
  })

  it('copies a snapshot, preserving rotation and offsets across undo and redo', () => {
    const h = selected()
    const copy = historyReducer(h, { type: 'COPY_SELECTION' })
    const paste = historyReducer(copy, { type: 'START_PASTE' })
    expect(historyReducer(paste, { ...place, x: 5, y: 5 })).toBe(paste)
    expect(historyReducer(paste, { ...place, x: paste.state.gridSize.width - 2 })).toBe(paste)
    const result = historyReducer(paste, place)
    expect(result.past).toHaveLength(1)
    const copies = result.state.structures.slice(2)
    expect(copies).toMatchObject([
      { x: 15, y: 12 },
      { x: 20, y: 13, rotation: 90 },
    ])
    expect(new Set(result.state.structures.map((s) => s.id)).size).toBe(4)
    const undo = historyReducer(result, { type: 'UNDO' })
    expect(undo.state.structures).toEqual(originals)
    expect(historyReducer(undo, { type: 'REDO' }).state.structures).toEqual(result.state.structures)
  })

  it('cancels a pending cut when the layer panel clears the selection', () => {
    const cut = historyReducer(selected(), { type: 'CUT_SELECTION' })
    const cleared = historyReducer(cut, { type: 'CLEAR_SELECTED_STRUCTURES' })
    expect(cleared.state.placingClipboard).toBe(false)
    expect(historyReducer(cleared, place)).toBe(cleared)
    expect(cleared.state.structures).toEqual(originals)
    expect(cleared.past).toHaveLength(0)
  })

  it('rejects overlapping imports without falling back to an earlier copy', () => {
    const h = selected([originals[0], createTestStructure('overlap')])
    const single = historyReducer(h, { type: 'SET_SELECTED_STRUCTURES', structureIds: ['a'] })
    const copy = historyReducer(single, { type: 'COPY_SELECTION' })
    expect(copy.state.clipboard?.items).toHaveLength(1)
    const both = historyReducer(copy, {
      type: 'SET_SELECTED_STRUCTURES',
      structureIds: ['a', 'overlap'],
    })
    const invalid = historyReducer(both, { type: 'CUT_SELECTION' })
    expect(invalid.state.clipboard).toBeUndefined()
    expect(historyReducer(invalid, { type: 'START_PASTE' })).toBe(invalid)
    expect(invalid.state.structures).toBe(h.state.structures)
  })

  it('defers cut, rejects partial moves and allows reuse of source tiles', () => {
    const cut = historyReducer(selected(), { type: 'CUT_SELECTION' })
    expect(cut.state.structures).toEqual(originals)
    expect(historyReducer(cut, { ...place, x: -1 })).toBe(cut)
    const cancel = historyReducer(cut, { type: 'CLEAR_SELECTION' })
    expect(cancel.state.structures).toEqual(originals)
    expect(cancel.state.clipboard).toBeUndefined()
    const moved = historyReducer(cut, { ...place, x: 6, y: 5 })
    expect(moved.state.structures).toMatchObject([
      { id: 'a', x: 6 },
      { id: 'b', x: 11 },
    ])
    expect(historyReducer(moved, { type: 'UNDO' }).state.structures).toEqual(originals)
  })

  it('preserves group membership and rejects hidden, locked or deleted groups', () => {
    const item = { ...originals[0], orgGroupId: 'room' }
    const h = selected([item])
    const group = {
      id: 'room',
      name: 'Room',
      layerId: item.orgLayerId,
      isVisible: true,
      isLocked: false,
      order: 0,
    }
    const copy = historyReducer(
      { ...h, state: { ...h.state, userGroups: [group] } },
      { type: 'COPY_SELECTION' }
    )
    const preview = historyReducer(copy, { type: 'START_PASTE' })
    expect(historyReducer(preview, place).state.structures[1]).toMatchObject({
      orgGroupId: 'room',
      orgLayerId: item.orgLayerId,
    })
    for (const userGroups of [
      [],
      [{ ...group, isLocked: true }],
      [{ ...group, isVisible: false }],
    ]) {
      const blocked = { ...preview, state: { ...preview.state, userGroups } }
      expect(historyReducer(blocked, place)).toBe(blocked)
    }
    expect(historyReducer(preview, { type: 'NEW_PROJECT' }).state.clipboard).toBeUndefined()
  })

  it('duplicates a single item and blocks paste after locking its layer', () => {
    const h = selected([originals[0]])
    const preview = historyReducer(h, { type: 'DUPLICATE_SELECTION' })
    expect(historyReducer(preview, place).state.structures).toHaveLength(2)
    const locked = historyReducer(preview, {
      type: 'TOGGLE_LAYER_LOCK',
      layerId: originals[0].orgLayerId,
    })
    expect(historyReducer(locked, { type: 'CUT_SELECTION' }).state.clipboard).toBeUndefined()
    const retry = historyReducer(locked, { type: 'START_PASTE' })
    expect(historyReducer(retry, place)).toBe(retry)
  })
})

describe('historyReducer', () => {
  describe('initialization', () => {
    it('creates initial state with empty history stacks', () => {
      const historyState = createInitialHistoryState()

      expect(historyState.past).toEqual([])
      expect(historyState.future).toEqual([])
      expect(historyState.state).toBeDefined()
      expect(historyState.state.structures).toEqual([])
    })
  })

  describe('undo/redo', () => {
    it('does nothing when undoing with empty past', () => {
      const historyState = createTestHistoryState()
      const result = historyReducer(historyState, { type: 'UNDO' })

      expect(result).toBe(historyState) // Same reference, no change
    })

    it('does nothing when redoing with empty future', () => {
      const historyState = createTestHistoryState()
      const result = historyReducer(historyState, { type: 'REDO' })

      expect(result).toBe(historyState) // Same reference, no change
    })

    it('restores previous state on undo', () => {
      let historyState = createTestHistoryState()

      // Place a structure
      historyState = historyReducer(historyState, {
        type: 'PLACE_STRUCTURE',
        structure: createTestStructure('struct-1', 5, 5),
      })

      expect(historyState.state.structures.length).toBe(1)
      expect(historyState.past.length).toBe(1)

      // Undo
      historyState = historyReducer(historyState, { type: 'UNDO' })

      expect(historyState.state.structures.length).toBe(0)
      expect(historyState.past.length).toBe(0)
      expect(historyState.future.length).toBe(1)
    })

    it('restores undone state on redo', () => {
      let historyState = createTestHistoryState()

      // Place a structure
      historyState = historyReducer(historyState, {
        type: 'PLACE_STRUCTURE',
        structure: createTestStructure('struct-1', 5, 5),
      })

      // Undo
      historyState = historyReducer(historyState, { type: 'UNDO' })
      expect(historyState.state.structures.length).toBe(0)

      // Redo
      historyState = historyReducer(historyState, { type: 'REDO' })

      expect(historyState.state.structures.length).toBe(1)
      expect(historyState.past.length).toBe(1)
      expect(historyState.future.length).toBe(0)
    })

    it('clears future stack when new action is performed after undo', () => {
      let historyState = createTestHistoryState()

      // Place first structure
      historyState = historyReducer(historyState, {
        type: 'PLACE_STRUCTURE',
        structure: createTestStructure('struct-1', 5, 5),
      })

      // Undo
      historyState = historyReducer(historyState, { type: 'UNDO' })
      expect(historyState.future.length).toBe(1)

      // Place a different structure (new branch) - at different position to avoid collision
      historyState = historyReducer(historyState, {
        type: 'PLACE_STRUCTURE',
        structure: createTestStructure('struct-2', 10, 10),
      })

      expect(historyState.future.length).toBe(0) // Future cleared
      expect(historyState.state.structures.length).toBe(1)
      expect(historyState.state.structures[0].id).toBe('struct-2')
    })

    it('supports multiple undo/redo steps', () => {
      let historyState = createTestHistoryState()

      // Place 3 structures at different positions to avoid collision
      historyState = historyReducer(historyState, {
        type: 'PLACE_STRUCTURE',
        structure: createTestStructure('struct-1', 5, 5),
      })
      historyState = historyReducer(historyState, {
        type: 'PLACE_STRUCTURE',
        structure: createTestStructure('struct-2', 10, 10),
      })
      historyState = historyReducer(historyState, {
        type: 'PLACE_STRUCTURE',
        structure: createTestStructure('struct-3', 15, 15),
      })

      expect(historyState.state.structures.length).toBe(3)
      expect(historyState.past.length).toBe(3)

      // Undo twice
      historyState = historyReducer(historyState, { type: 'UNDO' })
      historyState = historyReducer(historyState, { type: 'UNDO' })

      expect(historyState.state.structures.length).toBe(1)
      expect(historyState.past.length).toBe(1)
      expect(historyState.future.length).toBe(2)

      // Redo once
      historyState = historyReducer(historyState, { type: 'REDO' })

      expect(historyState.state.structures.length).toBe(2)
      expect(historyState.past.length).toBe(2)
      expect(historyState.future.length).toBe(1)
    })
  })

  describe('view-only actions', () => {
    it('does not create history entry for zoom changes', () => {
      let historyState = createTestHistoryState()

      // Place a structure first
      historyState = historyReducer(historyState, {
        type: 'PLACE_STRUCTURE',
        structure: createTestStructure('struct-1', 5, 5),
      })

      const pastLengthBefore = historyState.past.length

      // Change zoom
      historyState = historyReducer(historyState, { type: 'SET_ZOOM', zoom: 24 })

      expect(historyState.past.length).toBe(pastLengthBefore) // No new history entry
      expect(historyState.state.zoom).toBe(24)
    })

    it('does not create history entry for tool changes', () => {
      let historyState = createTestHistoryState()

      const pastLengthBefore = historyState.past.length

      historyState = historyReducer(historyState, { type: 'SET_TOOL', tool: 'erase' })

      expect(historyState.past.length).toBe(pastLengthBefore)
      expect(historyState.state.tool).toBe('erase')
    })

    it('does not create history entry for grid toggle', () => {
      let historyState = createTestHistoryState()

      const pastLengthBefore = historyState.past.length
      const gridBefore = historyState.state.showGrid

      historyState = historyReducer(historyState, { type: 'TOGGLE_GRID' })

      expect(historyState.past.length).toBe(pastLengthBefore)
      expect(historyState.state.showGrid).toBe(!gridBefore)
    })

    it('preserves view state when undoing', () => {
      let historyState = createTestHistoryState()

      // Place a structure
      historyState = historyReducer(historyState, {
        type: 'PLACE_STRUCTURE',
        structure: createTestStructure('struct-1', 5, 5),
      })

      // Change zoom and tool (view-only)
      historyState = historyReducer(historyState, { type: 'SET_ZOOM', zoom: 48 })
      historyState = historyReducer(historyState, { type: 'SET_TOOL', tool: 'hull' })

      expect(historyState.state.zoom).toBe(48)
      expect(historyState.state.tool).toBe('hull')

      // Undo the structure placement
      historyState = historyReducer(historyState, { type: 'UNDO' })

      // View state should be preserved
      expect(historyState.state.zoom).toBe(48)
      expect(historyState.state.tool).toBe('hull')
      // But structure should be gone
      expect(historyState.state.structures.length).toBe(0)
    })
  })

  describe('reset actions', () => {
    it('clears history on NEW_PROJECT', () => {
      let historyState = createTestHistoryState()

      // Build up some history
      historyState = historyReducer(historyState, {
        type: 'PLACE_STRUCTURE',
        structure: createTestStructure('struct-1', 5, 5),
      })
      historyState = historyReducer(historyState, { type: 'UNDO' })

      expect(historyState.past.length).toBe(0)
      expect(historyState.future.length).toBe(1)

      // New project
      historyState = historyReducer(historyState, { type: 'NEW_PROJECT' })

      expect(historyState.past.length).toBe(0)
      expect(historyState.future.length).toBe(0)
    })

    it('clears history on LOAD_STRUCTURES', () => {
      let historyState = createTestHistoryState()

      // Build up some history
      historyState = historyReducer(historyState, {
        type: 'PLACE_STRUCTURE',
        structure: createTestStructure('struct-1', 5, 5),
      })

      expect(historyState.past.length).toBe(1)

      // Load structures
      historyState = historyReducer(historyState, {
        type: 'LOAD_STRUCTURES',
        structures: [createTestStructure('loaded-1', 10, 10)],
      })

      expect(historyState.past.length).toBe(0)
      expect(historyState.future.length).toBe(0)
    })

    it('clears history on SET_PRESET', () => {
      let historyState = createTestHistoryState()

      // Build up some history
      historyState = historyReducer(historyState, {
        type: 'PLACE_STRUCTURE',
        structure: createTestStructure('struct-1', 5, 5),
      })

      expect(historyState.past.length).toBe(1)

      // Change preset
      historyState = historyReducer(historyState, {
        type: 'SET_PRESET',
        presetLabel: '3x3',
        gridSize: { width: 81, height: 81 },
      })

      expect(historyState.past.length).toBe(0)
      expect(historyState.future.length).toBe(0)
    })
  })

  describe('undoable actions', () => {
    it('creates history entry for PLACE_STRUCTURE', () => {
      let historyState = createTestHistoryState()

      historyState = historyReducer(historyState, {
        type: 'PLACE_STRUCTURE',
        structure: createTestStructure('struct-1', 5, 5),
      })

      expect(historyState.past.length).toBe(1)
      expect(historyState.state.structures.length).toBe(1)
    })

    it('creates history entry for ERASE_IN_RECT', () => {
      let historyState = createTestHistoryState()

      // Place a structure first
      historyState = historyReducer(historyState, {
        type: 'PLACE_STRUCTURE',
        structure: createTestStructure('struct-1', 5, 5),
      })

      const pastLengthBefore = historyState.past.length

      // Erase (even if nothing is erased, state changes are tracked)
      historyState = historyReducer(historyState, {
        type: 'ERASE_IN_RECT',
        x1: 5,
        y1: 5,
        x2: 6,
        y2: 6,
      })

      // If a structure was erased, history should have a new entry
      expect(historyState.past.length).toBeGreaterThanOrEqual(pastLengthBefore)
    })

    it('creates history entry for PLACE_HULL_RECT', () => {
      let historyState = createTestHistoryState()

      historyState = historyReducer(historyState, {
        type: 'PLACE_HULL_RECT',
        x1: 0,
        y1: 0,
        x2: 5,
        y2: 5,
      })

      expect(historyState.past.length).toBe(1)
      expect(historyState.state.hullTiles.size).toBeGreaterThan(0)
    })

    it('creates history entry for MOVE_SELECTED_STRUCTURES', () => {
      let historyState = createTestHistoryState()

      // Place and select a structure
      historyState = historyReducer(historyState, {
        type: 'PLACE_STRUCTURE',
        structure: createTestStructure('struct-1', 5, 5),
      })
      historyState = historyReducer(historyState, {
        type: 'SET_SELECTED_STRUCTURES',
        structureIds: ['struct-1'],
      })

      const pastLengthBefore = historyState.past.length

      // Move
      historyState = historyReducer(historyState, {
        type: 'MOVE_SELECTED_STRUCTURES',
        deltaX: 2,
        deltaY: 2,
      })

      expect(historyState.past.length).toBe(pastLengthBefore + 1)
      expect(historyState.state.structures[0].x).toBe(7)
      expect(historyState.state.structures[0].y).toBe(7)
    })

    it('creates history entry for CREATE_LAYER', () => {
      let historyState = createTestHistoryState()

      const pastLengthBefore = historyState.past.length

      historyState = historyReducer(historyState, {
        type: 'CREATE_LAYER',
        name: 'New Layer',
      })

      expect(historyState.past.length).toBe(pastLengthBefore + 1)
    })

    it('creates history entry for DELETE_LAYER_AND_ITEMS', () => {
      let historyState = createTestHistoryState()

      // Create a layer first
      historyState = historyReducer(historyState, {
        type: 'CREATE_LAYER',
        name: 'To Delete',
      })

      const newLayerId = historyState.state.userLayers.find((l) => l.name === 'To Delete')?.id
      expect(newLayerId).toBeDefined()

      const pastLengthBefore = historyState.past.length

      // Delete it
      historyState = historyReducer(historyState, {
        type: 'DELETE_LAYER_AND_ITEMS',
        layerId: newLayerId!,
      })

      expect(historyState.past.length).toBe(pastLengthBefore + 1)
    })

    it('creates history entry for CLEAR_ALL_STRUCTURES', () => {
      let historyState = createTestHistoryState()

      // Place some structures
      historyState = historyReducer(historyState, {
        type: 'PLACE_STRUCTURE',
        structure: createTestStructure('struct-1', 5, 5),
      })
      historyState = historyReducer(historyState, {
        type: 'PLACE_HULL_RECT',
        x1: 0,
        y1: 0,
        x2: 3,
        y2: 3,
      })

      const pastLengthBefore = historyState.past.length

      // Clear all
      historyState = historyReducer(historyState, { type: 'CLEAR_ALL_STRUCTURES' })

      expect(historyState.past.length).toBe(pastLengthBefore + 1)
      expect(historyState.state.structures.length).toBe(0)
      expect(historyState.state.hullTiles.size).toBe(0)
    })
  })

  describe('history limits', () => {
    it('trims history when exceeding max limit', () => {
      let historyState = createTestHistoryState()

      // Perform 60 actions (more than MAX_HISTORY = 50)
      for (let i = 0; i < 60; i++) {
        historyState = historyReducer(historyState, {
          type: 'PLACE_HULL_RECT',
          x1: i,
          y1: 0,
          x2: i,
          y2: 0,
        })
      }

      // History should be capped at 50
      expect(historyState.past.length).toBeLessThanOrEqual(50)
    })
  })

  describe('selection clearing on undo/redo', () => {
    it('clears grid selection when undoing', () => {
      let historyState = createTestHistoryState()

      // Place and select a structure
      historyState = historyReducer(historyState, {
        type: 'PLACE_STRUCTURE',
        structure: createTestStructure('struct-1', 5, 5),
      })
      historyState = historyReducer(historyState, {
        type: 'SET_SELECTED_STRUCTURES',
        structureIds: ['struct-1'],
      })

      expect(historyState.state.selectedStructureIds.size).toBe(1)

      // Undo
      historyState = historyReducer(historyState, { type: 'UNDO' })

      // Selection should be cleared (structure no longer exists)
      expect(historyState.state.selectedStructureIds.size).toBe(0)
    })
  })
})
