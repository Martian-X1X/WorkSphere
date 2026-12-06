import { test, expect } from '@playwright/test'
import { loginAsUserA } from '../helpers/auth.helper'

test.describe('Notifications', () => {
  test('N1 — bell icon visible after login', async ({ page }) => {
    await loginAsUserA(page)
    await expect(page.getByTestId('notification-bell')).toBeVisible()
  })

  test('N3 — clicking bell opens drawer', async ({ page }) => {
    await loginAsUserA(page)
    await page.getByTestId('notification-bell').click()
    await expect(page.getByTestId('notification-drawer')).toBeVisible()
  })

  test('N5 — mark all read clears badge', async ({ page }) => {
    await loginAsUserA(page)
    await page.getByTestId('notification-bell').click()

    const markAll = page.getByRole('button', { name: /mark all read/i })
    if (await markAll.isVisible()) {
      await markAll.click()
      await expect(page.getByTestId('notification-badge')).not.toBeVisible({
        timeout: 10_000,
      })
    }
  })
})
