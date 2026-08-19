# Source Files

Source files and build destinations:

## File Explanation

| Source File                          | Destination File                             | Description                                                                                                                                                                                                                        |
| ------------------------------------ | -------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `src\README.md`                      | (none)                                       | This README, explaining the source files.                                                                                                                                                                                          |
| `src\index_page_css.css`             | `public\index.html`                          | Additional CSS appended to index.html `<head>`, based on advanced.html.                                                                                                                                                            |
| `src\index_page_js.js`               | `public\index.html`                          | Additional JavaScript appended to index.html `<body>`, based on advanced.html.                                                                                                                                                     |
| `src\make_index_page.js`             | (none)                                       | Script that builds index.html from `src\html\advanced.html`, `src\index_page_css.css`, and `src\index_page_js.js`.                                                                                                                 |
| `src\html\advanced.html`             | `public\index.html` & `public\advanced.html` | The main HTML file for the "Advanced analysis" page, containing themes, timers, play controls, in-browser Fairy-Stockfish, piece graphics, variant settings, review mode, board setup, PGN/EPD parsing, and binary engine loading. |
| `src\html\index.old.html`            | `public\index.old.html`                      | Legacy index page using an iframe, which had WASM compatibility issues in Firefox. Kept for reference.                                                                                                                             |
| `src\html\resources.html`            | `public\resources.html`                      | The "Resources" page.                                                                                                                                                                                                              |
| `src\js\main.js`                     | `public\bundle.js`                           | Main JavaScript bundle entry attached to advanced.html. Imports ffish.js & ChessgroundX, handling board logic, custom positions, notation, interactive analysis, and review mode.                                                  |
| `src\js\server.js`                   | `<root>\server.js`                           | Fairyground backend server controlling binary engines over WebSocket.                                                                                                                                                              |
| `src\js\server-parallel.js`          | (none)                                       | Parallel backend server supporting HTTP load balancing. Not used by default; intended for high request volumes.                                                                                                                    |
| `src\js\BinaryEngineFeature.js`      | `public\lib\BinaryEngineFeature.js`          | Binary engine integration for advanced.html: protocol translation (UCI/UCCI/UCI-Cyclone/USI), engine process control, and engine management UI.                                                                                    |
| `src\js\SavedGamesParsingFeature.js` | `public\lib\SavedGamesParsingFeature.js`     | PGN/EPD parsing logic and parser UI.                                                                                                                                                                                               |
| `src\js\*.canvas.worker.js`          | `public\lib\canvas\*.canvas.worker.js`       | Canvas workers that render theme background animations on an OffscreenCanvas in a background thread. Mappings are listed in `public\uithemes.txt`.                                                                                 |
| (synthetic)                          | `public\index.html`                          | The "Play against Fairy-Stockfish" page based on advanced.html, index_page_css.css, and index_page_js.js, hiding advanced elements and tuning defaults for play-only mode.                                                         |
| `src\js\move.js`                     | `public\bundle.js`                           | Move variation tree logic for PGN moves.                                                                                                                                                                                           |
| `src\js\pgn.js`                      | `public\bundle.js`                           | PGN processing logic for move variations.                                                                                                                                                                                          |
| `src\js\chessgroundtheme.js`         | `public\bundle.js`                           | Element helper to read board and piece stylesheets for image export.                                                                                                                                                               |
| `src\js\image.js`                    | `public\bundle.js`                           | Board image generation functions.                                                                                                                                                                                                  |

### Notes

1. File paths are relative to the project root.

2. Destination files are generated during the build.

## File Placement & Size Reduction

Build output mapping and optimization settings:

| Source                                                                                                   | Destination                  | Compress? | Mangle? | Note                                               |
| -------------------------------------------------------------------------------------------------------- | ---------------------------- | --------- | ------- | -------------------------------------------------- |
| `src\js\*Feature.js`                                                                                     | `public\lib\`                | ✔         | ✔       | Can add more files without changing `package.json` |
| `src\js\*.canvas.worker.js`                                                                              | `public\lib\canvas\`         | ✔         | ✔       | Can add more files without changing `package.json` |
| `src\html\*.html`                                                                                        | `public\`                    | ✔         | ✔       | Can add more files without changing `package.json` |
| `src\js\main.js` & `src\js\move.js` & `src\js\pgn.js` & `src\js\chessgroundtheme.js` & `src\js\image.js` | Merge to `public\bundle.js`  | ✔         | ✔       |                                                    |
| `src\js\server.js`                                                                                       | `<root>\server.js`           | ✖         | ✖       | Server-side script; minification not needed.       |
| `src\index_page_css.css` & `src\index_page_js.js` & `src\html\advanced.html`                             | Merge to `public\index.html` | ✔         | ✔       |                                                    |

### Notes

1. File paths are relative to the project root.

2. Debug builds (`npm run debug-build` or `npm run debug-buildwithcmd`) disable compression and mangling for all files.

3. Debug builds compile faster and preserve variable names for easier development. Production builds (`npm run build` or `npm run buildwithcmd`) take longer but minify outputs to minimize download size.
