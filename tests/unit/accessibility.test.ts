import { beforeEach, describe, expect, it, vi } from 'vitest'

/**
 * Re-initialisation regressions: initFormAccessibility() binds an `invalid`
 * listener per form field on every lifecycle cycle. Under a framework that
 * re-initialises against a persistent <body> (initialize()), the fields
 * survive the cycle, so those listeners must carry the lifecycle signal or
 * they stack one handler per re-init.
 */
describe('accessibility re-initialisation', () => {
  beforeEach(() => {
    vi.resetModules()
    document.body.replaceChildren()
  })

  it('form "invalid" listeners do not stack across initialize() calls', async () => {
    document.body.innerHTML = '<main><input id="probe" required></main>'

    const { initialize, onDOMContentLoaded } = await import('../../src/ts/util/index')
    const accessibility = await import('../../src/ts/accessibility')

    onDOMContentLoaded(() => {
      accessibility.initAccessibility({
        announcements: false,
        skipLinks: false,
        focusManagement: false,
        keyboardNavigation: false,
        reducedMotion: false
      })
    })

    // Three cycles have run (immediate late registration + two replays); the
    // first two were torn down, so exactly one handler must respond.
    initialize()
    initialize()

    const prototype = accessibility.AccessibilityManager.prototype as unknown as {
      handleFormError: () => void
    }
    const spy = vi.spyOn(prototype, 'handleFormError').mockImplementation(() => {
      // The DOM side effects are not under test — only the handler count.
    })

    const input = document.querySelector('#probe') as HTMLInputElement
    input.dispatchEvent(new Event('invalid'))

    expect(spy).toHaveBeenCalledTimes(1)
  })
})

/**
 * Skip-link targets: `#main` and `#navigation` may already exist in the page.
 * The old lookup used one selector list per target, which resolves in document
 * order — so a header <nav> preceding the real `#navigation` was given the id
 * a second time, producing a duplicate id and silently redirecting every
 * `#navigation` lookup (including SidebarSearch's) to the header.
 */
const buildManager = async () => {
  const accessibility = await import('../../src/ts/accessibility')
  return accessibility.initAccessibility({
    announcements: false,
    skipLinks: true,
    focusManagement: false,
    keyboardNavigation: false,
    reducedMotion: false
  })
}

describe('accessibility skip targets', () => {
  beforeEach(() => {
    vi.resetModules()
    document.body.replaceChildren()
  })

  it('leaves an existing #navigation alone instead of stamping an earlier <nav>', async () => {
    document.body.innerHTML = `
      <nav class="app-header"><ul class="navbar-nav"><li class="nav-item">Toggle</li></ul></nav>
      <aside><ul class="sidebar-menu" id="navigation"><li class="nav-item">Dashboard</li></ul></aside>
      <main></main>
    `

    await buildManager()

    expect(document.querySelectorAll('[id="navigation"]')).toHaveLength(1)
    expect(document.querySelector('#navigation')?.tagName).toBe('UL')
    expect(document.querySelector('nav.app-header')?.id).toBe('')
  })

  it('falls back to the first <nav> when the page has no #navigation', async () => {
    document.body.innerHTML = '<nav class="app-header"></nav><main></main>'

    await buildManager()

    expect(document.querySelector('nav.app-header')?.id).toBe('navigation')
    expect(document.querySelector('main')?.id).toBe('main')
    expect(document.querySelector('main')?.getAttribute('tabindex')).toBe('-1')
  })

  it('offers no link to navigation on a page that has none', async () => {
    document.body.innerHTML = '<main><form></form></main>'

    await buildManager()

    const links = [...document.querySelectorAll('.skip-link')].map(link => link.getAttribute('href'))
    expect(links).toEqual(['#main'])
  })

  it('links to the id a target already has', async () => {
    document.body.innerHTML = '<nav id="topbar"></nav><main id="content"></main>'

    await buildManager()

    const links = [...document.querySelectorAll('.skip-link')].map(link => link.getAttribute('href'))
    expect(links).toEqual(['#content', '#topbar'])
    expect(document.querySelector('#main')).toBeNull()
  })

  it('adds no skip links when the page has neither target', async () => {
    document.body.innerHTML = '<div>Plain page</div>'

    await buildManager()

    expect(document.querySelector('.skip-links')).toBeNull()
  })
})

/**
 * Form errors: the `invalid` handler used to append its own message even when
 * the page already had a Bootstrap `.invalid-feedback` for the field (two
 * messages), and never removed `.is-invalid` once the value became valid.
 */
const setValid = (input: HTMLInputElement, valid: boolean) => {
  Object.defineProperties(input, {
    validity: { configurable: true, value: { valid } },
    validationMessage: { configurable: true, value: valid ? '' : 'Please fill out this field.' }
  })
}

describe('accessibility form errors', () => {
  beforeEach(() => {
    vi.resetModules()
    document.body.replaceChildren()
  })

  it('does not add a second message when the page has its own .invalid-feedback', async () => {
    document.body.innerHTML = `
      <main><form><div>
        <input id="email" required>
        <div class="invalid-feedback">Enter your work email.</div>
      </div></form></main>
    `
    await buildManager()
    const input = document.querySelector('#email') as HTMLInputElement
    setValid(input, false)
    input.dispatchEvent(new Event('invalid'))

    expect(document.querySelectorAll('.invalid-feedback')).toHaveLength(1)
    expect(document.querySelector('#email-error')).toBeNull()
    expect(input.classList.contains('is-invalid')).toBe(true)
  })

  it('finds the page message beside an .input-group', async () => {
    document.body.innerHTML = `
      <main><div>
        <div class="input-group"><span class="input-group-text">@</span><input id="user" required></div>
        <div class="invalid-feedback">Choose a username.</div>
      </div></main>
    `
    await buildManager()
    const input = document.querySelector('#user') as HTMLInputElement
    setValid(input, false)
    input.dispatchEvent(new Event('invalid'))

    expect(document.querySelectorAll('.invalid-feedback')).toHaveLength(1)
  })

  it('finds the page message of a switch in its .form-field', async () => {
    document.body.innerHTML = `
      <main><div class="form-field">
        <div class="switch"><input type="checkbox" id="terms" role="switch" required></div>
        <label for="terms">Accept the terms</label>
        <div class="invalid-feedback">Accept the terms to continue.</div>
      </div></main>
    `
    await buildManager()
    const input = document.querySelector('#terms') as HTMLInputElement
    setValid(input, false)
    input.dispatchEvent(new Event('invalid'))

    expect(document.querySelectorAll('.invalid-feedback')).toHaveLength(1)
    expect(input.classList.contains('is-invalid')).toBe(true)
  })

  it('puts a generated message after the wrapper of the control, not inside it', async () => {
    document.body.innerHTML = `
      <main><div class="form-field">
        <label class="form-control form-adorn"><input id="pin" class="form-ghost" required></label>
      </div></main>
    `
    await buildManager()
    const input = document.querySelector('#pin') as HTMLInputElement
    setValid(input, false)
    input.dispatchEvent(new Event('invalid'))

    const message = document.querySelector('#pin-error') as HTMLElement
    expect(message.parentElement?.classList.contains('form-field')).toBe(true)
    expect(message.previousElementSibling?.classList.contains('form-adorn')).toBe(true)
  })

  it('still generates a message when the page has none, and clears it once valid', async () => {
    document.body.innerHTML = '<main><div><input id="name" aria-describedby="name-help" required><div id="name-help">Help</div></div></main>'
    await buildManager()
    const input = document.querySelector('#name') as HTMLInputElement
    setValid(input, false)
    input.dispatchEvent(new Event('invalid'))

    expect(document.querySelector('#name-error')?.textContent).toBe('Please fill out this field.')
    expect(input.getAttribute('aria-describedby')).toBe('name-help name-error')
    expect(input.classList.contains('is-invalid')).toBe(true)

    setValid(input, true)
    input.dispatchEvent(new Event('input'))

    expect(input.classList.contains('is-invalid')).toBe(false)
    expect(document.querySelector('#name-error')?.textContent).toBe('')
    expect(input.getAttribute('aria-describedby')).toBe('name-help')
  })

  it('leaves an .is-invalid the page set itself', async () => {
    document.body.innerHTML = '<main><div><input id="code" class="is-invalid" required></div></main>'
    await buildManager()
    const input = document.querySelector('#code') as HTMLInputElement
    setValid(input, false)
    input.dispatchEvent(new Event('invalid'))
    setValid(input, true)
    input.dispatchEvent(new Event('input'))

    expect(input.classList.contains('is-invalid')).toBe(true)
  })

  it('leaves the text of a page element with the generated id alone', async () => {
    document.body.innerHTML = '<main><div><input id="mail" required><p id="mail-error" class="invalid-feedback">Already registered.</p></div></main>'
    await buildManager()
    const input = document.querySelector('#mail') as HTMLInputElement
    setValid(input, true)
    input.dispatchEvent(new Event('input'))
    setValid(input, false)
    input.dispatchEvent(new Event('invalid'))

    expect(document.querySelector('#mail-error')?.textContent).toBe('Already registered.')
  })

  it('announces the first of several invalid fields, by name', async () => {
    document.body.innerHTML = `
      <main>
        <div><label for="one">First</label><input id="one" required></div>
        <div><label for="two">Second</label><input id="two" required></div>
      </main>
    `
    await buildManager()
    for (const input of document.querySelectorAll('input')) {
      setValid(input, false)
      input.dispatchEvent(new Event('invalid'))
    }

    // The observer reports the added messages in a microtask.
    await Promise.resolve()

    expect(document.querySelector('#live-region')?.textContent).toMatch(/^Error in First.*Please fill out this field\.$/)
  })

  it('skips fields with the disable-adminlte-validations class', async () => {
    document.body.innerHTML = '<main><div><input id="skip" class="disable-adminlte-validations" required></div></main>'
    await buildManager()
    const input = document.querySelector('#skip') as HTMLInputElement
    setValid(input, false)
    input.dispatchEvent(new Event('invalid'))

    expect(document.querySelector('#skip-error')).toBeNull()
    expect(input.classList.contains('is-invalid')).toBe(false)
  })
})

/**
 * Messages added to the page: a Bootstrap 6 alert has no `alert-danger` or
 * `alert-success` class, only a theme class.
 */
const addAlert = async (theme: string, text: string) => {
  document.body.innerHTML = '<main id="main"></main>'
  const accessibility = await import('../../src/ts/accessibility')
  const manager = accessibility.initAccessibility({
    announcements: true,
    skipLinks: false,
    focusManagement: false,
    keyboardNavigation: false,
    reducedMotion: false
  })
  const announce = vi.spyOn(manager, 'announce')
  const alert = document.createElement('div')
  alert.className = `alert theme-${theme}`
  alert.textContent = text
  document.querySelector('main')?.append(alert)
  // The observer reports in a microtask.
  await Promise.resolve()

  return announce
}

describe('accessibility announcements', () => {
  beforeEach(() => {
    vi.resetModules()
    document.body.replaceChildren()
  })

  it('announces a Bootstrap 6 danger alert at once', async () => {
    const announce = await addAlert('danger', 'The payment failed.')

    expect(announce).toHaveBeenCalledWith('The payment failed.', 'assertive')
  })

  it('announces a Bootstrap 6 success alert politely', async () => {
    const announce = await addAlert('success', 'Saved.')

    expect(announce).toHaveBeenCalledWith('Saved.', 'polite')
  })

  it('leaves a live region of the page\'s own to the browser', async () => {
    const announce = await addAlert('danger', 'The payment failed.')
    announce.mockClear()
    document.querySelector('main')?.insertAdjacentHTML('beforeend', '<div class="alert theme-danger" role="alert">Again.</div>')
    await Promise.resolve()

    expect(announce).not.toHaveBeenCalled()
  })

  it('does not announce an alert of another colour', async () => {
    const announce = await addAlert('info', 'A new version is out.')

    expect(announce).not.toHaveBeenCalled()
  })
})

/**
 * Menu focus: Bootstrap 6 fires `shown.bs.menu` on the toggle, and the menu is
 * the toggle's sibling, never its child.
 */
const buildMenu = async () => {
  document.body.innerHTML = `
    <main><div>
      <button id="toggle" data-bs-toggle="menu" aria-expanded="false">Menu</button>
      <div class="menu show">
        <a class="menu-item disabled" href="#">Disabled</a>
        <a id="first" class="menu-item" href="#">Profile</a>
      </div>
    </div></main>
  `
  const accessibility = await import('../../src/ts/accessibility')
  accessibility.initAccessibility({
    announcements: false,
    skipLinks: false,
    focusManagement: true,
    keyboardNavigation: false,
    reducedMotion: false
  })
  // happy-dom has no layout; treat every element as rendered.
  for (const element of document.querySelectorAll('a')) {
    element.getClientRects = () => [{}] as unknown as DOMRectList
  }

  return document.querySelector('#toggle') as HTMLButtonElement
}

describe('accessibility menu focus', () => {
  beforeEach(() => {
    vi.resetModules()
    document.body.replaceChildren()
  })

  it('moves focus to the first enabled item when opened with Enter', async () => {
    const toggle = await buildMenu()
    toggle.focus()
    toggle.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }))
    toggle.dispatchEvent(new Event('shown.bs.menu', { bubbles: true }))

    expect(document.activeElement?.id).toBe('first')
  })

  it('leaves focus on the toggle when opened with the pointer', async () => {
    const toggle = await buildMenu()
    toggle.focus()
    toggle.dispatchEvent(new Event('pointerdown', { bubbles: true }))
    toggle.dispatchEvent(new Event('shown.bs.menu', { bubbles: true }))

    expect(document.activeElement?.id).toBe('toggle')
  })
})

/**
 * #6174: label lookup is built once from the <label>s instead of reading the
 * live `input.labels` per field (quadratic on large forms). The behaviour must
 * match `labels`: `for=` and wrapping labels both count.
 */
describe('accessibility form labels', () => {
  beforeEach(() => {
    vi.resetModules()
    document.body.replaceChildren()
  })

  it('marks required fields on both for= and wrapping labels', async () => {
    document.body.innerHTML = `
      <main><form>
        <label for="a">A</label><input id="a" required>
        <label>B <input id="b" required></label>
        <label for="c">C</label><input id="c">
      </form></main>
    `
    await buildManager()

    const indicators = [...document.querySelectorAll('.required-indicator')]
    expect(indicators.map(i => i.parentElement?.textContent?.trim().charAt(0))).toEqual(['A', 'B'])
  })

  it('only falls back to the placeholder for fields without any label', async () => {
    document.body.innerHTML = `
      <main><form>
        <label for="named">Named</label><input id="named" placeholder="Labelled">
        <label>Wrapped <input id="wrapped" placeholder="Wrapped"></label>
        <input id="bare" placeholder="Search">
        <input id="aria" placeholder="Ignored" aria-label="Kept">
      </form></main>
    `
    await buildManager()

    expect(document.querySelector('#named')?.hasAttribute('aria-label')).toBe(false)
    expect(document.querySelector('#wrapped')?.hasAttribute('aria-label')).toBe(false)
    expect(document.querySelector('#bare')?.getAttribute('aria-label')).toBe('Search')
    expect(document.querySelector('#aria')?.getAttribute('aria-label')).toBe('Kept')
  })

  it('does not read the live input.labels list', async () => {
    document.body.innerHTML = '<main><form><label for="x">X</label><input id="x" required placeholder="p"></form></main>'
    const getter = vi.fn(() => [])
    const original = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'labels')
    Object.defineProperty(HTMLInputElement.prototype, 'labels', { configurable: true, get: getter })
    try {
      await buildManager()
    } finally {
      if (original) {
        Object.defineProperty(HTMLInputElement.prototype, 'labels', original)
      }
    }

    expect(getter).not.toHaveBeenCalled()
    expect(document.querySelector('label .required-indicator')).not.toBeNull()
  })
})

/**
 * Keys: the handlers sit on `document`, so they see key presses meant for the
 * browser and ones a component has already dealt with.
 */
const press = (target: Element, init: KeyboardEventInit) => {
  const event = new KeyboardEvent('keydown', { bubbles: true, cancelable: true, ...init })
  target.dispatchEvent(event)
  return event
}

describe('accessibility keyboard handling', () => {
  beforeEach(() => {
    vi.resetModules()
    document.body.replaceChildren()
  })

  it('moves along a nav with the arrow keys, but leaves Alt+Left to the browser', async () => {
    document.body.innerHTML = '<nav class="nav"><a href="#a" id="a">A</a><a href="#b" id="b">B</a></nav>'
    for (const link of document.querySelectorAll('a')) {
      Object.defineProperty(link, 'offsetParent', { value: document.body })
    }

    const { initAccessibility } = await import('../../src/ts/accessibility')
    initAccessibility()
    const link = document.querySelector('#b') as HTMLElement
    link.focus()

    expect(press(link, { key: 'ArrowLeft', altKey: true }).defaultPrevented).toBe(false)
    expect(document.activeElement?.id).toBe('b')
    expect(press(link, { key: 'ArrowLeft' }).defaultPrevented).toBe(true)
    expect(document.activeElement?.id).toBe('a')
  })

  it('does not click a role="button" that handled the key itself', async () => {
    document.body.innerHTML = '<div role="button" tabindex="0"></div>'
    const { initAccessibility } = await import('../../src/ts/accessibility')
    initAccessibility()
    const button = document.querySelector('[role="button"]') as HTMLElement
    const clicked = vi.fn()
    button.addEventListener('click', clicked)

    press(button, { key: 'Enter' })
    expect(clicked).toHaveBeenCalledTimes(1)

    button.addEventListener('keydown', event => {
      event.preventDefault()
    })
    press(button, { key: 'Enter' })
    expect(clicked).toHaveBeenCalledTimes(1)
  })

  it('initAccessibility() returns the running manager, and a new one after teardown', async () => {
    const { initAccessibility } = await import('../../src/ts/accessibility')
    const { teardown } = await import('../../src/ts/util/index')
    const manager = initAccessibility()

    expect(initAccessibility({ skipLinks: false })).toBe(manager)
    teardown()
    expect(initAccessibility()).not.toBe(manager)
  })
})
