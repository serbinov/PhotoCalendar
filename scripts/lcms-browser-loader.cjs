/**
 * The Emscripten glue of lcms-wasm also carries a Node.js branch. It never runs in
 * a browser, but the bundler still tries to resolve its imports.
 */
module.exports = function lcmsForBrowser(source) {
  return source
    .replace('await import("module")', 'await Promise.resolve({})')
    .replace('new URL("./",import.meta.url)', 'import.meta.url');
};
