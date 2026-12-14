// SPDX-License-Identifier: Apache-2.0
import { act, fireEvent, render, screen } from '@testing-library/react'
import { flushCanopenDraft } from '@root/frontend/services/canopen-draft'
import { createStoreWrapper, createTestStore } from '@root/frontend/store/testing'
import { decimalInput } from '../decimal-input'
import { NumberField } from '../fields'

it.each([
  ['010', 10],
  ['0100', 100],
  ['099', 99],
  [' 010 ', 10],
  ['1 2', null],
  ['$NODEID+5', null],
  ['0xA', null],
  ['', null],
  ['9007199254740992', null],
] as const)('decimal %s', (text, expected) => expect(decimalInput(text)).toBe(expected))

it('flushes without blur and explains collisions', () => {
  const commits: number[] = []
  render(
    <NumberField
      label='ID'
      value={12}
      min={1}
      max={127}
      onCommit={(n) => {
        if (n === 9) return 'Occupied'
        commits.push(n)
      }}
    />,
    { wrapper: createStoreWrapper(createTestStore()) },
  )
  const input = screen.getByLabelText('ID')
  input.focus()
  fireEvent.change(input, { target: { value: '9' } })
  act(() => {
    expect(flushCanopenDraft()).toBe(false)
  })
  expect(screen.getByRole('alert').textContent).toContain('Rejected 9. Current value: 12.')
  expect(commits).toEqual([])
  fireEvent.change(input, { target: { value: '010' } })
  act(() => {
    expect(flushCanopenDraft()).toBe(true)
  })
  expect(commits).toEqual([10])
})
