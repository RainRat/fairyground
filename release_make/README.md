# Fairyground Release Maker

Builds standalone Fairyground server executables bundled with the Node.js runtime, so end users do not need Node.js installed.

This packages only the backend server; users still access the UI in their web browser.

Scripts here package the current state of the root fairyground project without requiring modifications inside this directory.

## Usage

Ensure you have read and execute permissions for this directory and its subdirectories.

1. Install dependencies in the repository root (if not already done):

```bash
npm install
```

2. Install dependencies in `release_make/`:

```bash
cd release_make
npm install
```

3. Run the build script for your platform:

```batch
:: Windows
make.bat
```
```bash
# Linux
./make.sh
```
```zsh
# macOS
./make_macos.sh
```

Build outputs are placed in `./release-builds/` under `linux/`, `macos/`, and `win/`.

Note: macOS executables may require code signing with `codesign` or `ldid` before running.

To test macOS builds in a virtual machine, see [sysnettechsolutions.com macOS VMware guide](https://www.sysnettechsolutions.com/en/install-macos-vmware/).

To distribute a release, archive `./release-builds/` (.tar.gz or .zip).

