import { cp, mkdir, readFile, rm, writeFile } from "node:fs/promises";
import path from "node:path";

const projectRoot = path.resolve(import.meta.dirname, "..");
const source = path.join(projectRoot, "resources");
const destination = path.join(projectRoot, "build", "web-0.7.0");

await rm(destination, { recursive: true, force: true });
await mkdir(destination, { recursive: true });
await cp(source, destination, { recursive: true });
await rm(path.join(destination, "js", "neutralino.js"), { force: true });

const indexPath = path.join(destination, "index.html");
const html = await readFile(indexPath, "utf8");
const browserHtml = html
  .replace(/\s*<script src="\.\/js\/neutralino\.js"><\/script>/, "")
  .replace("</head>", "  <meta name=\"application-name\" content=\"jwh Debate Clock\">\n</head>");
await writeFile(indexPath, browserHtml);

const hostingGuide = `# Host jwh Debate Clock on the web

Upload every file and folder in this directory without changing the structure. The host must use HTTPS for microphone recording and browser notifications; timers and customization still work without either permission.

## Chromebook installation

1. Open the HTTPS website in Chrome.
2. Open Chrome's menu and choose **Install jwh Debate Clock** or **Add to home screen**.
3. Allow microphone access only if speech recording is wanted.
4. Allow notifications only if computer pop-ups are wanted. The app's own large visual alert needs no permission.

## Privacy

The site has no account, analytics, advertising, upload, or third-party network code. Preferences, recordings, and prep history stay in that browser profile. Session-only recordings remain in memory. Persistent recordings use IndexedDB and can be removed from inside the app or by clearing the site's browser data.

## Hosting checks

- Serve index.html for the directory root.
- Keep manifest.webmanifest and service-worker.js at the same level as index.html.
- Use the application/manifest+json MIME type when the host supports custom MIME configuration.
- Do not add third-party analytics if you want the stated privacy promise to remain accurate.
- Keep the app open while timing; notifications are milestones from the running timer, not background alarms.
`;
await writeFile(path.join(destination, "HOSTING.md"), hostingGuide);

console.log(destination);
