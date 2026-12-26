// calc.js is loaded as a classic script in the browser, where its top-level
// declarations share one global scope. Vitest imports it as an isolated ES
// module, so files that call calc.js (normalize.js, format.js, charts.js,
// compare.js, inference.js) would not resolve. Publish calc.js's exports on
// globalThis to reproduce the browser's actual scoping.
import * as calc from "../calc.js";

Object.assign(globalThis, calc);
