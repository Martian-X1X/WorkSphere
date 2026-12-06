import { test, expect } from '@playwright/test'
import { loginAsUserA, loginAsUserB } from '../helpers/auth.helper'
import {
  newUserContext, openRoom, sendMessage, uniqueMessage,
} from '../helpers/chat.helper'

test.describe('Chat — Rooms & Messages', () => {
  test('C1 — sidebar shows rooms', async ({ page }) => {
    await loginAsUserA(page)
    await page.goto('/chat')
    await expect(page.getByTestId('room-list-item').first()).toBeVisible()
  })

  test('C3 — create room modal opens', async ({ page }) => {
    await loginAsUserA(page)
    await page.goto('/chat')
    await page.getByTestId('create-room-button').click()
    await expect(page.getByRole('dialog')).toBeVisible()
  })

  test('C5 — sidebar search filters rooms', async ({ page }) => {
    await loginAsUserA(page)
    await page.goto('/chat')
    await expect(page.getByTestId('room-list-item').first()).toBeVisible()

    const search = page.getByTestId('chat-search-input')
    await search.fill('general')
    await expect(page.getByTestId('room-list-item')).toHaveCount(1)
  })

  test('M2 — send message appears instantly', async ({ page }) => {
    await loginAsUserA(page)
    await openRoom(page)

    const msg = uniqueMessage('test')
    await sendMessage(page, msg)

    await expect(
      page.getByTestId('message-bubble').filter({ hasText: msg }),
    ).toBeVisible({ timeout: 10_000 })
  })

  test('M3 — message appears in real time for other user', async ({ browser }) => {
    const ctxA = await newUserContext(browser)
    const ctxB = await newUserContext(browser)
    const pageA = await ctxA.newPage()
    const pageB = await ctxB.newPage()

    try {
      await loginAsUserA(pageA)
      await loginAsUserB(pageB)

      await openRoom(pageA)
      await openRoom(pageB)

      const msg = uniqueMessage('realtime')
      await sendMessage(pageA, msg)

      await expect(
        pageB.getByTestId('message-bubble').filter({ hasText: msg }),
      ).toBeVisible({ timeout: 15_000 })
    } finally {
      await ctxA.close()
      await ctxB.close()
    }
  })

  test('M5 — Shift+Enter adds newline, does not send', async ({ page }) => {
    await loginAsUserA(page)
    await openRoom(page)

    const input = page.getByTestId('message-input')
    await input.fill('line1')
    await page.keyboard.press('Shift+Enter')
    await page.keyboard.type('line2')

    const value = await input.inputValue()
    expect(value).toContain('line1')
    expect(value).toContain('line2')
  })

  test('E5 — delete shows confirm dialog, not window.confirm', async ({ page }) => {
    await loginAsUserA(page)
    await openRoom(page)

    const msg = uniqueMessage('delete-me')
    await sendMessage(page, msg)

    const bubble = page.getByTestId('message-bubble').filter({ hasText: msg })
    await expect(bubble).toBeVisible({ timeout: 10_000 })
    await bubble.hover()
    await bubble.getByTestId('message-delete-button').click()

    const dialog = page.getByRole('dialog')
    await expect(dialog).toBeVisible()
    await dialog.getByRole('button', { name: /^delete$/i }).click()

    // Scope to message bubbles: the sidebar last-message preview still
    // contains the text, so a page-wide lookup would be ambiguous.
    await expect(
      page.getByTestId('message-bubble').filter({ hasText: msg }),
    ).toHaveCount(0, { timeout: 10_000 })
  })

  test('R1 — reaction appears on message', async ({ page }) => {
    await loginAsUserA(page)
    await openRoom(page)

    const msg = uniqueMessage('react')
    await sendMessage(page, msg)
    await expect(
      page.getByTestId('message-bubble').filter({ hasText: msg }),
    ).toBeVisible({ timeout: 10_000 })

    const bubble = page.locator(`[data-testid="message-bubble"]:has-text("${msg}")`)
    await bubble.hover()
    await bubble.getByTestId('message-react-button').click()

    await bubble.getByRole('button', { name: '👍' }).click()
    await expect(bubble.getByText('👍')).toBeVisible({ timeout: 10_000 })
  })
})
