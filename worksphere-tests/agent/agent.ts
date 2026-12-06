import { chromium } from '@playwright/test'
import Anthropic from '@anthropic-ai/sdk'
import dotenv from 'dotenv'

import { tools, executeTool } from './tools'
import type { AgentState } from './tools'

dotenv.config({ path: '.env.test' })

const MODEL = process.env.ANTHROPIC_MODEL ?? 'claude-sonnet-4-6'
const BASE_URL = process.env.BASE_URL ?? 'http://127.0.0.1:5173'

const SYSTEM_PROMPT = `You are an expert QA automation agent testing a multi-tenant B2B SaaS app called WorkSphere.

You drive a real browser using the provided tools. Your job is to run the given test scenario step by step, asserting each expected outcome.

Rules:
- Always take a screenshot before and after each major action to verify state
- When an assertion fails, try once more with a 2-second wait, then report failure
- Never skip an assertion — record every pass/fail
- If the app is at the wrong URL, navigate first
- Use data-testid selectors when available (by: "testid")
- Use assert_visible and assert_not_visible to validate outcomes
- End EVERY test run with report_result — never leave it unfinished
- Be methodical: navigate → act → screenshot → assert → next step`

interface TestScenario {
  id: string
  name: string
  instructions: string
}

const TEST_SCENARIOS: TestScenario[] = [
  {
    id: 'A1',
    name: 'Unauthenticated redirect to login',
    instructions: `
1. Navigate to ${BASE_URL}/dashboard
2. Assert the URL contains "login"
3. Assert the login form is visible (look for email and password fields)
4. Report result`,
  },
  {
    id: 'A3',
    name: 'Login with correct credentials',
    instructions: `
1. Navigate to ${BASE_URL}/login
2. Fill the email field with "${process.env.USER_A_EMAIL}"
3. Fill the password field with "${process.env.USER_A_PASSWORD}"
4. Click the Sign In button
5. Wait 3 seconds
6. Take a screenshot
7. Assert the URL no longer contains "login"
8. Report result`,
  },
  {
    id: 'M2',
    name: 'Send message appears instantly',
    instructions: `
1. Navigate to ${BASE_URL}/login
2. Fill email: "${process.env.USER_A_EMAIL}", password: "${process.env.USER_A_PASSWORD}", click Sign In
3. Wait 2000ms for dashboard to load
4. Navigate to ${BASE_URL}/chat
5. Take a screenshot of the sidebar
6. Click the room whose name contains "${process.env.TEST_ROOM_NAME ?? 'general'}" (data-testid: "room-list-item")
7. Take a screenshot of the chat panel
8. Fill message-input with "automated-test-<current timestamp>"
9. Press Enter
10. Wait 2000ms
11. Take a screenshot
12. Assert the sent message text is visible in the chat
13. Report result`,
  },
  {
    id: 'U1',
    name: 'Unread count badge appears in sidebar',
    instructions: `
Test: When a message is sent to a room the user is not in, the sidebar shows an unread badge.

NOTE: This test requires two users. For now, verify the unread count badge element exists in the DOM.
1. Navigate to ${BASE_URL}/login
2. Login as "${process.env.USER_A_EMAIL}" / "${process.env.USER_A_PASSWORD}"
3. Navigate to ${BASE_URL}/chat
4. Take a screenshot
5. Check if any room in the sidebar shows an unread badge (data-testid "unread-badge")
6. Report what you observe — pass if the badge element type exists (even if count is 0), fail if no such element exists in the DOM
`,
  },
  {
    id: 'F1',
    name: 'Paperclip opens file picker',
    instructions: `
1. Navigate to ${BASE_URL}/login
2. Login as "${process.env.USER_A_EMAIL}" / "${process.env.USER_A_PASSWORD}"
3. Navigate to ${BASE_URL}/chat
4. Click the room whose name contains "${process.env.TEST_ROOM_NAME ?? 'general'}"
5. Take a screenshot of the chat input area
6. Assert the "attach-button" is visible
7. Report result (we cannot programmatically trigger the OS file picker in this mode, but confirm the button exists and is clickable)`,
  },
]

async function runScenario(scenario: TestScenario, state: AgentState): Promise<boolean> {
  console.log(`\n${'='.repeat(60)}`)
  console.log(`🧪 Running: [${scenario.id}] ${scenario.name}`)
  console.log('='.repeat(60))

  state.history = [
    {
      role: 'user',
      content: `Run this test scenario:\n\n**Test ID:** ${scenario.id}\n**Test Name:** ${scenario.name}\n\n**Instructions:**\n${scenario.instructions}`,
    },
  ]

  let passed = false

  while (state.stepCount < state.maxSteps) {
    state.stepCount++

    const response = await state.client.messages.create({
      model: state.model,
      max_tokens: 4096,
      system: SYSTEM_PROMPT,
      tools,
      messages: state.history,
    })

    // Add the assistant response to history.
    state.history.push({
      role: 'assistant',
      content: response.content as Anthropic.ContentBlockParam[],
    })

    if (response.stop_reason === 'end_turn') {
      console.log('Agent finished without calling report_result')
      break
    }

    if (response.stop_reason !== 'tool_use') break

    const toolResults: Anthropic.MessageParam = { role: 'user', content: [] }
    const resultBlocks = toolResults.content as Anthropic.ToolResultBlockParam[]

    for (const block of response.content) {
      if (block.type !== 'tool_use') continue

      console.log(`  → ${block.name}(${JSON.stringify(block.input).slice(0, 80)})`)
      const result = await executeTool(block.name, block.input as Record<string, unknown>, state)

      if (result.startsWith('data:image/jpeg;base64,')) {
        resultBlocks.push({
          type: 'tool_result',
          tool_use_id: block.id,
          content: [
            {
              type: 'image',
              source: {
                type: 'base64',
                media_type: 'image/jpeg',
                data: result.replace('data:image/jpeg;base64,', ''),
              },
            },
          ],
        })
      } else {
        resultBlocks.push({
          type: 'tool_result',
          tool_use_id: block.id,
          content: result,
          is_error: result.startsWith('ERROR:'),
        })
      }

      if (block.name === 'report_result') {
        try {
          passed = (JSON.parse(result) as { passed: boolean }).passed
        } catch {
          // Ignore malformed report payloads.
        }
      }
    }

    state.history.push(toolResults)

    const gotReport = response.content.some(
      (b) => b.type === 'tool_use' && b.name === 'report_result',
    )
    if (gotReport) break
  }

  return passed
}

async function main() {
  console.log('🤖 WorkSphere AI Test Agent Starting...\n')

  if (!process.env.ANTHROPIC_API_KEY) {
    console.error('Missing ANTHROPIC_API_KEY in worksphere-tests/.env.test')
    process.exit(1)
  }

  const browser = await chromium.launch({ headless: false, slowMo: 300 })
  const page = await browser.newPage({ baseURL: BASE_URL })
  page.setDefaultTimeout(10_000)

  const client = new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY })
  const results: { id: string; name: string; passed: boolean }[] = []

  try {
    for (const scenario of TEST_SCENARIOS) {
      const state: AgentState = {
        browser,
        page,
        client,
        model: MODEL,
        history: [],
        maxSteps: 30,
        stepCount: 0,
      }

      const passed = await runScenario(scenario, state)
      results.push({ id: scenario.id, name: scenario.name, passed })

      await page.waitForTimeout(1000)
    }
  } finally {
    await browser.close()
  }

  console.log('\n' + '='.repeat(60))
  console.log('📊 FINAL TEST REPORT')
  console.log('='.repeat(60))

  let passCount = 0
  for (const r of results) {
    console.log(`${r.passed ? '✅' : '❌'} [${r.id}] ${r.name}`)
    if (r.passed) passCount++
  }

  console.log(`\n${passCount}/${results.length} tests passed`)
  process.exit(passCount === results.length ? 0 : 1)
}

main().catch((err) => {
  console.error(err)
  process.exit(1)
})
