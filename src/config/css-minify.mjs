#!/usr/bin/env node

/**
 * Minify dist/css/*.css with Lightning CSS.
 *
 * clean-css, which AdminLTE 4 used, predates `@layer`, `light-dark()`,
 * `color-mix()` and relative colour syntax, and Bootstrap 6 is written in all
 * of them. Bootstrap minifies with Lightning CSS for the same reason.
 */

import { readdir, readFile, writeFile } from 'node:fs/promises'
import path from 'node:path'
import process from 'node:process'
import browserslist from 'browserslist'
import { browserslistToTargets, Features, transform } from 'lightningcss'

const distDir = path.join(process.cwd(), 'dist/css')
const targets = browserslistToTargets(browserslist())

const entries = await readdir(distDir)
const files = entries.filter(file => file.endsWith('.css') && !file.endsWith('.min.css'))

for (const file of files) {
  const inputPath = path.join(distDir, file)
  const outputName = file.replace(/\.css$/, '.min.css')
  const outputPath = path.join(distDir, outputName)

  const code = await readFile(inputPath)
  let inputSourceMap
  try {
    inputSourceMap = await readFile(`${inputPath}.map`, 'utf8')
  } catch {
    // No source map next to the stylesheet: minify without one.
  }

  const result = transform({
    filename: file,
    code,
    minify: true,
    sourceMap: true,
    inputSourceMap,
    targets,
    // Never lower `light-dark()`. Its custom-property polyfill resolves once
    // on :root, which breaks a `data-bs-theme` scoped to part of the page.
    exclude: Features.LightDark
  })

  await writeFile(outputPath, `${result.code.toString()}\n/*# sourceMappingURL=${outputName}.map */\n`)
  if (result.map) {
    await writeFile(`${outputPath}.map`, result.map.toString())
  }

  console.log(`minified ${file} -> ${outputName}`)
}
