import { test, expect, Page } from '@playwright/test'
import { mkdirSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { loginAsUserA } from '../helpers/auth.helper'
import { openRoom } from '../helpers/chat.helper'

const TMP_DIR = join(tmpdir(), 'worksphere-e2e')
mkdirSync(TMP_DIR, { recursive: true })

// A minimal 1x1 PNG.
const PNG_BYTES = Buffer.from(
  '89504e470d0a1a0a0000000d49484452000000010000000108060000001f15c489' +
  '0000000a49444154789c6260000000020001e221bc330000000049454e44ae426082',
  'hex',
)

function createTestFile(name: string, sizeKb: number): string {
  const filePath = join(TMP_DIR, name)
  writeFileSync(filePath, Buffer.alloc(sizeKb * 1024, 'a'))
  return filePath
}

async function attachFile(page: Page, filePath: string) {
  const [fileChooser] = await Promise.all([
    page.waitForEvent('filechooser'),
    page.getByTestId('attach-button').click(),
  ])
  await fileChooser.setFiles(filePath)
}

test.describe('File Upload', () => {
  test('F1 — paperclip opens file picker', async ({ page }) => {
    await loginAsUserA(page)
    await openRoom(page)

    const [fileChooser] = await Promise.all([
      page.waitForEvent('filechooser'),
      page.getByTestId('attach-button').click(),
    ])

    expect(fileChooser).toBeTruthy()
    await fileChooser.setFiles([])
  })

  test('F2 — selecting image shows thumbnail', async ({ page }) => {
    await loginAsUserA(page)
    await openRoom(page)

    const pngPath = join(TMP_DIR, 'test-image.png')
    writeFileSync(pngPath, PNG_BYTES)

    await attachFile(page, pngPath)

    await expect(page.getByTestId('attachment-preview')).toBeVisible()
    await expect(page.getByTestId('attachment-preview-item')).toHaveCount(1)
  })

  test('F7 — exe file is rejected', async ({ page }) => {
    await loginAsUserA(page)
    await openRoom(page)

    const exePath = createTestFile('malware.exe', 10)
    await attachFile(page, exePath)

    await expect(page.getByText(/not allowed/i).first()).toBeVisible({ timeout: 5000 })
    await expect(page.getByTestId('attachment-preview-item')).toHaveCount(0)
  })

  test('F8 — file over 25MB is rejected', async ({ page }) => {
    await loginAsUserA(page)
    await openRoom(page)

    const bigPath = createTestFile('bigfile.pdf', 26 * 1024) // 26 MB
    await attachFile(page, bigPath)

    await expect(page.getByText(/25 MB|too large|exceeds/i).first()).toBeVisible({
      timeout: 5000,
    })
    await expect(page.getByTestId('attachment-preview-item')).toHaveCount(0)
  })

  test('F10-F12 — upload shows preview and message sends', async ({ page }) => {
    await loginAsUserA(page)
    await openRoom(page)

    const pdfPath = createTestFile('report.pdf', 100)
    await attachFile(page, pdfPath)

    await expect(page.getByTestId('attachment-preview')).toBeVisible()

    await page.getByTestId('send-button').click()

    await expect(page.getByTestId('attachment-preview')).not.toBeVisible({
      timeout: 20_000,
    })
  })

  test('F14 — file-only message sends (no text)', async ({ page }) => {
    await loginAsUserA(page)
    await openRoom(page)

    const filePath = createTestFile('doc.pdf', 50)
    await attachFile(page, filePath)

    await expect(page.getByTestId('attachment-preview')).toBeVisible()
    // Deliberately do NOT type any text.
    await page.getByTestId('send-button').click()

    await expect(page.getByTestId('attachment-preview')).not.toBeVisible({
      timeout: 20_000,
    })
  })

  test('F5 — pasting the same image twice does not duplicate it', async ({ page }) => {
    await loginAsUserA(page)
    await openRoom(page)

    const input = page.getByTestId('message-input')
    await input.click()

    await page.evaluate((bytes) => {
      const el = document.querySelector('[data-testid="message-input"]') as HTMLTextAreaElement
      const dispatchPaste = (fileName: string) => {
        const file = new File([new Uint8Array(bytes)], fileName, { type: 'image/png' })
        const dt = new DataTransfer()
        dt.items.add(file)
        el.dispatchEvent(new ClipboardEvent('paste', {
          clipboardData: dt,
          bubbles: true,
          cancelable: true,
        }))
      }
      // Two identical pastes (same name + size) — the dedupe logic should
      // keep exactly one attachment.
      dispatchPaste('pasted.png')
      dispatchPaste('pasted.png')
    }, Array.from(PNG_BYTES))

    await expect(page.getByTestId('attachment-preview-item')).toHaveCount(1)
  })
})
