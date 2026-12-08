/**
 * AdminLTE Accessibility Module
 * WCAG 2.1 AA Compliance Features
 */

import { getLifecycleSignal } from './util/index'

export interface AccessibilityConfig {
  announcements: boolean
  skipLinks: boolean
  focusManagement: boolean
  keyboardNavigation: boolean
  reducedMotion: boolean
}

export class AccessibilityManager {
  private config: AccessibilityConfig
  private liveRegion: HTMLElement | null = null
  // Listeners bound to `document` survive Turbo's <body> swap, so they are
  // registered with this signal and torn down before the next re-init.
  private readonly signal: AbortSignal = getLifecycleSignal()

  constructor(config: Partial<AccessibilityConfig> = {}) {
    this.config = {
      announcements: true,
      skipLinks: true,
      focusManagement: true,
      keyboardNavigation: true,
      reducedMotion: true,
      ...config
    }

    this.init()
  }

  private init(): void {
    if (this.config.announcements) {
      this.createLiveRegion()
    }

    if (this.config.skipLinks) {
      this.addSkipLinks()
    }

    if (this.config.focusManagement) {
      this.initFocusManagement()
    }

    if (this.config.keyboardNavigation) {
      this.initKeyboardNavigation()
    }

    if (this.config.reducedMotion) {
      this.respectReducedMotion()
    }

    this.initErrorAnnouncements()
    this.initTableAccessibility()
    this.initFormAccessibility()
  }

  // WCAG 4.1.3: Status Messages
  private createLiveRegion(): void {
    if (this.liveRegion) return

    // Adopt an existing region instead of appending a duplicate: Turbo caches
    // the <body> including JS-injected nodes, so a region created before a
    // navigation is restored along with the snapshot.
    const existingRegion = document.getElementById('live-region')
    if (existingRegion) {
      this.liveRegion = existingRegion
      return
    }

    this.liveRegion = document.createElement('div')
    this.liveRegion.id = 'live-region'
    this.liveRegion.className = 'live-region'
    this.liveRegion.setAttribute('aria-live', 'polite')
    this.liveRegion.setAttribute('aria-atomic', 'true')
    this.liveRegion.setAttribute('role', 'status')

    document.body.append(this.liveRegion)
  }

  // WCAG 2.4.1: Bypass Blocks
  private addSkipLinks(): void {
    // Targets first: a link is offered only for a target the page has. A
    // sign-in page has no navigation, and "Skip to navigation" there would
    // be a link that goes nowhere.
    const targets = this.ensureSkipTargets()

    // Same Turbo snapshot concern as createLiveRegion: skip links restored
    // with a cached <body> must not be injected a second time.
    if (document.querySelector('.skip-links')) {
      return
    }

    const labels: Array<[string, string]> = [
      ['main', 'Skip to main content'],
      ['navigation', 'Skip to navigation']
    ]

    const skipLinksContainer = document.createElement('div')
    skipLinksContainer.className = 'skip-links'

    for (const [name, label] of labels) {
      const targetId = targets.get(name)

      if (!targetId) {
        continue
      }

      const skipLink = document.createElement('a')
      skipLink.href = `#${targetId}`
      skipLink.className = 'skip-link'
      skipLink.textContent = label
      skipLinksContainer.append(skipLink)
    }

    if (skipLinksContainer.childElementCount === 0) {
      return
    }

    document.body.insertBefore(skipLinksContainer, document.body.firstChild)
  }

  // Finds the element each skip link goes to, makes it focusable, and returns
  // the id to link to. A target that already has an id of its own keeps it.
  private ensureSkipTargets(): Map<string, string> {
    // An element the page already gave the id to always wins. This used to be
    // one querySelector over `#navigation, nav, [role="navigation"]`, but a
    // selector list returns the first match in *document order* rather than
    // the first selector that matched — so a page whose sidebar menu carried
    // `id="navigation"` had the id stamped a second time onto the header
    // <nav> that precedes it, leaving a duplicate id and pointing both the
    // skip link and any `#navigation` lookup at the wrong element.
    const targets: Array<[string, string]> = [
      ['main', 'main, [role="main"]'],
      ['navigation', 'nav, [role="navigation"]']
    ]
    const found = new Map<string, string>()

    for (const [id, fallbackSelector] of targets) {
      const target = document.getElementById(id) ?? document.querySelector(fallbackSelector)

      if (!target) {
        continue
      }

      if (!target.id) {
        target.id = id
      }

      if (!target.hasAttribute('tabindex')) {
        target.setAttribute('tabindex', '-1')
      }

      found.set(id, target.id)
    }

    return found
  }

  // WCAG 2.4.3: Focus Order & 2.4.7: Focus Visible
  private initFocusManagement(): void {
    // Note: focus must never be wrapped at the document edges — trapping Tab
    // inside the page prevents keyboard users from reaching browser chrome
    // and is itself a WCAG 2.1.2 (No Keyboard Trap) failure. Focus trapping
    // is only legitimate inside an open modal dialog, and the browser does
    // that itself for the native <dialog> Bootstrap 6 uses.
    document.addEventListener('keydown', (event) => {
      if (event.key === 'Escape') {
        this.handleEscapeKey(event)
      }
    }, { signal: this.signal })

    // Dialogs need nothing here: a native <dialog> moves focus in when it
    // opens and back to the trigger when it closes.
    this.initMenuFocusManagement()
  }

  private handleEscapeKey(event: KeyboardEvent): void {
    // An open dialog owns Escape: the browser closes it, and Bootstrap decides
    // whether a static one may close at all.
    if (document.querySelector('dialog[open]')) {
      return
    }

    // Bootstrap's Menu closes on Escape while focus is on its toggle or
    // inside it. This covers the rest of the page: Escape closes an open menu
    // wherever focus happens to be.
    const target = event.target instanceof Element ? event.target : null
    if (target?.closest('.menu, [data-bs-toggle="menu"]')) {
      return
    }

    if (document.querySelector('.menu.show')) {
      const toggleButton = document.querySelector<HTMLElement>('[data-bs-toggle="menu"][aria-expanded="true"]')
      toggleButton?.click()
      event.preventDefault()
    }
  }

  // WCAG 2.1.1: Keyboard Access
  private initKeyboardNavigation(): void {
    // Add keyboard support for custom components
    document.addEventListener('keydown', (event) => {
      const target = event.target as HTMLElement

      // Never intercept keys inside editable controls: arrow keys must keep
      // moving the caret in e.g. a navbar search input.
      if (target.matches('input, textarea, select, [contenteditable], [contenteditable] *')) {
        return
      }

      // Arrow keys move between the links of a nav. Bootstrap's Menu handles
      // its own items, so an open `.menu` is left to it.
      if (target.closest('.nav, .navbar-nav') && !target.closest('.menu')) {
        this.handleMenuNavigation(event)
      }

      // Handle Enter and Space for custom buttons
      if ((event.key === 'Enter' || event.key === ' ') && target.hasAttribute('role') && target.getAttribute('role') === 'button' && !target.matches('button, input[type="button"], input[type="submit"]')) {
        event.preventDefault()
        target.click()
      }
    }, { signal: this.signal })
  }

  private handleMenuNavigation(event: KeyboardEvent): void {
    if (!['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.key)) {
      return
    }

    const currentElement = event.target as HTMLElement
    const menuItems = (Array.from(currentElement.closest('.nav, .navbar-nav')?.querySelectorAll('a, button') || []) as HTMLElement[])
      // Skip items hidden inside collapsed submenus or closed menus.
      .filter(item => item.offsetParent !== null)
    const currentIndex = menuItems.indexOf(currentElement)

    // Only take over navigation when focus is actually on a menu item;
    // otherwise stealing the arrow keys would yank focus out of unrelated
    // controls that merely sit inside a nav container.
    if (currentIndex === -1) {
      return
    }

    let nextIndex: number
    
    switch (event.key) {
      case 'ArrowDown':
      case 'ArrowRight': {
        nextIndex = currentIndex < menuItems.length - 1 ? currentIndex + 1 : 0
        break
      }
      case 'ArrowUp':
      case 'ArrowLeft': {
        nextIndex = currentIndex > 0 ? currentIndex - 1 : menuItems.length - 1
        break
      }
      case 'Home': {
        nextIndex = 0
        break
      }
      case 'End': {
        nextIndex = menuItems.length - 1
        break
      }
      default: {
        return
      }
    }
    
    event.preventDefault()
    menuItems[nextIndex]?.focus()
  }

  // WCAG 2.3.3: Animation from Interactions
  private respectReducedMotion(): void {
    const prefersReducedMotion = globalThis.matchMedia('(prefers-reduced-motion: reduce)').matches
    
    if (prefersReducedMotion) {
      document.body.classList.add('reduce-motion')
      
      // Disable smooth scrolling
      document.documentElement.style.scrollBehavior = 'auto'
      
      // Reduce animation duration. The <head> survives Turbo navigations, so
      // only inject the override stylesheet once to avoid stacking duplicates.
      if (!document.getElementById('adminlte-reduce-motion')) {
        const style = document.createElement('style')
        style.id = 'adminlte-reduce-motion'
        style.textContent = `
          *, *::before, *::after {
            animation-duration: 0.01ms !important;
            animation-iteration-count: 1 !important;
            transition-duration: 0.01ms !important;
          }
        `
        document.head.append(style)
      }
    }
  }

  // WCAG 3.3.1: Error Identification
  private initErrorAnnouncements(): void {
    const observer = new MutationObserver((mutations) => {
      mutations.forEach((mutation) => {
        mutation.addedNodes.forEach((node) => {
          if (node.nodeType === Node.ELEMENT_NODE) {
            const element = node as Element
            
            // Check for error messages. A Bootstrap 6 alert takes its colour
            // from a theme class.
            if (element.matches('.alert.theme-danger, .invalid-feedback, .error')) {
              this.announce(element.textContent || 'Error occurred', 'assertive')
            }
            
            // Check for success messages
            if (element.matches('.alert.theme-success, .success')) {
              this.announce(element.textContent || 'Success', 'polite')
            }
          }
        })
      })
    })

    observer.observe(document.body, {
      childList: true,
      subtree: true
    })

    // Stop observing the old <body> before Turbo swaps in a new one.
    this.signal.addEventListener('abort', () => {
      observer.disconnect()
    }, { once: true })
  }

  // WCAG 1.3.1: Info and Relationships
  private initTableAccessibility(): void {
    document.querySelectorAll('table').forEach((table) => {
      // Add table role if missing
      if (!table.hasAttribute('role')) {
        table.setAttribute('role', 'table')
      }

      // Ensure headers have proper scope
      table.querySelectorAll('th').forEach((th) => {
        if (!th.hasAttribute('scope')) {
          const isInThead = th.closest('thead')
          const isFirstColumn = th.cellIndex === 0
          
          if (isInThead) {
            th.setAttribute('scope', 'col')
          } else if (isFirstColumn) {
            th.setAttribute('scope', 'row')
          }
        }
      })

      // Add caption if missing but title exists
      if (!table.querySelector('caption') && table.hasAttribute('title')) {
        const caption = document.createElement('caption')
        caption.textContent = table.getAttribute('title') || ''
        table.insertBefore(caption, table.firstChild)
      }
    })
  }

  // WCAG 3.3.2: Labels or Instructions
  private initFormAccessibility(): void {
    // Map each control to its labels in one pass over the <label>s. Reading
    // `input.labels` per field makes the browser rescan the document for every
    // control, which is quadratic and froze pages with thousands of inputs
    // (#6174). `label.control` resolves both `for=` and wrapping labels, so the
    // result matches `labels`.
    const labelsByControl = new Map<Element, HTMLLabelElement[]>()
    document.querySelectorAll('label').forEach((label) => {
      const { control } = label
      if (!control) {
        return
      }

      const controlLabels = labelsByControl.get(control)
      if (controlLabels) {
        controlLabels.push(label)
      } else {
        labelsByControl.set(control, [label])
      }
    })

    document.querySelectorAll('input, select, textarea').forEach((input) => {
      const htmlInput = input as HTMLInputElement
      const labels = labelsByControl.get(htmlInput) ?? []

      // Ensure all inputs have labels
      if (!labels.length && !htmlInput.hasAttribute('aria-label') && !htmlInput.hasAttribute('aria-labelledby')) {
        const placeholder = htmlInput.getAttribute('placeholder')
        if (placeholder) {
          htmlInput.setAttribute('aria-label', placeholder)
        }
      }

      // Add required indicators
      if (htmlInput.hasAttribute('required')) {
        const label = labels[0]
        if (label && !label.querySelector('.required-indicator')) {
          const indicator = document.createElement('span')
          indicator.className = 'required-indicator sr-only'
          indicator.textContent = ' (required)'
          label.append(indicator)
        }
      }

      // Handle invalid state unless the element explicitly opts out via the
      // 'disable-adminlte-validations' class. Registered with the lifecycle
      // signal: this runs once per cycle, and under a framework that
      // re-initialises against a persistent <body> (initialize()) the inputs
      // survive the cycle — an unsignalled listener would stack one handler
      // per re-init on every field.
      if (!htmlInput.classList.contains('disable-adminlte-validations')) {
        htmlInput.addEventListener('invalid', () => {
          this.handleFormError(htmlInput)
        }, { signal: this.signal })

        // Clear the error state this module set once the value is valid
        // again, so a corrected field doesn't stay red until a reload.
        const clear = () => {
          if (htmlInput.validity?.valid) {
            this.clearFormError(htmlInput)
          }
        }

        htmlInput.addEventListener('input', clear, { signal: this.signal })
        htmlInput.addEventListener('change', clear, { signal: this.signal })
      }
    })
  }

  // The element Bootstrap 6 wraps around a control, if there is one. A
  // message goes after the wrapper, never inside it.
  private findFieldWrapper(input: HTMLInputElement): Element | null {
    return input.closest('.input-group, .form-adorn, .form-floating, .switch, .combobox-control, .form-range')
  }

  // A message the page already provides for this field: a Bootstrap
  // `.invalid-feedback` / `.invalid-tooltip` beside it, beside its wrapper or
  // anywhere in its `.form-field`, or one it points to via aria-describedby.
  private findOwnFeedback(input: HTMLInputElement, generatedId: string): HTMLElement | null {
    const isFeedback = (element: Element | null): element is HTMLElement =>
      element instanceof HTMLElement &&
      element.id !== generatedId &&
      element.matches('.invalid-feedback, .invalid-tooltip')

    const describedIds = (input.getAttribute('aria-describedby') || '').split(/\s+/)
    for (const id of describedIds) {
      const described = id ? document.getElementById(id) : null
      if (isFeedback(described)) {
        return described
      }
    }

    const containers = [input.parentElement, this.findFieldWrapper(input)?.parentElement]
    for (const container of containers) {
      const children = container ? Array.from(container.children) : []
      const feedback = children.find(child => isFeedback(child))
      if (feedback) {
        return feedback as HTMLElement
      }
    }

    const inField = input.closest('.form-field')?.querySelector('.invalid-feedback, .invalid-tooltip') ?? null

    return isFeedback(inField) ? inField : null
  }

  private clearFormError(input: HTMLInputElement): void {
    // Remove only what this module added: `.is-invalid` the page set itself
    // (e.g. a server-side error) stays until the page clears it.
    if (input.dataset.lteInvalid !== undefined) {
      delete input.dataset.lteInvalid
      input.classList.remove('is-invalid')
    }

    const errorId = `${input.id || input.name}-error`
    const errorElement = document.getElementById(errorId)
    if (!errorElement) {
      return
    }

    errorElement.textContent = ''

    const describedBy = (input.getAttribute('aria-describedby') || '')
      .split(/\s+/)
      .filter(id => id && id !== errorId)
    input.setAttribute('aria-describedby', describedBy.join(' '))
    if (describedBy.length === 0) {
      input.removeAttribute('aria-describedby')
    }
  }

  private handleFormError(input: HTMLInputElement): void {
    // Inputs lacking both an id and a name would otherwise collide on a
    // single "-error" id. Assign a stable generated id once and persist it on
    // the element so repeated `invalid` events reuse the same error node
    // instead of appending a new orphaned one each time.
    if (!input.id && !input.name) {
      input.id = accessibilityUtils.generateId('field')
    }

    const errorId = `${input.id || input.name}-error`

    // Only mark the field and announce when the page already has its own
    // message for it; appending a second, generated one would show both.
    const ownFeedback = this.findOwnFeedback(input, errorId)
    if (ownFeedback) {
      // Only take ownership of a class the page hadn't set itself (e.g. a
      // server-side error), so clearing it later can't remove the page's state.
      if (!input.classList.contains('is-invalid')) {
        input.dataset.lteInvalid = ''
        input.classList.add('is-invalid')
      }

      const message = ownFeedback.textContent?.trim() || input.validationMessage
      this.announce(`Error in ${input.labels?.[0]?.textContent || input.name}: ${message}`, 'assertive')
      return
    }

    let errorElement = document.getElementById(errorId)

    if (!errorElement) {
      errorElement = document.createElement('div')
      errorElement.id = errorId
      errorElement.className = 'invalid-feedback'
      errorElement.setAttribute('role', 'alert')

      // Append the message as the last child of the parent, or of the
      // wrapper's parent when the control has one. Bootstrap 6 shows a
      // message that follows the control or its wrapper, and a message
      // inside an input group, a switch or an adorned control would break
      // its layout.
      const host = this.findFieldWrapper(input)?.parentNode ?? input.parentNode
      host?.append(errorElement)
    }
    
    errorElement.textContent = input.validationMessage
    // Append to any existing aria-describedby (e.g. help text) instead of
    // clobbering it.
    const describedBy = (input.getAttribute('aria-describedby') || '').split(/\s+/).filter(Boolean)
    if (!describedBy.includes(errorId)) {
      describedBy.push(errorId)
    }

    input.setAttribute('aria-describedby', describedBy.join(' '))
    if (!input.classList.contains('is-invalid')) {
      input.dataset.lteInvalid = ''
      input.classList.add('is-invalid')
    }

    this.announce(`Error in ${input.labels?.[0]?.textContent || input.name}: ${input.validationMessage}`, 'assertive')
  }

  // Menu focus management
  // When a menu is opened from the keyboard (Enter or Space on its toggle),
  // move focus to its first item, as the WAI-ARIA menu button pattern expects.
  // Pointer opens leave focus on the toggle, like Bootstrap does.
  private initMenuFocusManagement(): void {
    let openedByKeyboard = false

    document.addEventListener('keydown', (event) => {
      openedByKeyboard = (event.key === 'Enter' || event.key === ' ') &&
        event.target instanceof Element &&
        event.target.closest('[data-bs-toggle="menu"]') !== null
    }, { capture: true, signal: this.signal })

    document.addEventListener('pointerdown', () => {
      openedByKeyboard = false
    }, { capture: true, signal: this.signal })

    document.addEventListener('shown.bs.menu', (event) => {
      if (!openedByKeyboard) {
        return
      }

      openedByKeyboard = false

      // Bootstrap fires `shown.bs.menu` on the toggle, and the menu is its
      // sibling (or sits elsewhere in the same parent), never its child.
      const toggle = event.target as HTMLElement
      const menu = (toggle.nextElementSibling?.matches('.menu') ? toggle.nextElementSibling : null) ??
        toggle.parentElement?.querySelector(':scope > .menu')

      if (!menu || menu.contains(document.activeElement)) {
        return
      }

      const items = Array.from(menu.querySelectorAll<HTMLElement>('.menu-item, a[href], button, input, select, textarea'))
      const firstItem = items.find(item =>
        !item.matches(':disabled, .disabled, [aria-disabled="true"]') && item.getClientRects().length > 0
      )

      firstItem?.focus()
    }, { signal: this.signal })
  }

  // Public API methods
  public announce(message: string, priority: 'polite' | 'assertive' = 'polite'): void {
    if (!this.liveRegion) {
      this.createLiveRegion()
    }
    
    if (this.liveRegion) {
      this.liveRegion.setAttribute('aria-live', priority)
      this.liveRegion.textContent = message
      
      // Clear after announcement
      setTimeout(() => {
        if (this.liveRegion) {
          this.liveRegion.textContent = ''
        }
      }, 1000)
    }
  }

  public focusElement(selector: string): void {
    const element = document.querySelector(selector) as HTMLElement
    if (element) {
      element.focus()
      
      // Ensure element is visible
      element.scrollIntoView({ behavior: 'smooth', block: 'center' })
    }
  }

  public trapFocus(container: HTMLElement): void {
    const focusableElements = container.querySelectorAll(
      'button, [href], input, select, textarea, [tabindex]:not([tabindex="-1"])'
    ) as NodeListOf<HTMLElement>
    
    const focusableArray = Array.from(focusableElements)
    const firstElement = focusableArray[0]
    const lastElement = focusableArray.at(-1)
    
    container.addEventListener('keydown', (event) => {
      if (event.key === 'Tab') {
        if (event.shiftKey) {
          if (document.activeElement === firstElement) {
            lastElement?.focus()
            event.preventDefault()
          }
        } else if (document.activeElement === lastElement) {
          firstElement.focus()
          event.preventDefault()
        }
      }
    }, { signal: this.signal })
  }

  public addLandmarks(): void {
    // Add main landmark if missing
    const main = document.querySelector('main')
    if (!main) {
      const appMain = document.querySelector('.app-main')
      if (appMain) {
        appMain.setAttribute('role', 'main')
        if (!appMain.id) {
          appMain.id = 'main'
        }
      }
    }

    // Add navigation landmarks.
    // Skip <ul>/<ol>: assigning role="navigation" to a list element strips its
    // implicit list semantics, orphaning its <li> children for screen readers
    // and failing Lighthouse's "list items not contained within list parent"
    // audit (#6038). Lists that should be navigation landmarks belong inside a
    // <nav> element, which already provides the landmark and accessible name.
    document.querySelectorAll('.navbar-nav, .nav').forEach((nav, index) => {
      if (nav.tagName === 'UL' || nav.tagName === 'OL') {
        return
      }
      if (!nav.hasAttribute('role')) {
        nav.setAttribute('role', 'navigation')
      }
      if (!nav.hasAttribute('aria-label')) {
        nav.setAttribute('aria-label', `Navigation ${index + 1}`)
      }
    })

    // Add search landmark
    const searchForm = document.querySelector('form[role="search"], .navbar-search')
    if (searchForm && !searchForm.hasAttribute('role')) {
      searchForm.setAttribute('role', 'search')
    }
  }
}

// Initialize accessibility when DOM is ready
export const initAccessibility = (config?: Partial<AccessibilityConfig>): AccessibilityManager => {
  return new AccessibilityManager(config)
}

// Parse a CSS color into RGB channels. Supports rgb()/rgba() strings and
// 3- or 6-digit hex notation; anything else falls back to black.
const parseColorChannels = (color: string): number[] => {
  const hexMatch = /^#([\da-f]{3}|[\da-f]{6})$/i.exec(color.trim())
  if (hexMatch) {
    let hex = hexMatch[1]
    if (hex.length === 3) {
      hex = [...hex].map(character => character + character).join('')
    }

    return [
      Number.parseInt(hex.slice(0, 2), 16),
      Number.parseInt(hex.slice(2, 4), 16),
      Number.parseInt(hex.slice(4, 6), 16)
    ]
  }

  return color.match(/\d+/g)?.map(Number) || [0, 0, 0]
}

// Utility function for luminance calculation
const getLuminance = (color: string): number => {
  const [r, g, b] = parseColorChannels(color).map(c => {
    c = c / 255
    return c <= 0.039_28 ? c / 12.92 : (c + 0.055) ** 2.4 / (1.055 ** 2.4)
  })
  return 0.2126 * r + 0.7152 * g + 0.0722 * b
}

// Export utility functions
export const accessibilityUtils = {
  // WCAG 1.4.3: Contrast checking utility
  checkColorContrast: (foreground: string, background: string): { ratio: number; passes: boolean } => {
    const l1 = getLuminance(foreground)
    const l2 = getLuminance(background)
    const ratio = (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05)
    
    return {
      ratio: Math.round(ratio * 100) / 100,
      passes: ratio >= 4.5
    }
  },

  // Generate unique IDs for accessibility
  generateId: (prefix: string = 'a11y'): string => {
    return `${prefix}-${Math.random().toString(36).slice(2, 11)}`
  },

  // Check if element is focusable
  isFocusable: (element: HTMLElement): boolean => {
    const focusableSelectors = [
      'a[href]',
      'button:not([disabled])',
      'input:not([disabled])',
      'select:not([disabled])',
      'textarea:not([disabled])',
      '[tabindex]:not([tabindex="-1"])',
      '[contenteditable="true"]'
    ]
    
    return focusableSelectors.some(selector => element.matches(selector))
  }
} 