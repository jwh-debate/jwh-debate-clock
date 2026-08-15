# Privacy

JWH Debate Clock is designed to work without an account, analytics, advertising, or an upload service.

## What stays on the device

- Timer settings, custom debate formats, appearance choices, and notification preferences are stored locally.
- The microphone is used only while the visible red recording indicator is active.
- Recordings are session-only unless the user chooses a persistent recording option. The default is to ask before the first recording.
- Prep snapshots are session-only unless persistent prep history is separately enabled.
- Imported alarm sounds stay on the device.

The desktop app does not contain a feature that uploads recordings, prep history, preferences, or imported sounds. The browser edition uses the browser profile's private IndexedDB storage for items the user chooses to keep.

## Permissions

- **Microphone:** requested only after the user chooses to record a speech.
- **Notifications:** requested only after the user enables computer notifications or tests them.
- **File access:** export actions use the operating system or browser's normal Save/Download flow. The user chooses the destination.

## Erasing data

Open **Settings → Privacy & storage → Erase saved recordings and prep history**. Individual saved recordings can also be deleted from the recordings list. Appearance settings can be reset separately without affecting debate data.

Removing the desktop app does not necessarily remove its operating-system application-data folder. A browser may retain its private site storage until site data is cleared.

## Network behavior

The packaged desktop app includes no analytics, advertising, account system, or third-party network feature. The static browser edition loads application assets only from the host selected by the person deploying it. A host that adds analytics or modifies the package changes this privacy description.

