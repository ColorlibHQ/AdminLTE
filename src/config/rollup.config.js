import typescript from '@rollup/plugin-typescript'
import pkg from '../../package.json' with { type: 'json' }

const year = new Date().getFullYear()
const banner = `/*!
 * AdminLTE v${pkg.version} (${pkg.homepage})
 * Copyright 2014-${year} ${pkg.author}
 * Licensed under MIT (https://github.com/ColorlibHQ/AdminLTE/blob/master/LICENSE)
 */`

// ES modules only, like Bootstrap 6: load the file with
// `<script type="module">` or import it from a bundler. There is no UMD build
// and no `adminlte` global.
export default {
  input: 'src/ts/adminlte.ts',
  output: {
    file: 'dist/js/adminlte.js',
    format: 'esm',
    banner
  },
  plugins: [
    typescript({
      tsconfig: './tsconfig.json',
      sourceMap: true
    })
  ]
}
