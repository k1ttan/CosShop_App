import { describe, it, before, after } from 'node:test'
import assert from 'node:assert/strict'
import { chromium } from 'playwright-core'

const BASE_URL = (process.env.TEST_BASE_URL || 'http://127.0.0.1:3000').replace(/\/$/, '')
const TEST_USER_EMAIL = process.env.TEST_USER_EMAIL || ''
const TEST_USER_PASSWORD = process.env.TEST_USER_PASSWORD || ''
const TEST_ADMIN_EMAIL = process.env.TEST_ADMIN_EMAIL || ''
const TEST_ADMIN_PASSWORD = process.env.TEST_ADMIN_PASSWORD || ''

// Valid 1x1 PNG buffer for multi-image WebP compression & parallel upload test
const TINY_PNG_BUFFER = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==',
  'base64'
)

async function launchEdgeBrowser() {
  for (const channel of ['msedge', 'chrome']) {
    try {
      return await chromium.launch({ channel, headless: true })
    } catch {
      // try next channel
    }
  }
  throw new Error('Could not launch Microsoft Edge or Google Chrome via playwright-core')
}

describe(`CosRent Local Chat Optimization E2E (${BASE_URL})`, { timeout: 180000 }, () => {
  let browser
  let userContext
  let adminContext
  let userPage
  let adminPage

  const consoleErrors = []
  const pageErrors = []
  const server5xx = []

  const userServerActions = []
  const adminServerActions = []

  function attachMonitors(page, label, actionLog) {
    page.on('console', (msg) => {
      if (msg.type() === 'error') {
        consoleErrors.push(`[${label}] ${msg.text()}`)
      }
    })
    page.on('pageerror', (err) => {
      pageErrors.push(`[${label}] ${err.message}`)
    })
    page.on('request', (req) => {
      if (req.method() === 'POST' && req.headers()['next-action']) {
        actionLog.push({ ts: Date.now(), url: req.url(), action: req.headers()['next-action'] })
      }
    })
    page.on('response', (res) => {
      if (res.status() >= 500) {
        server5xx.push(`[${label}] ${res.status()} ${res.url()}`)
      }
    })
  }

  before(async () => {
    assert.ok(TEST_USER_EMAIL && TEST_USER_PASSWORD, 'TEST_USER_EMAIL & TEST_USER_PASSWORD are required')
    assert.ok(TEST_ADMIN_EMAIL && TEST_ADMIN_PASSWORD, 'TEST_ADMIN_EMAIL & TEST_ADMIN_PASSWORD are required')

    browser = await launchEdgeBrowser()

    userContext = await browser.newContext({ viewport: { width: 1366, height: 850 } })
    userPage = await userContext.newPage()
    attachMonitors(userPage, 'customer', userServerActions)

    adminContext = await browser.newContext({ viewport: { width: 1366, height: 850 } })
    adminPage = await adminContext.newPage()
    attachMonitors(adminPage, 'admin', adminServerActions)

    // Login both accounts in parallel
    await Promise.all([
      (async () => {
        await userPage.goto(`${BASE_URL}/login`, { waitUntil: 'networkidle' })
        await userPage.fill('#email', TEST_USER_EMAIL)
        await userPage.fill('#password', TEST_USER_PASSWORD)
        await userPage.click('button[type="submit"]')
        await userPage.waitForURL((u) => !u.pathname.startsWith('/login'), { timeout: 25000 })
        await userPage.waitForLoadState('networkidle')
      })(),
      (async () => {
        await adminPage.goto(`${BASE_URL}/login`, { waitUntil: 'networkidle' })
        await adminPage.fill('#email', TEST_ADMIN_EMAIL)
        await adminPage.fill('#password', TEST_ADMIN_PASSWORD)
        await adminPage.click('button[type="submit"]')
        await adminPage.waitForURL((u) => !u.pathname.startsWith('/login'), { timeout: 25000 })
        await adminPage.waitForLoadState('networkidle')
      })(),
    ])
  })

  after(async () => {
    if (userContext) await userContext.close()
    if (adminContext) await adminContext.close()
    if (browser) await browser.close()
  })

  it('TC-CHAT-04: FloatingChatWidget lazy summary on closed state & 0ms cached reopen without refetching', async () => {
    userServerActions.length = 0
    await userPage.goto(`${BASE_URL}/`, { waitUntil: 'networkidle' })
    await userPage.waitForTimeout(800)

    const actionsWhileClosed = userServerActions.length
    const uniqueClosedActionIds = new Set(userServerActions.map((a) => a.action)).size
    // Logged-in homepage mounts NotificationBell (getNotifications) + FloatingChatWidget (getUserChatSummary) = 2 distinct lightweight actions
    assert.ok(
      actionsWhileClosed <= 2 && uniqueClosedActionIds === actionsWhileClosed,
      `Expected <= 2 unique lightweight actions (NotificationBell + chat summary) while chat closed, got ${actionsWhileClosed} (${uniqueClosedActionIds} unique)`
    )

    // First open: lazily loads conversation + first page of messages once
    userServerActions.length = 0
    const tFirstOpen = performance.now()
    await userPage.click('button[aria-label="Mở hộp chat tư vấn"]')
    await userPage.waitForSelector('h3:has-text("CosRent Support")')
    await userPage.waitForFunction(
      () => !document.body.innerText.includes('Đang tải tin nhắn...'),
      { timeout: 15000 }
    )
    const firstOpenMs = Math.round(performance.now() - tFirstOpen)
    const firstOpenActions = userServerActions.length
    assert.ok(firstOpenActions >= 1, 'Expected first open to lazily fetch conversation messages')

    // Close chat, clear counter, then reopen -> must be 0ms cached with ZERO server actions & ZERO spinner
    await userPage.click('button[title="Đóng chat"]')
    await userPage.waitForTimeout(300)
    userServerActions.length = 0

    let sawLoadingOnReopen = false
    const tReopen = performance.now()
    await userPage.click('button[aria-label="Mở hộp chat tư vấn"]')
    await userPage.waitForSelector('h3:has-text("CosRent Support")')
    sawLoadingOnReopen = await userPage.evaluate(() =>
      document.body.innerText.includes('Đang tải tin nhắn...')
    )
    const reopenMs = Math.round(performance.now() - tReopen)
    await userPage.waitForTimeout(400)
    const reopenActions = userServerActions.length

    console.log(
      `  [TC-CHAT-04] closedActions=${actionsWhileClosed} | firstOpen=${firstOpenMs}ms (${firstOpenActions} actions) | reopen=${reopenMs}ms (${reopenActions} actions, spinner=${sawLoadingOnReopen})`
    )

    assert.equal(sawLoadingOnReopen, false, 'Reopening chat must not show loading spinner again')
    assert.equal(reopenActions, 0, `Expected 0 server actions on cached reopen, got ${reopenActions}`)
    assert.ok(reopenMs < 250, `Expected cached reopen < 250ms, got ${reopenMs}ms`)
  })

  it('TC-CHAT-05: AdminChatStudio avoids 4x list waterfall, non-blocking read-mark & 0ms cached conversation switching', async () => {
    adminServerActions.length = 0
    await adminPage.goto(`${BASE_URL}/dashboard`, { waitUntil: 'networkidle' })
    adminServerActions.length = 0

    const tAdminInit = performance.now()
    await adminPage.locator('button', { hasText: 'Tin Nhắn' }).first().click()
    await adminPage.waitForFunction(
      () =>
        !document.body.innerText.includes('Đang tải cuộc trò chuyện...') &&
        !document.body.innerText.includes('Đang tải tin nhắn...'),
      { timeout: 15000 }
    )
    const adminInitMs = Math.round(performance.now() - tAdminInit)
    await adminPage.waitForTimeout(400)
    const adminInitActions = adminServerActions.length

    // Check conversation list items in left column
    const convItems = adminPage.locator('.divide-y > div.cursor-pointer')
    const convCount = await convItems.count()
    assert.ok(convCount >= 1, 'Expected at least 1 conversation in AdminChatStudio')

    let cachedSwitchMs = 0
    let cachedSwitchActions = 0
    let sawSpinnerOnCachedSwitch = false

    if (convCount >= 2) {
      // Click 2nd conversation and wait for load
      await convItems.nth(1).click()
      await adminPage.waitForFunction(
        () => !document.body.innerText.includes('Đang tải tin nhắn...'),
        { timeout: 15000 }
      )
      await adminPage.waitForTimeout(300)

      // Switch BACK to 1st conversation -> must render from RAM cache in 0ms with 0 server actions
      adminServerActions.length = 0
      const tSwitch = performance.now()
      await convItems.nth(0).click()
      sawSpinnerOnCachedSwitch = await adminPage.evaluate(() =>
        document.body.innerText.includes('Đang tải tin nhắn...')
      )
      cachedSwitchMs = Math.round(performance.now() - tSwitch)
      await adminPage.waitForTimeout(400)
      cachedSwitchActions = adminServerActions.length

      assert.equal(sawSpinnerOnCachedSwitch, false, 'Cached conversation switch must not flash loading spinner')
      assert.equal(
        cachedSwitchActions,
        0,
        `Expected 0 server actions when switching back to cached conversation, got ${cachedSwitchActions}`
      )
      assert.ok(cachedSwitchMs < 250, `Expected cached switch < 250ms, got ${cachedSwitchMs}ms`)
    }

    console.log(
      `  [TC-CHAT-05] adminInit=${adminInitMs}ms (${adminInitActions} actions, convs=${convCount}) | cachedSwitch=${cachedSwitchMs}ms (${cachedSwitchActions} actions, spinner=${sawSpinnerOnCachedSwitch})`
    )
    assert.ok(
      adminInitActions <= 3,
      `Expected <= 3 server actions on AdminChatStudio init (list + first messages + optional markRead), got ${adminInitActions}`
    )
  })

  it('TC-CHAT-06 / TC-CHAT-07: Dual-context Optimistic 0ms Send, Context Card persistence, Realtime Admin Sidebar & Quote Reply Hydration', async () => {
    const tag = Date.now().toString().slice(-6)
    const userMsgText = `[ChatPerf-${tag}] Shop ơi bộ này còn size M không ạ?`
    const adminReplyText = `[AdminReply-${tag}] Còn đủ size S/M sẵn lịch bạn nhé!`

    // 1. Customer opens a product detail page and clicks "Nhắn shop" (pins context card)
    await userPage.goto(`${BASE_URL}/`, { waitUntil: 'networkidle' })
    await userPage.locator('section .clay-surface-interactive').first().click()
    const detailLink = userPage.locator('a:has-text("Xem chi tiết")')
    await detailLink.waitFor({ state: 'visible' })
    const href = await detailLink.getAttribute('href')
    assert.ok(href && href.startsWith('/products/'))

    await userPage.goto(`${BASE_URL}${href}`, { waitUntil: 'networkidle' })
    await userPage.click('button:has-text("Nhắn shop")')
    await userPage.waitForSelector('text=Đang hỏi về:')
    await userPage.waitForFunction(
      () => !document.body.innerText.includes('Đang tải tin nhắn...'),
      { timeout: 15000 }
    )

    // 2. Customer sends message with Context Card -> measure Optimistic UI render time
    const userTextarea = userPage.locator('textarea[placeholder="Nhập tin nhắn tư vấn..."]')
    await userTextarea.fill(userMsgText)
    const tUserSend = performance.now()
    await userTextarea.press('Enter')
    await userPage.locator('[id^="msg-"]', { hasText: userMsgText }).first().waitFor({ state: 'visible', timeout: 5000 })
    const customerOptimisticMs = Math.round(performance.now() - tUserSend)

    // Wait for server confirmation (optimistic "Đang gửi..." disappears)
    await userPage.waitForFunction(
      (txt) => {
        const els = Array.from(document.querySelectorAll('[id^="msg-"]')).filter((el) =>
          el.textContent?.includes(txt)
        )
        return els.length === 1 && !els[0].textContent?.includes('Đang gửi...')
      },
      userMsgText,
      { timeout: 15000 }
    )

    // Assert NO duplicate bubble & Context Card persisted after Server Action confirm
    const customerBubbleCheck = await userPage.evaluate((txt) => {
      const els = Array.from(document.querySelectorAll('[id^="msg-"]')).filter((el) =>
        el.textContent?.includes(txt)
      )
      return {
        count: els.length,
        hasContextCard: els[0]?.textContent?.includes('Trang phục quan tâm') ?? false,
      }
    }, userMsgText)
    assert.equal(customerBubbleCheck.count, 1, `Expected 1 bubble for sent msg, got ${customerBubbleCheck.count}`)
    assert.equal(customerBubbleCheck.hasContextCard, true, 'Expected Context Card to persist on sent message')

    // 3. TC-CHAT-07: Admin receives live update in sidebar (preview jumps to top) or active pane without reload
    const tRealtimeAdmin = performance.now()
    await adminPage.waitForFunction(
      (txt) => document.body.innerText.includes(txt),
      `[ChatPerf-${tag}]`,
      { timeout: 15000 }
    )
    const realtimeToAdminMs = Math.round(performance.now() - tRealtimeAdmin)

    // Ensure customer's conversation is selected in AdminChatStudio (it should be at index 0 now!)
    const firstConvText = await adminPage.locator('.divide-y > div.cursor-pointer').first().innerText()
    assert.ok(
      firstConvText.includes(`[ChatPerf-${tag}]`),
      `Expected customer conversation to jump to top of Admin sidebar, top was: ${firstConvText}`
    )
    await adminPage.locator('.divide-y > div.cursor-pointer').first().click()

    // Wait for customer's message to be visible in Admin's main pane
    const adminTargetBubble = adminPage.locator('[id^="msg-"]', { hasText: userMsgText }).first()
    await adminTargetBubble.waitFor({ state: 'visible', timeout: 10000 })

    // 4. Admin replies with Quote Reply -> measure Optimistic UI & Realtime hydration on Customer
    await adminTargetBubble.hover()
    await adminTargetBubble.locator('button[title="Trả lời tin nhắn"]').click()
    await adminPage.waitForSelector('text=Đang trả lời:')

    const adminTextarea = adminPage.locator('textarea[placeholder="Gõ tin nhắn phản hồi khách hàng..."]')
    await adminTextarea.fill(adminReplyText)
    const tAdminSend = performance.now()
    await adminTextarea.press('Enter')
    await adminPage.locator('[id^="msg-"]', { hasText: adminReplyText }).first().waitFor({ state: 'visible', timeout: 5000 })
    const adminOptimisticMs = Math.round(performance.now() - tAdminSend)

    // Wait for Admin confirm & no duplicates
    await adminPage.waitForFunction(
      (txt) => {
        const els = Array.from(document.querySelectorAll('[id^="msg-"]')).filter((el) =>
          el.textContent?.includes(txt)
        )
        return els.length === 1 && !els[0].textContent?.includes('Đang gửi...')
      },
      adminReplyText,
      { timeout: 15000 }
    )

    // Customer receives Admin's reply in Realtime WITH hydrated quoted reply preview (0ms local hydration)
    const tRealtimeCustomer = performance.now()
    const customerReceivedReply = userPage.locator('[id^="msg-"]', { hasText: adminReplyText }).first()
    await customerReceivedReply.waitFor({ state: 'visible', timeout: 15000 })
    const realtimeToCustomerMs = Math.round(performance.now() - tRealtimeCustomer)

    const customerReplyCheck = await customerReceivedReply.evaluate((el, origSnippet) => ({
      hasQuotedPreview: el.textContent?.includes(origSnippet) ?? false,
      radius: getComputedStyle(el.querySelector('.clay-surface') || el).borderTopLeftRadius,
    }), `[ChatPerf-${tag}]`)

    console.log(
      `  [TC-CHAT-06/07] customerOptimistic=${customerOptimisticMs}ms | adminOptimistic=${adminOptimisticMs}ms | realtimeToAdmin=${realtimeToAdminMs}ms | realtimeToCustomer=${realtimeToCustomerMs}ms | quotedHydrated=${customerReplyCheck.hasQuotedPreview}`
    )

    assert.ok(customerOptimisticMs < 300, `Expected customer optimistic render < 300ms, got ${customerOptimisticMs}ms`)
    assert.ok(adminOptimisticMs < 300, `Expected admin optimistic render < 300ms, got ${adminOptimisticMs}ms`)
    assert.equal(customerReplyCheck.hasQuotedPreview, true, 'Expected Realtime reply on Customer side to hydrate reply_to preview in 0ms')
  })

  it('TC-CHAT-08: Multi-image WebP compression (ObjectURL) & parallel upload render uncropped 6px frames', async () => {
    const fileInput = userPage.locator('.fixed input[type="file"][accept="image/*"]').first()
    await fileInput.setInputFiles([
      { name: 'cos-test-1.png', mimeType: 'image/png', buffer: TINY_PNG_BUFFER },
      { name: 'cos-test-2.png', mimeType: 'image/png', buffer: TINY_PNG_BUFFER },
    ])

    // Verify 2 previews appear
    const previews = userPage.locator('.fixed img[alt="Xem trước"]')
    await previews.nth(1).waitFor({ state: 'visible', timeout: 5000 })
    assert.equal(await previews.count(), 2)

    const imgCaption = `[ImgTest-${Date.now().toString().slice(-5)}] 2 ảnh mẫu`
    await userPage.locator('textarea[placeholder="Nhập tin nhắn tư vấn..."]').fill(imgCaption)

    const tSendImg = performance.now()
    await userPage.click('button[aria-label="Gửi tin nhắn"]')

    // Wait for optimistic message to settle into confirmed DB message with 2 uploaded .webp URLs
    await userPage.waitForFunction(
      (txt) => {
        const el = Array.from(document.querySelectorAll('[id^="msg-"]')).find((m) =>
          m.textContent?.includes(txt)
        )
        if (!el || el.textContent?.includes('Đang gửi...')) return false
        const imgs = Array.from(el.querySelectorAll('.clay-media-frame img'))
        return (
          imgs.length === 2 &&
          imgs.every((i) => !i.src.startsWith('blob:') && i.complete && i.naturalWidth > 0)
        )
      },
      imgCaption,
      { timeout: 25000 }
    )
    const multiImageSendMs = Math.round(performance.now() - tSendImg)

    const imgStyleCheck = await userPage.evaluate((txt) => {
      const el = Array.from(document.querySelectorAll('[id^="msg-"]')).find((m) =>
        m.textContent?.includes(txt)
      )
      const frames = Array.from(el?.querySelectorAll('.clay-media-frame') || [])
      const imgs = Array.from(el?.querySelectorAll('.clay-media-frame img') || [])
      return {
        frameRadii: frames.map((f) => getComputedStyle(f).borderRadius),
        objectFits: imgs.map((i) => getComputedStyle(i).objectFit),
        srcs: imgs.map((i) => i.src),
      }
    }, imgCaption)

    console.log(`  [TC-CHAT-08] 2-image WebP compress + parallel upload + DB insert = ${multiImageSendMs}ms`)
    assert.deepEqual(imgStyleCheck.frameRadii, ['6px', '6px'])
    assert.deepEqual(imgStyleCheck.objectFits, ['contain', 'contain'])
    assert.ok(imgStyleCheck.srcs.every((s) => s.includes('chat-attachments') && s.endsWith('.webp')))
  })

  it('Zero uncaught page errors, console errors, and HTTP 5xx across Customer & Admin chat flows', () => {
    assert.deepEqual(pageErrors, [], `Uncaught page errors: ${pageErrors.join(' | ')}`)
    assert.deepEqual(consoleErrors, [], `Console errors: ${consoleErrors.join(' | ')}`)
    assert.deepEqual(server5xx, [], `HTTP 5xx errors: ${server5xx.join(' | ')}`)
  })
})
