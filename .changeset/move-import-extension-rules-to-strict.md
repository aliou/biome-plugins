---
"@aliou/biome-plugins": minor
---

Move `no-js-import-extension` and `no-ts-import-extension` from the `recommended` preset to the `strict` preset. The `base` config no longer flags imports with file extensions; extend `configs/strict` to keep them enabled.
