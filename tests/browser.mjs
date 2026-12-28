import assert from 'node:assert/strict'
import { readdir } from 'node:fs/promises'
import process from 'node:process'
import * as playwright from 'playwright'
import { distRoot, serveDist } from './serve-dist.mjs'

const browsers = (process.env.BROWSERS || 'chromium').split(',')
const files = await readdir(distRoot, { recursive: true })
const pages = files.filter(filename => filename.endsWith('.html')).toSorted((a, b) => a.localeCompare(b))
assert.ok(pages.length > 40, 'Build the complete template with npm run build before testing.')
const server = await serveDist()
const results = { checks: 0 }

async function checkPage(page, filename, action) {
  const errors = []
  const onError = error => { errors.push(error.message) }
  const onConsole = message => {
    if (message.type() !== 'error') return
    errors.push(message.text())
  }
  const onResponse = response => {
    if (response.status() >= 400) errors.push(`${response.status()} ${response.url()}`)
  }
  const onFailed = request => { errors.push(`${request.failure()?.errorText} ${request.url()}`) }
  page.on('pageerror', onError)
  page.on('console', onConsole)
  page.on('response', onResponse)
  page.on('requestfailed', onFailed)
  try {
    const response = await page.goto(`${server.url}/${filename}`, { waitUntil: 'networkidle' })
    assert.equal(response.status(), 200, filename)
    assert.ok(await page.title(), `${filename}: missing title`)
    if (action) await action(page)
    assert.deepEqual(errors, [], `${filename}: browser or asset failures`)
    results.checks++
  } finally {
    page.off('pageerror', onError)
    page.off('console', onConsole)
    page.off('response', onResponse)
    page.off('requestfailed', onFailed)
  }
}

try {
  for (const name of browsers) {
    assert.ok(['chromium', 'firefox', 'webkit'].includes(name), `Unknown browser: ${name}`)
    const browser = await playwright[name].launch()
    try {
      const context = await browser.newContext({
        viewport: { width: 1440, height: 1000 },
        timezoneId: 'Europe/Riga'
      })
      // Exercise the template and its actual CDN libraries. The embedded video
      // player is an unrelated application with analytics and cookie warnings.
      await context.route('https://www.youtube.com/embed/**', route => route.fulfill({
        contentType: 'text/html',
        body: '<!doctype html><html lang="en"><title>Video embed</title><body></body></html>'
      }))
      const page = await context.newPage()
      for (const filename of pages) {
        await checkPage(page, filename)
        console.log(`${name}: ${filename} OK`)
      }

      for (const colorScheme of ['light', 'dark']) {
        for (const width of [375, 768, 1440]) {
          await page.emulateMedia({ colorScheme, reducedMotion: 'reduce' })
          await page.setViewportSize({ width, height: 1000 })
          for (const filename of ['index.html', 'UI/general.html', 'UI/buttons.html', 'UI/overlays.html', 'UI/navigation.html', 'UI/colors.html', 'tables/simple.html', 'forms/elements.html', 'docs/migration.html', 'layout/layout-rtl.html']) {
            await checkPage(page, filename, async current => {
              const dimensions = await current.evaluate(() => ({
                content: document.documentElement.scrollWidth,
                viewport: document.documentElement.clientWidth
              }))
              assert.ok(dimensions.content <= dimensions.viewport + 1, `${filename}: horizontal overflow at ${width}px (${dimensions.content}px)`)
              // scrollWidth misses overflow on the inline-start side (the right
              // in RTL), which Firefox for Android still widens the page to fit
              // (#6161). The off-canvas sidebar is expected; a box thousands of
              // pixels out is not, unless it is inside something that scrolls
              // (a long line in a code sample): that does not widen the page.
              const farOut = await current.evaluate(() => {
                const edge = innerWidth + 1000
                const isFarOut = rect => rect.left < -1000 || rect.right > edge
                const scrollsInside = element => {
                  for (let parent = element.parentElement; parent && parent !== document.body; parent = parent.parentElement) {
                    if (['auto', 'scroll'].includes(getComputedStyle(parent).overflowX) && !isFarOut(parent.getBoundingClientRect())) {
                      return true
                    }
                  }

                  return false
                }

                return [...document.querySelectorAll('body *')]
                  .filter(element => {
                    const rect = element.getBoundingClientRect()
                    return rect.width > 0 && isFarOut(rect) && !scrollsInside(element)
                  })
                  .map(element => `${element.tagName.toLowerCase()}.${[...element.classList].join('.')}`)
              })
              assert.deepEqual(farOut, [], `${filename}: element far outside the viewport at ${width}px`)
              assert.equal(await current.locator('html').getAttribute('data-bs-theme'), colorScheme)
            })
          }
        }
      }

      await page.setViewportSize({ width: 1440, height: 1000 })
      await checkPage(page, 'index.html', async current => {
        assert.ok(await current.evaluate(() => Object.keys(globalThis.Chart.instances).length > 0), 'Charts should initialize')
        await current.locator('[data-lte-toggle="sidebar"]').first().click()
        await current.waitForFunction(() => document.body.classList.contains('sidebar-collapse'))
        await current.locator('[data-lte-toggle="sidebar"]').first().click()
        await current.waitForFunction(() => !document.body.classList.contains('sidebar-collapse'))
      })
      await checkPage(page, 'widgets/cards.html', async current => {
        const toggle = current.locator('[data-lte-toggle="card-maximize"]').first()
        await toggle.click()
        await current.waitForFunction(() => Boolean(document.querySelector('.card.maximized-card')))
        assert.ok(await toggle.locator('[data-lte-icon="minimize"]').isVisible(), 'Card restore icon should remain visible')
        assert.ok(!await toggle.locator('[data-lte-icon="maximize"]').isVisible(), 'Card maximize icon should hide while maximized')
        await toggle.click()
        await current.waitForFunction(() => !document.querySelector('.card.maximized-card'))
        assert.ok(await toggle.locator('[data-lte-icon="maximize"]').isVisible(), 'Card maximize icon should return after restoring')
        const collapse = current.locator('[data-lte-toggle="card-collapse"]').first()
        await collapse.click()
        await current.waitForFunction(() => Boolean(document.querySelector('.card.collapsed-card:not(.collapsing-card)')))
      })
      // Submenus must slide, not jump: count the heights the browser paints.
      await page.emulateMedia({ reducedMotion: 'no-preference' })
      await checkPage(page, 'index.html', async current => {
        for (let round = 0; round < 4; round++) {
          const heights = await current.evaluate(async () => {
            const link = document.querySelector('.sidebar-menu > .nav-item:not(.menu-open) > .nav-link:has(+ .nav-treeview)')
            const seen = new Set()
            link.click()
            for (const start = performance.now(); performance.now() - start < 350;) {
              await new Promise(resolve => {
                requestAnimationFrame(resolve)
              })
              seen.add(Math.round(link.nextElementSibling.getBoundingClientRect().height))
            }

            link.click()
            await new Promise(resolve => {
              setTimeout(resolve, 350)
            })
            return seen.size
          })
          assert.ok(heights > 3, `The submenu should slide open (${heights} heights seen)`)
        }
      })
      // Below the breakpoint the closed sidebar is out of the tab order, the
      // skip link opens it, and Escape closes it and returns focus.
      await page.setViewportSize({ width: 390, height: 800 })
      await checkPage(page, 'index.html', async current => {
        const inSidebar = () => current.evaluate(() => Boolean(document.activeElement.closest('.app-sidebar')))
        const sidebarLink = current.locator('.sidebar-menu .nav-link').first()
        await sidebarLink.evaluate(link => link.focus())
        assert.equal(await inSidebar(), false, 'A closed sidebar should not take focus')
        await current.locator('.skip-link[href="#navigation"]').focus()
        await current.keyboard.press('Enter')
        await current.waitForFunction(() => document.body.classList.contains('sidebar-open'))
        await current.waitForFunction(() => Boolean(document.activeElement.closest('.app-sidebar')))
        await current.keyboard.press('Escape')
        await current.waitForFunction(() => !document.body.classList.contains('sidebar-open'))
        await current.waitForFunction(() => document.activeElement.matches('[data-lte-toggle="sidebar"][aria-expanded="false"]'))
      })
      // Leave the page before widening it: that would start loading lazy images
      // which the next navigation then cancels, and WebKit reports those.
      await page.goto('about:blank')
      await page.setViewportSize({ width: 1440, height: 1000 })
      await page.emulateMedia({ reducedMotion: 'reduce' })
      // Bootstrap 6 components, driven by their data attributes alone.
      await checkPage(page, 'UI/overlays.html', async current => {
        await current.locator('[data-bs-target="#dialogConfirm"]').click()
        await current.waitForFunction(() => document.querySelector('#dialogConfirm').open)
        await current.locator('#dialogConfirm [data-bs-dismiss="dialog"]').first().click()
        await current.waitForFunction(() => !document.querySelector('#dialogConfirm').open)
        await current.locator('[data-bs-target="#drawerFilters"]').click()
        await current.waitForFunction(() => document.querySelector('#drawerFilters').open)
        await current.locator('#drawerFilters [data-bs-dismiss="drawer"]').first().click()
        await current.waitForFunction(() => !document.querySelector('#drawerFilters').open)
        await current.locator('[data-demo-toast="#toastSaved"]').click()
        await current.waitForFunction(() => document.querySelector('#toastSaved').classList.contains('show'))
      })
      await checkPage(page, 'UI/navigation.html', async current => {
        await current.locator('#tabs-activity-tab').click()
        await current.waitForFunction(() => document.querySelector('#tabs-activity').classList.contains('active'))
        await current.locator('[data-bs-target="#navigationDetails"]').click()
        await current.waitForFunction(() => document.querySelector('#navigationDetails').classList.contains('show'))
        await current.locator('[data-bs-target="#navigationAddress"]').click()
        await current.waitForFunction(() => !document.querySelector('#navigationAddress').disabled)
      })
      // The demo's Customize drawer: a choice lands on <html>, comes back
      // before paint on the next page, and Reset clears it.
      await checkPage(page, 'UI/colors.html', async current => {
        const primaryBg = () => current.evaluate(() => getComputedStyle(document.querySelector('#lteCustomizer .btn-solid.theme-primary')).backgroundColor)
        const blue = await primaryBg()
        await current.locator('[data-bs-target="#lteCustomizer"]').first().click()
        await current.waitForFunction(() => document.querySelector('#lteCustomizer').open)
        await current.locator('#lteCustomizer label:has(input[name="primary"][value="teal"])').click()
        await current.locator('#lteCustomizer label:has(input[name="radius"][value="lg"])').click()
        await current.waitForFunction(() => document.documentElement.dataset.ltePrimary === 'teal')
        assert.notEqual(await primaryBg(), blue, 'The primary colour should change')
        assert.match(await current.locator('[data-lte-customizer-code]').textContent(), /data-lte-primary="teal"/)
        await current.reload({ waitUntil: 'networkidle' })
        assert.equal(await current.evaluate(() => document.documentElement.getAttribute('data-lte-radius')), 'lg')
        assert.ok(await current.locator('#lteCustomizer input[value="teal"]').isChecked(), 'The form should show the stored choice')
        await current.locator('[data-bs-target="#lteCustomizer"]').first().click()
        await current.locator('[data-lte-customizer-reset]').click()
        await current.waitForFunction(() => !document.documentElement.hasAttribute('data-lte-primary') && !document.documentElement.hasAttribute('data-lte-radius'))
        assert.equal(await current.evaluate(() => localStorage.getItem('lte-customizer')), null)
        // The preview card takes its own primary.
        await current.locator('#colorsPreview label:has(input[value="orange"])').click()
        await current.waitForFunction(() => document.querySelector('#colorsPreview').dataset.ltePrimary === 'orange')
      })
      await checkPage(page, 'forms/elements.html', async current => {
        await current.locator('#comboTeams').click()
        await current.locator('.menu.show .menu-item', { hasText: 'Design' }).click()
        await current.waitForFunction(() => Boolean(document.querySelector('.combobox-control .chip')))
      })
      // The top navigation moves into a drawer below the lg breakpoint.
      await page.setViewportSize({ width: 768, height: 1000 })
      await checkPage(page, 'layout/top-nav.html', async current => {
        await current.locator('.navbar-toggler').click()
        await current.waitForFunction(() => document.querySelector('#topNavDrawer').open)
        assert.ok(await current.locator('#topNavDrawer .nav-link', { hasText: 'Starter' }).isVisible(), 'Drawer should show the navigation')
      })
      await page.setViewportSize({ width: 1440, height: 1000 })
      console.log(`${name}: responsive themes, RTL, and component interactions OK`)
    } finally {
      await browser.close()
    }
  }
  console.log(`Browser checks passed: ${results.checks} page/scenario checks across ${browsers.join(', ')}.`)
} finally {
  await server.close()
}
