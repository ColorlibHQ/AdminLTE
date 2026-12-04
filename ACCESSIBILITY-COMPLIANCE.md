# AdminLTE Accessibility Statement

## Overview

AdminLTE 5 is built with accessibility in mind and aims for **WCAG 2.1 AA** conformance. This document describes honestly what is implemented today, what is partially implemented, and what is still on the roadmap — so you know exactly what you get and what your application still needs to provide.

> **Important:** a template can only ever be a starting point. Accessible markup in the demo pages does not make your application compliant — you remain responsible for testing the pages you build.

## ✅ Implemented

### Markup (demo pages)

- Semantic landmark structure on the app shell (`<nav>`, `<main>`, `<aside>`, `<footer>`) — non-list `.nav` containers receive `role="navigation"` automatically (#6038)
- Exactly one `<h1>` per page (the page title in the content header)
- Breadcrumbs wrapped in `<nav aria-label="breadcrumb">` with `aria-current="page"`
- `aria-label` on all icon-only controls (card tools, topbar toggles, sidebar toggle)
- Form inputs associated with `<label>` elements (visually hidden where the design is placeholder-driven, floating labels on the v2 auth pages)
- Table headers with `scope` attributes
- `lang="en"` declared, descriptive page titles, `meta name="color-scheme"`

### Behavior (`accessibility.ts` and components)

- **Live region announcements** (WCAG 4.1.3) — a single polite `#live-region`, with a public `announce()` API; alerts inserted into the DOM are announced automatically
- **Skip links** to main content and navigation, injected once and reused across Turbo navigations (WCAG 2.4.1)
- **Treeview state exposure** — sidebar submenu toggles carry `aria-expanded`, kept in sync by the Treeview component
- **Dialogs and drawers** — Bootstrap 6 builds both on the native `<dialog>` element, so the browser moves focus in, keeps it inside and returns it to the trigger on close. AdminLTE adds nothing on top
- **Menu focus** — a menu opened from the keyboard moves focus to its first enabled item
- **Escape** closes an open menu wherever focus is; an open dialog keeps its own Escape handling
- **Arrow-key navigation** (with Home and End) between the links of a `.nav` or `.navbar-nav`, such as the header and the sidebar menu — only when focus is on one of them; never intercepts keys inside inputs, textareas, selects, contenteditable elements or Bootstrap's own menus
- **Reduced motion** — `prefers-reduced-motion` disables smooth scrolling and shortens animations; Bootstrap 6's `forced-colors` styles are kept
- **Theme-flash prevention** and dark mode via Bootstrap color modes, respecting `prefers-color-scheme` (#6043)
- **Form error identification** (WCAG 3.3.1/3.3.2) — validation errors get an `invalid-feedback` node wired via `aria-describedby` (appended to existing descriptions, not replacing them) and are announced assertively; a message the page already provides is used instead of a second one
- **Automated checks** — axe runs against every built page (`npm run test-a11y`, and in CI); a serious or critical violation fails the check

### Explicit non-goals

- **No global focus wrapping.** Focus is deliberately *not* trapped at the page edges — wrapping Tab at the document boundary would itself violate WCAG 2.1.2 (No Keyboard Trap). Focus is trapped only inside an open modal dialog, and the browser does that.

## ⚠️ Partial / known gaps

These are known, tracked limitations — pull requests welcome:

- **The sidebar tree has no roving tabindex.** Every visible link stays in the Tab order; the arrow keys, Home and End move between them. `aria-expanded` is stamped by JS; static markup without JS does not carry it.
- **Touch target sizes are not enforced globally.** Card tool buttons are smaller than 44×44 px.
- **Color contrast is not guaranteed for every Bootstrap color utility combination** you may compose. The combinations on the demo pages pass axe's contrast check in both colour modes; check your own.
- **Automated checks do not cover everything.** axe finds markup and contrast problems on the demo pages as they load; keyboard flows and screen-reader output are verified manually and are point-in-time.
- **AdminLTE 5 is an alpha on Bootstrap 6.0.0-alpha.2.** Bootstrap's components can still change, and each Bootstrap update needs the checks run again.

## 🔧 JavaScript API

```typescript
import { initAccessibility } from 'admin-lte'

const accessibility = initAccessibility({
  announcements: true,      // live region + automatic alert announcements
  skipLinks: true,          // inject skip links
  focusManagement: true,    // menu focus, Escape handling
  keyboardNavigation: true, // arrow keys in navs
  reducedMotion: true       // respect prefers-reduced-motion
})

accessibility.announce('Data saved successfully', 'polite')
accessibility.focusElement('#error-summary')
accessibility.trapFocus(customDialogElement) // for a dialog that is not a native <dialog>
```

The module is initialized automatically by `adminlte.js`. All document-level listeners are registered against the Turbo lifecycle signal, so Hotwired Turbo navigations neither leak listeners nor duplicate injected nodes.

## 🧪 How to test your pages

- **Automated:** [axe-core](https://github.com/dequelabs/axe-core), [WAVE](https://wave.webaim.org/), Lighthouse accessibility audit
- **Keyboard:** navigate your entire flow with Tab/Shift+Tab/Enter/Escape only; confirm focus is always visible and never trapped
- **Screen readers:** [NVDA](https://www.nvaccess.org/) (Windows, free), VoiceOver (macOS/iOS), JAWS
- **Zoom:** verify layouts at 200% zoom and 320px viewport width
- **Motion:** enable "reduce motion" in your OS and confirm animations calm down

## 🗺️ Roadmap

- Keyboard interaction pattern (roving tabindex) for the sidebar treeview
- `aria-expanded`/`aria-controls` in the static demo markup (not only JS-stamped)
- Audit and document contrast for all shipped color variants
- RTL accessibility review

## 📚 Resources

- [WCAG 2.1 Guidelines](https://www.w3.org/WAI/WCAG21/quickref/)
- [ARIA Authoring Practices Guide](https://www.w3.org/WAI/ARIA/apg/)
- [WebAIM](https://webaim.org/)
