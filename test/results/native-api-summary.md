# Native API coverage benchmark snapshot

This snapshot records the integrated V12 baseline immediately before and after adding the native graphical type coverage. Measurements were taken in Chromium 1255 with three measured browser repetitions. Browser benchmark output and the forced-GC memory profile are in the adjacent JSON files; the regression transcript is `regression-tests.txt`.

| Scene | Metric | Integrated V12 | Expanded native API |
| ---: | --- | ---: | ---: |
| 10,000 | Initialization median | 198.2 ms | 172.8 ms |
| 10,000 | Full redraw median (p95) | 57.7 ms (65.6 ms) | 50.7 ms (75.8 ms) |
| 10,000 | Full-miss hit test median | 23.5 ms | 17.6 ms |
| 10,000 | Drag frame interval median (p95) | 66.7 ms (133.4 ms) | 66.6 ms (66.8 ms) |
| 100,000 | Initialization median | 3,356.6 ms | 3,458.9 ms |
| 100,000 | Full redraw median (p95) | 623.2 ms (721.4 ms) | 573.3 ms (622.0 ms) |
| 100,000 | Full-miss hit test median | 202.4 ms | 179.9 ms |
| 100,000 | Drag frame interval median (p95) | 666.6 ms (966.6 ms) | 583.3 ms (749.9 ms) |

The added type coverage increased `src/engine.mjs` from 22,087 to 30,053 bytes and the production bundle from 21,253 to 27,617 minified bytes (7,468 to 9,412 gzip bytes). Runtime dependencies remain unchanged; UUIDv7 comes from `@cocreate/utils` and tree-shaking retains only the UUID functionality.

At 100,000 objects, the forced-GC browser profile measured a 62.62 MiB scene heap increase, reclaimed 60.43 MiB on destroy, and retained 3.43 MiB afterward. The browser benchmark heap samples are included in `native-api-browser.jsonl`; use `native-api-memory.json` for the collected-GC memory measurement.

`regression-tests.txt` records 161 Node assertions and both production-bundle Chromium suites passing, including pixel-based assertions for all 10 built-in graphical types.
