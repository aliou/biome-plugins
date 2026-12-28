---
"@aliou/biome-plugins": minor
---

Add unsafe fixes to three rules: `no-reflect-apply` rewrites to `fn.apply(thisArg, args)`, `no-reflect-get` rewrites to `obj[key]`, and `no-left-border-accent` removes the flagged declaration. Apply with `biome lint --write --unsafe`. Raise the Biome peer dependency floor to 2.6.4 and update the changelog formatting.
