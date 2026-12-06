import { test, expect } from '@playwright/test'
import { loginAsUserA } from '../helpers/auth.helper'

const USER_A_EMAIL = process.env.USER_A_EMAIL!

test.describe('Auth & Navigation', () => {
  test('A1 — unauthenticated redirects to /login', async ({ page }) => {
    await page.goto('/dashboard')
    await expect(page).toHaveURL(/\/login/)
  })

  test('A2 — wrong password shows error', async ({ page }) => {
    await page.goto('/login')
    await page.getByLabel(/email/i).fill(USER_A_EMAIL)
    await page.getByLabel(/password/i).fill('definitely-the-wrong-password')
    await page.getByRole('button', { name: /^sign in$/i }).click()
    await expect(page.getByText(/incorrect|invalid|wrong/i).first()).toBeVisible({
      timeout: 10_000,
    })
  })

  test('A3 — correct login reaches dashboard', async ({ page }) => {
    await loginAsUserA(page)
    await expect(page).not.toHaveURL(/\/login/)
  })

  test('A5 — refresh stays logged in', async ({ page }) => {
    await loginAsUserA(page)
    await page.reload()
    await expect(page).not.toHaveURL(/\/login/)
  })
})
