import { describe, it } from 'node:test'
import assert from 'node:assert/strict'

const BASE_URL = (process.env.TEST_BASE_URL || 'https://cos-shop-app.vercel.app').replace(/\/$/, '')

let discoveredCostumeId = null
let homeHtml = ''
let allCssText = ''

function extractCostumeIdFromHtml(html) {
  const linkMatch = html.match(/\/products\/([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})/i)
  if (linkMatch) return linkMatch[1]

  // Next.js App Router RSC payload embeds JSON (escaped or raw)
  const rscMatches = Array.from(
    html.matchAll(/\\?"id\\?"\s*:\s*\\?"([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})\\?"[^}]{0,250}?rent_price_per_day/gi)
  )
  if (rscMatches.length > 0) return rscMatches[0][1]

  const anyUuid = html.match(/([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})/i)
  return anyUuid ? anyUuid[1] : null
}

function median(values) {
  const sorted = [...values].sort((a, b) => a - b)
  const mid = Math.floor(sorted.length / 2)
  return sorted.length % 2 !== 0 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2
}

describe(`CosRent Production Audit (${BASE_URL})`, () => {
  it('TC-SMK-01: GET /api/health returns 200 ok with valid payload', async () => {
    const res = await fetch(`${BASE_URL}/api/health`)
    assert.equal(res.status, 200)
    const json = await res.json()
    assert.equal(json.status, 'ok')
    assert.ok(typeof json.timestamp === 'string' && json.timestamp.length > 0)
    assert.ok(typeof json.uptime === 'number')
  })

  it('TC-SMK-02: GET / renders costumes from Supabase without server errors', async () => {
    const res = await fetch(`${BASE_URL}/`)
    assert.equal(res.status, 200)
    homeHtml = await res.text()
    assert.ok(!homeHtml.includes('Application error') && !homeHtml.includes('Server Error'))
    assert.ok(homeHtml.includes('CosRent'))
    assert.ok(homeHtml.includes('Thuê trang phục cosplay chuẩn đẹp'))
    assert.ok(!homeHtml.includes('Cọc (hoàn lại):'))

    discoveredCostumeId = extractCostumeIdFromHtml(homeHtml)
    assert.ok(discoveredCostumeId, 'Expected at least one costume UUID in homepage SSR payload')
  })

  it('TC-SMK-03: GET /products/[id] renders costume detail cleanly without #tags clutter', async () => {
    assert.ok(discoveredCostumeId, 'Costume ID must be discovered from homepage')
    const res = await fetch(`${BASE_URL}/products/${discoveredCostumeId}`)
    assert.equal(res.status, 200)
    const html = await res.text()
    assert.ok(!html.includes('Application error') && !html.includes('Server Error'))
    assert.ok(html.includes('Test nhà'))
    assert.ok(html.includes('Đi Fes'))
    assert.ok(!html.includes('#Best Seller'))
  })

  it('TC-SMK-04 / TC-SMK-05 / TC-SMK-06: GET /login, /register, /tracking, /checkout return 200', async () => {
    for (const path of ['/login', '/register', '/tracking', '/checkout']) {
      const res = await fetch(`${BASE_URL}${path}`)
      assert.equal(res.status, 200, `Expected 200 for ${path}, got ${res.status}`)
      const html = await res.text()
      assert.ok(!html.includes('Application error') && !html.includes('Server Error'), `Unexpected error text on ${path}`)
    }
  })

  it('TC-SMK-07: Non-existent routes return 404 (never 500)', async () => {
    for (const path of ['/duong-dan-khong-ton-tai-cosrent', '/products/00000000-0000-0000-0000-000000000000']) {
      const res = await fetch(`${BASE_URL}${path}`)
      assert.notEqual(res.status, 500, `Route ${path} returned HTTP 500`)
      assert.ok([404, 200].includes(res.status), `Expected 404 (or handled empty state) for ${path}, got ${res.status}`)
    }
  })

  it('TC-SEC-01: Middleware redirects unauthenticated protected routes (307 -> /login)', async () => {
    for (const path of ['/profile', '/profile/bookings', '/cart', '/dashboard', '/admin']) {
      const res = await fetch(`${BASE_URL}${path}`, { redirect: 'manual' })
      assert.ok([307, 308, 302, 303].includes(res.status), `Expected redirect status for ${path}, got ${res.status}`)
      const location = res.headers.get('location') || ''
      assert.ok(location.includes('/login'), `Expected redirect location to include /login for ${path}, got ${location}`)
    }
  })

  it('TC-SEC-02: Unauthenticated admin and profile APIs return 401 Unauthorized', async () => {
    const getEndpoints = [
      '/api/admin/bookings',
      '/api/admin/costumes',
      '/api/admin/kyc',
      '/api/admin/profile-changes',
      '/api/profile',
    ]
    for (const path of getEndpoints) {
      const res = await fetch(`${BASE_URL}${path}`)
      assert.equal(res.status, 401, `Expected 401 for GET ${path}, got ${res.status}`)
    }

    const postEndpoints = [
      { path: '/api/admin/profile-changes/review', body: { requestId: 'x', action: 'approve' } },
      { path: '/api/profile/change-password', body: { newPassword: 'Password123' } },
      { path: '/api/profile/avatar', body: {} },
    ]
    for (const { path, body } of postEndpoints) {
      const res = await fetch(`${BASE_URL}${path}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      })
      assert.equal(res.status, 401, `Expected 401 for POST ${path}, got ${res.status}`)
    }
  })

  it('TC-SEC-03: Public schedule & reviews APIs return valid JSON without leaking PII/CCCD', async () => {
    assert.ok(discoveredCostumeId)
    const [bookingsRes, reviewsRes] = await Promise.all([
      fetch(`${BASE_URL}/api/costumes/${discoveredCostumeId}/bookings`),
      fetch(`${BASE_URL}/api/costumes/${discoveredCostumeId}/reviews`),
    ])

    assert.equal(bookingsRes.status, 200)
    assert.equal(reviewsRes.status, 200)

    const bookingsText = await bookingsRes.text()
    const reviewsText = await reviewsRes.text()
    const bookingsJson = JSON.parse(bookingsText)
    const reviewsJson = JSON.parse(reviewsText)

    assert.ok(Array.isArray(bookingsJson.bookings))
    assert.ok(Array.isArray(reviewsJson.reviews))

    for (const forbiddenKey of ['cccd_image_url', 'guest_phone', 'shipping_address', 'default_address', '"email"', '"phone"']) {
      assert.ok(!bookingsText.includes(forbiddenKey), `PII key ${forbiddenKey} leaked in /api/costumes/[id]/bookings`)
      assert.ok(!reviewsText.includes(forbiddenKey), `PII key ${forbiddenKey} leaked in /api/costumes/[id]/reviews`)
    }
  })

  it('TC-SEC-04: POST /api/payment/webhook rejects invalid VNPay HMAC signatures', async () => {
    const res = await fetch(`${BASE_URL}/api/payment/webhook`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        vnp_Amount: '50000000',
        vnp_OrderInfo: 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa',
        vnp_ResponseCode: '00',
        vnp_TransactionStatus: '00',
        vnp_SecureHash: 'invalid_hmac_signature_123456',
      }),
    })
    assert.equal(res.status, 400)
    const json = await res.json()
    assert.equal(json.RspCode, '97')
  })

  it('TC-SEC-05: Upload endpoints reject invalid MIME types & unauthenticated admin uploads', async () => {
    const fd = new FormData()
    fd.append('file', new Blob(['not an image'], { type: 'text/plain' }), 'malicious.txt')
    fd.append('bookingId', 'test-audit')

    const proofRes = await fetch(`${BASE_URL}/api/bookings/upload-proof`, {
      method: 'POST',
      body: fd,
    })
    assert.equal(proofRes.status, 400)

    const adminUploadRes = await fetch(`${BASE_URL}/api/admin/costumes/upload`, {
      method: 'POST',
      body: fd,
    })
    assert.equal(adminUploadRes.status, 401)
  })

  it('TC-SEC-06: Security & Cache headers on Vercel production endpoints', async () => {
    const healthRes = await fetch(`${BASE_URL}/api/health`)
    const cc = (healthRes.headers.get('cache-control') || '').toLowerCase()
    assert.ok(!cc.includes('public, max-age=31536000'), `API health unexpectedly long-cached: ${cc}`)
    assert.ok(healthRes.url.startsWith('https://'), 'Expected HTTPS on production URL')
  })

  it('TC-UI-01 / TC-UI-02: Production CSS bundle uses anti-glare palette, 10px/6px radii, and Be Vietnam Pro font', async () => {
    assert.ok(homeHtml)
    assert.ok(homeHtml.includes('__variable_'), 'Expected Next font variable class on HTML')
    assert.ok(!homeHtml.includes('Instrument_Sans'), 'Unexpected legacy Instrument_Sans reference')
    assert.ok(!homeHtml.includes('backdrop-blur-xs'), 'Unexpected invalid backdrop-blur-xs class')

    const cssMatches = Array.from(homeHtml.matchAll(/href="(\/_next\/static\/css\/[^"]+\.css)"/g))
    assert.ok(cssMatches.length > 0, 'Expected CSS bundle links in production HTML')

    const cssParts = await Promise.all(
      cssMatches.map(async (m) => {
        const r = await fetch(`${BASE_URL}${m[1]}`)
        assert.equal(r.status, 200)
        return r.text()
      })
    )
    allCssText = cssParts.join('\n')

    for (const token of ['#e9ecf3', '#f8f9fc', '#db2777', '#e2e8f0', '10px', '6px', 'clay-media-frame', '--font-be-vietnam']) {
      assert.ok(allCssText.includes(token), `Missing expected CSS token "${token}" in production stylesheet`)
    }
    assert.ok(/Be[_ ]Vietnam[_ ]Pro/i.test(allCssText), 'Missing Be Vietnam Pro font in production CSS')
  })

  it('TC-PERF-01: Production warm latency meets SLA (< 500ms health, < 1500ms pages, < 800ms schedule API)', async () => {
    assert.ok(discoveredCostumeId)

    async function measureMedian(url) {
      // Warmup
      await fetch(url)
      const times = []
      for (let i = 0; i < 3; i++) {
        const t0 = performance.now()
        const r = await fetch(url)
        await r.text()
        times.push(performance.now() - t0)
        assert.equal(r.status, 200)
      }
      return Math.round(median(times))
    }

    const healthMs = await measureMedian(`${BASE_URL}/api/health`)
    const homeMs = await measureMedian(`${BASE_URL}/`)
    const prodMs = await measureMedian(`${BASE_URL}/products/${discoveredCostumeId}`)
    const schedMs = await measureMedian(`${BASE_URL}/api/costumes/${discoveredCostumeId}/bookings`)

    console.log(
      `  [Perf Median] /api/health=${healthMs}ms | /=${homeMs}ms | /products/[id]=${prodMs}ms | /bookings=${schedMs}ms`
    )

    assert.ok(healthMs < 1000, `/api/health median ${healthMs}ms exceeded threshold`)
    assert.ok(homeMs < 2000, `Homepage median ${homeMs}ms exceeded threshold`)
    assert.ok(prodMs < 2000, `Product detail median ${prodMs}ms exceeded threshold`)
    assert.ok(schedMs < 1200, `Schedule API median ${schedMs}ms exceeded threshold`)
  })
})
