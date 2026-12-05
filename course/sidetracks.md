# Sidetracks: real bugs, taken apart

*A companion to the course. The chapters show how Lightsmith is built when things go to plan; the [deep dives](deep-dives.md) explain the hard ideas from scratch. Sidetracks are the third kind of lesson: a real bug from building the app, followed from the first report to the fix. Each is short enough to read in one sitting, and each teaches something no tidy chapter can: how to find a problem you didn't expect.*

## How to read a sidetrack

Every sidetrack has the same parts:

- **What the user saw.** The report as it came in, usually from Jason testing with his band's songs. Reports describe symptoms, not causes, and are often slightly off ("it only flashes", "it doesn't always happen"). That's normal: the first job is to turn a symptom into something you can make happen on purpose.
- **What was really going on.** The cause, explained from the ground up.
- **How it was found.** The steps that led there, including the ones that didn't work. This is the part to study: the method carries over to bugs you'll meet; the specific fix usually doesn't.
- **The fix.** What changed, with the real file and function names, and *why this fix* rather than another.
- **The lesson.** The general rule, in a sentence or two.
- **Try it.** A small exercise, often breaking the fix on purpose in your learner build to watch the bug come back.

Each sidetrack lists the chapters it belongs to. Read it after building that chapter, or whenever a bug like it shows up in your own work.

| # | Sidetrack | Kind of bug | Chapters |
|---|---|---|---|
| 1 | [The chaser that only flashed](#st-1) | Two clocks that disagree | 18, 21 |
| 2 | [The timeline that jumped back](#st-2) | A helper that fights the user | 16 |
| 3 | [Settings sliding under the stage](#st-3) | CSS grid sizing | 18 |
| 4 | [A status bar in the sidebar](#st-4) | CSS grid auto-placement | 17, 18 |
| 5 | [An MP3 that lies about where it is](#st-5) | Trusting a reported value | 16 |
| 6 | [The preview hid what the show played](#st-6) | Two copies of one rule | 18, 21, 22 |
| 7 | [Full screen ran slower](#st-7) | Rendering cost | 18 |
| 8 | [A class name that meant two things](#st-8) | The CSS cascade | 8, 19 |
| 9 | [A menu that opened behind a dialog](#st-9) | The top layer | 21 |
| 10 | [Colors that refused to turn](#st-10) | Nearest-match with no limit | 19 |
| 11 | [A chaser that played for one beat](#st-11) | A default that didn't follow the choice | 21 |

---

<a id="st-1"></a>

## 1. The chaser that only flashed

**Chapters:** 18 (the stage preview), 21 (events and chasers). **Read first:** [deep dive 20, chasers](deep-dives.md#dd-20) and [21, slicing a section into stretches](deep-dives.md#dd-21).

**What the user saw.** Jason added an event to the Verse Outro of "Hands of Another": at bar 128, beat 3, run his "Hands Intro Lightning Sequence" chaser for 17.87 beats. When the song played, the preview showed a quick flash and nothing more. Odder still, the **Play now** button in the chaser's editor showed a single light that wasn't in the chaser at all. Yet the little hover preview in the chaser list played the whole sequence correctly.

**What was really going on.** There were two separate bugs, and they looked like one.

*Bug one: two clocks.* A section with events is played as a list of **stretches**: from the section's start to the first event, the event itself, the time after it, and so on (`sectionPhases` in `src/core/stops.ts`). For each stretch, `phaseLook` builds the look that plays. The QLC+ show plays each stretch as a fresh step, whose clock starts at zero when the stretch begins. So `phaseLook` times everything *from the stretch's start*: a chaser event starting with its stretch gets `delay: 0`.

The preview draws each stretch too, but for a stretch where no event replaces the whole look (a chaser event is a layer *over* the look, not a replacement), it keeps drawing on the **section's** clock. That's deliberate: patterns and moving-head sweeps then carry on smoothly instead of jumping back to their start at every event. So the preview set its SVG's clock to "11.7 seconds into the section", and then drew a chaser that said "start at 0 seconds". In the preview's time, the chaser had started 11.7 seconds ago. Jason's chaser runs Once and takes 6.8 seconds, so it had already finished: all that was left was the tail end, a flash.

*Bug two: Play now played the wrong thing.* In an event, **Play now** called the same function as the section's Replay button: play the section from its start. The event was 27 beats in, so for the first 11 seconds the preview showed the Verse Outro's own look. The "single light" was just that look.

The hover preview worked because it builds a section containing only the chaser (`chaserAlone`), with no events and no stretches, so there was no second clock to disagree with.

**How it was found.**

1. *Reproduce with the user's own data.* Guessing at the setup would have taken longer than getting it. Jason's project file was on his Mac, so it was copied into the test environment and loaded into a headless browser by writing it straight into `localStorage` (the same key the app's store reads). The event was added to the project in the same script.
2. *Look at the output over time.* The bug is about timing, so a single screenshot can't show it. The script pressed Play just before the event and took a screenshot every 300 ms, then tiled them into one image. Twenty frames, no lightning in any of them: reproduced.
3. *Split the two symptoms.* The Play now frames showed the Verse Outro's look for many seconds. Reading `playInView` showed it replays from the section's start, with no idea where the event was. That explained the second symptom on its own.
4. *Follow the data for the first symptom.* The hover preview worked and the timeline didn't, so the difference had to be in what each one gives `SectionLook`. Reading `StopsPreview` (in `StagePreview.tsx`) side by side with `phaseLook` turned up the mismatch: `from` (where the SVG's clock is set) used `ph.startMs + into` for layered stretches, while the chaser's `delay` was relative to `ph.startMs`.

**The fix.** Convert one clock to the other at the boundary, in one small function:

```ts
// StagePreview.tsx
function onSectionClock(look: Section, ms: number): Section {
  if (ms <= 0) return look;
  const sec = ms / 1000;
  const effects = { ...look.effects };
  if (effects.lightning && effects.lightningDelaySec !== undefined) effects.lightningDelaySec += sec;
  if (effects.blinder) effects.blinderDelaySec = (effects.blinderDelaySec ?? 0) + sec;
  return { ...look, effects, ...(look.sequences ? { sequences: look.sequences.map((u) => ({ ...u, delay: u.delay + sec })) } : {}) };
}
```

`StopsPreview` calls it for every stretch drawn on the section's clock. Searching for anything else timed "from the start" found two more cases with the same bug, the **Lightning** and **Blinder hit** event effects, which the same function now converts. For Play now, the replay request (`Replay`) already had an optional `at` (seconds into the section); the event's Play now now passes the event's start, so the preview starts there.

*Why convert in the preview, not in `phaseLook`?* `phaseLook` is shared with the QLC+ export, and its timing is right for the show, where each stretch really does start a fresh clock. The preview is the one that chose a different clock, so the preview converts. Changing the shared function would have fixed the preview and broken the show.

**The lesson.** Whenever two parts of a program measure time (or position, or money), write down where each one's zero is. A mismatch doesn't crash. It shows up as something that is *nearly* right, or right only in some cases, which is much harder to spot.

**Try it.** In your learner build, remove the `onSectionClock` call and add a chaser event halfway through a section. Play it from the timeline, then from the section's start with Loop on. Work out from the code why one of them is still right.

---

<a id="st-2"></a>

## 2. The timeline that jumped back

**Chapters:** 16 (the timeline). **Read first:** [deep dive 22, the timeline's geometry](deep-dives.md#dd-22).

**What the user saw.** Zoomed in to place an event on an exact sixteenth, Jason dragged the playhead and the whole timeline sometimes slid back to the start of the section, losing his place. "It doesn't always happen, and I can't tell you what leads up to it."

**What was really going on.** The timeline has a helpful effect: when the selected section changes, scroll so it's in view. It was written for the common case (you add a section at the end of a long song, and the timeline brings it into view), and its rule was: *if the block isn't fully visible, scroll until it is.*

Zoomed in, a section is wider than the whole timeline. It can never be fully visible, so the rule always fired, and "until it is" meant scrolling to the block's left edge. The selection changes in two ways the user doesn't think of as "selecting": dragging the playhead across a section boundary while stopped (the section you land in is selected), and pressing on a block, for example just beside the playhead's handle. So it only happened when a drag crossed a boundary, which is why it seemed random.

**How it was found.** Reading the code for anything that sets `scrollLeft` turned up three candidates, and any of them could have been it. Rather than reason about which, the test page **logged every scroll with a stack trace**:

```js
// In a Playwright init script: wrap the scroll APIs so each call reports who made it.
const d = Object.getOwnPropertyDescriptor(Element.prototype, "scrollLeft");
Object.defineProperty(Element.prototype, "scrollLeft", {
  get() { return d.get.call(this); },
  set(v) { console.log("scrollLeft=" + v, new Error().stack); d.set.call(this, v); },
});
for (const k of ["scrollIntoView", "scrollBy", "scrollTo", "focus"]) {
  const orig = HTMLElement.prototype[k];
  HTMLElement.prototype[k] = function (...a) { console.log(k, new Error().stack); return orig.apply(this, a); };
}
```

One run (zoom in, scroll to the middle of a long section, click there, drag the ruler across a boundary) printed a single `scrollBy` from a React passive effect: the "keep the selected section in view" effect. A guess would probably have blamed the zoom code instead.

**The fix.** Two rules in that effect (`SongsPage.tsx`):

- A block wider than the timeline counts as *in view* if any part of it shows. Only when it's entirely off screen does the timeline scroll, and then to its nearer end.
- Nothing scrolls while the playhead is being dragged (`scrubbingRef`).

While there, a rarer jump was closed: pressing zoom when already fully zoomed left a stale "zoom around this point" anchor behind, which a later resize would apply. `zoom()` now returns early when the scale wouldn't change.

**The lesson.** An automatic scroll needs a rule for things bigger than the viewport, and it should stand down while the user's hands are on the thing it would move. And when you can't tell which of several pieces of code caused a side effect, instrument the side effect itself.

**Try it.** Put the old rule back and reproduce the jump. Then use the logging script above to find it without reading the code first.

---

<a id="st-3"></a>

## 3. Settings sliding under the stage

**Chapters:** 18 (the section editor frame). **Read first:** [deep dive 24, CSS layout for app screens](deep-dives.md#dd-24).

**What the user saw.** With the section list open on the left, an open chaser event's controls ran out of the settings column and disappeared under the stage preview on the right. Jason couldn't reproduce it after a refresh.

**What was really going on.** On a wide screen the editor is a grid: settings on the left (at least 520 px), a drag handle, and the stage on the right. The settings column was set up correctly (`minmax(0, 1fr)`, `min-width: 0`). The problem was further in: the Events card (`.events`) and the chaser box inside an event (`.event-chaser`) were grids **with no columns set**. A grid with no `grid-template-columns` gets one *implicit* column sized `auto`, and an `auto` track is at least as wide as the widest thing in it. The chaser dropdown and the step table wanted about 740 px, so the column was 740 px and pushed out of its 500 px card. `min-width: 0` on the card didn't help: the card was the right size; its *track* was the wrong size.

It came and went because the settings column's width depends on the window width, whether the list is open, and where the stage's handle was dragged. After the refresh, one of those was different.

**How it was found.** By measuring instead of looking. A Playwright script opened every tab with the list open, at three window widths, and walked every element in the settings column, reporting any whose right edge passed the column's. It also reported each element wider than its parent, which pointed straight at `.events` (500 px) holding three children at 739 px, with `getComputedStyle(...).gridTemplateColumns` reporting `738.578px`.

**The fix.**

```css
.events,
.event-chaser {
  grid-template-columns: minmax(0, 1fr);
}
```

`minmax(0, 1fr)` means "the space there is, and never less than nothing", so wide content has to wrap or scroll inside it. The same script found the Extra channels rows (a fixed five-column grid needing about 470 px), which now stack like the phone layout when their container is under 520 px, using a container query on `.extra-rows`.

**The lesson.** For a one-column grid holding content you don't control, always write the column as `minmax(0, 1fr)`. And layout bugs that depend on width should be hunted by script at several widths, not by eye at one.

**Try it.** Make a grid with no columns, put a long unbreakable word in it, and put the grid in a 200 px box. Then add `grid-template-columns: minmax(0, 1fr)` and `overflow-wrap: anywhere`.

---

<a id="st-4"></a>

## 4. A status bar in the sidebar

**Chapters:** 17 (the section list), 18. **Read first:** [deep dive 24](deep-dives.md#dd-24).

**What the user saw.** With the section list open, pressing Play dropped the whole editor down below the list, into the left column.

**What was really going on.** While a song plays, a bar appears above the editor: "The settings follow the music". It's a child of the same grid as the list and the editor (`.songs-body`), which has two columns when the list is open. Nothing said which column the bar belonged in, so CSS **auto-placement** put it in the first free cell: column 1, next to the list. The editor, next in line, wrapped to the next free cell: row 2, column 1, under the list. Without the list the grid has one column, so the bug never showed there.

**The fix.** Place them explicitly: the list in column 1, spanning two rows when the bar is there (`:has(> .follow-bar)`), and every other child in column 2.

**The lesson.** Auto-placement is fine while a grid's children never change. A child that comes and goes (a banner, a status bar, an error) needs an explicit place.

---

<a id="st-5"></a>

## 5. An MP3 that lies about where it is

**Chapters:** 16 (the timeline and the recording). **Read first:** [deep dive 18, playing in time](deep-dives.md#dd-18).

**What the user saw.** Events Jason placed by ear landed on time in one playthrough and late in the next, by different amounts depending on where he'd clicked in the timeline.

**What was really going on.** The recording played in an `<audio>` element, and the playhead trusted its `currentTime`. For a variable-bitrate MP3, the browser can't know exactly which byte holds second 63, so a seek *estimates*. It landed up to 0.28 s early or late, while `currentTime` reported exactly the time it had been asked for. Every jump moved the error.

**How it was found.** Not by reasoning about which component was wrong, but by measuring against a known signal: a click on every second, jumps to set times, and the clicks detected as they came out of the speakers. WAV, M4A and constant-bitrate MP3 were within about 30 ms; VBR MP3 was all over the place.

**The fix.** `SongPlayer` (`src/ui/songAudio.ts`) decodes the whole recording once with the Web Audio API and plays it from an `AudioBufferSourceNode`, which starts at an exact sample. Its clock is the sound card's, corrected for output delay (`getOutputTimestamp`, `outputLatency`), so it matches what you hear, even through Bluetooth headphones. It answers to the same names the app used on the audio element (`paused`, `currentTime`, `play`, `pause`), so the rest of the app barely changed.

**The lesson.** A value an API reports is its promise, not proof. When two things disagree, measure each against something you know is right.

---

<a id="st-6"></a>

## 6. The preview hid what the show played

**Chapters:** 18, 21, 22 (the generator).

**What the user saw.** "First Time" started in QLC+ with lightning, but the preview showed a clean fade from dark.

**What was really going on.** The export was right and the preview was wrong. The preview had its *own* idea of lightning (a mild flash every few seconds), while the show played one burst at the start. And it drew the lightning inside the section's picture, so a slow fade-in faded the strikes to nothing.

**How it was found.** By reading the exported `.qxw` file, function by function from the song's Show down, instead of reasoning about what it probably contained. The Intro had Lightning switched on.

**The fix.** One table, `LIGHTNING_BURST`, that the generator turns into a QLC+ chaser and the preview turns into an SVG animation. The fade now applies only to the lights (`.look-body`), so a strike goes over the top at full.

**The lesson.** When a preview and an export describe the same thing, give them one source to read. The same bug came back later in another form (Beat pulse lit the wrong lights in the preview), with the same fix.

---

<a id="st-7"></a>

## 7. Full screen ran slower

**Chapters:** 18.

**What the user saw.** Events looked later in the full-screen preview than in the small one.

**What was really going on.** At full screen each frame took about 50 ms (some up to 270 ms), against 17 ms small. Almost none of it was the app's JavaScript: it was the browser painting eight wide SVG blurs (`feGaussianBlur`). A blur's cost grows with the number of pixels it covers, so it was fine small and slow large.

**How it was found.** The Long Animation Frames API showed that frames were slow but the script wasn't, which pointed at painting. Switching effects off one at a time found the blurs.

**The fix.** Each halo is now the shape grown to where the blur would reach, faded by a radial-gradient mask (`glow`), with its centre dimmed by how much a blur would have spread it (`erf`, the error function). The two look the same side by side, and full screen is back to 60 frames a second. Drawing smaller and scaling up didn't help: the browser paints at the final size anyway.

**The lesson.** "Slow" has to be measured before it can be fixed, and the measurement often points away from your own code.

---

<a id="st-8"></a>

## 8. A class name that meant two things

**Chapters:** 8 (look and feel), 19. **Read first:** [deep dive 15, the CSS cascade](deep-dives.md#dd-15).

**What the user saw.** With no lights chosen, the light picker's chip became a tall, empty box.

**What was really going on.** The chip marked that state with the class `empty`. The app already had a global `.empty` for its big "nothing here yet" panels, with lots of padding and a column layout. Both rules matched, the global one won, and the chip's label was squeezed out of sight.

**How it was found.** By asking the browser which rules matched the element (the Styles panel in dev tools, or `getComputedStyle` in a script), rather than reading the stylesheet looking for the culprit.

**The fix.** The modifier is now `none-chosen`. **The lesson:** a modifier class needs a name specific to its component (`.lights-chip.empty` would have been safe; a bare `.empty` is a trap).

---

<a id="st-9"></a>

## 9. A menu that opened behind a dialog

**Chapters:** 21 (the chaser builder).

**What the user saw.** In the chaser builder, the light picker wouldn't open.

**What was really going on.** It did open, out of sight. The picker's panel is moved (portalled) to the end of `document.body` so nothing clips it. But the builder is a modal `<dialog>` opened with `showModal()`, which the browser draws in the **top layer**, above everything else on the page whatever its `z-index`, and it makes the rest of the page inert. The panel was underneath and unclickable.

**The fix.** The panel portals into `anchor.closest("dialog") ?? document.body`, and its Escape key calls `preventDefault()` so it closes just the panel, not the dialog.

**The lesson.** A modal dialog changes the rules for anything that floats. Test floating UI (menus, pickers, tooltips) inside one.

---

<a id="st-10"></a>

## 10. Colors that refused to turn

**Chapters:** 19 (colors), and the Song Builder. **Read first:** [deep dive 23, color for light](deep-dives.md#dd-23).

**What the user saw.** Recoloring a song around a new main color left its dark colors unchanged: a plum stayed plum.

**What was really going on.** `recolorSong` (`src/core/variety.ts`) turns every color round the color wheel by the same angle, then snaps each result to the nearest *named* color, so the song keeps readable color names. Named colors are mostly bright and saturated, so dark, greyish colors have few close neighbours. The nearest named color to "plum turned 120°" was plum itself.

**The fix.** Snap only when a named color is within a distance of 50 (in RGB, out of about 441 for black to white); otherwise keep the turned color as its own hex value. The song's palette also leaves out minor colors (under 0.35 of the main color's share), so a trace of one color doesn't drag the result around.

**The lesson.** "The nearest match" always finds something. Give it a limit, and decide what happens when nothing is close enough.

---

<a id="st-11"></a>

## 11. A chaser that played for one beat

**Chapters:** 21.

**What the user saw.** Jason picked a chaser for a new event and nothing seemed to happen. The event still had its default length of one beat, so the chaser was cut off before its first light showed.

**What was really going on.** Not a bug in any one line: a default (one beat, right for a drum hit) that didn't follow a choice that changed what a sensible default was. A notice did say the chaser was longer than the event, but it was easy to miss.

**The fix.** Choosing a chaser stretches a *shorter* event to one time through the chaser, as far as the section has room (`EventChaser` in `Sequences.tsx`). A longer event is left alone, so a looping chaser set to run several times isn't cut back. The chaser and the new length go in one edit, `onPick(id, length)`, not two in a row, because two quick updates built from the same list overwrite each other (see [deep dive 5, stale closures](deep-dives.md#dd-5)).

**The lesson.** When a choice changes what "sensible" means for another field, update that field with the choice. But never overwrite something the user set deliberately: only grow it, or only fill it when it's still the default.

---

*Sidetracks grow with the app: every bug worth learning from gets one. The running list of every change and its lesson is at the end of the [syllabus](00-syllabus.md).*
