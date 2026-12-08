import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { chromium } from 'playwright-core'

const base = new URL(process.env.TEST_BASE_URL ?? 'http://127.0.0.1:4173')
if (!['http:', 'https:'].includes(base.protocol) || !['localhost', '127.0.0.1', '[::1]'].includes(base.hostname)) {
  throw new Error('Run this write-producing test against an isolated loopback URL.')
}

const browserOptions = process.env.TEST_BROWSER_EXECUTABLE
  ? { executablePath: process.env.TEST_BROWSER_EXECUTABLE }
  : { channel: 'chrome' }
const password = 'browser-demo-password'

async function login(page, email) {
  await page.getByLabel('Email', { exact: true }).fill(email)
  await page.getByLabel('Password', { exact: true }).fill(password)
  await page.getByRole('button', { name: 'Sign in' }).click()
}

async function assertWidth(page, width) {
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), width)
}

async function verifyArtwork(page) {
  const productsResponse = await page.request.get(new URL('/api/products', base).href)
  const bannerResponse = await page.request.get(new URL('/api/home/banner', base).href)
  assert.equal(productsResponse.status(), 200)
  assert.equal(bannerResponse.status(), 200)
  const { data: products } = await productsResponse.json()
  const { data: banner } = await bannerResponse.json()
  const sources = [...products.map(product => product.cover), banner.image]
  assert.equal(new Set(sources).size, 25)
  const failures = await page.evaluate(async urls => {
    const results = await Promise.all(urls.map(async url => {
      const image = new Image()
      image.src = url
      try {
        await image.decode()
        return image.naturalWidth > 0 ? null : url
      } catch {
        return url
      }
    }))
    return results.filter(Boolean)
  }, sources)
  assert.deepEqual(failures, [], 'Every catalog cover and the banner must decode in Chrome.')
}

async function desktopPurchase(page) {
  await page.goto(base.href)
  await page.getByRole('heading', { name: 'Night City is calling.' }).waitFor()
  await page.getByRole('heading', { name: 'Best sellers' }).waitFor()
  await page.getByRole('heading', { name: 'Deals worth playing' }).waitFor()
  await page.getByText('Instant demo keys').waitFor()
  await page.keyboard.press('Tab')
  assert.equal(await page.locator(':focus').innerText(), 'Skip to content')
  await verifyArtwork(page)

  const term = page.getByRole('searchbox', { name: 'Search by game name' })
  await term.fill('hollwo')
  await term.press('Enter')
  await page.getByRole('link', { name: /Hollow Knight/ }).click()
  await page.getByRole('heading', { name: 'Hollow Knight', level: 1, exact: true }).waitFor()
  const offers = page.getByRole('button', { name: 'Add to cart' })
  await offers.nth(2).waitFor()
  assert.equal(await offers.count(), 3)
  await offers.nth(1).click()
  await page.getByRole('link', { name: 'View cart' }).click()
  const quantity = page.getByRole('combobox', { name: /Quantity for Hollow Knight/ })
  await quantity.selectOption('2')
  await page.reload()
  assert.equal(await quantity.inputValue(), '2')

  await page.getByRole('link', { name: 'Continue to checkout' }).click()
  await page.getByRole('link', { name: 'Create an account' }).click()
  const email = `browser-${randomUUID()}@example.com`
  await page.getByLabel('Name', { exact: true }).fill('Browser Smoke')
  await page.getByLabel('Email', { exact: true }).fill(email)
  await page.getByLabel('Password', { exact: true }).fill(password)
  await page.getByRole('button', { name: 'Create account' }).click()
  await page.getByRole('heading', { name: 'Checkout', exact: true }).waitFor()

  // Let the first order commit and drop its response to exercise the real retry path.
  let firstOrderId = ''
  await page.route('**/api/checkout', async route => {
    const reply = await route.fetch()
    assert.equal(reply.status(), 201)
    firstOrderId = (await reply.json()).data.orderId
    await route.abort()
  }, { times: 1 })
  await page.getByRole('button', { name: 'Pay in demo mode' }).click()
  await page.getByRole('alert').getByText(/Could not reach the store/).waitFor()
  assert.ok(firstOrderId)

  // A fresh quote can show sold-out inventory while the earlier order still exists.
  await page.route('**/api/cart/quote', async route => {
    const reply = await route.fetch()
    const quote = await reply.json()
    quote.data.available = false
    quote.data.items = quote.data.items.map(item => ({ ...item, available: false, stock: 0 }))
    await route.fulfill({ response: reply, json: quote })
  })
  await page.reload()
  const retryResponse = page.waitForResponse(response => response.url().endsWith('/api/checkout'))
  await page.getByRole('button', { name: 'Retry order confirmation' }).click()
  const replay = await retryResponse
  assert.equal(replay.status(), 200)
  assert.deepEqual((await replay.json()).data, { orderId: firstOrderId, replayed: true })
  await page.getByRole('heading', { name: 'Order confirmed' }).waitFor()
  await page.getByRole('heading', { name: 'Your demo keys' }).waitFor()
  const keys = await page.locator('code').allTextContents()
  assert.equal(keys.length, 2)
  assert.equal(new Set(keys).size, 2)

  await page.getByRole('link', { name: 'View order history' }).click()
  await page.getByRole('heading', { name: 'Order history' }).waitFor()
  await page.getByRole('button', { name: 'Sign out' }).click()
  await page.getByRole('heading', { name: 'Welcome back' }).waitFor()
  await login(page, email)
  await page.getByRole('heading', { name: 'Order history' }).waitFor()
  await page.locator('code').first().waitFor()
  assert.deepEqual(await page.locator('code').allTextContents(), keys)
  return email
}

async function mobilePurchase(page, email) {
  const width = 390
  await page.goto(base.href)
  await page.getByRole('heading', { name: 'Best sellers' }).waitFor()
  await assertWidth(page, width)
  await page.getByRole('link', { name: 'All games' }).click()
  await page.getByLabel('Platform').selectOption('Steam')
  await page.getByLabel('Region').selectOption('Europe')
  await page.getByLabel('Sort by').selectOption('price-desc')
  await page.getByRole('link', { name: /Resident Evil 4/ }).waitFor()
  await assertWidth(page, width)

  await page.route('**/art/2050650.jpg', route => route.abort())
  await page.getByRole('link', { name: /Resident Evil 4/ }).click()
  await page.locator('.cover-fallback').getByText('Resident Evil 4').waitFor()
  await page.unroute('**/art/2050650.jpg')
  const add = page.getByRole('button', { name: 'Add to cart' }).first()
  await add.click()
  await page.getByRole('link', { name: 'View cart' }).click()
  await page.getByRole('button', { name: /Remove Resident Evil 4/ }).click()
  await page.getByRole('heading', { name: 'Your cart is empty' }).waitFor()

  await page.goBack()
  await add.click()
  await page.getByRole('link', { name: 'View cart' }).click()
  await page.getByRole('link', { name: 'Continue to checkout' }).click()
  await login(page, email)
  await page.getByRole('button', { name: 'Pay in demo mode' }).click()
  await page.getByRole('heading', { name: 'Order confirmed' }).waitFor()
  assert.match(await page.locator('code').innerText(), /^DEMO-/)
  await assertWidth(page, width)
  await page.getByRole('link', { name: 'View order history' }).click()
  await page.getByRole('heading', { name: 'Order history' }).waitFor()
  await page.locator('code').nth(2).waitFor()
  assert.equal(await page.locator('code').count(), 3)
  await assertWidth(page, width)
}

const browser = await chromium.launch(browserOptions)
try {
  const errors = []
  function collectErrors(page) {
    page.on('pageerror', error => errors.push(error.message))
    page.on('console', message => {
      if (message.type() === 'error' && message.text().includes('Content Security Policy')) errors.push(message.text())
    })
  }
  const desktop = await browser.newPage({ viewport: { width: 1440, height: 1000 } })
  collectErrors(desktop)
  const email = await desktopPurchase(desktop)
  const mobile = await browser.newPage({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true })
  collectErrors(mobile)
  await mobilePurchase(mobile, email)
  assert.deepEqual(errors, [])
  console.log('PASS: Chrome 1440px and 390px purchases, all 25 images, image fallback, checkout response-loss recovery, cart persistence, and order history')
} finally {
  await browser.close()
}
