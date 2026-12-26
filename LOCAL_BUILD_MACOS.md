# Local Build Guide for macOS

How to build the fork on macOS, and the problems met along the way. Written for
v26.12.5; the workarounds that older versions needed (a leftover
`electron-preload.cjs`, the `beforePackaging` hook for Yarn patches) are gone.

## Setup

```bash
brew install node@24
export PATH="/opt/homebrew/opt/node@24/bin:$PATH" # or add it to ~/.zshrc
yarn install
```

Node has to match `engines` in `package.json` (`^24.14.0`), and Yarn is the one
in the repository.

The icons aren't in git, so generate them once after cloning, or the build
fails with `icon directory ... doesn't contain icons`:

```bash
yarn generate:icons
yarn generate:logos
```

## Build

```bash
yarn build
# dist/electron/Packaged/meeting-media-manager-*.dmg
```

`yarn build` downloads the FFmpeg that ships with the app by itself.

To try a build out, make a test build. It's an app of its own, "Meeting Media
Manager - Test", with its own data. A normal build opens the data of the
installed app, and migrates it to the new version:

```bash
TEST_VERSION=true yarn build
```

## Known Issues

### Electron unit tests fail after a build

`yarn build` leaves `src-electron/node_modules` behind, which the tests then
load modules from. Move the folder out of the way before running them.

### "Another instance is running. Exiting..." on launch

The lock of an app that ended abnormally is still there. Quit the app that's
running, or end its process:

```bash
pkill -9 -f "Meeting Media"
```

### Signing and updates

The fork has no Apple certificate. Its builds only have an ad-hoc signature
(`identity: '-'` in `quasar.config.ts`), so macOS warns about them, and
Squirrel.Mac refuses to install updates:

```
Code signature did not pass validation: code failed to satisfy specified code requirement(s)
```

The app itself works. New versions are installed by hand.
