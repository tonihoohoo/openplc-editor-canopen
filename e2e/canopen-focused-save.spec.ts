// ci-covers:
//   src/frontend/components/_features/[workspace]/editor/device/canopen/fields.tsx
//   src/frontend/services/canopen-draft.ts
//   src/frontend/hooks/use-canopen-draft.ts
//   src/frontend/services/canopen-history.ts
//   src/frontend/components/_features/[workspace]/editor/device/canopen/decimal-input.ts
// SPDX-License-Identifier: Apache-2.0
import { readFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test, expect } from '@playwright/test'
import { openNetwork, windowSize, EMPTY_STATION } from './helpers/canopen-project'
import { launch, quitApp, writeEthercatProject } from './helpers/ethercat-project'
import { shot } from './helpers/canopen-shots'

test('native saves include the focused master and slave fields', async () => {
  test.setTimeout(120000)
  const { project, userData } = writeEthercatProject(join(tmpdir(), 'openplc-e2e-canopen-focus'), '', {
    ...EMPTY_STATION,
    bus: 'canopen-generic-io/project/devices/remote/canopen_1.json',
  })
  const { app, page } = await launch(userData)
  const command = (label: string) =>
    app.evaluate(({ Menu }, name) => {
      const item = Menu.getApplicationMenu()
        ?.items.find((i) => i.label === 'File')
        ?.submenu?.items.find((i) => i.label === name)
      if (!item?.enabled) throw new Error('Missing menu command ' + name)
      item.click()
    }, label)
  const save = async (slave: boolean, label: string, value: string) => {
    const field = page
      .getByLabel(slave ? 'CANopen slave editor container' : 'CANopen editor container', { exact: true })
      .getByLabel('Node ID', { exact: true })
    await field.fill(value)
    await command(label)
    await expect(async () => {
      const data = JSON.parse(
        readFileSync(join(project, 'devices', slave ? 'servers/slave.json' : 'remote/canopen_1.json'), 'utf8'),
      )
      expect(
        slave
          ? data.canopenSlaveConfig.nodeId
          : data.canopenConfig.nodes.find((n: { name: string }) => n.name === 'io2').nodeId,
      ).toBe(Number(value))
    }).toPass({ timeout: 8000 })
  }
  const review = async (label: string) => {
    const toggle = page.getByRole('switch', { name: 'Run this ' + label })
    const theme = () =>
      page.evaluate(() =>
        document.querySelector('.nineties') ? 'nineties' : document.querySelector('.dark') ? 'dark' : 'light',
      )
    const measured = new Set<string>()
    for (const [w, h] of [
      [1124, 680],
      [1280, 720],
      [1920, 1080],
    ]) {
      await windowSize(app, w, h)
      const current = await theme()
      measured.add(current)
      const start = await toggle.getAttribute('aria-checked')
      const positions: number[] = []
      for (const expanded of [false, true]) {
        const panel = page.getByLabel(expanded ? 'Show panel' : 'Hide panel', { exact: true })
        if (await panel.isVisible()) await panel.click()
        await toggle.focus()
        await expect(toggle).toBeInViewport()
        await shot(page, label + '-' + current + '-' + w + (expanded ? '-expanded' : '-collapsed'))
        const reading = await toggle.evaluate((button) => {
          const thumb = button.firstElementChild!
          const luminance = (element: Element) => {
            const [r, g, b] = getComputedStyle(element)
              .backgroundColor.match(/[0-9]+/g)!
              .map(Number)
              .map((n) => n / 255)
              .map((v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4))
            return 0.2126 * r + 0.7152 * g + 0.0722 * b
          }
          const a = luminance(button),
            b = luminance(thumb)
          return {
            x: thumb.getBoundingClientRect().left - button.getBoundingClientRect().left,
            ratio: (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05),
          }
        })
        expect(reading.ratio).toBeGreaterThanOrEqual(3)
        positions.push(reading.x)
        await toggle.press('Space')
        await expect(toggle).toHaveAttribute('aria-checked', expanded ? start! : String(start !== 'true'))
      }
      expect(Math.abs(positions[1] - positions[0])).toBeGreaterThan(8)
      await page.getByLabel('Hide panel', { exact: true }).click()
      await app.evaluate(({ Menu }) => {
        Menu.getApplicationMenu()
          ?.items.find((i) => i.label === 'Display')
          ?.submenu?.items.find((i) => i.label === 'Change Theme')
          ?.click()
      })
      await expect.poll(theme).not.toBe(current)
    }
    expect(measured.size).toBe(3)
    await windowSize(app, 1124, 680)
  }
  try {
    await windowSize(app, 1124, 680)
    await openNetwork(page)
    await save(false, 'Save Project', '008')
    await save(false, 'Save File', '12')
    await expect(page.locator('#canopen-node-crumb')).toContainText('12')
    const network = page.getByLabel('CANopen editor container', { exact: true })
    const id = network.getByLabel('Node ID', { exact: true })
    await id.fill('9')
    await command('Save File')
    await expect(network.getByRole('alert').filter({ hasText: 'Rejected 9. Current value: 12.' })).toBeVisible()
    await expect(id).toHaveValue('9')
    await id.fill('12')
    await expect(network.getByText('Rejected 9.', { exact: false })).toHaveCount(0)
    await shot(page, 'compact-focused-save')
    const nodeName = network.getByLabel('Name', { exact: true })
    const networkTab = page.getByRole('tab').filter({ has: page.getByText(/^(\* )?canopen_1$/) })
    await command('Save File')
    await nodeName.fill('io2_edited')
    // The first keystroke marks the page unsaved; the keyboard close hides the tab like any other.
    await expect(networkTab.getByText('* canopen_1', { exact: true })).toBeVisible()
    await command('Close Tab')
    await expect(networkTab).toHaveCount(0)
    // The explorer ignores a click on the leaf it has selected, so select another leaf first.
    // It marks the unsaved device too: `* canopen_1`.
    const reopen = async () => {
      await page.getByText('main', { exact: true }).filter({ visible: true }).first().click()
      await page
        .getByText(/^(\* )?canopen_1$/)
        .filter({ visible: true })
        .first()
        .click()
    }
    await reopen()
    await expect(networkTab).toHaveCount(1)
    await expect(nodeName).toHaveValue('io2_edited')
    const closeFromTab = async (answer: string) => {
      await networkTab.hover()
      await networkTab.locator('svg').last().click()
      await page.getByRole('button', { name: answer, exact: true }).click()
    }
    await closeFromTab('Cancel')
    await expect(nodeName).toHaveValue('io2_edited')
    await closeFromTab("Don't Save")
    await reopen()
    await expect(nodeName).toHaveValue('io2')
    await review('network')
    await page.getByLabel('Create PLC element trigger component').click()
    const card = page.locator('#create-server-trigger')
    await card.hover()
    const name = page.getByPlaceholder('Server name')
    if (
      !(await name.waitFor({ timeout: 2500 }).then(
        () => true,
        () => false,
      ))
    )
      await card.click()
    await name.fill('slave')
    await page.getByLabel('server-protocol').click()
    await page.getByRole('option', { name: 'CANopen slave' }).click()
    await page.getByRole('button', { name: 'Create', exact: true }).click()
    await page.getByText('slave', { exact: true }).first().click()
    await save(true, 'Save Project', '8')
    await save(true, 'Save File', '25')
    await shot(page, 'slave-focused-save')
    await review('slave')
    // Close Project with text still in a field asks through the project prompt and saves it.
    await reopen()
    await id.fill('13')
    await command('Close Project')
    await page.getByRole('button', { name: 'Save and close', exact: true }).click()
    await expect(async () => {
      const data = JSON.parse(readFileSync(join(project, 'devices', 'remote/canopen_1.json'), 'utf8'))
      expect(data.canopenConfig.nodes.find((n: { name: string }) => n.name === 'io2').nodeId).toBe(13)
    }).toPass({ timeout: 8000 })
  } finally {
    await quitApp(app, page)
  }
})
