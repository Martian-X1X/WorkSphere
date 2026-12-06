import { test, expect } from '@playwright/test'
import { loginAsUserA, loginAsUserB } from '../helpers/auth.helper'
import { newUserContext, openRoom } from '../helpers/chat.helper'

test.describe('Typing Indicators', () => {
  test('TY1 — typing indicator appears for other user', async ({ browser }) => {
    const ctxA = await newUserContext(browser)
    const ctxB = await newUserContext(browser)
    const pageA = await ctxA.newPage()
    const pageB = await ctxB.newPage()

    try {
      await loginAsUserA(pageA)
      await loginAsUserB(pageB)
      await openRoom(pageA)
      await openRoom(pageB)

      await pageA.getByTestId('message-input').type('Hello', { delay: 60 })

      const indicator = pageB.getByTestId('typing-indicator')
      await expect(indicator).toBeVisible({ timeout: 10_000 })
      await expect(indicator).toContainText(/is typing/i)
    } finally {
      await ctxA.close()
      await ctxB.close()
    }
  })

  test('TY2 — typing indicator clears after silence', async ({ browser }) => {
    const ctxA = await newUserContext(browser)
    const ctxB = await newUserContext(browser)
    const pageA = await ctxA.newPage()
    const pageB = await ctxB.newPage()

    try {
      await loginAsUserA(pageA)
      await loginAsUserB(pageB)
      await openRoom(pageA)
      await openRoom(pageB)

      await pageA.getByTestId('message-input').type('typing...', { delay: 60 })

      const indicator = pageB.getByTestId('typing-indicator')
      await expect(indicator).toBeVisible({ timeout: 10_000 })

      // Client + hub both expire typing after ~3s of silence.
      await expect(indicator).not.toBeVisible({ timeout: 10_000 })
    } finally {
      await ctxA.close()
      await ctxB.close()
    }
  })

  test('TY5 — user does NOT see own typing indicator', async ({ page }) => {
    await loginAsUserA(page)
    await openRoom(page)

    await page.getByTestId('message-input').type('typing to myself', { delay: 60 })

    await page.waitForTimeout(1500)
    await expect(page.getByTestId('typing-indicator')).not.toBeVisible()
  })
})
