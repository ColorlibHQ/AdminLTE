import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import Treeview from '../../src/ts/treeview'

const SPEED = 50

const buildSidebar = (): void => {
  document.body.innerHTML = `
    <ul class="nav sidebar-menu" data-lte-toggle="treeview" data-animation-speed="${SPEED}">
      <li class="nav-item" id="item-a">
        <a href="#" class="nav-link"><p>A</p></a>
        <ul class="nav nav-treeview">
          <li class="nav-item"><a href="a1.html" class="nav-link">A1</a></li>
        </ul>
      </li>
      <li class="nav-item" id="item-b">
        <a href="#" class="nav-link"><p>B</p></a>
        <ul class="nav nav-treeview">
          <li class="nav-item"><a href="b1.html" class="nav-link">B1</a></li>
        </ul>
      </li>
    </ul>
  `
}

const item = (id: string): HTMLElement => document.querySelector(`#${id}`) as HTMLElement

describe('Treeview', () => {
  beforeEach(() => {
    vi.useFakeTimers()
    buildSidebar()
  })

  afterEach(() => {
    vi.useRealTimers()
    document.body.replaceChildren()
  })

  it('open() marks the item open and stamps aria-expanded', () => {
    const tree = new Treeview(item('item-a'), { animationSpeed: SPEED })
    tree.open()

    expect(item('item-a').classList.contains('menu-open')).toBe(true)
    expect(item('item-a').querySelector(':scope > .nav-link')?.getAttribute('aria-expanded')).toBe('true')
  })

  it('accordion closes open siblings but never the item being opened', () => {
    const a = new Treeview(item('item-a'), { animationSpeed: SPEED, accordion: true })
    a.open()
    vi.advanceTimersByTime(SPEED * 2)

    const b = new Treeview(item('item-b'), { animationSpeed: SPEED, accordion: true })
    b.open()
    vi.advanceTimersByTime(SPEED * 2)

    expect(item('item-a').classList.contains('menu-open')).toBe(false)
    expect(item('item-b').classList.contains('menu-open')).toBe(true)

    // Re-opening an already-open item must not slide its own menu shut
    // (regression guard for the old parentElement comparison bug).
    b.open()
    vi.advanceTimersByTime(SPEED * 2)
    expect(item('item-b').classList.contains('menu-open')).toBe(true)
  })

  it('expanded fires after the animation; a canceled expand does nothing', () => {
    const a = new Treeview(item('item-a'), { animationSpeed: SPEED })
    const expanded = vi.fn()
    item('item-a').addEventListener('expanded.lte.treeview', expanded)

    a.open()
    expect(expanded).not.toHaveBeenCalled()
    vi.advanceTimersByTime(SPEED + 10)
    expect(expanded).toHaveBeenCalledTimes(1)

    item('item-b').addEventListener('expand.lte.treeview', event => {
      event.preventDefault()
    }, { once: true })
    new Treeview(item('item-b'), { animationSpeed: SPEED }).open()
    expect(item('item-b').classList.contains('menu-open')).toBe(false)
  })

  it('a submenu the accordion closes fires collapse and collapsed, and can refuse', () => {
    const a = new Treeview(item('item-a'), { animationSpeed: SPEED })
    const b = new Treeview(item('item-b'), { animationSpeed: SPEED })
    const events: string[] = []
    for (const name of ['collapse', 'collapsed']) {
      item('item-a').addEventListener(`${name}.lte.treeview`, () => {
        events.push(name)
      })
    }

    a.open()
    vi.advanceTimersByTime(SPEED * 2)
    b.open()
    vi.advanceTimersByTime(SPEED * 2)
    expect(events).toEqual(['collapse', 'collapsed'])

    item('item-b').addEventListener('collapse.lte.treeview', event => {
      event.preventDefault()
    })
    a.open()
    expect(item('item-b').classList.contains('menu-open')).toBe(true)
  })

  it('open() on an open item and close() on a closed one do nothing', () => {
    const a = new Treeview(item('item-a'), { animationSpeed: SPEED })
    const events = vi.fn()
    item('item-a').addEventListener('expand.lte.treeview', events)
    item('item-a').addEventListener('collapse.lte.treeview', events)

    a.close()
    expect(events).not.toHaveBeenCalled()
    a.open()
    a.open()
    expect(events).toHaveBeenCalledTimes(1)
  })

  it('a click inside a submenu but on none of its links leaves it open', () => {
    new Treeview(item('item-a'), { animationSpeed: SPEED }).open()
    const submenu = item('item-a').querySelector('.nav-treeview') as HTMLElement
    submenu.dispatchEvent(new MouseEvent('click', { bubbles: true }))

    expect(item('item-a').classList.contains('menu-open')).toBe(true)
  })

  it('data-api: clicking a toggle link works via delegation and reads root config', () => {
    const link = item('item-a').querySelector(':scope > .nav-link') as HTMLElement
    link.dispatchEvent(new MouseEvent('click', { bubbles: true }))

    expect(item('item-a').classList.contains('menu-open')).toBe(true)
    const instance = Treeview.getInstance(item('item-a'))
    expect(instance).not.toBeNull()
    expect(instance?._config.animationSpeed).toBe(SPEED)
  })
})

describe('Treeview load event', () => {
  it('load.lte.treeview bubbles to document for a submenu open on page load', async () => {
    vi.resetModules()
    document.body.innerHTML = `
      <ul class="nav sidebar-menu" data-lte-toggle="treeview">
        <li class="nav-item menu-open" id="open-item">
          <a href="#" class="nav-link"><p>Open</p></a>
          <ul class="nav nav-treeview"><li class="nav-item"><a href="x.html" class="nav-link">X</a></li></ul>
        </li>
      </ul>
    `
    const loaded = vi.fn()
    document.addEventListener('load.lte.treeview', loaded)

    const { initialize } = await import('../../src/ts/util/index')
    await import('../../src/ts/treeview')
    initialize()

    document.removeEventListener('load.lte.treeview', loaded)
    expect(loaded).toHaveBeenCalled()
    expect((loaded.mock.calls[0][0] as Event).target).toBe(document.querySelector('#open-item'))
    document.body.replaceChildren()
  })
})
