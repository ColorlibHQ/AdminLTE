import autoprefixer from 'autoprefixer'
import postcssPrefixCustomProperties from 'postcss-prefix-custom-properties'

// Bootstrap 6 writes its custom properties without a prefix in Sass
// (`--card-bg`) and adds `--bs-` in PostCSS. AdminLTE compiles Bootstrap from
// source, so it has to run the same step to produce the `--bs-*` names that
// Bootstrap's own CSS, its documentation and every third-party snippet use.
// AdminLTE's own tokens are written `--lte-*` and are left alone.
const postcssConfig = {
  map: {
    inline: false,
    annotation: true,
    sourcesContent: true
  },
  plugins: [
    postcssPrefixCustomProperties({
      prefix: 'bs-',
      ignore: [/^--bs-/, /^--lte-/]
    }),
    autoprefixer({
      cascade: false
    })
  ]
}

export default postcssConfig
