# JWH Debate Clock

A tiny, accessible debate-round timer for macOS, Windows, Linux, and modern browsers—including Chromebooks. Desktop editions use the operating system's built-in web view instead of shipping a browser engine, keeping the application to only a few megabytes.

**Use it in a browser now:** [jwh-debate.github.io/jwh-debate-clock](https://jwh-debate.github.io/jwh-debate-clock/). Works on Chromebooks and can be installed as an app from Chrome's menu.

Download the current installers from the [latest GitHub release](https://github.com/jwh-debate/jwh-debate-clock/releases/latest). Each release includes `SHA256SUMS.txt` for integrity checking.

## Downloads and compatibility

- macOS 11 or later: separate Intel (`x64`), Apple Silicon (`arm64`), and universal DMGs.
- Windows 10 or 11: one native `x64` executable for Intel and AMD computers, plus a portable ZIP. Neutralinojs does not currently publish Windows ARM or 32-bit runtimes; those computers can use the browser edition.
- Linux: `x64`, `ARM64`, and `ARMv7/armhf` portable archives and Debian packages. GTK 3 and WebKitGTK 4.1 or 4.0 are required.
- Browser/Chromebook: static, host-anywhere progressive web app. HTTPS is required for microphone access and browser notifications. After the first successful load it can work offline and can be installed from Chrome's menu.

## Installation

### macOS

1. Download **macOS Universal** unless you specifically want the smaller Apple Silicon or Intel package.
2. Open the DMG and drag **JWH Debate Clock** into **Applications**.
3. Open the app from Applications.

The current builds are locally signed but are not notarized through Apple's paid Developer Program. If macOS blocks the first launch, Control-click the app, choose **Open**, and then choose **Open** again. On some macOS versions, use **System Settings → Privacy & Security → Open Anyway**. Only bypass this warning for a file downloaded from this repository whose checksum matches the release checksum file.

### Windows 10 or 11

- Download **Windows x64.exe** for the single-file edition, or extract **Windows x64 Portable.zip** and open `JWH Debate Clock.exe`.
- Windows may show Microsoft Defender SmartScreen because the app does not yet have a paid Authenticode certificate. Choose **More info → Run anyway** only after confirming the download came from this repository and its checksum matches.
- Windows ARM and 32-bit Windows are not currently supported by the desktop runtime; use the browser edition instead.

### Linux

- Choose the package matching the computer: `x64`, `ARM64`, or `ARMv7`.
- Debian/Ubuntu users can install the `.deb` package through their software installer or with `sudo apt install ./downloaded-file.deb`.
- For the portable edition, extract the `.tar.gz` archive and run `run.sh`.
- GTK 3 and WebKitGTK 4.1 or 4.0 must be installed. If the window does not open, install the distribution's GTK 3 and WebKitGTK packages and try again.

### Browser and Chromebook

The easiest way is the hosted copy:

1. Open [jwh-debate.github.io/jwh-debate-clock](https://jwh-debate.github.io/jwh-debate-clock/) in Chrome.
2. To install it like an app, use Chrome's **Install** option in the address bar or menu. After the first load it also works offline.

To host it yourself instead:

1. Download and extract **Web Chromebook Hosting.zip**.
2. Upload the complete extracted contents to a static HTTPS host without changing the folder layout. See the included `HOSTING.md`.
3. Visit the HTTPS address in Chrome. To install it like an app, use Chrome's **Install** option in the address bar or menu.

Opening `index.html` directly from a local folder is not a substitute for HTTPS: browser recording, notifications, and offline installation may be unavailable.

## Verifying a download

Download `jwh.Debate.Clock.0.7.0.SHA256SUMS.txt` from the same release. GitHub replaces spaces in uploaded filenames with periods. From a terminal opened in the download folder:

- macOS: `shasum -a 256 -c "jwh.Debate.Clock.0.7.0.SHA256SUMS.txt"`
- Linux: `sha256sum -c "jwh.Debate.Clock.0.7.0.SHA256SUMS.txt"`
- Windows PowerShell: run `Get-FileHash "jwh.Debate.Clock.0.7.0.Windows.x64.exe" -Algorithm SHA256` and compare the result with the matching line in the checksum file.

It is normal for the checksum command to report missing files when only one installer and the checksum list were downloaded. The downloaded file should report `OK` or exactly match its listed hash.

## Included formats

- High School Policy: 8-minute constructives, 3-minute cross-examinations, 5-minute rebuttals, 8 minutes of prep per team by default.
- College Policy: 9-minute constructives, 3-minute cross-examinations, 6-minute rebuttals, 10 minutes of prep per team by default.
- Lincoln–Douglas: 6–3–7–3–4–6–3, with 4 minutes of prep per debater.

Every speech, label, side, order, and duration can be edited and saved as a custom format. Prep defaults are editable. Tech time can count up, use a shared allowance, use per-team allowances, or be hidden. Agreed practice-round time can be added to the active speech in 15-second, 30-second, one-minute, or custom increments.

## Recordings and prep review

- Record any speech or cross-examination from the main timer.
- The microphone is inactive until the user presses **Record speech** and grants the operating-system permission.
- Recordings can be session-only or saved in the app's local data folder. The default behavior asks before the first recording.
- Saved recordings can be played, exported, or individually deleted in the app.
- Every completed prep use creates a snapshot with time used, time remaining, team, and upcoming speech.
- Prep snapshots are session-only by default; persistent history is a separate opt-in.
- All known recordings and prep history can be erased from **Settings → Privacy & storage**.

The app contains no upload, analytics, advertising, or third-party network feature. Desktop exporting opens a native Save dialog and writes only to the location chosen by the user. In the hosted edition, application assets come only from the site being visited; persistent recordings use that browser profile's private IndexedDB storage and exports use the browser's normal download flow.

## Alarm sounds

- The default is a synthetic XREXS-style piercing double beep.
- Other built-in choices cover classic digital beeps, a gentle chime, bell, marimba, low-frequency pulses, sonar, a bright chord, retro tones, an urgent siren, and spoken announcements.
- Volume is adjustable from 0–100%, and every option can be previewed before saving.
- A user can import any supported audio clip up to 1 MB and 10 seconds, providing an option beyond the built-in library. The clip stays only on that device and can be removed from Settings.
- Turning alarm sounds off gives a silent/visual-only mode; screen-reader milestone announcements remain a separate setting.

## Visual alerts and computer notifications

- A large in-app alert appears at 30 seconds and time by default. It can be dismissed immediately or disabled in Settings.
- Operating-system/browser pop-up notifications are off by default and require an explicit opt-in.
- Pop-ups can appear at time only or at both 30 seconds and time. They are independent of alarm sounds, so a fully silent notification mode is available.
- Browser permission is requested only when a user enables notifications or presses **Test notification**. The browser edition needs HTTPS for this feature.
- Keep JWH Debate Clock open and running while timing. These are live timer milestones, not scheduled background alarms.

## Accessibility

- Semantic controls and landmarks
- Full keyboard operation with visible focus
- Screen-reader milestone announcements that avoid announcing every tick
- Text-only status in addition to color
- System, light, dark, high-contrast, and custom-color themes
- Text sizing from 100–150%, plus adjustable character and line spacing
- Bundled OpenDyslexic and Atkinson Hyperlegible reading fonts
- Reduced-motion and forced-colors support
- Large pointer targets and responsive reflow

## Custom appearance

- Choose the system font, OpenDyslexic, Atkinson Hyperlegible, plain sans serif, book-style serif, or monospaced text.
- Adjust text size, character spacing, and line spacing independently.
- Customize the page, panel, text, and button/accent colors with a live preview.
- The built-in contrast report checks normal text against the WCAG AA 4.5:1 minimum. **Improve contrast** repairs an unsafe combination while still preserving as much of the chosen palette as possible.
- Appearance preferences stay only on the device and can be reset without affecting debate formats, recordings, or prep history.

OpenDyslexic was created by Abbie Gonzalez for readers with dyslexia. Atkinson Hyperlegible was created by Braille Institute for character distinction and low-vision legibility. Both are included under the SIL Open Font License 1.1; their license files are bundled beside the fonts in `resources/fonts` and in the browser hosting package.

## Keyboard shortcuts

- `Space`: start or pause
- `N`: next speech
- `P`: previous speech
- `R`: reset the active clock
- `A`: start or pause affirmative prep
- `G`: start or pause negative prep
- `D`: record or stop the current speech
- `F`: focus mode (clock only; `Esc` exits)

## Recording troubleshooting

- **No microphone prompt:** Press the red record button while a speech—not prep or tech—is selected.
- **Permission denied on macOS:** Open System Settings → Privacy & Security → Microphone and allow JWH Debate Clock.
- **Permission denied on Windows:** Open Settings → Privacy & security → Microphone and allow desktop apps.
- **Permission denied in a browser or Chromebook:** Use an HTTPS address, select the lock/site-controls icon beside the address, allow Microphone, and reload.
- **Microphone busy:** Close another recording or conferencing app, then retry.
- **Saved clip will not play:** The local file may have been removed outside the app. Delete the stale entry and record again.
- **Local save fails:** The clip automatically remains session-only so it can be exported before closing the app.

## Notification troubleshooting

- **No pop-up appears:** Open Settings, choose a notification timing option, save, and press **Test notification**.
- **Browser says notifications are blocked:** Select the lock/site-controls icon beside the HTTPS address, allow Notifications, and reload the page.
- **Desktop notification is missing:** Check that notifications for JWH Debate Clock are enabled in macOS System Settings or Windows Settings and that Focus/Do Not Disturb is not suppressing them.
- **Pop-ups are unavailable:** Leave **Show a large visual alert inside the app** enabled. It needs no system permission and works even when alarm sounds are off.

## Installation and startup troubleshooting

- **macOS says the developer cannot be verified:** Follow the macOS first-launch steps above after checking the file's SHA-256 hash.
- **Windows SmartScreen appears:** Follow the Windows steps above after checking the hash. The app is not currently Authenticode-signed.
- **Linux reports permission denied:** Open a terminal in the extracted portable folder and run `chmod +x run.sh jwh-debate-clock`, then run `./run.sh`.
- **Linux reports a missing library or opens no window:** Install GTK 3 and WebKitGTK 4.1/4.0 for the distribution. The desktop package intentionally uses the system web view.
- **The browser edition cannot record or notify:** Serve the complete package over HTTPS and allow the requested permission in the browser's site controls.
- **The page looks outdated after an update:** Close every open copy, reload once while online, and reopen the installed browser app so its offline cache can refresh.
- **A timer preference seems wrong:** Open Settings and use the relevant reset control. Appearance can be reset without erasing formats, recordings, or prep history.
- **A problem remains:** Open a GitHub issue and include the operating system, downloaded package name, exact error text, and the steps that caused it. Do not attach private recordings.

## Development

```sh
npm install
npx neu update
npm test
npm run dev
npm run build
```

Built with Neutralinojs 6.9.0. The application stores preferences locally and includes no upload, analytics, advertising, or third-party network code.

## Hosting the browser edition

Run `npm run build:web`, then upload the complete `build/web-0.7.0` directory to any static HTTPS host. Do not move individual files or add third-party analytics if the privacy statement should remain accurate. A copy of these instructions is included as `HOSTING.md` in the browser package.

## License and acknowledgements

JWH Debate Clock source code is available under the [MIT License](LICENSE). OpenDyslexic and Atkinson Hyperlegible are distributed under the SIL Open Font License 1.1; the corresponding license files are in `resources/fonts`.

See [PRIVACY.md](PRIVACY.md) for the complete local-data and permission explanation and [CHANGELOG.md](CHANGELOG.md) for release history.
