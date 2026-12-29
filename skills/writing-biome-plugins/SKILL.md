---
name: writing-biome-plugins
description: Writes and debugs Biome plugins in GritQL or TypeScript. Use when creating, editing, testing, or reviewing files under plugins/, choosing a plugin format, matching syntax-tree nodes, reporting diagnostics, adding fixes, traversing tokens or comments, or using the semantic model.
---

# Writing Biome Plugins

Biome plugins can be written in GritQL or TypeScript. Both formats live in `plugins/`, use the same manifest and fixtures, and are loaded by consumers as package rules.

Choose GritQL for a structural pattern that needs little logic. Choose TypeScript for token trivia, comments, file paths, the semantic model, or control flow that a pattern cannot express clearly. TypeScript plugins can inspect JavaScript, TypeScript, JSX, and TSX source files. They can also affect consumer performance, so keep queries narrow and avoid unnecessary traversal.

## TypeScript plugins

Import the runtime API from `@biomejs/runtime/plugin`. Export each rule from a named constant:

```ts
import { ast, defineRule, registerDiagnostic } from "@biomejs/runtime/plugin";

export const noObjectAssign = defineRule({
  query: ast("JS_CALL_EXPRESSION"),
  run(node) {
    const callee = node.callee;
    if (callee?.text === "Object.assign") {
      registerDiagnostic(callee, "error", "Prefer object spread.");
    }
  },
});
```

`defineRule()` pairs a query with a callback. Use `ast("KIND")` to select syntax nodes and `grit("pattern")` to select structural matches. Pass `{ semantic: true }` when the callback needs `ctx.model`. `ctx.filePath` and `ctx.sourceType` describe the analyzed file.

Find syntax kinds with `node_modules/.bin/biome inspect file <fixture>`. A `JS_MODULE` query selects the module root for TypeScript and JSX files too.

Use `node.descendants(nodeKinds(...))` or `node.walk(...)` for node searches. Use `childrenWithTokens()` when tokens matter. Tokens expose `leadingComments()` and `trailingComments()`; comments are trivia attached to tokens rather than ordinary child nodes. `registerDiagnostic()` accepts nodes, tokens, and comment trivia.

Create fixes with `createMutation()`, apply node or token edits, and pass the mutation to `registerDiagnostic()` with a fix message and `safe` or `unsafe` kind.

The manifest key is the package rule name. A rule loaded directly from a file uses the exported constant name in suppression comments instead.

Run both checks after editing:

```bash
pnpm lint
pnpm typecheck
```

## GritQL plugins

GritQL is a structural pattern matching language that operates on Biome's syntax tree. Each plugin is a `.grit` file that matches code patterns and emits diagnostics.

### File structure

Every `.grit` file requires two headers:

```grit
engine biome(1.0)
language js(jsx)
```

- `engine biome(1.0)` tells GritQL to use Biome's syntax tree rather than Tree-sitter's.
- `language` sets the target language: `js`, `js(jsx)`, `js(typescript)`, `js(typescript, jsx)`, `css`, or `json`.

After headers, write one or more patterns with conditions and `register_diagnostic()` calls.

### Plugin API

```grit
register_diagnostic(span=$node, message="...", severity="error", fix_kind="unsafe")
```

`span` and `message` are required. Severity defaults to `error`; fix kind defaults to `unsafe`.

Diagnostics can be suppressed with `// biome-ignore lint/plugin: reason`, or for a rule loaded from this package, `// biome-ignore lint/plugin/@aliou/biome-plugins/<rule>: reason`.

### Code fixes

A match can be rewritten with `=>`:

```grit
`console.log($msg)` as $call where {
  register_diagnostic(span=$call, message="Use console.info instead of console.log.", severity="warn", fix_kind="safe"),
  $call => `console.info($msg)`
}
```

Safe fixes run with `biome check --write`. Unsafe fixes require `--write --unsafe`.

The replacement is built from captured metavariables. `let` bindings and string functions such as `replace`, `substring`, and `lowercase` fail to compile. Capture the substring instead:

- Metavariables inside string literals match part of the string: `` `foo("$x.js")` `` binds `$x` to `a` in `foo("a.js")`.
- A regex binds its capturing groups to the variables after it: `$source <: r"^[\"'](.*)\.js[\"']$"($path)`, then `` $source => `"$path"` ``. `plugins/no-js-import-extension.grit` uses this.
- Rewriting a captured node to the empty snippet (`$node =>`) deletes it. `plugins/no-left-border-accent.grit` uses this.

Mapping one identifier to an unrelated one cannot be expressed.

### Pattern syntax

Backtick-wrapped code matches structurally, ignoring formatting, quote style, and whitespace:

```grit
`console.log($msg)`
```

Metavariables:

- `$name` captures an AST node.
- `$_` is a wildcard.
- `$...` matches zero or more arguments or list elements without binding them.
- `$first, $...` requires at least one argument.
- Reusing a variable requires the same code at each position.

| Operator | Meaning | Example |
| --- | --- | --- |
| `<:` | matches | `$method <: "log"` |
| `contains` | search descendants | `$value <: contains JsTemplateExpression()` |
| `or { ... }` | match any | `$m <: or { "log", "warn" }` |
| `not` | negate | `not $name <: r".*Icon"` |
| `as $var` | alias a match | `contains "color: $c" as $rule` |
| `where { ... }` | add conditions | `` `$x` where { $x <: `foo` } `` |

### Regex

`r"pattern"` matches the full text of a node, including quotes and punctuation:

```grit
JsParameters() as $params where {
  $params <: r".*,.*,.*,.*",
  register_diagnostic(span=$params, message="Too many parameters")
}
```

Use regex when the required shape has no dedicated syntax node. Every capturing group needs a variable, or use a non-capturing group. Account for the entire node text: a pattern that looks like a prefix or suffix search can silently miss valid matches.

### Source ranges

`range()` filters matched nodes by source position. Arguments are optional named integers: `start_line`, `start_column`, `end_line`, `end_column`. Columns require their line, and the whole node must fit inside the range. Prefer syntax over source layout for lint rules.

### Named CST nodes

Match Biome's concrete syntax tree nodes directly. Names are PascalCase, such as `JsConditionalExpression`, `TsAnyType`, and `JsonMemberName`.

Nodes support nested field matching:

```grit
JsCatchClause(body=JsBlockStatement(statements=[])) as $catch where {
  register_diagnostic(span=$catch, message="Empty catch blocks are not allowed.")
}
```

Combine unrelated syntax shapes under one `or`, unifying arms with the same alias:

```grit
or {
  `eval($code)` as $match,
  `new Function($...)` as $match
} where {
  register_diagnostic(span=$match, message="Dynamic code evaluation is not allowed.")
}
```

Discover node names and fields with `biome inspect file` or the Biome Playground syntax view. Node names and fields can change with the parser. For JSON plugins, match CST nodes and filter with regex instead of snippets with metavariables.

### GritQL limitations

- Target languages are JavaScript, CSS, and JSON.
- No cross-file analysis, semantic model, plugin options, or runtime string transformations.
- `contains` searches every descendant, not just direct children. Bind a specific field when nested matches would be false positives.
- Field names differ across structurally similar node kinds. Check each node's actual syntax tree instead of assuming consistency.

## Configuration

A plugin entry is a path, a package export, or an object with `includes` globs:

```json
{
  "plugins": [
    "./plugins/my-rule.ts",
    {
      "path": "@aliou/biome-plugins/no-homedir",
      "includes": ["extensions/**/*.ts"]
    }
  ]
}
```

Paths are relative to `biome.json`. Negate `includes` patterns with `!`. This package exports each rule and preset through `biome-manifest.json`. See the `setting-up-biome-plugins` skill for consumer setup.

## Testing

Add fixtures to `tests/fail/` and `tests/pass/`, register the plugin in `tests/plugins.json`, then wire it into `scripts/test.sh`:

- `test_fail <fixture> <message> <count>` asserts the exact number of diagnostics.
- `test_pass <fixture>` fails on any diagnostic, warnings included.
- `test_fix <fixture> <expected>` applies safe and unsafe fixes and compares the result with `tests/fixed/`.

Test nested matches and every supported suppression form where relevant. For comment rules, include `biome-ignore`, `biome-ignore-start`, and `biome-ignore-end` fixtures.

Run `pnpm test` inside `nix develop`. For a quick manual check:

```bash
node_modules/.bin/biome lint --config-path tests/plugins.json tests/fail/my-rule.ts
```

## After creating a plugin

1. Add the rule to `plugins.rules` in `biome-manifest.json`, and to a preset only when explicitly requested.
2. Add a changeset.
3. If a preset or config changed, update the config and preset tables in `README.md` and `skills/setting-up-biome-plugins/SKILL.md`.

## References

- Plugin guide: https://biomejs.dev/guides/plugins/
- TypeScript plugin API: https://biomejs.dev/reference/javascript-plugins/
- GritQL recipes: https://biomejs.dev/recipes/gritql-plugins
- GritQL reference: https://biomejs.dev/reference/gritql
- GritQL language: https://docs.grit.io/language/overview
