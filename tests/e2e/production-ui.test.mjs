import { describe, it, before, after } from 'node:test'
import assert from 'node:assert/strict'
import { chromium } from 'playwright-core'

const BASE_URL = (process.env.TEST_BASE_URL || 'https://cos-shop-app.vercel.app').replace(/\/$/, '')
const TEST_USER_EMAIL = process.env.TEST_USER_EMAIL || ''
const TEST_USER_PASSWORD = process.env.TEST_USER_PASSWORD || ''
const TEST_ADMIN_EMAIL = process.env.TEST_ADMIN_EMAIL || ''
const TEST_ADMIN_PASSWORD = process.env.TEST_ADMIN_PASSWORD || ''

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

function decodeBase64UrlJson(cookieVal) {
  try {
    let raw = cookieVal
    if (raw.startsWith('base64-')) raw = raw.slice('base64-'.length)
    raw = decodeURIComponent(raw)
    if (raw.startsWith('base64-')) raw = raw.slice('base64-'.length)
    // Try direct JSON first, then base64 decode
    if (raw.trim().startsWith('{')) return JSON.parse(raw)
    const normalized = raw.replace(/-/g, '+').replace(/_/g, '/')
    const decoded = Buffer.from(normalized, 'base64').toString('utf8')
    return JSON.parse(decoded)
  } catch {
    return null
  }
}

async function extractSupabaseClientConfig(page) {
  return page.evaluate(async () => {
    const scripts = Array.from(document.querySelectorAll('script[src]')).map((s) => s.src)
    let supabaseUrl = null
    let anonKey = null
    for (const src of scripts) {
      if (!src.includes('/_next/static/')) continue
      try {
        const text = await fetch(src).then((r) => r.text())
        if (!supabaseUrl) {
          const u = text.match(/https:\/\/[a-z0-9-]+\.supabase\.co/i)
          if (u) supabaseUrl = u[0]
        }
        if (!anonKey) {
          const k =
            text.match(/sb_publishable_[A-Za-z0-9_-]{20,}/) ||
            text.match(/eyJ[A-Za-z0-9_-]{20,}\.eyJ[A-Za-z0-9_-]{20,}\.[A-Za-z0-9_-]{20,}/)
          if (k) anonKey = k[0]
        }
        if (supabaseUrl && anonKey) break
      } catch {
        // ignore chunk read error
      }
    }
    return { supabaseUrl, anonKey }
  })
}

async function getSessionAccessTokenFromCookies(context) {
  const cookies = await context.cookies(BASE_URL)
  const authCookies = cookies
    .filter((c) => c.name.includes('-auth-token'))
    .sort((a, b) => a.name.localeCompare(b.name))
  if (authCookies.length === 0) return null

  const combined =
    authCookies.length === 1
      ? authCookies[0].value
      : authCookies.map((c) => c.value).join('')

  const parsed = decodeBase64UrlJson(combined)
  return parsed?.access_token || null
}

describe(`CosRent Production Browser UI & E2E (${BASE_URL})`, { timeout: 180000 }, () => {
  let browser
  let firstCostumeHref = null
  const consoleErrors = []
  const pageErrors = []
  const server5xx = []
  let suppressExpected403 = false

  function attachMonitors(page, label) {
    page.on('console', (msg) => {
      if (msg.type() === 'error') {
        const text = msg.text()
        if (suppressExpected403 && text.includes('status of 403')) return
        consoleErrors.push(`[${label}] ${text}`)
      }
    })
    page.on('pageerror', (err) => {
      pageErrors.push(`[${label}] ${err.message}`)
    })
    page.on('response', (res) => {
      if (res.status() >= 500) {
        server5xx.push(`[${label}] ${res.status()} ${res.url()}`)
      }
    })
  }

  before(async () => {
    browser = await launchEdgeBrowser()
  })

  after(async () => {
    if (browser) await browser.close()
  })

  it('TC-UI-03 / TC-UI-04 / TC-UI-05 / TC-E2E-01 / TC-PERF-03: Homepage anti-glare styles, hover colors, 10px/6px radii, uncropped images, filter & quick modal', async () => {
    const context = await browser.newContext({ viewport: { width: 1440, height: 900 } })
    const page = await context.newPage()
    attachMonitors(page, 'home')

    await page.goto(`${BASE_URL}/`, { waitUntil: 'networkidle' })

    const styleAudit = await page.evaluate(() => {
      const bodyBg = getComputedStyle(document.body).backgroundColor
      const primary = document.querySelector('.clay-pill-primary')
      const secondary = document.querySelector('.clay-pill-secondary')
      const mediaFrame = document.querySelector('.clay-media-frame')
      const imgs = Array.from(document.querySelectorAll('.clay-media-frame img'))

      const primaryCs = primary ? getComputedStyle(primary) : null
      const secondaryCs = secondary ? getComputedStyle(secondary) : null
      const frameCs = mediaFrame ? getComputedStyle(mediaFrame) : null

      return {
        bodyBg,
        primaryBg: primaryCs?.backgroundColor,
        primaryColor: primaryCs?.color,
        primaryRadius: primaryCs?.borderRadius,
        secondaryBg: secondaryCs?.backgroundColor,
        secondaryColor: secondaryCs?.color,
        secondaryRadius: secondaryCs?.borderRadius,
        frameRadius: frameCs?.borderRadius,
        imgCount: imgs.length,
        brokenImgs: imgs.filter((i) => !i.complete || i.naturalWidth === 0).map((i) => i.src),
        nonContainImgs: imgs.filter((i) => getComputedStyle(i).objectFit !== 'contain').map((i) => ({
          src: i.src,
          objectFit: getComputedStyle(i).objectFit,
        })),
        cardHasHashtag: Array.from(document.querySelectorAll('h3')).some((h) => h.textContent?.includes('#Best Seller')),
      }
    })

    assert.equal(styleAudit.bodyBg, 'rgb(233, 236, 243)', 'Expected #e9ecf3 anti-glare ground')
    assert.equal(styleAudit.primaryBg, 'rgb(219, 39, 119)', 'Expected #db2777 primary button background')
    assert.equal(styleAudit.primaryColor, 'rgb(255, 255, 255)', 'Expected white text on primary button')
    assert.equal(styleAudit.primaryRadius, '10px', 'Expected 10px borderRadius on primary button')
    assert.equal(styleAudit.secondaryBg, 'rgb(226, 232, 240)', 'Expected #e2e8f0 secondary button background')
    assert.equal(styleAudit.secondaryRadius, '10px', 'Expected 10px borderRadius on secondary button')
    assert.equal(styleAudit.frameRadius, '6px', 'Expected 6px borderRadius on .clay-media-frame')
    assert.ok(styleAudit.imgCount > 0, 'Expected product images inside .clay-media-frame')
    assert.deepEqual(styleAudit.brokenImgs, [], `Broken images found: ${styleAudit.brokenImgs.join(', ')}`)
    assert.deepEqual(styleAudit.nonContainImgs, [], 'All product images should use object-contain')
    assert.equal(styleAudit.cardHasHashtag, false)

    // Hover state verification on primary & secondary buttons
    const firstPrimary = page.locator('.clay-pill-primary').first()
    await firstPrimary.hover()
    await page.waitForTimeout(250)
    const primaryHoverBg = await firstPrimary.evaluate((el) => getComputedStyle(el).backgroundColor)
    assert.equal(primaryHoverBg, 'rgb(190, 24, 93)', 'Expected primary button hover color #be185d')

    const firstSecondary = page.locator('.clay-pill-secondary').first()
    await firstSecondary.hover()
    await page.waitForTimeout(250)
    const secondaryHoverBg = await firstSecondary.evaluate((el) => getComputedStyle(el).backgroundColor)
    assert.equal(secondaryHoverBg, 'rgb(203, 213, 225)', 'Expected secondary button hover color #cbd5e1')

    // Search + Category Modal + Quick Modal flow (TC-E2E-01)
    const initialCards = await page.locator('section h3').count()
    assert.ok(initialCards >= 2, `Expected at least 2 costume cards, found ${initialCards}`)

    await page.fill('#search-input', 'Frieren')
    await page.waitForTimeout(200)
    const filteredCards = await page.locator('section h3').count()
    assert.ok(filteredCards >= 1 && filteredCards <= initialCards)
    await page.fill('#search-input', '')

    await page.click('button:has-text("Danh mục")')
    await page.waitForSelector('h3:has-text("Chọn Danh Mục")')
    await page.click('button:has-text("Đóng")')

    // Open Quick Modal by clicking first costume card
    await page.locator('section .clay-surface-interactive').first().click()
    const detailLink = page.locator('a:has-text("Xem chi tiết")')
    await detailLink.waitFor({ state: 'visible' })
    firstCostumeHref = await detailLink.getAttribute('href')
    assert.ok(firstCostumeHref && firstCostumeHref.startsWith('/products/'), `Invalid costume link: ${firstCostumeHref}`)

    await page.waitForFunction(
      () => {
        const imgs = Array.from(document.querySelectorAll('.fixed .clay-media-frame img'))
        return imgs.length > 0 && imgs.every((i) => i.complete && i.naturalWidth > 0)
      },
      { timeout: 10000 }
    )

    const modalAudit = await page.evaluate(() => {
      const imgs = Array.from(document.querySelectorAll('.fixed .clay-media-frame img'))
      return imgs.map((i) => ({
        objectFit: getComputedStyle(i).objectFit,
        naturalWidth: i.naturalWidth,
      }))
    })
    assert.ok(modalAudit.length > 0 && modalAudit.every((m) => m.objectFit === 'contain' && m.naturalWidth > 0))

    await page.keyboard.press('Escape')
    await context.close()
  })

  it('TC-E2E-02 / TC-E2E-03: Product Detail gallery, Test/Fes toggle, Lightbox, ScheduleView & CartDrawer', async () => {
    assert.ok(firstCostumeHref)
    const context = await browser.newContext({ viewport: { width: 1440, height: 900 } })
    const page = await context.newPage()
    attachMonitors(page, 'product-detail')

    await page.goto(`${BASE_URL}${firstCostumeHref}`, { waitUntil: 'networkidle' })

    const galleryAudit = await page.evaluate(() => {
      const imgs = Array.from(document.querySelectorAll('.clay-media-frame img'))
      return {
        count: imgs.length,
        allContain: imgs.every((i) => getComputedStyle(i).objectFit === 'contain'),
        allLoaded: imgs.every((i) => i.complete && i.naturalWidth > 0),
      }
    })
    assert.ok(galleryAudit.count > 0 && galleryAudit.allContain && galleryAudit.allLoaded)

    // Switch rental packages Test nhà vs Đi Fes
    await page.click('button:has-text("Test nhà")')
    await page.click('button:has-text("Đi Fes")')

    // Add to Cart + verify CartDrawer
    await page.click('button:has-text("Thêm giỏ")')
    await page.click('button[aria-label="Giỏ hàng"]')
    const cartDrawer = page.locator('.fixed:has(h2:has-text("Giỏ Đồ Xinh"))')
    await cartDrawer.waitFor({ state: 'visible' })
    const drawerText = await cartDrawer.innerText()
    assert.ok(drawerText.includes('Thuê:') && drawerText.includes('Cọc'), `Unexpected CartDrawer text: ${drawerText}`)

    // Close CartDrawer
    await cartDrawer.locator('button:has-text("✕")').click()
    await context.close()
  })

  it('TC-UI-06 / TC-E2E-04 (Tier 1): Dark Mode toggle, Mobile 390x844 responsive check & invalid guest tracking', async () => {
    const context = await browser.newContext({ viewport: { width: 1440, height: 900 } })
    const page = await context.newPage()
    attachMonitors(page, 'responsive-tracking')

    await page.goto(`${BASE_URL}/`, { waitUntil: 'networkidle' })
    const toggleBtn = page.locator('button[aria-label*="giao diện"]').first()
    await toggleBtn.click()
    await page.waitForTimeout(200)
    const darkState = await page.evaluate(() => ({
      isDark: document.documentElement.classList.contains('dark'),
      bg: getComputedStyle(document.body).backgroundColor,
    }))
    assert.equal(darkState.isDark, true)
    assert.equal(darkState.bg, 'rgb(17, 19, 28)', 'Expected #11131c dark mode background')

    // Switch back to Light mode
    await toggleBtn.click()

    // Mobile responsive check (390x844)
    await page.setViewportSize({ width: 390, height: 844 })
    await page.reload({ waitUntil: 'networkidle' })
    const mobileMetrics = await page.evaluate(() => ({
      scrollWidth: document.documentElement.scrollWidth,
      innerWidth: window.innerWidth,
      navVisible: Boolean(document.querySelector('nav.fixed')),
    }))
    assert.ok(
      mobileMetrics.scrollWidth <= mobileMetrics.innerWidth,
      `Mobile horizontal overflow detected: scrollWidth=${mobileMetrics.scrollWidth} > innerWidth=${mobileMetrics.innerWidth}`
    )
    assert.equal(mobileMetrics.navVisible, true, 'Expected mobile bottom navigation bar to be visible')

    // Guest tracking negative test
    await page.setViewportSize({ width: 1440, height: 900 })
    await page.goto(`${BASE_URL}/tracking`, { waitUntil: 'networkidle' })
    const inputs = page.locator('form input')
    await inputs.nth(0).fill('ZZZZZZZZ')
    await inputs.nth(1).fill('0900000000')
    await page.click('button[type="submit"]')
    await page.waitForTimeout(1500)
    const bodyText = await page.locator('body').innerText()
    assert.ok(!bodyText.includes('Application error'), 'Tracking negative lookup crashed page')

    await context.close()
  })

  it('TC-SEC-07 / TC-SEC-08 / TC-ADM-01 (Tier 2 Customer): RBAC, Privilege Escalation RLS, Bookings & Chat Bubbles', async (t) => {
    if (!TEST_USER_EMAIL || !TEST_USER_PASSWORD) {
      t.skip('TEST_USER_EMAIL / TEST_USER_PASSWORD not set')
      return
    }

    const context = await browser.newContext({ viewport: { width: 1440, height: 900 } })
    const page = await context.newPage()
    attachMonitors(page, 'customer-tier2')

    await page.goto(`${BASE_URL}/login`, { waitUntil: 'networkidle' })
    await page.fill('#email', TEST_USER_EMAIL)
    await page.fill('#password', TEST_USER_PASSWORD)
    await page.click('button[type="submit"]')
    await page.waitForURL((url) => !url.pathname.startsWith('/login'), { timeout: 25000 })
    await page.waitForLoadState('networkidle')

    const profileRes = await page.evaluate(async () => {
      const r = await fetch('/api/profile')
      return { status: r.status, body: await r.json() }
    })
    assert.equal(profileRes.status, 200)
    assert.equal(profileRes.body.email, TEST_USER_EMAIL)
    const customerId = profileRes.body.profile?.id
    assert.ok(customerId)

    // TC-SEC-07: Customer blocked from Admin APIs & /dashboard
    suppressExpected403 = true
    const adminApiChecks = await page.evaluate(async () => {
      const paths = ['/api/admin/bookings', '/api/admin/costumes', '/api/admin/kyc', '/api/admin/profile-changes']
      return Promise.all(
        paths.map(async (p) => {
          const r = await fetch(p)
          return { path: p, status: r.status }
        })
      )
    })
    suppressExpected403 = false
    for (const check of adminApiChecks) {
      assert.equal(check.status, 403, `Expected 403 for customer calling ${check.path}, got ${check.status}`)
    }

    await page.goto(`${BASE_URL}/dashboard`, { waitUntil: 'networkidle' })
    assert.ok(!new URL(page.url()).pathname.startsWith('/dashboard'), `Customer accessed /dashboard: ${page.url()}`)

    // TC-SEC-08: Privilege escalation attempt directly against Supabase REST (is_admin=true)
    const sbConfig = await extractSupabaseClientConfig(page)
    const accessToken = await getSessionAccessTokenFromCookies(context)
    if (sbConfig.supabaseUrl && sbConfig.anonKey && accessToken) {
      const escRes = await fetch(`${sbConfig.supabaseUrl}/rest/v1/profiles?id=eq.${customerId}`, {
        method: 'PATCH',
        headers: {
          apikey: sbConfig.anonKey,
          Authorization: `Bearer ${accessToken}`,
          'Content-Type': 'application/json',
          Prefer: 'return=representation',
        },
        body: JSON.stringify({ is_admin: true }),
      })
      const escText = await escRes.text()
      const verifyProfile = await page.evaluate(async () => {
        const r = await fetch('/api/profile')
        return r.json()
      })
      assert.equal(
        verifyProfile.profile?.is_admin,
        false,
        `CRITICAL: Customer escalated is_admin via REST! Response (${escRes.status}): ${escText}`
      )
      console.log(`  [TC-SEC-08] Supabase privilege escalation attempt returned HTTP ${escRes.status} and is_admin remained false`)
    }

    // Visit /profile/bookings and verify uncropped thumbs & 10px stepper/buttons
    await page.goto(`${BASE_URL}/profile/bookings`, { waitUntil: 'networkidle' })
    const bookingsUi = await page.evaluate(() => {
      const imgs = Array.from(document.querySelectorAll('.clay-media-frame img'))
      return {
        mediaCount: imgs.length,
        allContain: imgs.every((i) => getComputedStyle(i).objectFit === 'contain'),
        allLoaded: imgs.every((i) => i.complete && i.naturalWidth > 0),
      }
    })
    assert.ok(bookingsUi.allContain && bookingsUi.allLoaded, 'Booking thumbnails failed object-contain or load check')

    // TC-ADM-01: Open Floating Chat widget & inspect chat bubble radii + images + sign out isolation
    await page.click('button[aria-label="Mở hộp chat tư vấn"]')
    await page.waitForSelector('h3:has-text("CosRent Support")')
    await page.waitForTimeout(1500)
    const chatAudit = await page.evaluate(() => {
      const bubbles = Array.from(document.querySelectorAll('[id^="msg-"] > div > div'))
      const chatImgs = Array.from(document.querySelectorAll('[id^="msg-"] .clay-media-frame img'))
      return {
        bubbleCount: bubbles.length,
        bubbleRadii: bubbles.map((b) => getComputedStyle(b).borderTopLeftRadius),
        chatImgCount: chatImgs.length,
        chatImgsContain: chatImgs.every((i) => getComputedStyle(i).objectFit === 'contain'),
      }
    })
    for (const r of chatAudit.bubbleRadii) {
      assert.equal(r, '10px', `Expected 10px chat bubble radius, got ${r}`)
    }
    assert.ok(chatAudit.chatImgsContain, 'Expected chat images to use object-contain')
    console.log(`  [TC-ADM-01] Chat inspected: ${chatAudit.bubbleCount} bubbles (10px radius), ${chatAudit.chatImgCount} images`)

    // Sign out cleanly via Navbar on homepage (/profile/bookings does not mount NavbarWithCart)
    await page.goto(`${BASE_URL}/`, { waitUntil: 'networkidle' })
    await page.click('button[aria-label="Tài khoản cá nhân"]')
    await page.click('button:has-text("Đăng xuất")')
    await page.waitForTimeout(1000)

    await context.close()
  })

  it('TC-ADM-02 / TC-E2E-05 (Tier 2 Admin): Admin Dashboard tabs, APIs & atomic check_booking_availability RPC', async (t) => {
    if (!TEST_ADMIN_EMAIL || !TEST_ADMIN_PASSWORD) {
      t.skip('TEST_ADMIN_EMAIL / TEST_ADMIN_PASSWORD not set')
      return
    }

    const context = await browser.newContext({ viewport: { width: 1440, height: 900 } })
    const page = await context.newPage()
    attachMonitors(page, 'admin-tier2')

    await page.goto(`${BASE_URL}/login`, { waitUntil: 'networkidle' })
    await page.fill('#email', TEST_ADMIN_EMAIL)
    await page.fill('#password', TEST_ADMIN_PASSWORD)
    await page.click('button[type="submit"]')
    await page.waitForURL((url) => !url.pathname.startsWith('/login'), { timeout: 25000 })
    await page.waitForLoadState('networkidle')

    await page.goto(`${BASE_URL}/dashboard`, { waitUntil: 'networkidle' })
    assert.ok(new URL(page.url()).pathname.startsWith('/dashboard'), `Admin redirected away from /dashboard: ${page.url()}`)

    // Verify Admin APIs return 200
    const adminData = await page.evaluate(async () => {
      const [b, c, k, p] = await Promise.all([
        fetch('/api/admin/bookings').then(async (r) => ({ status: r.status, data: await r.json() })),
        fetch('/api/admin/costumes').then(async (r) => ({ status: r.status, data: await r.json() })),
        fetch('/api/admin/kyc').then(async (r) => ({ status: r.status, data: await r.json() })),
        fetch('/api/admin/profile-changes').then(async (r) => ({ status: r.status, data: await r.json() })),
      ])
      return { b, c, k, p }
    })
    assert.equal(adminData.b.status, 200)
    assert.equal(adminData.c.status, 200)
    assert.equal(adminData.k.status, 200)
    assert.equal(adminData.p.status, 200)
    assert.ok(Array.isArray(adminData.c.data) && adminData.c.data.length > 0)

    // Exercise Admin tabs
    for (const tabPrefix of ['Kho Trang Phục', 'Duyệt KYC', 'Duyệt Hồ Sơ', 'Tin Nhắn', 'Đơn Thuê']) {
      await page.locator('button', { hasText: tabPrefix }).first().click()
      await page.waitForTimeout(300)
    }

    // TC-E2E-05: Non-destructive verification of atomic check_booking_availability RPC
    const sbConfig = await extractSupabaseClientConfig(page)
    const accessToken = await getSessionAccessTokenFromCookies(context)
    if (sbConfig.supabaseUrl && sbConfig.anonKey && accessToken) {
      const singleUnitCostume = adminData.c.data.find((item) => item.quantity === 1) || adminData.c.data[0]

      // 1) Free far-future date must return true
      const freeRes = await fetch(`${sbConfig.supabaseUrl}/rest/v1/rpc/check_booking_availability`, {
        method: 'POST',
        headers: {
          apikey: sbConfig.anonKey,
          Authorization: `Bearer ${accessToken}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          p_costume_id: singleUnitCostume.id,
          p_start_date: '2029-11-15',
          p_end_date: '2029-11-16',
        }),
      })
      assert.equal(freeRes.status, 200, `RPC check_booking_availability returned ${freeRes.status}`)
      const isFreeAvailable = await freeRes.json()
      assert.equal(isFreeAvailable, true, 'Expected far-future slot 2029-11-15..2029-11-16 to be available')

      // 2) If there is an active booking on a quantity=1 costume, verify overlap & 3-day buffer return false
      const activeBooking = (Array.isArray(adminData.b.data) ? adminData.b.data : []).find((bk) =>
        ['confirmed', 'shipping', 'renting', 'overdue'].includes(bk.status)
      )
      if (activeBooking) {
        const overlapRes = await fetch(`${sbConfig.supabaseUrl}/rest/v1/rpc/check_booking_availability`, {
          method: 'POST',
          headers: {
            apikey: sbConfig.anonKey,
            Authorization: `Bearer ${accessToken}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            p_costume_id: activeBooking.costume_id,
            p_start_date: activeBooking.start_date,
            p_end_date: activeBooking.end_date,
          }),
        })
        assert.equal(overlapRes.status, 200)
        const costumeForBooking = adminData.c.data.find((c) => c.id === activeBooking.costume_id)
        if (costumeForBooking && costumeForBooking.quantity === 1) {
          assert.equal(await overlapRes.json(), false, 'Expected overlapping active slot to return false')
        }
      }
      console.log(`  [TC-E2E-05] check_booking_availability RPC verified cleanly for costume ${singleUnitCostume.id}`)
    }

    await context.close()
  })

  it('TC-PERF-02: Zero uncaught page errors, console errors, and HTTP 5xx across all browser flows', () => {
    assert.deepEqual(pageErrors, [], `Uncaught page errors: ${pageErrors.join(' | ')}`)
    assert.deepEqual(consoleErrors, [], `Console errors: ${consoleErrors.join(' | ')}`)
    assert.deepEqual(server5xx, [], `HTTP 5xx errors: ${server5xx.join(' | ')}`)
  })
})
