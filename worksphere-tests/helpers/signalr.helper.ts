import type { Page } from '@playwright/test'

/**
 * Minimal SignalR WS frame listener.
 *
 * SignalR frames are JSON records terminated by 0x1e; this helper resolves on
 * the first frame that contains `eventName`. Register the listener *before*
 * triggering the action that should produce the event.
 */
export function waitForWsMessage(
  page: Page,
  eventName: string,
  timeoutMs = 5000,
): Promise<unknown> {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(
      () => reject(new Error(`Timeout waiting for SignalR event: ${eventName}`)),
      timeoutMs,
    )

    const onWebSocket = (ws: import('@playwright/test').WebSocket) => {
      ws.on('framereceived', (frame) => {
        try {
          const text = frame.payload.toString()
          if (!text.includes(eventName)) return
          clearTimeout(timer)
          page.off('websocket', onWebSocket)
          resolve(JSON.parse(text.replace(/\u001e/g, '')))
        } catch {
          // Not a JSON frame — ignore and keep listening.
        }
      })
    }

    page.on('websocket', onWebSocket)
  })
}
