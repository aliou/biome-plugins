import type { AnyJsAstNode } from "@biomejs/runtime/plugin";
import { ast, defineRule, registerDiagnostic } from "@biomejs/runtime/plugin";

function reportTokens(node: AnyJsAstNode) {
  for (const element of node.childrenWithTokens()) {
    if ("childrenWithTokens" in element) {
      reportTokens(element);
      continue;
    }
    for (const comment of [
      ...element.leadingComments(),
      ...element.trailingComments(),
    ]) {
      const body = comment.text.replace(/^\/\/|^\/\*+/, "").trim();
      if (body.startsWith("biome-ignore")) {
        continue;
      }
      registerDiagnostic(comment, "error", "Comments are not allowed.");
    }
  }
}

export const noComments = defineRule({
  query: ast("JS_MODULE"),
  run(root) {
    reportTokens(root);
  },
});
