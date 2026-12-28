import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { expect, it, vi } from 'vitest'
import { createInitialState } from '../state'
import { PlannerContext } from '../state/PlannerContext'
import { LayerPanel } from './LayerPanel'

it('distinguishes duplicate layer paths and groups named like the layer root', async () => {
  const initial = createInitialState()
  const layer = { ...initial.userLayers[0], id: 'deck', name: 'Deck', order: 1 }
  const group = { ...layer, layerId: 'deck', name: '(Ungrouped)' }
  const state = {
    ...initial,
    userLayers: [initial.userLayers[0], layer, { ...layer, id: 'second', order: 2 }],
    userGroups: [
      { ...group, id: 'b', order: 2 },
      { ...group, id: 'a' },
    ],
    structures: [
      {
        id: 'item',
        structureId: 'bed',
        categoryId: 'food',
        x: 1,
        y: 1,
        rotation: 0,
        layer: 'Systems',
        orgLayerId: initial.userLayers[0].id,
        orgGroupId: null,
      } as const,
    ],
    selectedStructureIds: new Set(['item']),
  }
  const dispatch = vi.fn()
  render(
    <PlannerContext.Provider value={{ state, dispatch }}>
      <LayerPanel />
    </PlannerContext.Provider>
  )
  const select = screen.getByRole('combobox', { name: 'Move selection to' })
  const user = userEvent.setup()
  expect(within(select).getByRole('option', { name: 'Default / (Ungrouped)' })).toBeDisabled()
  for (const [position, layerId, groupId] of [
    ['Layer 2', 'deck', null],
    ['Layer 2, Group 1', 'deck', 'a'],
    ['Layer 2, Group 2', 'deck', 'b'],
    ['Layer 3', 'second', null],
  ]) {
    const name = `${position}: Deck / (Ungrouped)`
    const option = within(select).getByRole('option', { name })
    expect(option.textContent).toBe(name)
    await user.selectOptions(select, option)
    expect(dispatch).not.toHaveBeenCalled()
    await user.click(screen.getByRole('button', { name: 'Move' }))
    expect(dispatch).toHaveBeenCalledWith({ type: 'MOVE_SELECTION_TO_GROUP', layerId, groupId })
    dispatch.mockClear()
  }
})
