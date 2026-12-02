import { test } from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { chmodSync, mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { launcherNames, macLaunchCommand, macLauncher, windowsLauncher } from "../src/core/index";

/** A pretend Mac: QLC+ in ~/Applications, the show somewhere, and mdfind, stat and open stubbed. */
function fakeMac(qml: boolean) {
  const root = mkdtempSync(join(tmpdir(), "launch-"));
  const app = join(root, "home/Applications/QLC+.app/Contents/MacOS");
  mkdirSync(app, { recursive: true });
  if (qml) writeFileSync(join(app, "qlcplus-qml"), "");
  mkdirSync(join(root, "bin"));
  mkdirSync(join(root, "My shows"));
  writeFileSync(join(root, "My shows", "Bob's Band - Full set.qxw"), "<Workspace/>");
  const stub = (name: string, body: string) => {
    writeFileSync(join(root, "bin", name), `#!/bin/bash\n${body}\n`);
    chmodSync(join(root, "bin", name), 0o755);
  };
  stub("mdfind", `find ${JSON.stringify(root)} -name "*$2*"`);
  stub("stat", `echo 1`);
  stub("open", `printf '%s\\n' "$@"`);
  return { root, env: { PATH: `${join(root, "bin")}:/usr/bin:/bin`, HOME: join(root, "home") } };
}

test("the Mac launcher opens the show it names in QLC+, ready to play", () => {
  const { root, env } = fakeMac(false);
  const out = execFileSync("bash", ["-c", macLaunchCommand("Bob's Band - Full set.qxw")], { env }).toString().split("\n");
  // QLC+ 4: the show, Operate mode, full screen.
  assert.deepEqual(out.slice(0, 7), ["-a", join(root, "home/Applications/QLC+.app"), "--args", "-o", join(root, "My shows", "Bob's Band - Full set.qxw"), "-p", "-f"]);
  // QLC+ 5 has no -p (and would refuse it).
  const five = fakeMac(true);
  const out5 = execFileSync("bash", ["-c", macLaunchCommand("Bob's Band - Full set.qxw")], { env: five.env }).toString().split("\n");
  assert.deepEqual(out5.slice(3, 6), ["-o", join(five.root, "My shows", "Bob's Band - Full set.qxw"), "-f"]);
  // The .terminal file runs the same command, with the XML escaped.
  const plist = macLauncher("Bob's <Band> & Co.qxw");
  assert.match(plist, /<key>CommandString<\/key>/);
  assert.ok(plist.includes("&lt;Band&gt; &amp; Co.qxw") && !plist.includes("<Band>"));
});

test("the Windows launcher opens the show beside it; names are safe for files", () => {
  const bat = windowsLauncher("50% Off - Full set.qxw");
  assert.ok(bat.includes(`set "SHOW=%~dp050%% Off - Full set.qxw"`));
  assert.ok(bat.includes(`"C:\\QLC+\\qlcplus.exe" -o "%SHOW%" -p -f`));
  assert.ok(bat.includes(`"C:\\QLC+5\\qlcplus-qml.exe" -o "%SHOW%" -f`));
  assert.ok(bat.includes("\r\n"));
  assert.deepEqual(launcherNames("AC/DC: Live?"), { mac: "Open AC DC Live in QLC+.terminal", windows: "Open AC DC Live in QLC+.bat" });
});
