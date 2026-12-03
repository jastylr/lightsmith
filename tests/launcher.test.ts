import { test } from "node:test";
import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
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
  stub("pgrep", `exit 1`);
  stub("open", `printf '%s\\n' "$@"`);
  return { root, env: { PATH: `${join(root, "bin")}:/usr/bin:/bin`, HOME: join(root, "home") } };
}

test("the Mac launcher opens the show it names in QLC+, ready to play", () => {
  const { root, env } = fakeMac(false);
  const out = execFileSync("bash", ["-c", macLaunchCommand("Bob's Band - Full set.qxw")], { env }).toString().split("\n");
  // QLC+ 4: the show, Operate mode, full screen.
  assert.deepEqual(out.slice(0, 8), ["-a", join(root, "home/Applications/QLC+.app"), "--args", "-o", join(root, "My shows", "Bob's Band - Full set.qxw"), "-p", "-f", "-w"]);
  // QLC+ 5 has no -p (and would refuse it).
  const five = fakeMac(true);
  const out5 = execFileSync("bash", ["-c", macLaunchCommand("Bob's Band - Full set.qxw")], { env: five.env }).toString().split("\n");
  assert.deepEqual(out5.slice(3, 7), ["-o", join(five.root, "My shows", "Bob's Band - Full set.qxw"), "-f", "-w"]);
  // The .terminal file runs the same command, with the XML escaped.
  const plist = macLauncher("Bob's <Band> & Co.qxw");
  assert.match(plist, /<key>CommandString<\/key>/);
  assert.ok(plist.includes("&lt;Band&gt; &amp; Co.qxw") && !plist.includes("<Band>"));
});

test("the Mac launcher finds a show Spotlight hasn't indexed, and says so when it can't", () => {
  const { root, env } = fakeMac(false);
  writeFileSync(join(root, "bin", "mdfind"), "#!/bin/bash\nexit 0\n");
  mkdirSync(join(root, "home/Documents/Band"), { recursive: true });
  writeFileSync(join(root, "home/Documents/Band", "New show.qxw"), "<Workspace/>");
  const out = execFileSync("bash", ["-c", macLaunchCommand("New show.qxw")], { env }).toString();
  assert.ok(out.includes(join(root, "home/Documents/Band", "New show.qxw")));
  const run = spawnSync("bash", ["-c", macLaunchCommand("Nowhere.qxw")], { env, input: "\n" });
  const missing = run.stdout.toString();
  assert.equal(run.status, 1);
  assert.match(missing, /Couldn't find Nowhere.qxw/);
  assert.ok(!missing.includes("--args"));
});

test("the Windows launcher opens the show beside it; names are safe for files", () => {
  const bat = windowsLauncher("50% Off - Full set.qxw");
  assert.ok(bat.includes(`set "SHOW=%~dp050%% Off - Full set.qxw"`));
  assert.ok(bat.includes(`"C:\\QLC+\\qlcplus.exe" -o "%SHOW%" -p -f -w`));
  assert.ok(bat.includes(`"C:\\QLC+5\\qlcplus-qml.exe" -o "%SHOW%" -f -w`));
  assert.ok(bat.includes("\r\n"));
  assert.deepEqual(launcherNames("AC/DC: Live?"), { mac: "Open AC DC Live in QLC+.terminal", windows: "Open AC DC Live in QLC+.bat" });
});

test("live aiming: a head's pan and tilt, and its beam on, as QLC+ channel numbers", async () => {
  const { aimValues, liveMessage } = await import("../src/core/index");
  const profile = { pan: 0, panFine: 1, tilt: 2, tiltFine: 3, masterDimmer: 5, heads: [{ red: 6, green: 7, blue: 8 }], shutters: [{ channel: 4, name: "Shutter", capabilities: [{ min: 0, max: 7, name: "Closed", preset: "ShutterClose" }, { min: 8, max: 15, name: "Open", preset: "ShutterOpen" }] }] } as unknown as Parameters<typeof aimValues>[0];
  // Universe 2 (index 1), address 1 (index 0): QLC+ numbers its channels from 1 across universes.
  const v = aimValues(profile, { universe: 1, address: 0 }, 42, 200);
  const at = (ch: number) => v.find((x) => x.address === 512 + ch + 1)?.value;
  assert.deepEqual([at(0), at(1), at(2), at(3), at(5), at(6), at(7), at(8), at(4)], [42, 0, 200, 0, 255, 255, 255, 255, 12]);
  assert.equal(liveMessage({ address: 513, value: 42 }), "CH|513|42");
});

test("a gig launcher leaves QLC+'s web access off", () => {
  const { env } = fakeMac(false);
  const out = execFileSync("bash", ["-c", macLaunchCommand("Bob's Band - Full set.qxw", { web: false })], { env }).toString().split("\n");
  assert.ok(!out.includes("-w") && out.includes("-p"));
  assert.ok(!windowsLauncher("X.qxw", { web: false }).includes(" -w"));
  assert.ok(windowsLauncher("X.qxw").includes(" -w"));
});
