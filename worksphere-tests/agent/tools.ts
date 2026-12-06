import type { Browser, Page } from '@playwright/test'
import Anthropic from '@anthropic-ai/sdk'

export interface AgentState {
  browser: Browser
  page: Page
  client: Anthropic
  model: string
  history: Anthropic.MessageParam[]
  maxSteps: number
  stepCount: number
}

type SelectorBy = 'testid' | 'text' | 'label' | 'placeholder' | 'css' | 'role'

export const tools: Anthropic.Tool[] = [
  {
    name: 'navigate',
    description: 'Navigate the browser to a URL',
    input_schema: {
      type: 'object',
      properties: {
        url: { type: 'string', description: 'Full URL to navigate to' },
      },
      required: ['url'],
    },
  },
  {
    name: 'click',
    description: 'Click an element by its text content or test ID',
    input_schema: {
      type: 'object',
      properties: {
        selector: { type: 'string', description: 'CSS selector, text, or data-testid value' },
        by: { type: 'string', enum: ['testid', 'text', 'css', 'role'], default: 'testid' },
      },
      required: ['selector'],
    },
  },
  {
    name: 'fill',
    description: 'Fill an input field with a value',
    input_schema: {
      type: 'object',
      properties: {
        selector: { type: 'string' },
        value: { type: 'string' },
        by: { type: 'string', enum: ['testid', 'label', 'placeholder', 'css'], default: 'testid' },
      },
      required: ['selector', 'value'],
    },
  },
  {
    name: 'press',
    description: 'Press a keyboard key (Enter, Escape, Tab, etc.)',
    input_schema: {
      type: 'object',
      properties: { key: { type: 'string' } },
      required: ['key'],
    },
  },
  {
    name: 'screenshot',
    description: 'Take a screenshot and return it as base64 for analysis',
    input_schema: { type: 'object', properties: {} },
  },
  {
    name: 'assert_visible',
    description: 'Assert that an element is visible on the page',
    input_schema: {
      type: 'object',
      properties: {
        selector: { type: 'string' },
        by: { type: 'string', enum: ['testid', 'text', 'css'], default: 'text' },
        timeout: { type: 'number', default: 5000 },
      },
      required: ['selector'],
    },
  },
  {
    name: 'assert_not_visible',
    description: 'Assert that an element is NOT visible on the page',
    input_schema: {
      type: 'object',
      properties: {
        selector: { type: 'string' },
        by: { type: 'string', enum: ['testid', 'text', 'css'], default: 'text' },
      },
      required: ['selector'],
    },
  },
  {
    name: 'wait',
    description: 'Wait for a specified number of milliseconds',
    input_schema: {
      type: 'object',
      properties: { ms: { type: 'number' } },
      required: ['ms'],
    },
  },
  {
    name: 'report_result',
    description: 'Report the final test result — pass or fail with details',
    input_schema: {
      type: 'object',
      properties: {
        passed: { type: 'boolean' },
        summary: { type: 'string' },
        failures: {
          type: 'array',
          items: { type: 'string' },
        },
      },
      required: ['passed', 'summary'],
    },
  },
]

export async function executeTool(
  toolName: string,
  input: Record<string, unknown>,
  state: AgentState,
): Promise<string> {
  const { page } = state

  try {
    switch (toolName) {
      case 'navigate': {
        await page.goto(input.url as string)
        return `Navigated to ${input.url}`
      }

      case 'click': {
        const { selector, by = 'testid' } = input as { selector: string; by?: SelectorBy }
        if (by === 'testid') await page.getByTestId(selector).click()
        else if (by === 'text') await page.getByText(selector).click()
        else if (by === 'role') await page.getByRole(selector as never).click()
        else await page.locator(selector).click()
        return `Clicked: ${selector}`
      }

      case 'fill': {
        const { selector, value, by = 'testid' } = input as {
          selector: string
          value: string
          by?: SelectorBy
        }
        if (by === 'testid') await page.getByTestId(selector).fill(value)
        else if (by === 'label') await page.getByLabel(selector).fill(value)
        else if (by === 'placeholder') await page.getByPlaceholder(selector).fill(value)
        else await page.locator(selector).fill(value)
        return `Filled "${selector}" with "${value}"`
      }

      case 'press': {
        await page.keyboard.press(input.key as string)
        return `Pressed: ${input.key}`
      }

      case 'screenshot': {
        const buffer = await page.screenshot({ type: 'jpeg', quality: 60 })
        return `data:image/jpeg;base64,${buffer.toString('base64')}`
      }

      case 'assert_visible': {
        const { selector, by = 'text', timeout = 5000 } = input as {
          selector: string
          by?: SelectorBy
          timeout?: number
        }
        if (by === 'testid') await page.getByTestId(selector).waitFor({ state: 'visible', timeout })
        else if (by === 'text') await page.getByText(selector).waitFor({ state: 'visible', timeout })
        else await page.locator(selector).waitFor({ state: 'visible', timeout })
        return `PASS: "${selector}" is visible`
      }

      case 'assert_not_visible': {
        const { selector, by = 'text' } = input as { selector: string; by?: SelectorBy }
        if (by === 'testid') await page.getByTestId(selector).waitFor({ state: 'hidden', timeout: 3000 })
        else await page.getByText(selector).waitFor({ state: 'hidden', timeout: 3000 })
        return `PASS: "${selector}" is not visible`
      }

      case 'wait': {
        await page.waitForTimeout(input.ms as number)
        return `Waited ${input.ms}ms`
      }

      case 'report_result': {
        const { passed, summary, failures = [] } = input as {
          passed: boolean
          summary: string
          failures?: string[]
        }
        const icon = passed ? '✅' : '❌'
        const lines = [`${icon} ${summary}`]
        if (failures.length > 0) lines.push(...failures.map((f) => `  • ${f}`))
        console.log(lines.join('\n'))
        return JSON.stringify({ passed, summary, failures })
      }

      default:
        return `Unknown tool: ${toolName}`
    }
  } catch (err: unknown) {
    return `ERROR: ${err instanceof Error ? err.message : String(err)}`
  }
}
