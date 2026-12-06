import { Page, expect } from '@playwright/test'

function requireEnv(name: string): string {
  const value = process.env[name]
  if (!value) {
    throw new Error(`Missing required env var "${name}". Check worksphere-tests/.env.test`)
  }
  return value
}

/** Log in through the real UI and wait until we leave the login screen. */
export async function loginAs(page: Page, email: string, password: string) {
  await page.goto('/login')
  await page.getByLabel(/email/i).fill(email)
  await page.getByLabel(/password/i).fill(password)
  await page.getByRole('button', { name: /^sign in$/i }).click()
  await expect(page).not.toHaveURL(/\/login/, { timeout: 15_000 })
}

export async function loginAsUserA(page: Page) {
  await loginAs(page, requireEnv('USER_A_EMAIL'), requireEnv('USER_A_PASSWORD'))
}

export async function loginAsUserB(page: Page) {
  await loginAs(page, requireEnv('USER_B_EMAIL'), requireEnv('USER_B_PASSWORD'))
}

/** Get a JWT directly from the API (useful for API-level setup/teardown). */
export async function getAuthToken(email: string, password: string): Promise<string> {
  const apiUrl = requireEnv('API_URL')
  const res = await fetch(`${apiUrl}/api/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email, password }),
  })

  if (!res.ok) {
    throw new Error(`Login failed for ${email}: HTTP ${res.status} ${await res.text()}`)
  }

  const body = (await res.json()) as { data?: { accessToken?: string } }
  const token = body?.data?.accessToken
  if (!token) throw new Error(`No accessToken in login response for ${email}`)
  return token
}
