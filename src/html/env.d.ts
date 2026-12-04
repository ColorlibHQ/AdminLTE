/// <reference types="astro/client" />
import '../../.astro/types.d.ts'

// `switch` is the attribute Bootstrap 6 puts on a checkbox that is drawn as a
// switch (Safari renders it natively). Astro's types do not list it yet.
declare global {
  namespace astroHTML.JSX {
    interface InputHTMLAttributes {
      switch?: boolean
    }
  }
}
