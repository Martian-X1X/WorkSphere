import { Page, Browser, expect } from '@playwright/test'

/**
 * Create an isolated browser context for a second/third user.
 * Manually created contexts do NOT inherit Playwright's `use.baseURL`,
 * so it must be supplied explicitly.
 */
export function newUserContext(browser: Browser) {
  return browser.newContext({ baseURL: process.env.BASE_URL })
}

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
}

/** Open /chat and select a room from the sidebar (defaults to the seeded "general" room). */
export async function openRoom(
  page: Page,
  roomName: string = process.env.TEST_ROOM_NAME ?? 'general',
) {
  await page.goto('/chat')

  // Hide the floating TanStack Query devtools button; its fixed overlay sits
  // on top of the composer and intercepts clicks on the send button.
  await page.addStyleTag({
    content: '.tsqd-parent-container { display: none !important; }',
  })

  // Messages are only delivered to hubs that have joined the room group, so
  // wait for the chat hub to report "Connected" before we open a room.
  await expect(page.getByText('Connected', { exact: true })).toBeVisible({ timeout: 20_000 })

  const room = page
    .getByTestId('room-list-item')
    .filter({ hasText: new RegExp(escapeRegExp(roomName), 'i') })
    .first()

  await expect(room).toBeVisible({ timeout: 15_000 })
  await room.click()
  await expect(page.getByTestId('message-input')).toBeVisible({ timeout: 15_000 })

  // JoinRoom is invoked from an effect after ChatPanel mounts; give the
  // round-trip a moment so the sender receives its own NewMessage broadcast.
  await page.waitForTimeout(750)
}

/**
 * Open the members panel for the currently active (non-Direct) room.
 * Presence dots live next to each member, so this is the most reliable
 * place to assert who is online.
 */
export async function openMembersPanel(page: Page) {
  await page.getByRole('button', { name: /members/i }).click()
  await expect(page.getByTestId('member-row').first()).toBeVisible({ timeout: 10_000 })
}

/** Send a chat message through the composer and press Enter. */
export async function sendMessage(page: Page, text: string) {
  await page.getByTestId('message-input').fill(text)
  await page.keyboard.press('Enter')
}

export function uniqueMessage(prefix: string): string {
  return `${prefix}-${Date.now()}-${Math.random().toString(16).slice(2, 8)}`
}
