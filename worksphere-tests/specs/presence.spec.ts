import { test, expect } from '@playwright/test'
import { loginAsUserA, loginAsUserB } from '../helpers/auth.helper'
import {
  newUserContext, openMembersPanel, openRoom,
} from '../helpers/chat.helper'

const USER_B_FIRST_NAME = (process.env.USER_B_NAME ?? 'Bob').split(/\s+/)[0]

test.describe('Presence', () => {
  test('P1 — green dot on own avatar after login', async ({ page }) => {
    await loginAsUserA(page)
    await expect(page.getByTestId('presence-dot-online').first()).toBeVisible({
      timeout: 20_000,
    })
  })

  test('P4 — User B shows online to User A after B logs in', async ({ browser }) => {
    const ctxA = await newUserContext(browser)
    const ctxB = await newUserContext(browser)
    const pageA = await ctxA.newPage()
    const pageB = await ctxB.newPage()

    try {
      await loginAsUserA(pageA)
      await openRoom(pageA)
      await openMembersPanel(pageA)

      await loginAsUserB(pageB)

      // Presence is broadcast over SignalR — allow a few seconds to land.
      const row = pageA
        .getByTestId('member-row')
        .filter({ hasText: new RegExp(USER_B_FIRST_NAME, 'i') })
      await expect(row.first()).toBeVisible()
      await expect(row.first().getByTestId('presence-dot-online')).toBeVisible({
        timeout: 20_000,
      })
    } finally {
      await ctxA.close()
      await ctxB.close()
    }
  })

  test('P5 — User B goes offline after all their tabs close', async ({ browser }) => {
    const ctxA = await newUserContext(browser)
    const ctxB = await newUserContext(browser)
    const pageA = await ctxA.newPage()
    const pageB = await ctxB.newPage()

    try {
      await loginAsUserA(pageA)
      await openRoom(pageA)
      await openMembersPanel(pageA)

      await loginAsUserB(pageB)

      const row = pageA
        .getByTestId('member-row')
        .filter({ hasText: new RegExp(USER_B_FIRST_NAME, 'i') })
      await expect(row.first()).toBeVisible()
      await expect(row.first().getByTestId('presence-dot-online')).toBeVisible({
        timeout: 20_000,
      })

      // Close every connection User B has — the server should broadcast offline.
      await ctxB.close()

      await expect(row.first().getByTestId('presence-dot-offline')).toBeVisible({
        timeout: 25_000,
      })
    } finally {
      await ctxA.close()
    }
  })
})
