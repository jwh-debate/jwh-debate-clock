import { execFile } from "node:child_process";
import { chmod, cp, mkdir, rm, symlink } from "node:fs/promises";
import path from "node:path";
import { promisify } from "node:util";

const execFileAsync = promisify(execFile);
const projectRoot = path.resolve(import.meta.dirname, "..");
const outputRoot = path.join(projectRoot, "build", "package-0.7.0", "mac");
const distRoot = path.join(projectRoot, "dist", "jwh-debate-clock");
const targets = [
  { label: "Intel", binary: "jwh-debate-clock-mac_x64" },
  { label: "Apple Silicon", binary: "jwh-debate-clock-mac_arm64" },
  { label: "Universal", binary: "jwh-debate-clock-mac_universal" }
];

await rm(outputRoot, { recursive: true, force: true });
await mkdir(outputRoot, { recursive: true });

for (const target of targets) {
  const targetRoot = path.join(outputRoot, target.label);
  const appRoot = path.join(targetRoot, "JWH Debate Clock.app");
  const contents = path.join(appRoot, "Contents");
  const executable = path.join(contents, "MacOS", "JWH Debate Clock");
  await mkdir(path.join(contents, "MacOS"), { recursive: true });
  await mkdir(path.join(contents, "Resources"), { recursive: true });
  await cp(path.join(distRoot, target.binary), executable);
  await cp(path.join(projectRoot, "packaging", "Info.plist"), path.join(contents, "Info.plist"));
  await cp(path.join(projectRoot, "packaging", "AppIcon.icns"), path.join(contents, "Resources", "AppIcon.icns"));
  await chmod(executable, 0o755);
  await execFileAsync("/usr/bin/codesign", ["--force", "--deep", "--sign", "-", appRoot]);

  const dmgRoot = path.join(targetRoot, "dmg");
  await mkdir(dmgRoot, { recursive: true });
  await cp(appRoot, path.join(dmgRoot, "JWH Debate Clock.app"), { recursive: true });
  await symlink("/Applications", path.join(dmgRoot, "Applications"));
}

console.log(outputRoot);
