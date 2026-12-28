import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import CardWidget from '../../src/ts/card-widget'

const SPEED = 50

const buildCard = (): HTMLElement => {
  document.body.innerHTML = `
    <div class="card">
      <div class="card-header">
        <button type="button" class="btn btn-tool" data-lte-toggle="card-collapse" aria-label="Collapse card">
          <i class="bi bi-dash-lg"></i>
        </button>
        <button type="button" class="btn btn-tool" data-lte-toggle="card-remove" aria-label="Remove card">
          <i class="bi bi-x-lg"></i>
        </button>
      </div>
      <div class="card-body">Body</div>
      <div class="card-footer">Footer</div>
    </div>
  `
  return document.querySelector('.card') as HTMLElement
}

describe('CardWidget', () => {
  beforeEach(() => {
    vi.useFakeTimers()
  })

  afterEach(() => {
    vi.useRealTimers()
    document.body.replaceChildren()
  })

  it('collapse() marks the card collapsed after the animation and fires collapsed', () => {
    const card = buildCard()
    const widget = new CardWidget(card, { animationSpeed: SPEED })
    const collapsed = vi.fn()
    card.addEventListener('collapsed.lte.card-widget', collapsed)

    widget.collapse()
    expect(card.classList.contains('collapsing-card')).toBe(true)
    expect(collapsed).not.toHaveBeenCalled()

    vi.advanceTimersByTime(SPEED + 10)
    expect(card.classList.contains('collapsed-card')).toBe(true)
    expect(card.classList.contains('collapsing-card')).toBe(false)
    expect(collapsed).toHaveBeenCalledTimes(1)
  })

  it('collapse() folds everything under the header, not only the body and footer', () => {
    const card = buildCard()
    // AdminLTE 5 puts a table or a list group straight in the card.
    card.querySelector('.card-body')?.insertAdjacentHTML('afterend', '<div class="table-responsive">Table</div>')
    const table = card.querySelector('.table-responsive') as HTMLElement
    const header = card.querySelector('.card-header') as HTMLElement

    new CardWidget(card, { animationSpeed: SPEED }).collapse()
    vi.advanceTimersByTime(SPEED + 10)

    expect(table.style.display).toBe('none')
    expect(header.style.display).toBe('')
  })

  it('a cancelable collapse event can veto the action', () => {
    const card = buildCard()
    const widget = new CardWidget(card, { animationSpeed: SPEED })
    card.addEventListener('collapse.lte.card-widget', event => {
      event.preventDefault()
    }, { once: true })

    widget.collapse()
    vi.advanceTimersByTime(SPEED + 10)
    expect(card.classList.contains('collapsed-card')).toBe(false)
  })

  it('toggling during the collapse animation reverses it cleanly', () => {
    const card = buildCard()
    const widget = new CardWidget(card, { animationSpeed: SPEED })

    widget.toggle() // start collapse
    vi.advanceTimersByTime(SPEED / 2)
    widget.toggle() // mid-animation: must expand, not be swallowed
    vi.advanceTimersByTime(SPEED * 2)

    expect(card.classList.contains('collapsed-card')).toBe(false)
    expect(card.classList.contains('collapsing-card')).toBe(false)
    expect(card.classList.contains('expanding-card')).toBe(false)
  })

  it('remove() fires removed, detaches the card and disposes the instance', () => {
    const card = buildCard()
    const widget = new CardWidget(card, { animationSpeed: SPEED })
    const removed = vi.fn()
    document.addEventListener('removed.lte.card-widget', removed, { once: true })

    widget.remove()
    expect(card.isConnected).toBe(true)

    vi.advanceTimersByTime(SPEED + 10)
    expect(card.isConnected).toBe(false)
    expect(removed).toHaveBeenCalledTimes(1)
    expect(CardWidget.getInstance(card)).toBeNull()
  })

  it('a second remove click during the animation does not remove the card twice', () => {
    const card = buildCard()
    const button = card.querySelector('[data-lte-toggle="card-remove"]') as HTMLElement
    const remove = vi.fn()
    const removed = vi.fn()
    document.addEventListener('remove.lte.card-widget', remove)
    card.addEventListener('removed.lte.card-widget', removed)

    button.click()
    vi.advanceTimersByTime(100)
    button.click()
    vi.advanceTimersByTime(1000)
    document.removeEventListener('remove.lte.card-widget', remove)

    expect(card.isConnected).toBe(false)
    expect(remove).toHaveBeenCalledTimes(1)
    expect(removed).toHaveBeenCalledTimes(1)
  })

  it('removing a maximized card gives the page its scrolling back', () => {
    const card = buildCard()
    card.querySelector('.card-header')?.insertAdjacentHTML('beforeend', '<button type="button" class="btn btn-tool" data-lte-toggle="card-maximize" aria-label="Maximize card"></button>')

    ;(card.querySelector('[data-lte-toggle="card-maximize"]') as HTMLElement).click()
    vi.advanceTimersByTime(200)
    expect(document.documentElement.classList.contains('maximized-card')).toBe(true)

    ;(card.querySelector('[data-lte-toggle="card-remove"]') as HTMLElement).click()
    vi.advanceTimersByTime(1000)

    expect(card.isConnected).toBe(false)
    expect(document.documentElement.classList.contains('maximized-card')).toBe(false)
  })

  it('data-api: clicking the tool button (or its icon) works via delegation', () => {
    const card = buildCard()
    const icon = card.querySelector('[data-lte-toggle="card-collapse"] i') as HTMLElement

    icon.dispatchEvent(new MouseEvent('click', { bubbles: true }))
    expect(card.classList.contains('collapsing-card')).toBe(true)

    // The delegated handler created and registered an instance on the card.
    expect(CardWidget.getInstance(card)).not.toBeNull()
  })

  it('a third quick toggle is not cut short by the timer of the first', () => {
    const card = buildCard()
    const widget = new CardWidget(card, { animationSpeed: SPEED })

    widget.toggle()
    vi.advanceTimersByTime(20)
    widget.toggle()
    vi.advanceTimersByTime(20)
    widget.toggle()
    vi.advanceTimersByTime(20) // 60ms after the first, 20ms into the third
    expect(card.classList.contains('collapsed-card')).toBe(false)

    vi.advanceTimersByTime(SPEED)
    expect(card.classList.contains('collapsed-card')).toBe(true)
  })

  it('collapse() and expand() do nothing when the card is already there', () => {
    const card = buildCard()
    const widget = new CardWidget(card, { animationSpeed: SPEED })
    const events = vi.fn()
    card.addEventListener('expand.lte.card-widget', events)
    card.addEventListener('collapse.lte.card-widget', events)

    widget.expand()
    expect(events).not.toHaveBeenCalled()

    widget.collapse()
    vi.advanceTimersByTime(SPEED + 10)
    widget.collapse()
    expect(events).toHaveBeenCalledTimes(1)
  })

  it('reflects the state on its own collapse button, not on a nested card\'s', () => {
    const card = buildCard()
    card.querySelector('.card-body')?.insertAdjacentHTML('beforeend', '<div class="card"><button id="inner" data-lte-toggle="card-collapse" aria-expanded="true"></button></div>')
    const button = card.querySelector('.card-header [data-lte-toggle="card-collapse"]') as HTMLElement
    const widget = new CardWidget(card, { animationSpeed: SPEED })

    widget.collapse()
    expect(button.getAttribute('aria-expanded')).toBe('false')
    expect(card.querySelector('#inner')?.getAttribute('aria-expanded')).toBe('true')

    widget.expand()
    expect(button.getAttribute('aria-expanded')).toBe('true')
  })

  it('getOrCreateInstance reuses the existing instance', () => {
    const card = buildCard()
    const first = CardWidget.getOrCreateInstance(card, { animationSpeed: SPEED })
    const second = CardWidget.getOrCreateInstance(card)

    expect(second).toBe(first)
  })
})
