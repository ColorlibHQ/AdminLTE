// The demo and documentation menus, as data.
//
// An entry is one of:
//
//   { header: 'Pages' }                         a section heading
//   { label, icon, href: 'widgets/cards' }      a page in src/html/pages
//   { label, icon, url: 'https://…' }           an outside link
//   { label, icon }                             a placeholder link ("#")
//   { label, icon, items: [ … ] }               a submenu
//
// Optional: `note` (small print after the label), `count: true` (a badge with
// the number of items in the submenu) and `dot: 'danger'` (a status dot in
// place of the icon).
//
// A page that is not in `src/html/pages` is left out, along with any submenu
// or heading that ends up empty. Adding or parking a page never needs an edit
// here.

// Every page Astro builds: "index", "widgets/small-box", … Files and folders
// that start with an underscore are not routes.
const pages = new Set(
  Object.keys(import.meta.glob('../html/pages/**/*.astro'))
    .map(file => file.replace('../html/pages/', '').replace(/\.astro$/, ''))
    .filter(file => file.split('/').every(part => !part.startsWith('_')))
)

const prune = items => {
  const kept = []
  for (const item of items) {
    if (item.items) {
      const children = prune(item.items)
      if (children.length > 0) {
        kept.push({ ...item, items: children })
      }
    } else if (item.header || item.href === undefined || pages.has(item.href)) {
      kept.push(item)
    }
  }

  // A heading with nothing left under it goes too.
  return kept.filter((item, index) => !item.header || (kept[index + 1] && !kept[index + 1].header))
}

// "/widgets/small-box.html" -> "widgets/small-box"; the site root is "index".
const currentPage = pathname => pathname.replace(/^\/+/, '').replace(/\/+$/, '').replace(/\.html$/, '') || 'index'

// Whether an entry is the current page or has it somewhere below.
const holdsPage = (item, current) => item.href === current || (item.items ?? []).some(child => holdsPage(child, current))

const demoNav = prune([
  {
    label: 'Dashboard',
    icon: 'bi-speedometer',
    items: [
      { label: 'Dashboard v1', href: 'index' },
      { label: 'Dashboard v2', href: 'index2' },
      { label: 'Dashboard v3', href: 'index3' }
    ]
  },
  { label: 'Starter Page', icon: 'bi-file-earmark', href: 'starter' },
  { label: 'Theme Generate', icon: 'bi-palette', href: 'generate/theme' },
  {
    label: 'Widgets',
    icon: 'bi-box-seam-fill',
    items: [
      { label: 'Small Box', href: 'widgets/small-box' },
      { label: 'Info Box', href: 'widgets/info-box' },
      { label: 'Cards', href: 'widgets/cards' },
      { label: 'Social & Post', href: 'widgets/social' }
    ]
  },
  {
    label: 'Layout Options',
    icon: 'bi-clipboard-fill',
    count: true,
    items: [
      { label: 'Default Sidebar', href: 'layout/unfixed-sidebar' },
      { label: 'Fixed Sidebar', href: 'layout/fixed-sidebar' },
      { label: 'Fixed Header', href: 'layout/fixed-header' },
      { label: 'Fixed Footer', href: 'layout/fixed-footer' },
      { label: 'Fixed Complete', href: 'layout/fixed-complete' },
      { label: 'Layout', note: '+ Custom Area', href: 'layout/layout-custom-area' },
      { label: 'Sidebar Mini', href: 'layout/sidebar-mini' },
      { label: 'Sidebar Mini', note: '+ Collapsed', href: 'layout/collapsed-sidebar' },
      { label: 'Sidebar Mini', note: '+ Collapsed + No Hover', href: 'layout/collapsed-sidebar-without-hover' },
      { label: 'Sidebar Mini', note: '+ Logo Switch', href: 'layout/logo-switch' },
      { label: 'Top Nav', note: '+ No Sidebar', href: 'layout/top-nav' },
      { label: 'Layout RTL', href: 'layout/layout-rtl' }
    ]
  },
  {
    label: 'UI Elements',
    icon: 'bi-tree-fill',
    items: [
      { label: 'General', href: 'UI/general' },
      { label: 'Buttons', href: 'UI/buttons' },
      { label: 'Overlays', href: 'UI/overlays' },
      { label: 'Navigation', href: 'UI/navigation' },
      { label: 'Icons', href: 'UI/icons' },
      { label: 'Timeline', href: 'UI/timeline' },
      { label: 'Ribbons', href: 'UI/ribbons' },
      { label: 'Colors', href: 'UI/colors' }
    ]
  },
  {
    label: 'Mailbox',
    icon: 'bi-envelope',
    items: [
      { label: 'Inbox', href: 'mailbox/inbox' },
      { label: 'Read Message', href: 'mailbox/read' },
      { label: 'Compose', href: 'mailbox/compose' }
    ]
  },
  {
    label: 'Forms',
    icon: 'bi-pencil-square',
    items: [
      { label: 'Elements', href: 'forms/elements' },
      { label: 'Layout', href: 'forms/layout' },
      { label: 'Validation', href: 'forms/validation' },
      { label: 'Wizard', href: 'forms/wizard' },
      { label: 'Advanced Elements', href: 'forms/advanced' },
      { label: 'Editors', href: 'forms/editors' }
    ]
  },
  {
    label: 'Tables',
    icon: 'bi-table',
    items: [
      { label: 'Simple Tables', href: 'tables/simple' },
      { label: 'Data Tables', href: 'tables/data' }
    ]
  },
  {
    label: 'Charts',
    icon: 'bi-graph-up',
    items: [
      { label: 'Chart.js', href: 'charts/chartjs' }
    ]
  },
  { header: 'Pages' },
  {
    label: 'Pages',
    icon: 'bi-file-earmark-text',
    items: [
      { label: 'Profile', href: 'pages/profile' },
      { label: 'Settings', href: 'pages/settings' },
      { label: 'Invoice', href: 'pages/invoice' },
      { label: 'Calendar', href: 'pages/calendar' },
      { label: 'Kanban', href: 'pages/kanban' },
      { label: 'Chat', href: 'pages/chat' },
      { label: 'File Manager', href: 'pages/file-manager' },
      { label: 'Projects', href: 'pages/projects' },
      { label: 'Gallery', href: 'pages/gallery' },
      { label: 'Search Results', href: 'pages/search-results' },
      { label: 'Pricing', href: 'pages/pricing' },
      { label: 'FAQ', href: 'pages/faq' },
      {
        label: 'Error',
        items: [
          { label: '404', href: 'pages/404' },
          { label: '500', href: 'pages/500' },
          { label: 'Maintenance', href: 'pages/maintenance' }
        ]
      }
    ]
  },
  { label: 'Users', icon: 'bi-people', href: 'users' },
  { header: 'Examples' },
  {
    label: 'Auth',
    icon: 'bi-box-arrow-in-right',
    items: [
      {
        label: 'Version 1',
        items: [
          { label: 'Login', href: 'examples/login' },
          { label: 'Register', href: 'examples/register' },
          { label: 'Forgot Password', href: 'examples/forgot-password' },
          { label: 'Reset Password', href: 'examples/reset-password' },
          { label: 'Two-step Verification', href: 'examples/two-step-verification' }
        ]
      },
      {
        label: 'Version 2',
        items: [
          { label: 'Login', href: 'examples/login-v2' },
          { label: 'Register', href: 'examples/register-v2' }
        ]
      },
      { label: 'Lockscreen', href: 'examples/lockscreen' }
    ]
  },
  { header: 'Multi level example' },
  { label: 'Level 1', icon: 'bi-layers' },
  {
    label: 'Level 1',
    icon: 'bi-layers',
    items: [
      { label: 'Level 2' },
      {
        label: 'Level 2',
        items: [
          { label: 'Level 3' },
          { label: 'Level 3' },
          { label: 'Level 3' }
        ]
      },
      { label: 'Level 2' }
    ]
  },
  { label: 'Level 1', icon: 'bi-layers' },
  { header: 'Labels' },
  { label: 'Important', dot: 'danger' },
  { label: 'Warning', dot: 'warning' },
  { label: 'Informational', dot: 'info' }
])

const docsNav = prune([
  { header: 'Start here' },
  { label: 'Installation', icon: 'bi-download', href: 'docs/introduction' },
  { label: 'Getting Started', icon: 'bi-rocket-takeoff', href: 'docs/getting-started' },
  { label: 'Migration from v4', icon: 'bi-arrow-up-right-square', href: 'docs/migration' },
  { header: 'Foundations' },
  { label: 'Layout', icon: 'bi-grip-horizontal', href: 'docs/layout' },
  { label: 'Layout Blueprint', icon: 'bi-diagram-3', href: 'docs/layout-blueprint' },
  { label: 'Customization', icon: 'bi-palette', href: 'docs/customization' },
  { label: 'Color Mode', icon: 'bi-star-half', href: 'docs/color-mode' },
  { label: 'Colors', icon: 'bi-palette', href: 'docs/colors' },
  { label: 'RTL Support', icon: 'bi-text-paragraph', href: 'docs/rtl' },
  { header: 'Building' },
  { label: 'Recipes', icon: 'bi-clipboard-check', href: 'docs/recipes' },
  {
    label: 'Components',
    icon: 'bi-ui-checks-grid',
    items: [
      { label: 'Main Header', href: 'docs/components/main-header' },
      { label: 'Main Sidebar', href: 'docs/components/main-sidebar' },
      { label: 'Card', href: 'docs/components/card' },
      { label: 'Miscellaneous', href: 'docs/components/miscellaneous' }
    ]
  },
  {
    label: 'JavaScript Plugins',
    icon: 'bi-filetype-js',
    items: [
      { label: 'Overview', href: 'docs/javascript/plugins-overview' },
      { label: 'Layout', href: 'docs/javascript/layout' },
      { label: 'PushMenu', href: 'docs/javascript/pushmenu' },
      { label: 'Treeview', href: 'docs/javascript/treeview' },
      { label: 'Card Widget', href: 'docs/javascript/card-widget' },
      { label: 'Direct Chat', href: 'docs/javascript/direct-chat' },
      { label: 'Fullscreen', href: 'docs/javascript/fullscreen' },
      { label: 'Sidebar Search', href: 'docs/javascript/sidebar-search' },
      { label: 'Accessibility', href: 'docs/javascript/accessibility' }
    ]
  },
  { label: 'Integrations', icon: 'bi-puzzle', href: 'docs/integrations' },
  { header: 'Shipping' },
  { label: 'Deployment', icon: 'bi-cloud-upload', href: 'docs/deployment' },
  { label: 'Browser Support', icon: 'bi-browser-chrome', href: 'docs/browser-support' },
  { header: 'Resources' },
  { label: 'FAQ', icon: 'bi-question-circle', href: 'docs/faq' },
  { label: 'Contributing', icon: 'bi-people', href: 'docs/how-to-contribute' },
  { label: 'License', icon: 'bi-patch-check', href: 'docs/license' },
  { label: 'GitHub', icon: 'bi-github', url: 'https://github.com/ColorlibHQ/AdminLTE' }
])

export { currentPage, demoNav, docsNav, holdsPage, pages }
