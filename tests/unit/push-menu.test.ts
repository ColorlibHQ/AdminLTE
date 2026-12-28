import { afterEach, describe, expect, it, vi } from 'vitest'
import PushMenu from '../../src/ts/push-menu'

const buildLayout = (): HTMLElement => {
  document.body.className = ''
  document.body.innerHTML = `
    <div class="app-wrapper">
      <aside class="app-sidebar"></aside>
    </div>
  `
  return document.querySelector('.app-sidebar') as HTMLElement
}

const pressEscape = (target: HTMLElement) =>
  target.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true }))

describe('PushMenu', () => {
  afterEach(() => {
    document.body.replaceChildren()
    document.body.className = ''
  })

  it('collapse()/expand() drive the body classes and fire after-events', () => {
    const sidebar = buildLayout()
    const menu = new PushMenu(sidebar, {})
    const collapsed = vi.fn()
    const opened = vi.fn()
    sidebar.addEventListener('collapsed.lte.push-menu', collapsed)
    sidebar.addEventListener('opened.lte.push-menu', opened)

    menu.collapse()
    expect(document.body.classList.contains('sidebar-collapse')).toBe(true)
    expect(collapsed).toHaveBeenCalledTimes(1)

    menu.expand()
    expect(document.body.classList.contains('sidebar-collapse')).toBe(false)
    expect(opened).toHaveBeenCalledTimes(1)
  })

  it('cancelable open event keeps the sidebar collapsed', () => {
    const sidebar = buildLayout()
    const menu = new PushMenu(sidebar, {})
    menu.collapse()

    sidebar.addEventListener('open.lte.push-menu', event => {
      event.preventDefault()
    }, { once: true })

    menu.expand()
    expect(document.body.classList.contains('sidebar-collapse')).toBe(true)
  })

  it('a vetoed toggle does not persist the state it did not reach', () => {
    localStorage.clear()
    const sidebar = buildLayout()
    const menu = new PushMenu(sidebar, { enablePersistence: true })

    sidebar.addEventListener('collapse.lte.push-menu', event => {
      event.preventDefault()
    }, { once: true })

    menu.toggle()
    expect(document.body.classList.contains('sidebar-collapse')).toBe(false)

    // The next page load restores whatever was saved.
    new PushMenu(buildLayout(), { enablePersistence: true }).init()
    expect(document.body.classList.contains('sidebar-collapse')).toBe(false)
  })

  it('a vetoed toggle leaves an earlier saved preference untouched', () => {
    // The user chose "expanded" on a desktop-size screen.
    localStorage.setItem('lte.sidebar.state', 'sidebar-open')

    // On a mobile-size screen the sidebar starts collapsed, and a listener
    // vetoes opening it (for example while a modal is shown).
    const sidebar = buildLayout()
    const menu = new PushMenu(sidebar, { enablePersistence: true, sidebarBreakpoint: 99_999 })
    menu.init()
    expect(document.body.classList.contains('sidebar-collapse')).toBe(true)

    sidebar.addEventListener('open.lte.push-menu', event => {
      event.preventDefault()
    }, { once: true })

    menu.toggle()
    expect(document.body.classList.contains('sidebar-collapse')).toBe(true)
    expect(localStorage.getItem('lte.sidebar.state')).toBe('sidebar-open')
  })

  it('an unvetoed toggle persists the state it reached', () => {
    localStorage.clear()
    const sidebar = buildLayout()
    const menu = new PushMenu(sidebar, { enablePersistence: true })

    menu.toggle()
    expect(localStorage.getItem('lte.sidebar.state')).toBe('sidebar-collapse')

    menu.toggle()
    expect(localStorage.getItem('lte.sidebar.state')).toBe('sidebar-open')
  })

  it('a toggle on a mobile size is not persisted', () => {
    localStorage.setItem('lte.sidebar.state', 'sidebar-collapse')
    const menu = new PushMenu(buildLayout(), { enablePersistence: true, sidebarBreakpoint: 99_999 })
    menu.init()

    menu.toggle()
    expect(document.body.classList.contains('sidebar-open')).toBe(true)
    expect(localStorage.getItem('lte.sidebar.state')).toBe('sidebar-collapse')
    localStorage.clear()
  })

  it('mini mode: only a sidebar the user collapsed stays collapsed when the window is wide again', () => {
    const menu = new PushMenu(buildLayout(), {})
    document.body.classList.add('sidebar-mini')
    const setWide = (wide: boolean) => {
      menu._config.sidebarBreakpoint = wide ? 1 : 99_999
      menu.updateStateByResponsiveLogic()
    }

    setWide(true)
    setWide(false)
    expect(menu.isCollapsed()).toBe(true)
    setWide(true)
    expect(menu.isCollapsed()).toBe(false)

    menu.collapse()
    setWide(false)
    setWide(true)
    expect(menu.isCollapsed()).toBe(true)
  })

  it('a ::before without a number in it does not change the breakpoint', () => {
    const menu = new PushMenu(buildLayout(), {})
    document.body.classList.add('sidebar-expand')
    const content = vi.spyOn(globalThis, 'getComputedStyle')

    for (const value of ['""', 'normal', 'none', '']) {
      content.mockReturnValue({ getPropertyValue: () => value } as unknown as CSSStyleDeclaration)
      menu.setupSidebarBreakPoint()
      expect(menu._config.sidebarBreakpoint).toBe(1023.98)
    }

    content.mockReturnValue({ getPropertyValue: () => '"767.98px"' } as unknown as CSSStyleDeclaration)
    menu.setupSidebarBreakPoint()
    expect(menu._config.sidebarBreakpoint).toBe(767.98)
    content.mockRestore()
  })

  it('Escape closes the overlay, returns focus to the toggle and updates aria-expanded', () => {
    const sidebar = buildLayout()
    sidebar.innerHTML = '<input type="search"><a href="#x">Link</a>'
    document.body.insertAdjacentHTML('afterbegin', '<button type="button" data-lte-toggle="sidebar">Menu</button>')
    const button = document.querySelector('button') as HTMLButtonElement
    const input = sidebar.querySelector('input') as HTMLInputElement
    const menu = PushMenu.getOrCreateInstance(sidebar, { sidebarBreakpoint: 99_999 })

    menu.expand()
    expect(button.getAttribute('aria-expanded')).toBe('true')

    // In a field with text in it, Escape clears the field.
    input.value = 'dash'
    pressEscape(input)
    expect(menu.isExplicitlyOpen()).toBe(true)

    input.value = ''
    input.focus()
    pressEscape(input)
    expect(menu.isExplicitlyOpen()).toBe(false)
    expect(document.activeElement).toBe(button)
    expect(button.getAttribute('aria-expanded')).toBe('false')
  })

  it('is retrievable via getInstance for programmatic control', () => {
    const sidebar = buildLayout()
    const menu = PushMenu.getOrCreateInstance(sidebar, { enablePersistence: false })

    expect(PushMenu.getInstance(sidebar)).toBe(menu)
    expect(PushMenu.getInstance(document.body)).toBeNull()
  })

  it('data-api: a toggle click is delegated to the sidebar instance', () => {
    const sidebar = buildLayout()
    PushMenu.getOrCreateInstance(sidebar, {})
    document.body.insertAdjacentHTML(
      'beforeend',
      '<a href="#" data-lte-toggle="sidebar" role="button"><i class="bi bi-list"></i></a>'
    )

    const icon = document.querySelector('[data-lte-toggle="sidebar"] i') as HTMLElement
    icon.dispatchEvent(new MouseEvent('click', { bubbles: true }))

    expect(document.body.classList.contains('sidebar-collapse')).toBe(true)
  })
})
