import { globSync } from 'node:fs'
import { readFileSync, writeFileSync } from 'node:fs'
import pkg from '../../package.json' with { type: 'json' }

// Keep the hardcoded version in the source banners in sync with package.json.
// Runs automatically via the "version" npm lifecycle script (see package.json),
// so `npm version X.Y.Z` stamps the new version before the release is built.
// The JS dist banner is generated from pkg.version at build time by Rollup,
// but the SCSS/TS source banners are literals, so they are synced here instead.
const banners = [
  'src/scss/adminlte.scss',
  'src/scss/adminlte-docs.scss',
  'src/scss/adminlte-select2.scss',
  'src/scss/adminlte-colors.scss',
  'src/scss/adminlte-colors-v3.scss',
  'src/ts/adminlte.ts'
]

const versionRegex = /AdminLTE v\d+\.\d+\.\d+(?:-[\w.]+)?/

for (const file of banners) {
  try {
    const contents = readFileSync(file, 'utf8')

    if (!versionRegex.test(contents)) {
      console.warn(`sync-version: no version banner found in ${file}, skipping`)
      continue
    }

    const updated = contents.replace(versionRegex, `AdminLTE v${pkg.version}`)

    if (updated === contents) {
      console.log(`sync-version: ${file} already at v${pkg.version}`)
      continue
    }

    writeFileSync(file, updated)
    console.log(`sync-version: ${file} -> v${pkg.version}`)
  } catch (error) {
    console.error(`sync-version: failed to update ${file}`, error)
    process.exitCode = 1
  }
}

// The docs' copy-paste snippets pin an exact version, which is the right advice
// but goes stale the moment it is typed: they still said 4.0.0 ten releases
// later. Stamp every such pin from package.json. A floating `admin-lte@4` (or
// Composer's `^4`) is left alone: that one is deliberate and never goes stale.
const SEMVER = String.raw`\d+\.\d+\.\d+(?:-[\w.]+)?`
const docsPins = [
  // CDN and npm install snippets: admin-lte@4.10.5
  { pattern: new RegExp(`(admin-lte@)${SEMVER}`, 'g'), label: 'install snippets' },
  // Cache-busting query strings: adminlte.min.css?v=4.10.5
  { pattern: new RegExp(String.raw`(adminlte(?:\.min)?\.(?:css|js)\?v=)${SEMVER}`, 'g'), label: '?v= query strings' },
  // Service-worker precache entries next to an adminlte asset: revision: "4.10.5"
  { pattern: new RegExp(String.raw`(adminlte\.min\.(?:css|js)", revision: ")${SEMVER}`, 'g'), label: 'precache revisions' },
  // The footer in the layout blueprint: >Version 4.10.5<
  { pattern: new RegExp(`(>Version )${SEMVER}(?=<)`, 'g'), label: 'footer version' }
]

const docsFiles = globSync('src/html/components/docs/*.mdx').toSorted((a, b) => a.localeCompare(b))

for (const file of docsFiles) {
  try {
    const contents = readFileSync(file, 'utf8')
    let updated = contents
    const changed = []

    for (const { pattern, label } of docsPins) {
      const next = updated.replaceAll(pattern, `$1${pkg.version}`)

      if (next !== updated) {
        changed.push(label)
        updated = next
      }
    }

    if (updated === contents) {
      continue
    }

    writeFileSync(file, updated)
    console.log(`sync-version: ${file} ${changed.join(', ')} -> v${pkg.version}`)
  } catch (error) {
    console.error(`sync-version: failed to update ${file}`, error)
    process.exitCode = 1
  }
}
