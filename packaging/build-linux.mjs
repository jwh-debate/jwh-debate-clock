import { execFile } from "node:child_process";
import { chmod, cp, mkdir, readFile, rm, writeFile } from "node:fs/promises";
import path from "node:path";
import { promisify } from "node:util";

const execFileAsync = promisify(execFile);
const projectRoot = path.resolve(import.meta.dirname, "..");
const version = "0.6.0";
const outputRoot = path.join(projectRoot, "build", `linux-${version}`);
const distRoot = path.join(projectRoot, "dist", "jwh-debate-clock");

const targets = [
  { source: "jwh-debate-clock-linux_x64", label: "x64", deb: "amd64" },
  { source: "jwh-debate-clock-linux_arm64", label: "ARM64", deb: "arm64" },
  { source: "jwh-debate-clock-linux_armhf", label: "ARMv7", deb: "armhf" }
];

function arHeader(name, size) {
  const fields = [
    `${name}/`.padEnd(16),
    "0".padEnd(12),
    "0".padEnd(6),
    "0".padEnd(6),
    "100644".padEnd(8),
    String(size).padEnd(10),
    "`\n"
  ];
  return Buffer.from(fields.join(""), "ascii");
}

function createAr(members) {
  const chunks = [Buffer.from("!<arch>\n", "ascii")];
  for (const [name, contents] of members) {
    chunks.push(arHeader(name, contents.length), contents);
    if (contents.length % 2) chunks.push(Buffer.from("\n", "ascii"));
  }
  return Buffer.concat(chunks);
}

const runScript = `#!/bin/sh
SCRIPT_DIR=$(CDPATH= cd -- "$(dirname -- "$0")" && pwd)
exec "$SCRIPT_DIR/jwh-debate-clock" "$@"
`;

const portableReadme = `JWH Debate Clock ${version} for Linux

Run: double-click run.sh, or enter ./run.sh in a terminal.

The app requires GTK 3 and either libwebkit2gtk-4.1-0 or libwebkit2gtk-4.0-37. On Debian/Ubuntu, install the missing packages with your normal software manager.

Microphone recordings and prep history stay on this computer. No recordings are uploaded.
`;

const desktopFile = `[Desktop Entry]
Type=Application
Name=jwh Debate Clock
Comment=Accessible debate timer
Exec=/opt/jwh-debate-clock/jwh-debate-clock
Icon=jwh-debate-clock
Terminal=false
Categories=Utility;Education;
StartupNotify=true
`;

await rm(outputRoot, { recursive: true, force: true });
await mkdir(outputRoot, { recursive: true });

for (const target of targets) {
  const targetRoot = path.join(outputRoot, target.label);
  const portableRoot = path.join(targetRoot, "portable", "JWH Debate Clock");
  await mkdir(portableRoot, { recursive: true });
  await cp(path.join(distRoot, target.source), path.join(portableRoot, "jwh-debate-clock"));
  await cp(path.join(projectRoot, "resources", "icons", "appIcon.png"), path.join(portableRoot, "icon.png"));
  await writeFile(path.join(portableRoot, "run.sh"), runScript);
  await writeFile(path.join(portableRoot, "README.txt"), portableReadme);
  await chmod(path.join(portableRoot, "jwh-debate-clock"), 0o755);
  await chmod(path.join(portableRoot, "run.sh"), 0o755);

  const portableArchive = path.join(outputRoot, `JWH Debate Clock ${version} Linux ${target.label} Portable.tar.gz`);
  await execFileAsync("/usr/bin/tar", ["-czf", portableArchive, "-C", path.join(targetRoot, "portable"), "JWH Debate Clock"]);

  const debRoot = path.join(targetRoot, "deb");
  const controlRoot = path.join(debRoot, "control");
  const dataRoot = path.join(debRoot, "data");
  await mkdir(controlRoot, { recursive: true });
  await mkdir(path.join(dataRoot, "opt", "jwh-debate-clock"), { recursive: true });
  await mkdir(path.join(dataRoot, "usr", "share", "applications"), { recursive: true });
  await mkdir(path.join(dataRoot, "usr", "share", "icons", "hicolor", "1024x1024", "apps"), { recursive: true });

  const control = `Package: jwh-debate-clock
Version: ${version}
Section: utils
Priority: optional
Architecture: ${target.deb}
Maintainer: JWH
Depends: libgtk-3-0, libwebkit2gtk-4.1-0 | libwebkit2gtk-4.0-37
Installed-Size: 9000
Description: Accessible, customizable debate timer by jwh
 Includes policy and Lincoln-Douglas formats, prep and tech clocks,
 speech recording, private local storage, and accessible controls.
`;
  await writeFile(path.join(controlRoot, "control"), control);
  await cp(path.join(distRoot, target.source), path.join(dataRoot, "opt", "jwh-debate-clock", "jwh-debate-clock"));
  await chmod(path.join(dataRoot, "opt", "jwh-debate-clock", "jwh-debate-clock"), 0o755);
  await writeFile(path.join(dataRoot, "usr", "share", "applications", "jwh-debate-clock.desktop"), desktopFile);
  await cp(
    path.join(projectRoot, "resources", "icons", "appIcon.png"),
    path.join(dataRoot, "usr", "share", "icons", "hicolor", "1024x1024", "apps", "jwh-debate-clock.png")
  );

  const controlTar = path.join(targetRoot, "control.tar.gz");
  const dataTar = path.join(targetRoot, "data.tar.gz");
  await execFileAsync("/usr/bin/tar", ["-czf", controlTar, "-C", controlRoot, "."]);
  await execFileAsync("/usr/bin/tar", ["-czf", dataTar, "-C", dataRoot, "."]);
  const debianBinary = Buffer.from("2.0\n", "ascii");
  const deb = createAr([
    ["debian-binary", debianBinary],
    ["control.tar.gz", await readFile(controlTar)],
    ["data.tar.gz", await readFile(dataTar)]
  ]);
  await writeFile(path.join(outputRoot, `JWH Debate Clock ${version} Linux ${target.label}.deb`), deb);
}

console.log(outputRoot);
