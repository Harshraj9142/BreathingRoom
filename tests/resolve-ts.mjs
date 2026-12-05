// Node resolve hook for the tests. Lens Studio scripts import siblings without an extension
// ("./CrowdLayout"); Node's ESM resolver needs the ".ts". This adds it to extensionless relative
// specifiers only. Used by `npm test`: node --import ./tests/resolve-ts.mjs --test tests/*.test.ts
import { registerHooks } from "node:module";

registerHooks({
  resolve(specifier, context, nextResolve) {
    const relative = specifier.startsWith("./") || specifier.startsWith("../");
    const hasExtension = /\.[A-Za-z0-9]+$/.test(specifier.split("/").pop() ?? "");
    if (relative && !hasExtension) {
      try {
        return nextResolve(specifier + ".ts", context);
      } catch {
        // fall through to the default resolution (and its error message)
      }
    }
    return nextResolve(specifier, context);
  },
});
