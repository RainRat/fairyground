# fairyground

A demo and playground for [Fairy-Stockfish](https://github.com/ianfab/Fairy-Stockfish) in the browser, using its [WebAssembly port](https://github.com/ianfab/fairy-stockfish.wasm), its [ffish.js](https://www.npmjs.com/package/ffish-es6) library, and the graphical [chessgroundx](https://github.com/gbtami/chessgroundx) library. Based on the [demo for Fairy-Stockfish WASM](https://github.com/ianfab/fairy-stockfish-nnue-wasm-demo) and [ffish-test](https://github.com/thearst3rd/ffish-test).

Live deployment: [https://fairyground.vercel.app/](https://fairyground.vercel.app/)

## Usage

Pre-built standalone executables are available in the [Latest Build Actions](https://github.com/ianfab/fairyground/actions/workflows/ci.yml?query=event%3Apush+event%3Aworkflow_dispatch) section (requires GitHub login).

If build artifacts have expired, open an issue requesting maintainers to re-run the build action.

## Usage (Developers)

### ◎ Installation

#### ⊙ Prerequisites

Install [Node.js](https://nodejs.org/en/download) first.

#### ⊙ Setup

1. In your terminal, navigate to the repository root directory.

2. Install dependencies:

```bash
npm install
```

3. Bundle JavaScript:

##### -- Linux/macOS

```bash
# Build once (for end users)
npm run build

# Build once (for developers, faster build without file compression & mangling)
npm run debug-build

# Or watch for changes continuously in the background
npm run watch-build
```

##### -- Windows

```batch
:: Build once (for end users)
npm run buildwithcmd

:: Build once (for developers, faster build without file compression & mangling)
npm run debug-buildwithcmd

:: Or watch for changes continuously in the background
npm run watch-build
```

### ◎ Run Application

1. Start the server (choose one):

```bash
# Static website (no backend required, accessible remotely)
npm run serve

# Local server with binary engine loading support (localhost only)
node server.js
```

2. Open http://localhost:5000 (static website) or http://localhost:5015 (with binary engine support).

### ◎ Build with custom Fairy-Stockfish

To test custom Fairy-Stockfish builds in fairyground:

1. Clone and modify [Fairy-Stockfish](https://github.com/fairy-stockfish/Fairy-Stockfish/).

2. Clone and modify [fairy-stockfish.wasm](https://github.com/fairy-stockfish/fairy-stockfish.wasm/).

3. Build ffish.js and Fairy-Stockfish WebAssembly using their build guides:

- **ffish.js**: https://github.com/fairy-stockfish/Fairy-Stockfish/tree/master/tests/js#compile-in-docker
- **Fairy-Stockfish WebAssembly**: https://github.com/fairy-stockfish/fairy-stockfish.wasm/tree/nnue/src/emscripten#buildrun-in-docker

4. Run `npm install` in the fairyground root directory if not already done.

5. Copy the build outputs into `node_modules/`:

- Replace contents of `node_modules/ffish-es6/` with `<Fairy-Stockfish repo>/tests/js/`
- Replace contents of `node_modules/fairy-stockfish-nnue.wasm/` with `<fairy-stockfish.wasm repo>/src/emscripten/public/`

6. Run `npm run build` (Linux/macOS) or `npm run buildwithcmd` (Windows).

7. Run `node server.js` and open [http://localhost:5015/public/advanced.html](http://localhost:5015/public/advanced.html).

#### ⊙ Local FSF-X browser-stack workflow

If you are using a local `Fairy-Stockfish-X` plus a matching local
`fairy-stockfish.wasm` fork, the browser stack is easiest to update from the
wasm checkout instead of copying files by hand.

This repository includes a helper script:

```bash
npm run sync-custom-browser-stack -- /path/to/fairy-stockfish.wasm
npm run debug-build
npm run check-custom-variant-workflow -- /path/to/Fairy-Stockfish-X/src/variants.ini
node server.js
```

The Playwright smoke tests default to a sibling `../Fairy-Stockfish-X/src`
checkout. Override these paths when testing another layout:

```bash
FSF_X_SRC=/path/to/Fairy-Stockfish-X/src \
FSF_X_BIN=/path/to/Fairy-Stockfish-X/src/stockfish \
FSF_X_VARIANTS=/path/to/Fairy-Stockfish-X/src/variants.ini \
npm run test:playwright
```

Tests that need the external binary or `variants.ini` skip themselves when the
required local file is unavailable.

The helper expects the wasm checkout to already contain:

- `src/emscripten/public/stockfish.js`
- `src/emscripten/public/stockfish.wasm`
- `src/emscripten/public/stockfish.worker.js`
- `src/emscripten/public/uci.js`
- `tests/js/ffish.fairyground.js`
- `tests/js/ffish.wasm`

The `ffish.fairyground.js` file is a compatibility build for Fairyground's
current Browserify pipeline. With newer Emscripten SDKs, the raw generated
`ffish.js` may need a small post-process step before Fairyground can bundle it.

The optional `check-custom-variant-workflow` step verifies that the expected
browser artifacts are in place, that Fairyground's custom-variant hooks are
present, that key FSF-X variants exist in `variantsettings.txt`, and then prints
the remaining manual browser smoke steps for external-engine play.

## Supported Browsers

### Full Support

- Google Chrome
- Microsoft Edge
- Mozilla Firefox

### Limited Support

- Apple Safari

### No Support

- Microsoft Internet Explorer
- Opera Browser
- Brave Browser

Support for other browsers has not been verified.

## Run Engines Remotely

> [!WARNING]
> All binary engine loading features are experimental

Terminology:

*__Server__*: The machine running the fairyground server and binary engines.

*__Client__*: The machine running the web browser and UI.

Forward client ports to the server ports using SSH or any port-forwarding tool. The server must run an SSH server that permits port forwarding (such as [OpenSSH for Windows](https://github.com/PowerShell/Win32-OpenSSH/releases)).

For example, if the server is at `http://192.168.1.10:5015` with WebSocket on port `5016`, forward local ports `9999` and `10000` from the client:

```bash
ssh -g -f -N -L 9999:192.168.1.10:5015 192.168.1.10
ssh -g -f -N -L 10000:192.168.1.10:5016 192.168.1.10
```

Open `http://localhost:9999` on the client. When connected, the `<Engine Management>` button appears. Note: engine binary paths must point to locations on the server, not the client.

## Run External Binary Engines In Online Versions

> [!WARNING]
> All binary engine loading features are experimental

Terminology:

*__Webpage Server__*: The host serving the fairyground web app (e.g. `https://fairyground.vercel.app`).

*__Engine Server__*: The machine running the fairyground backend server and binary engines (e.g. `http://localhost:5015`).

*__Client__*: The machine running the web browser and UI.

> [!NOTE]
> If the engine server and client are on different machines, set up port forwarding as described in [Run Engines Remotely](#run-engines-remotely).

To connect external binary engines:

1. Open the hosted fairyground instance in your browser (e.g. `https://fairyground.vercel.app`).
2. Start the local server (`node server.js` or the standalone executable).
3. Check the engine server WebSocket port (default: `5016`).
4. Click `<CONNECT>` at the top of the page and enter the WebSocket port.
5. Click `<Engine Management>` to configure and load engines. Engine paths must refer to locations on the engine server.

## Make A Release

See [README.md](./release_make/README.md)

# Attribution

See [COPYING.md](COPYING.md)
