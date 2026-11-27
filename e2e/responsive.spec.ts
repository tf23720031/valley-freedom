import { expect, test } from '@playwright/test'

test('primary workspaces fit the active desktop or mobile viewport', async ({ page }) => {
  for (const route of ['/', '/explore', '/explore/coast-11', '/places/muri-sunshine', '/companions', '/experiences', '/experiences/experience-1', '/itinerary', '/bookings', '/muri-sunshine', '/youth', '/operator', '/operator/experiences', '/operator/bookings', '/operator/tasks', '/co-create']) {
    await page.goto(route)
    await expect(page.locator('#main-content')).toBeVisible()
    const dimensions = await page.evaluate(() => ({ width: window.innerWidth, document: document.documentElement.scrollWidth, body: document.body.scrollWidth }))
    expect(dimensions.document, `${route} document overflows at ${dimensions.width}px`).toBeLessThanOrEqual(dimensions.width + 1)
    expect(dimensions.body, `${route} body overflows at ${dimensions.width}px`).toBeLessThanOrEqual(dimensions.width + 1)
  }
})

test('mobile companion search places the full-width photo above service information', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto('/companions')
  const card = page.locator('.companion-result').first()
  const boxes = await Promise.all([card.locator('img').boundingBox(), card.locator('.companion-result-main').boundingBox()])
  expect(boxes[0]).not.toBeNull()
  expect(boxes[1]).not.toBeNull()
  expect(boxes[0]!.y + boxes[0]!.height).toBeLessThanOrEqual(boxes[1]!.y)
  expect(boxes[0]!.width).toBeGreaterThanOrEqual(boxes[1]!.width - 1)
})

test('editorial pages stay within key widths from phone through desktop', async ({ page }) => {
  test.setTimeout(120_000)
  for (const width of [320, 375, 390, 430, 768, 1024, 1440]) {
    await page.setViewportSize({ width, height: 900 })
    for (const route of ['/', '/explore/taroko', '/itinerary', '/companions']) {
      await page.goto(route)
      const size = await page.evaluate(() => ({ viewport: window.innerWidth, document: document.documentElement.scrollWidth, body: document.body.scrollWidth }))
      expect(size.document, `${route} document overflow at ${width}px`).toBeLessThanOrEqual(size.viewport + 1)
      expect(size.body, `${route} body overflow at ${width}px`).toBeLessThanOrEqual(size.viewport + 1)
      await expect(page.locator('#main-content')).toBeVisible()
    }
  }
})

test('reduced motion keeps the hero readable and skips scroll pinning', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.goto('/')
  await expect(page.getByRole('heading', { level: 1, name: '今年聖旦，帶我去東海岸' })).toBeVisible()
  await expect(page.getByRole('link', { name: /選配我的旅伴/ })).toBeVisible()
  await expect(page.getByRole('link', { name: '排自己的行程', exact: true })).toBeVisible()
  await expect(page.locator('.vh-hero')).toBeVisible()
  await expect(page.locator('.pin-spacer')).toHaveCount(0)
})

test('mobile navigation opens with every link inside the viewport', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto('/')
  await page.getByRole('button', { name: '開啟導覽' }).click()
  await expect(page.getByRole('navigation', { name: '主要導覽' }).getByRole('link').first()).toBeVisible()
  const links = await page.locator('.primary-nav .nav-link').evaluateAll(elements => elements.map(element => {
    const rect = element.getBoundingClientRect()
    return { left: rect.left, right: rect.right, width: rect.width }
  }))
  expect(links.length).toBeGreaterThan(0)
  for (const link of links) {
    expect(link.left).toBeGreaterThanOrEqual(0)
    expect(link.right).toBeLessThanOrEqual(391)
    expect(link.width).toBeGreaterThan(0)
  }
})

test('homepage marquee keeps moving', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto('/')
  const track = page.locator('.vh-marquee-track')
  expect(await track.evaluate(element => getComputedStyle(element).animationName)).toBe('vh-mq')
  const startX = await track.evaluate(element => element.getBoundingClientRect().x)
  await page.waitForTimeout(700)
  const endX = await track.evaluate(element => element.getBoundingClientRect().x)
  expect(Math.abs(endX - startX)).toBeGreaterThan(1)
})

test('region index stays spaced and companion search offers Hualien and Taitung', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto('/explore')
  const letterSpacing = await page.locator('.region-index').evaluate(element => Number.parseFloat(getComputedStyle(element).letterSpacing))
  expect(letterSpacing).toBeGreaterThanOrEqual(1)
  await page.goto('/companions')
  const area = page.getByRole('combobox', { name: '地點或區域' })
  await expect(area).toHaveValue('瑞穗')
  await expect(area.locator('option')).toHaveText(['瑞穗', '花蓮縣', '臺東縣', '花東全區'])
  await area.selectOption('臺東縣')
  await expect(page.getByText('2 位可詢問')).toBeVisible()
  await page.getByRole('button', { name: /提出預約需求/ }).first().click()
  await expect(page.getByLabel('集合位置')).toHaveValue('')
})

test('homepage loads without client errors or failed local assets', async ({ page }) => {
  const pageErrors: string[] = []
  const failedAssets: string[] = []
  page.on('pageerror', error => pageErrors.push(error.message))
  page.on('requestfailed', request => {
    const url = request.url()
    if (url.startsWith('http://127.0.0.1:4173/') && /\.(js|css|webp|png|jpe?g|svg|woff2?)(\?|$)/.test(url)) failedAssets.push(url)
  })
  await page.goto('/')
  await expect(page.getByRole('heading', { level: 1, name: '今年聖旦，帶我去東海岸' })).toBeVisible()
  expect(pageErrors).toEqual([])
  expect(failedAssets).toEqual([])
})

test('hero fills the viewport below the header at every width', async ({ page }) => {
  for (const width of [320, 390, 768, 1024, 1440, 1920]) {
    await page.setViewportSize({ width, height: width < 500 ? 844 : 900 })
    await page.goto('/')
    const box = await page.evaluate(() => {
      const hero = document.querySelector('.vh-hero')!.getBoundingClientRect()
      const header = document.querySelector('.site-header')!.getBoundingClientRect()
      return { heroWidth: hero.width, heroBottom: hero.bottom, headerWidth: header.width, bodyWidth: document.documentElement.clientWidth, viewport: window.innerHeight }
    })
    expect(box.heroWidth).toBeGreaterThanOrEqual(box.bodyWidth - 1)
    expect(box.headerWidth).toBe(box.bodyWidth)
    expect(box.heroBottom, `hero taller than viewport at ${width}px`).toBeLessThanOrEqual(Math.max(box.viewport, 560 + 140) + 1)
  }
})

test('desktop routes pin below the header with the first cards fully readable', async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== 'desktop-chrome', 'pinning is desktop only')
  await page.setViewportSize({ width: 1440, height: 900 })
  await page.goto('/')
  await page.waitForFunction(() => document.querySelector('.vh-routes-pin')?.classList.contains('is-pinned'))
  await page.waitForTimeout(1000)
  // align the routes section top with the bottom of the sticky header (re-measure after ScrollTrigger refreshes)
  for (let i = 0; i < 3; i++) {
    await page.evaluate(() => {
      const section = document.querySelector<HTMLElement>('#routes')!
      const head = document.querySelector('.site-header')!.getBoundingClientRect().height
      window.scrollTo({ top: section.getBoundingClientRect().top + window.scrollY - head + 2, behavior: 'instant' })
    })
    await page.waitForTimeout(600)
  }
  const result = await page.evaluate(() => {
    const headerBottom = document.querySelector('.site-header')!.getBoundingClientRect().bottom
    const cards = [...document.querySelectorAll('.vh-route')].slice(0, 2).map(card => card.getBoundingClientRect())
    return { headerBottom, viewport: window.innerHeight, width: window.innerWidth, cards: cards.map(c => ({ top: c.top, bottom: c.bottom, left: c.left, right: c.right })) }
  })
  for (const card of result.cards) {
    expect(card.top).toBeGreaterThanOrEqual(result.headerBottom)
    expect(card.bottom).toBeLessThanOrEqual(result.viewport)
    expect(card.left).toBeGreaterThanOrEqual(0)
    expect(card.right).toBeLessThanOrEqual(result.width)
  }
})

test('experience rows open their detail pages', async ({ page }) => {
  await page.goto('/')
  const row = page.locator('.vh-exp-list').getByRole('link', { name: /文旦田裡的一日農事/ })
  await row.scrollIntoViewIfNeeded()
  await row.click()
  await expect(page).toHaveURL(/\/experiences\/experience-1$/)
  await expect(page.getByRole('heading', { name: '文旦田裡的一日農事' })).toBeVisible()
})

test('configurator sends the chosen plan to companion search', async ({ page }) => {
  await page.goto('/')
  await page.getByRole('button', { name: /全日 8h/ }).click()
  await page.getByRole('button', { name: /^4\s?人$/ }).click()
  await expect(page.getByTestId('quote-total')).toHaveText('7,200')
  await page.getByRole('link', { name: /依條件找旅伴/ }).click()
  await expect(page).toHaveURL(/\/companions\?.*duration=full-day.*partySize=4/)
})

test('every route fits phone, tablet and desktop widths', async ({ page }) => {
  test.setTimeout(120_000)
  const routes = ['/', '/experiences', '/experiences/experience-1', '/companions', '/explore', '/explore/taroko', '/places/muri-sunshine', '/companion', '/itinerary', '/bookings', '/muri-sunshine', '/youth', '/youth/tasks/demo', '/operator', '/operator/experiences', '/operator/bookings', '/operator/tasks', '/co-create', '/not-found']
  for (const width of [320, 375, 390, 430, 768, 1024, 1440]) {
    await page.setViewportSize({ width, height: 900 })
    for (const route of routes) {
      await page.goto(route, { waitUntil: 'domcontentloaded' })
      const size = await page.evaluate(() => ({ viewport: window.innerWidth, document: document.documentElement.scrollWidth, body: document.body.scrollWidth }))
      expect(size.document, `${route} document overflow at ${width}px`).toBeLessThanOrEqual(size.viewport + 1)
      expect(size.body, `${route} body overflow at ${width}px`).toBeLessThanOrEqual(size.viewport + 1)
      await expect(page.locator('#main-content')).toBeVisible()
    }
  }
})
