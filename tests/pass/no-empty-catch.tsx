try {
  doSomething();
} catch (e) {
  console.error(e);
}

try {
  doSomething();
} catch (e) {
  throw new Error("Failed", { cause: e });
}

try {
  doSomething();
} catch (e) {
  // biome-ignore-start lint/plugin/noComments: non-critical
  // intentionally ignored
  // biome-ignore-end lint/plugin/noComments: non-critical
  notify(e);
}

try {
  doSomething();
} catch {
  reportError(e);
}

try {
  doSomething();
} catch (e) {
  void e;
}

export function Demo() {
  return <div />;
}
