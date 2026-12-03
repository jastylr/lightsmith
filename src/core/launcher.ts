/**
 * Launchers: small files beside the show file that open QLC+ with the show loaded, ready to play
 * (in Operate mode, full screen), so a gig starts with a double click.
 *
 * QLC+ takes the show and the mode on its command line (from QLC+'s main.cpp and qmlui/main.cpp):
 * -o/--open <file>, -f/--fullscreen, -w/--web (web access, for aiming heads live from Lightsmith), and in
 * QLC+ 4 -p/--operate. QLC+ 5 has no -p (and rejects
 * options it doesn't know), so the launcher checks which one is installed.
 *
 * On a Mac, a .command file needs to be marked executable, which a browser can't do; a Terminal
 * settings file (.terminal) runs its command when opened, with no such mark. A browser also can't
 * know where on the computer the folder is, so the Mac launcher finds the show by its name with
 * Spotlight (the newest, if there are copies). Windows batch files know their own folder.
 */

const xml = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
/** A string for a POSIX shell, in single quotes. */
const sh = (s: string) => `'${s.replace(/'/g, `'\\''`)}'`;

export const launcherNames = (title: string) => {
  const base = `Open ${title.replace(/[\\/:*?"<>|]/g, " ").replace(/\s+/g, " ").trim()} in QLC+`;
  return { mac: `${base}.terminal`, windows: `${base}.bat` };
};

/** The shell command the Mac launcher runs. */
/** What a launcher turns on: QLC+'s web access, so Lightsmith can aim heads and send shows to it. */
export interface LaunchOptions {
  /** On (the default) for rehearsal; off for a gig, where anyone on the network could reach it. */
  web?: boolean;
}

export function macLaunchCommand(showFile: string, opts: LaunchOptions = {}): string {
  const w = opts.web === false ? "" : " -w";
  return [
    `SHOW=${sh(showFile)}`,
    // QLC+ 4 installs as QLC+.app; prefer it, else any QLC+ app (QLC+ 5).
    `APP=""; for a in /Applications/QLC+.app "$HOME/Applications/QLC+.app" /Applications/QLC+*.app "$HOME"/Applications/QLC+*.app; do [ -d "$a" ] && { APP="$a"; break; }; done`,
    `if [ -z "$APP" ]; then echo "QLC+ isn't in your Applications folder."; read -r -p "Press Return to close. "; exit 1; fi`,
    // The newest file with exactly the show's name: Spotlight first, then a look through the usual
    // folders, for a show Spotlight hasn't indexed yet (just saved) or doesn't index at all.
    `FILE=""; NEWEST=0; pick() { while IFS= read -r f; do [ "$(basename "$f")" = "$SHOW" ] || continue; t=$(stat -f %m "$f"); [ "$t" -gt "$NEWEST" ] && { NEWEST=$t; FILE="$f"; }; done; }`,
    `pick < <(mdfind -name "$SHOW" 2>/dev/null)`,
    `[ -z "$FILE" ] && echo "Looking for $SHOW…" && pick < <(find "$HOME/Documents" "$HOME/Desktop" "$HOME/Downloads" "$HOME/Music" "$HOME/Library/Mobile Documents" -maxdepth 6 -type f -name "*.qxw" 2>/dev/null)`,
    `if [ -z "$FILE" ]; then echo "Couldn't find $SHOW. Open QLC+ and open it from the File menu."; read -r -p "Press Return to close. "; exit 1; fi`,
    // A running QLC+ ignores a file passed to it, so it has to be quit first.
    `while pgrep -x "qlcplus|qlcplus-qml" >/dev/null 2>&1; do echo "QLC+ is already open, so it can't take this show. Quit QLC+ (save first if you changed anything), then press Return."; read -r; done`,
    `if [ -e "$APP/Contents/MacOS/qlcplus-qml" ]; then open -a "$APP" --args -o "$FILE" -f${w}; else open -a "$APP" --args -o "$FILE" -p -f${w}; fi`,
    `echo "Opening $FILE in QLC+."`,
    `exit 0`,
  ].join("\n");
}

/** The Mac launcher: a Terminal settings file whose command opens the show in QLC+. */
export function macLauncher(showFile: string, opts: LaunchOptions = {}): string {
  return `<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
	<key>CommandString</key>
	<string>${xml(`bash -c ${sh(macLaunchCommand(showFile, opts))}; exit`)}</string>
	<key>ProfileCurrentVersion</key>
	<real>2.07</real>
	<key>RunCommandAsShell</key>
	<false/>
	<key>name</key>
	<string>Lightsmith</string>
	<key>shellExitAction</key>
	<integer>1</integer>
	<key>type</key>
	<string>Window Settings</string>
</dict>
</plist>
`;
}

/** The Windows launcher: a batch file that opens the show beside it in QLC+. */
export function windowsLauncher(showFile: string, opts: LaunchOptions = {}): string {
  const w = opts.web === false ? "" : " -w";
  const name = showFile.replace(/%/g, "%%");
  return [
    "@echo off",
    `set "SHOW=%~dp0${name}"`,
    `if exist "C:\\QLC+\\qlcplus.exe" (`,
    `  start "" "C:\\QLC+\\qlcplus.exe" -o "%SHOW%" -p -f${w}`,
    `) else if exist "C:\\QLC+5\\qlcplus-qml.exe" (`,
    `  start "" "C:\\QLC+5\\qlcplus-qml.exe" -o "%SHOW%" -f${w}`,
    `) else (`,
    `  echo QLC+ isn't in C:\\QLC+ or C:\\QLC+5. Open the show from QLC+'s File menu.`,
    `  pause`,
    `)`,
    "",
  ].join("\r\n");
}
