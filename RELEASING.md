# Releasing

Releases are built on a Mac, which can produce every package: macOS needs Apple's
`codesign` and `hdiutil`, and the Windows, Linux, and web packages build anywhere.

Run these from the repository root on macOS with Node 22 and the GitHub CLI (`gh`)
signed in to an account that can publish releases.

```sh
V=$(node -p "require('./package.json').version")
npm ci
npx neu update
npm test
npm run build
node packaging/build-mac-bundles.mjs
node packaging/build-linux.mjs
node packaging/build-web.mjs
```

## Package

```sh
mkdir -p out "win/jwh Debate Clock"

# macOS DMGs
for LABEL in "Intel" "Apple Silicon" "Universal"; do
  hdiutil create -volname "jwh Debate Clock" -srcfolder "build/package-$V/mac/$LABEL/dmg" \
    -ov -format UDZO "out/jwh.Debate.Clock.$V.macOS.${LABEL// /.}.dmg"
done

# Windows
cp dist/jwh-debate-clock/jwh-debate-clock-win_x64.exe "out/jwh.Debate.Clock.$V.Windows.x64.exe"
cp dist/jwh-debate-clock/jwh-debate-clock-win_x64.exe "win/jwh Debate Clock/jwh Debate Clock.exe"
cp packaging/WINDOWS_README.txt "win/jwh Debate Clock/README.txt"
(cd win && zip -qr9X "../out/jwh.Debate.Clock.$V.Windows.x64.Portable.zip" "jwh Debate Clock")

# Web / Chromebook
(cd "build/web-$V" && zip -qr9X "$OLDPWD/out/jwh.Debate.Clock.$V.Web.Chromebook.Hosting.zip" .)

# Linux (spaces become periods, matching GitHub's upload names)
for f in "build/linux-$V"/*.deb "build/linux-$V"/*.tar.gz; do
  b=$(basename "$f"); cp "$f" "out/${b// /.}"
done

# Checksums
(cd out && shasum -a 256 ./*.dmg ./*.exe ./*.zip ./*.deb ./*.tar.gz | sort -k2 > "jwh.Debate.Clock.$V.SHA256SUMS.txt")
```

Before publishing, open the Universal DMG and launch the app once. To keep
macOS metadata (`._` files) out of the Linux archives, run
`export COPYFILE_DISABLE=1` before `node packaging/build-linux.mjs`.

## Publish

Release notes live in `.github/release-notes/v<version>.md`.

```sh
gh release create "v$V" out/* --title "jwh Debate Clock $V" \
  --notes-file ".github/release-notes/v$V.md" --latest
```

## Update the hosted web edition

The site at https://jwh-debate.github.io/jwh-debate-clock/ is served from the
`gh-pages` branch, which holds only the built web files. After publishing:

```sh
rm -rf /tmp/jwh-pages && git clone -q --branch gh-pages \
  https://github.com/jwh-debate/jwh-debate-clock.git /tmp/jwh-pages
rsync -a --delete --exclude .git --exclude .nojekyll --exclude neutralino.d.ts \
  "build/web-$V/" /tmp/jwh-pages/
(cd /tmp/jwh-pages && git add -A && git commit -m "Publish web edition $V" && git push)
```

The service worker's cache name includes the version, so installed copies pick
up the new files on their next load.
