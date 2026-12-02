# Building Lightsmith: From a Browser App to a Full-Stack Product

*A hands-on course in TypeScript, React, Vite and Next.js, taught by building one real app, page by page*

## What this course is

> **New to Git and GitHub? Start at [Level 0: Your first commit](start-here-working-on-lightsmith.md).** It walks through making a change with GitHub Desktop, VS Code and the Terminal, from a branch on your Mac to the live site, with a cheat sheet. The course is played as levels: each chapter is a level with quests (real changes to the app), badges and a quiz. Track yours in [progress.md](progress.md).

This course teaches you to build Lightsmith yourself, so that afterwards you can maintain it and add to it on your own and only need help when you hit a real roadblock.

It follows the order an app is actually built in:

1. **Foundations.** What the app does, setting up the project, its structure and defaults, and the shared pieces every page relies on (the app shell, the data model, the store, the engine's building blocks).
2. **The pages, one at a time, in the order a user meets them.** Show file → Stage → Songs → Export. Each page is taught section by section, exactly as it appears on screen.
3. **Shipping it.** Building, testing and deploying, then a code audit that prepares for the next version.
4. **Part 2: the next version.** The blueprint for rebuilding Lightsmith on Next.js with a database, accounts, Stripe payments and server-side AI, again walked through page by page.

**How you'll learn: build it alongside the real thing.** In Chapter 2 you create your own fresh copy of the app (the *learner build*). Every chapter after that adds the next piece to it. The real Lightsmith repository is your answer key: when you're stuck, compare your code with the file the chapter names. By the end of Part 1 you'll have rebuilt the whole app yourself.

**Your starting point.** You know server-rendered PHP (requests, SQL, sessions, `.env`), and used C++ and Java years ago. The course skips basic programming syntax and spends its time on what's *different*: static types that vanish at runtime, components instead of templates, state that lives in the browser, build tools, and the client/server split that Next.js brings back. "Coming from PHP" boxes map each new idea onto what you know, and say where the comparison breaks down.

**Deep dives for the hard parts.** Some ideas need more than a chapter's worth of attention: immutability and undo, React effects and stale closures, recursion over XML, bit packing for MIDI, the trigonometry of moving lights, and more. These are explained from scratch, with small examples you can run, in the companion [deep dives](deep-dives.md). Each one is marked ● to ●●● for difficulty. A chapter that relies on one says so at the top, under **Needs special attention**: read the deep dive first, then build the chapter.

**Each chapter contains:**
- **Goals.** What you'll be able to do by the end.
- **On screen.** The part of the app the chapter builds, so you always know what you're making.
- **Files.** The real files to study, with their key functions.
- **Concepts.** The technology and patterns, taught when they're first needed, not all up front.
- **Build it.** Step-by-step work in your learner build.
- **Check yourself.** Questions that confirm the ideas stuck.
- **Needs special attention** (where it applies). The deep dives to read first.

**Tools you'll need:** Node.js 22 LTS, npm, Git and a GitHub account, VS Code, and a browser with developer tools. Part 2 adds Postgres, a Stripe test account and an Anthropic API key.

File paths refer to commit `06f1fd4` (22 November 2026). If a line has moved, search for the function or type name.

## Diagrams and pictures

Chapters use three kinds of visuals, picked for what each idea needs:

- **Mermaid diagrams** for structure and flow: architecture, component trees, data models, sequences of events and state changes. They're written as text inside the chapter files, so GitHub draws them automatically and you can edit them like code. To see them in VS Code, install the *Markdown Preview Mermaid Support* extension.
- **Annotated screenshots** of the real app for every page and section, with numbered callouts matching the chapter's headings. They're saved in `course/images/`.
- **Small SVG sketches** where neither fits, such as the stage geometry behind the preview, or how a timeline drag maps pixels to bars and beats.

For example, here is the app's overall architecture, which Chapter 1 explains:

```mermaid
flowchart LR
  subgraph Browser
    direction TB
    UI["Interface (src/ui)<br/>React pages and controls"]
    Store["Store (useLightsmith)<br/>state, saving, undo"]
    Engine["Engine (src/core)<br/>model, XML, generator, checks"]
    LS[("localStorage")]
    UI <--> Store
    Store --> Engine
    Store <--> LS
  end
  QXW["QLC+ show file (.qxw)"] -- "upload" --> Store
  QXF["Fixture definitions (.qxf)"] -- "upload or bundled library" --> Store
  Engine -- "download" --> OUT["Updated .qxw for QLC+"]
```

**Planned diagrams by chapter**

| Chapter | Diagrams |
|---|---|
| 1. What we're building | Architecture (as above); the user's journey through the four pages, with the data each produces |
| 2. Project setup | Folder structure and the import rule (`core` never imports `ui`); what happens from `index.html` to `<App />`; dev server vs production build |
| 3. JavaScript | PHP vs JavaScript request/event models; the event loop and promises |
| 4–5. TypeScript | Compile time vs runtime: where types exist and where they're gone; how Lightsmith's main types relate |
| 6–7. React | The component tree; one render cycle (state change → re-render → screen); how a controlled input works; effect lifecycle and cleanup |
| 8. App shell | Component tree of the shell; annotated screenshot of the menu and layout |
| 9. Data model | Class diagram of `Project`, `Rig`, `Song`, `Section`; how a light's color and brightness are resolved (mood and energy → kind of light → individual light) |
| 10. Store | Sequence: a click → `change()` → undo history → save; state diagram of undo with gestures |
| 11. XML toolkit | XML text → token stream → element tree → text again |
| 12. Show file | Annotated page screenshot; flowchart of `addFiles` routing each file type; how a fixture becomes a profile |
| 13–14. Stage | Annotated page screenshot; how QLC+'s 3D view becomes positions, sides and order; job versus place; sequence of a drag |
| 15–21. Songs | Annotated screenshot for each section; component tree of the Songs page; timeline resize and playback sequences; how a section's settings flow into the preview |
| 22. Export | Annotated page screenshot (whole set and one song); the Show control page and a printed cheat sheet; how a MIDI message becomes a QLC+ input channel; flowchart of `generateSong` and `generateSet`; which QLC+ functions one section becomes; where the Virtual Console frame is placed |
| 23. Deploying | The GitHub Actions pipeline, from push to live site |
| 24. Audit | Before/after: today's store vs the split, repository-based design |
| 25. Next.js | PHP request cycle side by side with Server and Client Components |
| 26. Migration | Target folder map; the step-by-step migration as a timeline |
| 27. Database | Entity-relationship diagram of the full schema |
| 28. Auth | Sign-in sequence; where ownership checks sit in a request |
| 29–30. Pages on the server | Sequence of autosave; sequence of a server-side export and download |
| 31. Stripe | Checkout and webhook sequence, showing what the browser can and can't be trusted with |
| 32. AI | Sequence of "Suggest a look": browser → server → Anthropic API → validation → undoable edit |
| 33–35. Shipping | Deployment architecture; the eight-milestone plan as a Gantt-style chart |

---

# Part 1 — Building the Vite + TypeScript app

## Section A — Foundations

### Chapter 1. What we're building and how it fits together

**Needs special attention.** Read these deep dives first: [17. DMX, HTP and LTP](deep-dives.md#dd-17) ●●.

**Goals.** Understand the product, its users and its domain well enough to make design decisions yourself.

**On screen.** The whole app: the left menu's four steps, and what each page produces.

**Concepts.**
- The problem: a band wants lighting cues per song section, and QLC+ (free lighting software) runs the lights. Lightsmith writes files QLC+ opens; it never talks to the lights itself.
- Just enough lighting to follow along: DMX channels, fixtures and their *modes*, intensity vs color channels, moving heads (pan and tilt), and the QLC+ ideas the app generates: scenes, RGB matrices, EFX, chasers, collections and the Virtual Console.
- QLC+'s two file types: the workspace or show file (`.qxw`) and the fixture definition (`.qxf`). Both are XML.
- The user's journey and the data each step produces: workspace → rig → songs and sections → an updated workspace.
- The architecture in one picture: an **engine** (`src/core`, plain TypeScript, no browser code) and an **interface** (`src/ui`, React), and why keeping them apart matters (testing now, a server later).
- Why browser-only for version 1: no server costs, and the user's files never leave their computer.

**Files.** `README.md`, `docs/qlc-notes.md`, `src/core/index.ts`.

**Build it.** No code yet. Sketch the four pages on paper and list the data each one needs and produces.

**Check yourself.** Which page could you delete without the engine noticing? What would break if the engine imported React?

---

### Chapter 2. Setting up the project: tools, framework and structure

**Goals.** Create the learner build from nothing, with the same tooling, settings and folder structure as Lightsmith.

**On screen.** A blank page that says "Lightsmith", reloading instantly as you edit.

**Concepts.**
- Node.js and npm. Node runs your tools here; it doesn't serve your pages in production. `package.json` holds dependencies, dev dependencies and scripts; the lockfile and `node_modules` follow from it. *Coming from PHP: `composer.json` plus a Makefile in one file.*
- Creating a Vite + React + TypeScript project, then trimming the template down to Lightsmith's shape.
- How a browser app starts: `index.html` → `src/main.tsx` → `<App />`. No server renders pages per request.
- `tsconfig.json`, setting by setting: `strict`, `noUncheckedIndexedAccess`, `noUnusedLocals` (the setting that once failed this project's CI), `isolatedModules`, `moduleResolution: "Bundler"`, `jsx: "react-jsx"`.
- `vite.config.ts` and `base: "./"` for static hosting.
- The folder structure and its rules: `src/core` never imports `src/ui`; `tests/` mirrors the engine; `public/` is copied as-is; `scripts/` holds build helpers.
- App-wide constants in `src/config.ts` (the app's name lives in one place).
- Git and GitHub: first commit, `.gitignore`, pushing a repository.

**Files.** `package.json`, `tsconfig.json`, `vite.config.ts`, `index.html`, `src/main.tsx`, `src/config.ts`, `.gitignore`.

**Build it.** Create the project, match the settings, create the folders, and push it to a new GitHub repository.

**Check yourself.** What does `npm run dev` start, and what does `npm run build` produce? Why does the build run `tsc --noEmit` before `vite build`?

---

### Chapter 3. Modern JavaScript for a PHP developer

**Needs special attention.** Read these deep dives first: [12. asynchronous code](deep-dives.md#dd-12) ●●.

**Goals.** Be fluent in the JavaScript underneath TypeScript, especially where it behaves differently from PHP.

**Concepts.**
- Where JavaScript runs in this project: in the browser (the app) and in Node (tools and tests). *Coming from PHP: there's no request that starts and ends; the page stays alive and responds to events.*
- `const` and `let`, block scope, and why `var` isn't used.
- Values and comparison: `===` vs `==`, truthy and falsy, `null` vs `undefined`, numbers (one number type) and strings.
- Objects and arrays compared with PHP arrays: PHP's one array type splits into objects (keyed records), arrays (lists) and `Map`/`Set`. References vs copies.
- Functions: arrow functions, default and rest parameters, functions as values, closures (used everywhere in React).
- Destructuring and spread: `const { mood, energy } = section`, `{ ...section, bars: 8 }`. These are the backbone of Lightsmith's "copy, don't modify" style.
- Array methods in place of loops: `map`, `filter`, `find`, `some`, `every`, `reduce`, `flatMap`.
- Template literals, optional chaining (`?.`) and nullish coalescing (`??`).
- Modules: `import`/`export`, default vs named exports. *Coming from PHP: like `require` plus namespaces, but resolved at build time.*
- Asynchronous code: the event loop, callbacks, promises, `async`/`await`, and why `fetch` and file reading are asynchronous in the browser.
- Classes (briefly, since Lightsmith uses only one or two) compared with PHP and Java classes.
- The browser environment: `window`, `document`, events and timers, and `localStorage`.

**Files.** `src/core/model.ts` and `src/core/rig.ts` (array methods, spread and destructuring throughout), `src/ui/store.ts` (`fetch`, `async`/`await`, promises).

**Build it.** In a scratch file run with Node, rewrite five PHP snippets you know (an associative-array transform, a `foreach` with filtering, a sort, a JSON round trip, an HTTP request) in modern JavaScript.

**Check yourself.** What does `{ ...section, bars: 8 }` do to the original `section`? Why does `await` not freeze the page?

---

### Chapter 4. TypeScript, part 1: the essentials

**Needs special attention.** Read these deep dives first: [1. types that vanish](deep-dives.md#dd-1) ●●.

**Goals.** Read the types in Lightsmith and write your own data types with confidence.

**Concepts.**
- What TypeScript adds to JavaScript, and that types are erased before the code runs. *Coming from PHP: PHP checks type hints while running; TypeScript checks before running, then removes them. Nothing in the shipped JavaScript stops bad data, which shapes Chapters 9 and 10 and much of Part 2.*
- Basic types, type inference, and annotating function parameters and return values.
- `interface` and `type` for data shapes: `Section`, `Song`, `Project`, `RigFixture`. *Coming from Java/C++: closer to a struct or record than a class.* Structural typing: same shape means compatible.
- Optional fields (`notes?: string`) and how `undefined` flows through the code.
- Union and literal types as safe enums (`Role`, `Side`, `Transition`, `"mix" | "white" | number`).
- Narrowing: `typeof`, `in`, equality checks, and discriminated unions.
- Typing functions and callbacks, as in `onChange: (p: Partial<Section>) => void`.
- Reading compiler errors, and the editor features that make TypeScript worth it: autocomplete, go to definition, rename.

**Files.** `src/core/model.ts`, `src/core/presets.ts`.

**Build it.** Write the `Section`, `Song` and `Project` types in your build from a written description, then compare them with `model.ts`. Introduce three deliberate mistakes and read the errors.

**Check yourself.** If a saved project is missing a field that `Section` says is required, what catches it?

---

### Chapter 5. TypeScript, part 2: generics, strictness and the limits of types

**Needs special attention.** Read these deep dives first: [1. types that vanish](deep-dives.md#dd-1) ●●; [2. unions and narrowing](deep-dives.md#dd-2) ●.

**Goals.** Understand the more advanced TypeScript in Lightsmith, and where types stop protecting you.

**Concepts.**
- Generics: `UndoHistory<T>`, `Dropdown<T>`, `Map<number, FixtureProfile>`. *Coming from Java/C++: like Java generics or C++ templates, but checked only at compile time.*
- Utility types: `Partial`, `Record`, `Pick`, `Omit`, `ReturnType`, and `Partial<Record<ColorJob, number>>` for per-kind brightness.
- `as const`, readonly data, and deriving types from data tables (how `EffectId` and the presets stay in step).
- Type-only imports and the barrel file (`src/core/index.ts`).
- Strict settings in `tsconfig.json`, one by one, with the bug each prevents: `strict`, `noUncheckedIndexedAccess`, `noUnusedLocals` (the setting that once failed this project's CI).
- Escape hatches and when they're a smell: `as`, `!`, `any`, `unknown`.
- Types vs runtime checks: why `normalizeProject` exists, and a preview of Zod validation in Part 2.
- Typing React components and events (a bridge into Chapter 6).

**Files.** `src/core/history.ts`, `src/ui/controls.tsx` (generic `Dropdown`), `src/core/index.ts`, `tsconfig.json`.

**Build it.** Write a generic `UndoHistory<T>` from its tests, then compare it with the real one.

**Check yourself.** Why is `as Section` on data from `localStorage` dangerous, and what does the app do instead?

---

### Chapter 6. React, part 1: components, JSX and props

**Needs special attention.** Read these deep dives first: [16. accessible controls](deep-dives.md#dd-16) ●.

**Goals.** Understand how React builds an interface out of components, and read any component in Lightsmith.

**Concepts.**
- The idea: the interface is a function of data. You describe what the screen should look like for the current data, and React updates the page to match. *Coming from PHP: like a template partial that re-runs whenever its data changes, instead of once per request.*
- Components as functions that return JSX; what JSX compiles to.
- JSX rules: expressions in braces, `className`, conditional rendering, lists and `key`.
- Props: passing data down, callbacks up (`onChange`), and `children`.
- Composition: building pages from small components (`Group`, `Field`, `Dropdown`).
- Events: `onClick`, `onChange`, `onKeyDown`, `onPointerDown`, and React's event object.
- Controlled inputs: each field's value comes from data, and edits go back through `onChange`.
- The component tree of Lightsmith, from `App` down to a single slider.

**Files.** `src/main.tsx`, `src/ui/App.tsx`, `src/ui/controls.tsx` (`Field`, `Segmented`, `NumberInput`), `src/ui/SongsPage.tsx` (`Group`, `ChoiceCards`).

**Build it.** Build `Field`, `Segmented` and `NumberInput` in your build, and a page that uses them with hard-coded data.

**Check yourself.** What happens, step by step, when a user types into a controlled input? Why does every item in a list need a `key`?

---

### Chapter 7. React, part 2: hooks, state and re-rendering

**Needs special attention.** Read these deep dives first: [3. immutability and undo](deep-dives.md#dd-3) ●●; [4. renders, effects and cleanup](deep-dives.md#dd-4) ●●●; [5. stale closures and refs](deep-dives.md#dd-5) ●●●.

**Goals.** Understand state and effects deeply enough to build interactive pages without surprises.

**Concepts.**
- `useState`, re-rendering, and why state updates aren't immediate.
- Where state should live: lifting it up, passing it down, and keeping one source of truth.
- `useEffect` for syncing with the outside world (listeners, timers, `localStorage`), and cleanup.
- `useRef` for values that shouldn't cause re-renders, and for reaching DOM elements.
- `useMemo` and `useCallback`: what they do and when they're worth it.
- Closures and stale values: the "latest ref" pattern used for long drags and playback.
- Custom hooks as reusable logic: `useLightsmith`, `useSortable`, `useDismiss`.
- Portals for things that float above the page, and context for sharing data without passing props through every level.
- Common mistakes and how to spot them: infinite effect loops, missing dependencies, changing objects in place.

**Files.** `src/ui/controls.tsx` (`useDismiss`, `Dropdown`), `src/ui/useSortable.ts`, `src/ui/LightPicker.tsx` (portal and positioning).

**Build it.** Build a `Dropdown` with outside-click closing, then a small sortable list using your own hook.

**Check yourself.** Why do drags listen on `window` rather than the dragged element? What would go wrong if an effect added a listener without removing it?

---

### Chapter 8. The app shell: layout, navigation, look and feel

**Needs special attention.** Read these deep dives first: [15. the CSS cascade](deep-dives.md#dd-15) ●●; [16. accessible controls](deep-dives.md#dd-16) ●.

**Goals.** Build the frame every page lives in: the left menu, the steps, the main area, and the design system.

**On screen.** The logo and tagline, Undo and Redo (wired up in Chapter 10), the **Show** switch (Simple and Full; there were three levels at first), the four numbered steps with their status lines, and the main content area.

**Concepts.**
- The shell component: which step is showing, and how a page is chosen. (No router: step state is enough for a four-page app, and you'll see what Next.js's router changes in Part 2.)
- Step status lines computed from data ("8 fixtures", "1 song").
- Design tokens as CSS custom properties (`--house`, `--tungsten`, `--line`), and why the whole theme can change in one place.
- Layout with CSS Grid and Flexbox; the narrow-screen layout where the menu becomes a top bar.
- Folding the menu away for room (asked for by the band once the timeline grew): a button or Cmd/Ctrl+\\ folds it to a 64px strip of icons (logo mark, Undo, Redo, Save, each step's icon with its name and status as a tooltip), remembered in the browser. Why fold to icons instead of hiding it completely: the steps stay one click away. Animating `grid-template-columns`, turned off for reduced motion; keeping an accessible name (`aria-label`) when a button's text is hidden; folding only applies on wide screens (a `min-width` media query), since narrow ones already use the top bar; with the song list folded away, the page shows its own song picker (later folded into the title, see below). Two lessons from the band's first try: a small arrow tucked by the logo wasn't seen, so the sidebar now has a round handle on its edge (always in view, `position: fixed` at `var(--rail-w)`) and a labelled "Collapse sidebar" button at its foot; and folding gave no room because pages stopped at 1,320px wide, so the Songs page now uses the whole width, other pages grow by the 200px the sidebar gives back, and the timeline refits to its new width (a `ResizeObserver`) unless you've zoomed it yourself. A third: the fold first animated `grid-template-columns`, and it stuttered in about four steps, because changing a layout width makes the browser lay out the whole page again on every frame, and each new width also made the timeline refit and React re-render it. Animating width is expensive; `transform` and `opacity` are cheap (the compositor handles them without layout). So the width now changes in one step and only the sidebar's contents fade in (an `opacity` animation, replayed by keying the sidebar on its state), and the handle sits halfway down, by the steps.
- **New project** (asked for by the band: starting over was only on the Export page). A button under Save project, a + when folded, and the Export page's "Start over" now does the same thing through one shared function (`startNewProject`). It's greyed out when there's nothing to lose: the starter project is compared with a fresh one, ignoring ids (`JSON.stringify` with a replacer). Asking before something you can't undo, and offering the way out in the same dialog: the confirmation gained an optional third button ("Save project file", which saves and then reads "Saved" while the dialog stays open), with Tab cycling through however many buttons it has. Starting afresh also clears the undo history, because undo would otherwise bring back songs without their show file, and the page returns to the first step when there's no show file (an effect that watches `ready`).
- **One row for the song's name** (asked for by the band: a whole row held a song menu showing the same name as the title box under it). The title stays the place to rename the song, and an arrow-only menu sits right after it (the same `Dropdown`, with an `arrowOnly` option that drops the button's text but keeps an accessible name, `aria-label`). It shows on every layout, only when there's more than one song, and each choice shows the song's length like the sidebar does. A layout bug turned up in the screenshots: with the sidebar open on a 1440px window, the transport's counters squeezed into each other, because every display cell had `min-width: 0` and could shrink below its text. Now the counters don't shrink (`flex-shrink: 0`), only the section name gives way (with an ellipsis), and the transport moves to its own row under the title when there isn't room for it (a `min-width` on its slot in a wrapping flex row).
- **Lining up the display.** The labels under the transport's values sat at different heights, because each cell centred its own column and the values were different sizes. Now every cell's value sits in a band of the same height (`.lcd-cell > :first-child { height: 2.3rem }`, its contents centred) and the label follows, so all the labels share one line whatever is above them. A specificity catch on the way: that rule (two classes) beat `.lcd-section strong` (one class and an element), which quietly turned the section name into a flex box and lost its ellipsis; `.lcd-cell.lcd-section > strong` wins it back. The section name also grew to 1.5rem, close to the counters' size.
- **Lining up the display, properly this time.** The first fix gave every value a band of the same height and centred it, which lines up the labels but not the values: text is centred by its line box, not its baseline, and a 1.9rem monospace number and a 1.5rem sans-serif name sit at different heights in the same box. The real fix is baseline alignment across cells: the display became a two-row CSS grid, each cell spans both rows and passes them to its value and label with `grid-template-rows: subgrid`, and the values take `align-self: baseline`, so the browser lines every value up on one shared baseline whatever its size or font, with the labels on the row below. Checked at five window widths. The mute button turns red while the recording is muted (`aria-pressed` already told screen readers; now eyes can see it too).
- **Fewer tabs** (the band asked which could be combined). Nine settings tabs became seven: Focus joined Individual lights as **Lights** (both decide which lights stand out; Focus alone was one choice), and Chasers joined **Effects** (both are layered on top of the look). Inside a tab the old cards became subheadings, and what a level hides is now part of a tab rather than a whole tab ("More options" shows it). A tab remembered in the browser under an old name (`focus`, `sequences`) is mapped to its new home, so nobody lands on a tab that no longer exists. A good test for merging: do the two answer the same question for the person using them, and does either feel empty on its own?
- **Two levels instead of three.** Counting what each level hid settled it: Simple hid about seventeen settings, a real help to someone new, but Pro added only one, the moving heads' exact shape. So Standard and Pro became **Full**, and that one control folds away inside it under "Fine-tune the shape" (a `<details>` element, open from the start when something in it is set). A level saved under an old name is read as Full, so nobody loses a setting they could see. Lesson: when a choice barely changes anything, it costs more to explain than it gives.
- **Fades you can size** (asked for by the band: changes felt abrupt, and a spotlight on the rhythm guitarist should come up slowly). Before writing anything, the QLC+ source answered the real question, what a fade does: when a scene starts, each channel's fader starts from the universe's current value (`GenericFader::channelFaderLocked` calls `setCurrent(universe->preGMValue(...))`, in QLC+ 4.14 and 5) and glides to the scene's value. So a section's fade is a crossfade from whatever is on stage, and channels that don't change don't move: a section that is the previous look plus Focus, with a slow fade, is exactly a spotlight fading up. The model gains `fadeBeats` (missing means the old meanings: a beat for "fade", four bars for "build", so saved songs export the same), one `fadeInMs` in core used by the export and the preview, and a test that checks the scene's `FadeIn` in the file. The editor offers Change instantly or Fade in, with a length from a beat to 8 bars in the section's own bars. The preview fades too while the song plays: two slots take turns, the outgoing picture stays in its slot (so it keeps moving instead of restarting) and the new one comes up over it with an opacity animation. Laying an opaque picture at opacity t over the old one gives t × new + (1 − t) × old, a true linear crossfade with no dip; `isolation: isolate` keeps the pair's z-order from reaching the buttons over the preview.
- **Full screen, broken and mended.** The crossfade wrapped the preview's SVG in a `div`, and the full-screen rule was `.preview-frame:fullscreen > svg`, a child selector that no longer matched, so the picture fell back to its small size in the middle of the screen. A reminder that wrapping an element can quietly break CSS written for it; the rule now sizes the wrapper and the picture inside it. The band then asked for the transport in full screen: only the element in full screen (and what's inside it) is shown, so the transport bar is rendered a second time, through a second portal (`createPortal`), into a slot inside the preview, only while that slot is in full screen (a `fullscreenchange` listener checks `document.fullscreenElement.contains(slot)`). Both copies share the same state, so they can't disagree. Stopping no longer changes the section being edited while in full screen, since rebuilding the preview would end full screen.
- **Section markers** (asked for by the band, for full screen where the timeline isn't in view). Previous and next buttons beside Play, and the left and right arrow keys. The rule is the one recording programs use for markers: next goes to the next section's start; previous goes to this section's start, or to the one before when you're within its first second, so pressing twice steps back two. It lives in core as a small pure function (`sectionJump`) with its own test, and both copies of the transport and the keyboard use it. The arrow keys only act when nothing else wants them: not in a text box, a slider, a list or on a tab, but yes on the transport's own buttons, so they keep working after you click one. Two more buttons pushed the display past its room on narrow windows, so it now keeps a minimum width and moves under the buttons instead of squeezing.
- **Staying in full screen.** The band found that transport buttons in full screen often threw them out of it. The cause: jumping (or stopping) selected the section under the playhead, the settings panel is keyed by the selected section (`key={current.id}`), so React threw it away and built a new one, and the element in full screen went with it; a browser leaves full screen when that element leaves the page. Now, while in full screen, the timeline's choices only change what the preview shows (`stageId`, labelled "Showing"), and the section is selected when you leave full screen (a `fullscreenchange` listener). Jumping while the song plays doesn't select at all, since the playhead's own loop moves the highlight. Lesson: a `key` that changes rebuilds everything under it, including things the browser holds on to, like full screen, focus and text selection.
- **Movements sized in degrees, not guesses** (the band found every size but Small at every speed but Slow was "too fast for your heads"). The arithmetic showed why: QLC+'s EFX width is DMX steps each way, and on a head that pans 540° one step is about 2.1°, so the old Medium circle (width 70) swung about ±150° of pan, a circle as wide as the room, which a budget motor needs about 4 s to get round. Real shows use a few tens of degrees. The presets are now chosen as angles (a circle ±20° of pan, ±12° of tilt; the sweep ±50°) and stored as steps for a 540°/270° head; `moverShapeAt` scales them for heads with other ranges so the angle stays the same, and hand-set values stay exactly as set. A medium circle now keeps time every 2 beats at 138 BPM, which a new test checks. Lesson: when a safety check fires all the time, look at the inputs before loosening the check; here the check was right and the sizes were wrong.
- **Speed where it was missing, and copying a look** (both asked for by the band). Everything in a show is timed in beats, so the tempo is the master speed, and energy scales whatever is left on Auto; colors, moving heads and chasers already had their own pace. Patterns didn't, so a calm verse couldn't have a fast backdrop. `patternSpeed` (a multiple of the pattern's usual pace, missing means "follow the energy") and one `patternSpeedOf` feed the export's matrix step time and the preview alike. Copying a look reuses what presets already knew: `lookOf` and `applyLook` give `copyLook(from, to)`, which takes everything a preset keeps and leaves the name, length, tempo, links and cue, with a test that the copy shares nothing (`structuredClone`). In the editor, "Copy this look to…" (first in the Mood tab, then moved beside the section's name at the band's request, so it's there on every tab: a section-wide action belongs with the section, not with one tab; it sits outside the `aria-live` name so screen readers aren't told about the button each time the section changes) lists the song's other sections, ticks the ones with the same name, and asks before replacing, naming each section; one undo step covers them all. Reusing a well-tested building block made a new feature small.
- **Outside the app: from design to the real rig.** Two companion docs for the band, written before their first session with the real lights: a step-by-step rig test (lights only over Art-Net, one song clicked by hand, one MIDI device, a song played through, then more), and a plain-language primer on cues, MIDI messages and how QLC+ hears them (CCs on input channels 0-127, notes 128-255, program changes 384-511; a press moves the cue list, the release's value 0 is ignored). Lesson for any tool that writes files for another program: the user's real test is in that other program, so the handover (what to open, what you should see, what to check when you don't) is part of the product.
- **The mood as a starting point, made visible** (the band wanted a mood's pattern and movement with colors of their own). The model already worked this way: colors, color changes, pattern and movement each follow the mood (`"mood"`, or an empty color list) until set. What was missing was seeing it and getting out of it. The mood's colors couldn't be removed one by one, and removing your last color sent you back to the mood's. Now the mood's colors (dashed) can be removed, which makes the rest your own; a section always keeps one color; and "Pick my own instead" starts a palette from the first color you choose. Under the mood, a line names what still follows it and what is your own, each name a link to its tab. Lesson: a default that can be overridden is only half the design; people also need to see what is still a default, and a way out that doesn't take three steps.
- **A Custom mood.** For a look built from nothing: a mood that suggests nothing (one warm white, no pattern, still heads, steady colors), first in the list under "Start from scratch". It's an ordinary entry in the mood list, so the export, the preview, presets and copying a look needed no change, and the Mood tab's line says what is still plain. Adding it first in the list moved the fallback for an unknown mood (it was `MOODS[1]`), so the fallback now names its mood (`"moody"`), with a test: a position in a list is a poor way to name something that matters.
- One global stylesheet: how it's organized by page, and its main risk (the real `.brightness` name collision).
- The icon set as SVG paths, the logo, accessible icon-only buttons.
- App-wide keyboard shortcuts and where to register them.
- Levels with React context (`LevelProvider`, `useLevel`, `atLeast`): Simple and Full (at first Simple, Standard and Pro) only hide controls, never change the show. The level is a preference of the browser, not of the project, so it is saved on its own (`lightsmith.level.v1`), and someone who already has sections starts on Full so nothing they use disappears. Hidden controls are one "More options" click away, and the link says when hidden settings are in use (`MoreOptions`).

**Files.** `src/ui/App.tsx` (`LevelSwitch`), `src/ui/level.tsx`, `src/ui/styles.css` (tokens and shell), `src/ui/icons.tsx`, `src/ui/Logo.tsx`, `public/lightsmith-logo.png`, `public/favicon.png`.

**Build it.** Build the shell with four placeholder pages and a working step menu.

**Check yourself.** Why is the step state in `App` and not in each page?

---

### Chapter 9. The data model: presets, defaults and saved data

**Needs special attention.** Read these deep dives first: [1. types that vanish](deep-dives.md#dd-1) ●●; [2. unions and narrowing](deep-dives.md#dd-2) ●; [3. immutability and undo](deep-dives.md#dd-3) ●●; [17. DMX, HTP and LTP](deep-dives.md#dd-17) ●●.

**Goals.** Design Lightsmith's data the way the real app does: plain, serializable and versioned, with defaults that work for anyone.

**Concepts.**
- The model as a tree of plain data: `Project` → rig and songs → sections. Why plain data makes saving, undo, export and later a database simple.
- Immutability: every change creates a new object (`{ ...section, bars }`).
- Presets as data tables: moods, colors, patterns, movements, effects, section types and song templates. Adding a choice without touching logic.
- Defaults: `newSection`, `newSong`, `sectionsFromTemplate`, and the "works on any rig" principle.
- Derived values as functions, not stored fields: `sectionMs`, `lengthLabel`, `colorLayoutOf`, `lightLevels`.
- Where a light is, kept apart from what it does: `RigFixture.pos`, `height` and `upright`, and `mountOf` (on the floor, or hung from a truss when it's in the top half of the stage). The `moved` flag records a change made in Lightsmith. Position changes how a light is drawn and set up, never its colors.
- Layered settings, from general to specific: the mood and energy, then each kind of light (`colorLayout`, `brightness`), then individual lights (`lights`, `LightSetting`, `lightSetting`, `sitsOut`). The most specific setting wins, and anything left out stays automatic.
- Versioning and migration: `version: 1`, `normalizeSection`, and the Rain-to-Drizzle migration as a worked example. *Coming from PHP: like a database migration that runs on every load against data you don't control.*
- IDs: how they're made today and why that changes later.

**Files.** `src/core/model.ts`, `src/core/presets.ts`.

**Build it.** Write the model and a cut-down preset table (three moods, two patterns) in your build.

**Check yourself.** Why are presets *not* copied into each saved project?

---

### Chapter 10. The store: state, saving and undo

**Needs special attention.** Read these deep dives first: [3. immutability and undo](deep-dives.md#dd-3) ●●; [5. stale closures and refs](deep-dives.md#dd-5) ●●●.

**Goals.** Build the single place all project changes go through, with saving to the browser and undo/redo.

**On screen.** Work survives a reload; Undo and Redo in the menu work everywhere.

**Concepts.**
- One source of truth: the `useLightsmith` hook and its `change()` function.
- Saving to `localStorage`: keys, JSON, size limits, and what "saved" means when nothing leaves the browser. *Coming from PHP: like `$_SESSION`, except it lives on the user's machine and a server can't see or trust it.*
- Loading safely: `normalizeProject` on everything read back.
- Undo/redo as snapshots: `UndoHistory`, merging bursts of changes, gestures that make a drag one step, and why automatic updates don't count as steps.
- Keyboard shortcuts for undo (⌘Z, ⇧⌘Z).
- File downloads from the browser (`Blob`, `URL.createObjectURL`).

**Files.** `src/ui/store.ts`, `src/core/history.ts`, `src/ui/App.tsx` (shortcuts).

**Build it.** Build the store with save, load and undo in your build, and wire up the menu's Undo and Redo.

**Check yourself.** Why does `change()` read from a ref rather than the state variable? Why is losing undo history on reload acceptable today?

---

### Chapter 11. The engine's toolkit: XML and tests

**Needs special attention.** Read these deep dives first: [7. trees and recursion](deep-dives.md#dd-7) ●●; [13. pure functions and tests](deep-dives.md#dd-13) ●.

**Goals.** Build the low-level tools every page's engine work depends on, and the test setup that keeps them correct.

**Concepts.**
- Why a hand-written XML parser: it must run in Node tests (and later on a server), and QLC+ files must round-trip with as little change as possible.
- A small recursive-descent parser and serializer: tokens, attributes, text, the element tree. *Coming from C++/Java: the same technique as a compiler front end.*
- Tree helpers: `childElements`, `firstChild`, `walk`, `getAttr`/`setAttr`.
- Testing with Node's built-in runner and `tsx`: test files, fixtures, assertions, and running tests in CI. *Coming from PHP: PHPUnit without the weight.*
- Test fixtures: small made-up fixture definitions and a workspace.

**Files.** `src/core/xml.ts`, `tests/fixtures.ts`, `tests/core.test.ts` (the XML round-trip test).

**Build it.** Build the parser and serializer and a round-trip test.

**Check yourself.** What does "round-trip safe" mean, and why does it matter for a file the user also edits in QLC+?

---

## Section B — Page 1: Show file

### Chapter 12. The Show file page

**Needs special attention.** Read these deep dives first: [1. types that vanish](deep-dives.md#dd-1) ●●; [12. asynchronous code](deep-dives.md#dd-12) ●●; [14. module state and singletons](deep-dives.md#dd-14) ●.

**Goals.** Build the page where users bring in their QLC+ show and fixture definitions, and the engine code that understands them.

**On screen.**
- **The drop zone.** Drag in or choose `.qxw`, `.qxf` or a saved Lightsmith project (`.json`).
- **The fixture list.** Every fixture in the show, with its definition status: found, found in the bundled QLC+ library, or missing.
- **Help for missing definitions.** Where QLC+ keeps them on each operating system, and what to drop in.
- **Next.** Moving on to the Stage page.

**Concepts.**
- File input and drag-and-drop in the browser; reading files as text.
- Telling file types apart and routing each to the right parser (`addFiles` in the store).
- Reading a workspace: fixtures, functions and fixture groups (`parseWorkspace`).
- Reading QLC+ 5's 3D view (`<Monitor>`, `<Grid>`, `<FxItem XPos YPos ZPos XRot YRot ZRot>`): the stage size, and where each fixture is across, back to front and up, converted from feet and millimetres to shares of the stage (`StageSize`, `Placement`, `readStage`). Working out from three rotations whether a bar stands on its end (`standsUp`), and reading a moving head turned to face the back from QLC+'s Invert pan (`Placement.facesBack`). QLC+ places each fixture by its corner, not its middle, so the fixture's physical size from its definition (`<Physical><Dimensions>`, `fixtureSize`, `centreOf`, `cornerOf`) is needed to put it in the right spot, a bug found by comparing with a real show. Why QLC+ 4's 2D view is skipped.
- Reading a fixture definition and building a usable profile for the mode in use: master dimmer, color heads, pan/tilt, shutters (`parseFixtureDef`, `classifyChannel`, `buildProfile`). The "Colour" spelling trap.
- The bundled QLC+ fixture library: a build-time sync script, an `index.json`, fetched on demand.
- Status, empty and error states as first-class design.
- Treating input files as untrusted.

**Files.** `src/ui/ImportPage.tsx`, `src/core/workspace.ts`, `src/core/fixture.ts`, `src/core/rig.ts` (`matchProfiles`), `src/ui/store.ts` (`addFiles`, library lookup), `scripts/sync-fixtures.mjs`.

**Build it.** Build the page, the workspace reader and the fixture profiles; load your *CV Light Show* file and see your eight fixtures.

**Check yourself.** Why does a fixture need its definition *and* its mode before the app can light it?

---

## Section C — Page 2: Stage

### Chapter 13. The Stage page: rig model and automatic layout

**Needs special attention.** Read these deep dives first: [10. trigonometry for moving lights](deep-dives.md#dd-10) ●●●.

**Goals.** Model where each light is and what it does, as two separate things, and make a good first guess for any rig.

**On screen.** The stage as the page first shows it: every light where QLC+'s 3D view has it, each with a job already guessed.

**Concepts.**
- The rig: each fixture's job (backdrop, moving head, wash light, front, not used), and separately its place, side and order.
- Which source wins for a light's place: a move made in Lightsmith, then QLC+'s 3D view, then an automatic layout (`guessRig`). Loading a show file again clears the moves, so QLC+ is the source of truth.
- Guessing jobs from what a fixture can do and where it is (`guessRole`, `isBar`): a moving head is a moving head anywhere; a light in front of the stage starts as a front light.
- The automatic layout for shows with no 3D view (`ROLE_ROW`, `defaultPosition`); working out side and order from position (`settleRig`, `stageOrder`).
- The sync effect that keeps the rig in step with the workspace.

**Files.** `src/core/rig.ts`, `src/ui/store.ts` (rig sync effect).

**Build it.** Write the rig model and guessing logic, with tests.

---

### Chapter 14. The Stage page: the plan, dragging and the inspector

**Needs special attention.** Read these deep dives first: [6. measuring the page](deep-dives.md#dd-6) ●●; [15. the CSS cascade](deep-dives.md#dd-15) ●●.

**Goals.** Build an interactive stage users can check against the real thing and adjust by dragging.

**On screen.**
- **Two views.** From above (across and back to front, at QLC+'s stage size, with a metre grid) and from the audience (across and up, with the truss).
- **Light glyphs.** Bars (standing up or lying flat), moving heads, pars and front lights drawn in SVG, each with a colored ring for its job, and a legend.
- **Dragging.** Moving a light changes only where it is, never its job.
- **The tray.** Lights not in use.
- **The inspector.** The selected light's details, job buttons, where it is in metres or feet, "Put it back where QLC+ has it", mounting, which way a bar stands, which way a moving head faces (with an arrow on the plan), moving-head home pan/tilt, and the reverse switch.
- **Moving-head positions:** managing the rig's saved positions (renaming, adjusting, deleting), each head's pan and tilt, "Match" (`mirroredAim`), and an "Add a position" row.
- **Hung lights** show a hanger from above and hang from the truss from the audience; hung moving heads are drawn upside down.
- **Writing back.** On export, lights moved here are moved in QLC+'s 3D view too (`writePlaces`).

**Concepts.**
- Pointer events for dragging: start, track on `window`, end, and telling a click from a drag by distance.
- SVG in React: coordinates, groups and responsive sizing; mapping between stage shares and screen points in two different views.
- Separating identity ("what it does") from geometry ("where it is") in a UI, and why mixing them confused real users.
- Selection state and an inspector panel.
- Saving only on release, so a drag is one undo step.

**Files.** `src/ui/StagePage.tsx` (`StagePage`, `FixtureGlyph`, `Inspector`).

**Build it.** Build the plan, dragging and the inspector.

**Check yourself.** Why does the page tell a click from a drag by distance moved rather than by time? Why save the new position only when the mouse is released?

---

## Section D — Page 3: Songs

The Songs page is the heart of the app, so it gets several chapters, one per area of the screen, top to bottom.

### Chapter 15. Songs: the song list, header and new-song flow

**On screen.**
- **The song list** under "3. Songs" in the left menu, with lengths.
- **The header.** A title box that sizes to the title, add and delete icons, and song tempo (with a Tap button), length and section count.
- **The empty song.** Starting from a template or adding sections one by one.
- **Branded confirmations** for deleting.

**Concepts.** Lifting state to `App` so the menu and page share the current song; auto-sizing inputs; song tempo vs section tempo; promise-based dialogs (`askConfirm`), focus management and keyboard handling; narrow-screen fallbacks.

**Files.** `src/ui/App.tsx` (song list), `src/ui/SongsPage.tsx` (`SongsPage`, `SongStarter`), `src/ui/ConfirmDialog.tsx`.

---

### Chapter 16. Songs: the timeline

**Needs special attention.** Read these deep dives first: [4. renders, effects and cleanup](deep-dives.md#dd-4) ●●●; [5. stale closures and refs](deep-dives.md#dd-5) ●●●; [6. measuring the page](deep-dives.md#dd-6) ●●; [11. time, tempo and decimals](deep-dives.md#dd-11) ●.

**On screen.**
- **Blocks** sized by length, with heights showing energy.
- **The ruler.** Click it to jump to a point.
- **Dragging blocks** to reorder them.
- **Resizing** by dragging a block's right edge. A Snap setting (Bars, Beats, Off, remembered) decides the steps; while dragging, Option (Alt) snaps one step finer and Option+Shift doesn't snap at all, as in Logic Pro. Off is for songs not recorded to a click, where sections fall between beats. With snapping off, Shift+arrows step 50 ms (10 ms with Alt).
- **Auto-scroll and zoom.** Zoom out, Fit and zoom in.
- **Blackout blocks.**
- **The Add menu**, with Blackout first.
- **Keyboard.** Shift+arrows to resize, Delete to remove.
- **Playback.** Play, pause, back to start, Space, and the playhead.
- **Smooth hand-overs** (a bug report from the band: playback hung for a moment at each new block). The cause: playing selected each section as it was reached, so the whole settings panel and the stage preview were torn down and built again at every boundary, and the preview, set to loop, could start the section over just before the next one took over. The fix keeps two ideas apart: the section you're editing (`selected`) and the section that's playing (`playingId`). Only the preview and the timeline's highlight follow the playhead; the editor stays put, and when playback stops the playing section becomes the selected one. Measuring it: a `requestAnimationFrame` loop that logs frame gaps, with Chrome's CPU throttled through the DevTools protocol to stand in for a slower laptop.
- **Measuring on the band's own laptop.** The hitch didn't show on a fast test machine, so the timing ran in a browser on the band's 2019 MacBook Pro (Retina, Intel graphics). There the stage preview, not the app's code, set the pace: long frames with almost no script time (the Long Animation Frames API, `long-animation-frame`, splits a slow frame into script, style and layout, and rendering, which is how you tell code from drawing), and switching the SVG blurs off took frames from about 50 ms to about 34. A first fix: each blurred shape gets its own filter whose region (`filterUnits="userSpaceOnUse"`) is the shape plus three standard deviations, instead of one shared filter with a region generous enough for the smallest shape. The picture is the same, compared pixel by pixel. Lesson: measure on the hardware that has the problem, and check a page that isn't visible isn't being throttled (`document.visibilityState`).
- **The hitch was the waveform.** The band's report pinned it down: the playhead stopped exactly while the highlight moved from one block to the next, only with a recording loaded, and not when they'd just played that spot. The waveform was one SVG path with two points for every 10 ms of the song (about 50,000 for four minutes), stretched by CSS. Moving the highlight repaints the area around it, its glow reaches over the waveform, and repainting the waveform means tracing the whole path again; the browser keeps the traced result for a short while, which is why replaying the same spot straight away was smooth. Now the waveform is drawn once into a `<canvas>` (one column per 10 ms, up to 16,384 columns, the loudest moment when several share a column) and CSS stretches the picture: redrawing a picture costs next to nothing. Lessons: a big vector shape is cheap to draw once and expensive to draw again; things that look unrelated share pixels; a careful description from the person who sees the bug can be worth more than a profiler. Found on the way: loading the right recording on a new computer did nothing, because the song kept the same key (it is the same file) and the hook only reloaded when the key changed; a `version` counter now reloads it.
- **The song's recording** (added when the band asked for audio to lay songs out against). Add a sound file, or drop one on the timeline. Its waveform appears under the blocks, with bar lines to line the sections up by eye. Click the waveform to play from there, or drag it sideways to slide the recording under the sections. "Recording starts at" places the recording's start on the timeline: 13s brings the music in 13 seconds into the song, after a sample the band plays live, and a minus time such as -4s skips a count-in. "Start at playhead" sets it to wherever the playhead is. A taller waveform, mute, remove, or click the file name to use a different one. Play runs the music with the lights.
- **The transport bar** (asked for by the band, in the manner of Logic Pro's control bar): above the timeline, beside the song's tempo. Back to start and Play, then a display in amber digits: bar, beat and sixteenth; the time to a tenth of a second; the section playing; its tempo and time signature; and the song's length. Click the bar number, type one and press Return to go to that bar; Return on its own goes back to the start, Space plays. Counting bars through sections that each have their own tempo and signature, and sections that end partway through a bar (`musicalPosition`, and its inverse `msForBar`, tested against each other). The song's tempo (with Tap) and time signature are edited on the display itself (`LcdNumber`: click to type, arrows to step), and the whole bar sits on the song's title line. The song's signature is the one most of its sections use (`songSignature`); changing it, like changing the tempo, moves only the sections that follow the song. The transport's state lives in the timeline, but it's drawn in the page's header through a React portal (`createPortal` into a slot the page renders), rather than moving the playback state up a level.
- **Linked sections** (asked for by the band: two looks in one chorus, one cue). A section can go straight into the next, so one cue plays both: a link badge between blocks on the timeline toggles it, the cue list marks it, and "Split" turns a section into two linked halves with the same look (chasers and lightning stay with the first half, since they're timed from its start). In QLC+ each section's button starts a chaser from that section to the end of its chain, each step held for its section's length and the last held until the next cue, so jumping in partway still works (`startIds` in `generateSong`). This also fixed a gap: the old "move on after" setting was only honoured by the song's cue chaser, never by the buttons the set export makes.
- **Scrubbing and zooming** (asked for by the band once the recording was in). Drag the playhead, or drag along the ruler, to move through the song with the music following. Zoom in as far as 400 pixels a second, around the pointer with Ctrl or Cmd and the wheel (or a trackpad pinch), or around the playhead with the buttons; zoomed in, beat lines appear between the bar lines.

**Concepts.** A time scale (pixels per second); the reusable sortable hook (`useSortable`); resize gestures and snapping (`barsForLength`, `Snap`: a free length is still kept in bars, as a fraction, so the model, export and tempo changes need nothing new; `lengthLabel` shows the leftover beats to two decimals). Remembering where the handle was grabbed, so the edge doesn't jump to the pointer, something whole-bar snapping had hidden; `requestAnimationFrame` loops; the "latest ref" pattern for long-running handlers; gestures as single undo steps; menus that must not be clipped.

**Concepts (the recording).** Fitting a row of controls: shorter labels ("Starts at", "Use playhead") with the full meaning in the tooltip. Where a file belongs: the project keeps only a note of the recording (name, length, fingerprint, where the song starts: `SongAudio` in `src/core/audio.ts`), and the sound itself stays in the browser's IndexedDB, which stores files where localStorage holds only a few megabytes of text, so project files stay small and nothing is uploaded. A fingerprint (the start of a SHA-256 from `crypto.subtle`) finds the file again and tells a different file from the same one; on another computer the lane asks for the file by name, and a different file asks before it's used. Decoding once with the Web Audio API (`decodeAudioData`) to draw the waveform, then letting the decoded sound go (about 20 MB a minute) and playing the compressed file with an `<audio>` element. Loudness as RMS per 20 ms (`computePeaks`), not peak samples, because a loud rock master hits its ceiling almost everywhere. Drawing it once as one SVG path in its own units (`peaksPath`) and letting CSS stretch it when you zoom. Two clocks: with a recording the music is the master clock and the playhead follows `audio.currentTime`, so sound and lights can't drift apart; seeking moves the music too, and past the recording's end the timeline carries on alone (`recordingMs`, `timelineMs`). Telling a click from a drag on one surface. A first version called the setting "Song starts at" and measured it into the recording, so typing 13 cut 13 seconds off the music when the band wanted it to come in 13 seconds into the song: the lesson is to name a setting from where the user looks (the timeline), and keep the internal sign convention out of sight (`recordingStartMs`, a signed `DurationInput`). Zooming around a point: remember the time under the pointer and where it was on screen, then after the new scale renders, scroll so that time is back under it (`useLayoutEffect`, so there's no flicker). Wheel events need `passive: false` to stop the browser zooming the page. A waveform saved at an older, coarser resolution is worked out again from the stored file (`perSecond`). Browsers only play sound after the user has done something, which Play always is.

**Files.** `src/ui/SongsPage.tsx` (`Timeline`, `AddSectionMenu`), `src/ui/useSortable.ts`, `src/ui/Recording.tsx` (`WaveLane`, `RecordingControls`), `src/ui/songAudio.ts` (IndexedDB, `loadAudioFile`, `useSongAudio`), `src/core/audio.ts`, `src/core/model.ts` (`sectionBeats`, `lengthLabel`, `isBlackout`).

---

### Chapter 17. Songs: the section list

**On screen.** The **Sections** list: numbered tiles, color markers, drag to reorder, and duplicate and delete icons on hover and on the selected tile.

**Concepts.** Revealing actions on hover and selection; why actions sit on the item they affect; keeping the list and the timeline in sync with one selection; sticky panels.

**Files.** `src/ui/SongsPage.tsx` (`CueList`).

---

### Chapter 18. Songs: the section editor frame and stage preview

**Needs special attention.** Read these deep dives first: [4. renders, effects and cleanup](deep-dives.md#dd-4) ●●●; [5. stale closures and refs](deep-dives.md#dd-5) ●●●; [6. measuring the page](deep-dives.md#dd-6) ●●; [10. trigonometry for moving lights](deep-dives.md#dd-10) ●●●; [15. the CSS cascade](deep-dives.md#dd-15) ●●; [16. accessible controls](deep-dives.md#dd-16) ●.

**On screen.**
- **The editor header.**
- **The stage preview** at full width, with the **Pop out** floating window you can move and resize.
- **The section fields row:** type, section tempo with Tap, length in bars, length in seconds, beats per bar.

**Concepts.**
- Drawing the stage in SVG: geometry and perspective, filters for glow, masks for beams.
- SMIL animation timed to tempo; a visual brightness mapping.
- The timing math: seconds = bars × beats per bar × 60 ÷ BPM, and back again to the nearest whole bar (`sectionMs`, `barsForSeconds`). Tap tempo: averaging the gaps between taps, acting on press rather than release, and starting over after a pause (`TapTempo`).
- Mirroring the export's rules so the preview tells the truth, and what happens when it doesn't: a side-to-side swap that changed colors in QLC+ but not in the preview, found by testing on the real rig.
- Hung lights: bodies hanging from the truss, cones pointing down to pools on the floor, and moving-head beams that sweep from above.
- Drawing each light at its real depth, and bars lying flat on their side.
- Aiming a resting moving head from its position or home: pan swings the beam, tilt shortens it, and a head facing the back mirrors one facing the audience. Why the same DMX values make an X when two heads face opposite ways, and calibrating the sketch's direction against a real rig (pan 42, tilt 70).
- Floating windows through portals, with a remembered position.
- The settings-card pattern (`Group`) that every section below uses, and making it collapsible: a header button with `aria-expanded`, a one-line summary and a "Changed" marker when closed, open and closed state shared across sections and remembered in `localStorage` (`useClosedCards`), and Collapse all / Expand all.
- Getting around the settings (`CardNav`): tabs, one card at a time, under a bar that sticks to the top. Each tab has a dot when its card has settings of its own and shows that card's summary on hover; an "All" tab shows every card on one long page (where Collapse all still works). Tabs follow the ARIA tab pattern (`role="tablist"`, `aria-selected`, arrow keys, Home and End). The last tab is remembered in the browser, so every section opens on it and you can click through sections comparing one card; a section without that card (a blackout) falls back to its first. A small copy of the preview with Play appears in the bar once the big one scrolls away (`IntersectionObserver`). Each card has its own accent color through a CSS custom property set by `data-card`. The tabs are rectangles in one framed strip (a grid, so rows line up), the chosen one filled with its card's color and underlined, so the strip reads as navigation. Presets, being whole looks, show on the Mood tab. Picking a section scrolls only the timeline sideways, never the page. The bar names the section you're editing, and the selected section in the list is filled with the highlight color. An earlier version scrolled to cards on one long page with a scroll spy; why tabs replaced it once the dots and summaries made hidden settings visible.
- **The redesign (phase 1 of 4).** After a review of the editor for newcomers and pros: the settings became five ordered steps that each hold cards (`STEPS`: Look = Mood + Colors, Motion = Pattern + Moving heads, Accents = Effects + Chasers, Lights, Timing), so the strip fits one row and says where to start. Chasers became their own card. The section facts (tempo, length, beats per bar) moved into Timing, and the section's type into the header, next to split, duplicate, delete and Copy this look. On a wide editor the stage is pinned beside the settings (`position: sticky` in a grid column) with a small transport (`MiniTransport`, drawn by the timeline into a portal slot like the full-screen one), so you see what you change. "Wide" is the editor's own width, not the window's: a CSS container query (`container-type: inline-size`, `@container editor (min-width: 940px)`), because the sidebar and the optional section list change how much room the editor has. The section list became optional (the timeline holds every section, with full names on hover). Old remembered tabs map to their step, and a link to a card (the mood's "Pattern" link) opens its step and scrolls to it (`scroll-margin-top` keeps it clear of the sticky bar). The previous version is kept on the `before-redesign` branch. A first-day bug: the step tabs had ids (`look`, `motion`, `accents`) with no color in the `[data-card]` rules, so they fell back to a near-black accent and the chosen tab melted into the page. Now each step has a color its cards share, and the chosen tab is filled with it (dark text on the color, a soft glow), with the other tabs' icons tinted so each step is recognizable; "All" is a neutral light gray. Then, at the band's suggestion, cards fold in any step with more than one card (`foldable`), not only in All: a folded card keeps its one-line summary and "Changed" badge, and the folded set is remembered across sections. A one-card step doesn't fold, since there's nothing to make room for.
- **The redesign (phase 2 of 4): help making it look good.** The energy line on the timeline (an SVG `polyline` stretched over the blocks with `preserveAspectRatio="none"` and `vector-effect: non-scaling-stroke`, so it follows the blocks' percentage heights without a measured pixel height; a dot per block is an ARIA slider you drag or arrow). The show coach (`coachSong` in `src/core/coach.ts`): plain rules over the song (a chorus against the verse before it, `looksAlike` with "follow the mood" resolved by `effectiveLook`, runs of three, a flat song, still heads, long static sections, no ending), each returning a pure `fix` that maps a song to a new song, so Undo and tests come free. Variations (`variationsOf`): three patches (more motion, other colors, bigger or calmer) picked with a small seeded hash so Shuffle is repeatable and testable, shown in a native `<dialog>` (`showModal`, a blurred `::backdrop`, Esc and backdrop click close it) with live mini previews. Dismissed tips live in `localStorage` per song: they're about this browser's workflow, not the show. Then the section header, after the band found its actions "pushed to the side as an afterthought": identity on one row (number, name, a meta line of mood, energy, length and tempo, and a labelled Section type), and a toolbar below (`role="toolbar"`) in two groups: the creative actions on the left, Try variations as the one lit, two-line button (spend the emphasis in one place), and the housekeeping (Split, Duplicate, Delete) on the right with words, not bare icons. The section-list toggle moved to the timeline's tools, since it's about the page, not the section. The extra header row pushed the stage down, so the stage column now starts at the top of the editor beside the header: a wrapper grid (`grid-template-areas: "head stage" "controls stage"`) with the old grid set to `display: contents`, so the same markup still stacks header, stage, settings on a narrow editor. Split, Duplicate and Delete went into one labelled **Section** menu (`role="menu"`, arrow keys, Escape, a click outside closes it) to keep the toolbar on one line in the narrower column. The preview got a framed band above the stage for its controls and a little floor below, so they no longer sit on the backdrop lights.
- **The redesign (phase 3 of 4): the guided builder.** the Song Builder (named "Build a song with me" at first; the band preferred a plain name) (`src/ui/SongBuilder.tsx`, logic in `src/core/builder.ts`). The whole plan (structure, vibe, arc, moments) is data turned into sections by one pure function, `buildSong`, so the live preview, the review and the tests all see the same song. Vibes map each kind of section to a mood; arcs are functions from the planned sections to energies (so each arc card draws itself over the user's own structure); moments are small patches applied after (a blackout ending, cut-in choruses, a sweep, a blinder, strobe at the peak). Structure from a recording: an `HTMLAudioElement` on an object URL, a `requestAnimationFrame` clock, and marks turned into sections by `planFromMarks`, rounded to whole beats, with a first guess at their kinds; `renumber` keeps automatic names tidy (Verse 1, Verse 2) without touching names the user typed. The dialog is a native `<dialog>` with a stepper (`aria-current="step"`), and steps you can't reach yet are disabled. Making the song reads the recording into the browser's store first and writes the song in one update, so it's one Undo step.
- **The look library** (asked for between phases 3 and 4). `src/core/library.ts`: 117 looks across twelve genres and some classics, written as compact rows (name, kinds of section, description, mood, colors, color change, pattern, movement, energy, extras) and expanded into `LibraryLook`s, so a look is one readable line. A test checks every look against the real moods, colors, patterns and movements, that ids are unique, and that every genre covers intro, verse, chorus, solo and outro, so a typo can't ship. `applyLibraryLook` replaces only the look and leaves the section's own lights, chasers, aim and cues (a preset, by contrast, is the whole saved section). `libraryFor` sorts a genre's own looks first and the ones that suit the kind of section ahead of the rest. In the guide, `genreLookFor` gives each kind of section its genre's look and `buildSong` keeps the arc's energy on top. First feedback: a Custom section showed an empty library (no look is tagged "custom") and read as broken. Now Custom shows every look with a line saying why, and any empty filter falls back to the genre's other looks with a note, so the page is never blank. A one-bar blackout added by the coach was a few pixels of near-black at the end of the timeline; blocks are drawn to scale, so instead of widening it (which would knock everything after it out of line with the ruler and the waveform) each blackout gets a moon marker above its block, positioned from the same running total of section lengths as the energy line, and a stronger striped fill and outline. The same round made a reload come back to the song and section you were on (`localStorage`, checked against the project so a stale id falls back to the first).
- **Show file and Stage merged** (asked for after phase 3, before phase 4). The Show file step was a whole page for a list of fixtures; it became a bar at the top of Stage (`ShowFileBar` in `src/ui/ShowFile.tsx`: file name, lights ready, Replace or add files, a drop target, and a missing-definition warning with its fix up front) and the fixture list moved into the Stage page's side panel (`LightsList`, grouped by job, with model, mode and address; clicking a row selects the light on the plan). A moving head's saved positions moved into its panel. Before a show is loaded, the first step shows `Welcome`: a hero with one action (the drop zone, the page's one bold element, in a ring of the app's colors) and the four steps of the journey. The rail went from five steps to four; `"import"` left the `StepId` union, so the type checker found every place that still sent people there. A bug the band hit at once: in Finder, `.lightsmith` files were greyed out. The picker's `accept=".qxw,.qxf,.lightsmith,.json"` is turned into macOS file types, and macOS doesn't know `.lightsmith`, so it refused it (a test that sets the input's files directly can't see this). The picker now has no filter; `addFiles` already says clearly when a file is the wrong kind.
- **The redesign (phase 4 of 4): working faster.** Hover-to-preview: `Dropdown` gained `onHighlight`, reporting the highlighted option while the list is open, and the section editor shows the section with that one setting swapped in (`hoverLook`), labelled "Previewing". It exposed an old bug: the dropdown re-centred its highlight on the current value whenever its `options` array changed, and options are a new array on every render, so a preview that re-rendered the page threw the highlight back; it now re-centres only when it opens, and reports the highlight by value (a string), not by array, so it can't loop. Then the band hovered moods on a section with its own colors, color changes and brightness, and saw nothing change: the preview was faithful, since a mood only shows where a section follows it. Now a mood previews whole (`wholeMood`), and picking one on a section with its own settings asks: all of the mood, as previewed, or only the mood (`ownOverMood` lists what would be replaced; the confirm dialog gained a `cancelLabel`). The preview and the pick then agree. The command palette (`src/ui/Palette.tsx`, Cmd/Ctrl+K, a native `<dialog>` with an ARIA listbox and `aria-activedescendant`, word-by-word matching that ranks label matches first) and a shortcuts sheet (`?`). Parts of the page that don't hold each other talk through a tiny bus of `CustomEvent`s (`src/ui/commands.ts`): the palette asks the Songs page to select a section or open the Song Builder, the library or variations; the Songs page asks the timeline to flash the sections a change touched (`changedSections` diffs the before and after). Toasts (`src/ui/Toast.tsx`): one at a time, `aria-live`, with Undo that calls the store's undo. Motion is kept to moments that explain a change (a page or step fading in, a flash on changed blocks, a toast rising), and all of it is off under `prefers-reduced-motion`.
- **A copy pass, as the marketing director.** Every sentence the app and the manual show was read as a newcomer would read it: spelling made consistent (anymore, counterclockwise, grayed-out), the two bits of band-specific wording that had leaked into the general app removed (a named amp modeler in Show control), page leads rewritten to say what each page is for and why it matters (Export now opens with "The moment of truth"), and the manual gained a warmer lead and contents entries for the Song Builder, the look library and Working faster, with its stale "Split" instructions pointed at the Section menu. One layout bug surfaced only by reading slowly: link buttons inside a sentence kept their side padding, so a comma or full stop after a link floated away from it ("Colors ,"); links inside paragraphs and hints now sit flush. Lesson: copy is interface. A stale instruction is a bug, and the fastest way to find them is to read the whole product top to bottom in one sitting.
- **A demo rig, so anyone can try it.** Until now Lightsmith did nothing without a QLC+ show file, which is a steep first step for a curious visitor. `scripts/make-demo.ts` writes `public/demo.lightsmith`: a show file with ten lights from QLC+'s own fixture library (four Chauvet COLORband PiX-M bars, four SlimPAR Pro Q pars as floor washes and front lights on stands, two Intimidator Wash Zoom 350 heads), placed in QLC+'s 3D view, plus three songs made by the Song Builder's own `buildSong`. The rig itself is left out on purpose, so the demo goes through the same `guessRig` path as anyone's file, and `tests/demo.test.ts` checks every light is in the library and gets the job we meant (which is how the front pars were caught being guessed as washes: front lights are the ones in front of the stage, so they moved onto stands past the stage edge). `Project.demo` marks it, the Stage page says so, and loading a real `.qxw` clears it. Lessons: a generator script beats a hand-edited sample file, because the sample stays in step with the code; and route the demo through the real loading code, so it tests what users actually hit.
- **Sets for every gig** (the band plays different lengths on different nights). `Project.setlist` became `setlists` (each with an id, a name, its order, its skipped songs and an optional slot length in minutes) and `currentSet`. `normalizeProject` turns an old single setlist into the first named set, so every saved project still opens; `setlistsOf` always returns at least one set. `setOrder` takes the set to order, `songMs` and `setMs` add up running times, and `formatClock` writes them as people say them (3:17). Export, Show control and the cheat sheet all read the current set, so choosing a set in one place changes it everywhere. Lesson: when one thing becomes many, keep a function that answers "which one now?" and make every reader go through it, so the old shape and the new one can't disagree.
- **A README that sells.** The GitHub page is most people's first look, so it now leads with what Lightsmith is for ("Light the songs, not the fixtures"), links straight to the live app, the manual and the demo, and walks through the features in the order a newcomer meets them, each with a fresh screenshot taken from the demo by a Playwright script (so they can be retaken whenever the UI changes) and saved as JPEG at about a quarter of the PNG size. Lesson: screenshots of real-looking content beat empty states, and a demo project makes that content reproducible.
- **Playing along with the recording.** QLC+'s Show Manager can play an audio file and functions on a timeline, but lining sections up by hand is slow and fragile. Lightsmith already knows every section's start and where the recording begins, so `generateSong` now also writes an `Audio` function and a `Show` (format read from the band's own hand-made shows: `<TimeDivision>`, `<Track>`s of `<ShowFunction ID StartTime Duration Color>`) with the recording on one track and each section's Collection on another, plus a "▶ With recording" button; the set export puts one on each song's page. Three details: the recording's offset decides which side waits (a count-in delays the lights, a live sample delays the audio); section edges are rounded once and each duration is the gap to the next edge, so rounding never leaves a millisecond of dark between sections; and the audio `Source` is a bare file name, because a browser never learns where a file lives on disk and QLC+ resolves relative paths against the show file's folder (the band's own show had `Audio/Born-Sample-138.wav`, which confirmed it). The UI says exactly which files to copy where. Lesson: when a platform hides something from you (here, file paths), design the handover around it and tell the user the one manual step plainly.
- **Clearer timeline zoom and waveform size** (Jason's request). The zoom's −, Fit and + buttons became − , a slider, + and Fit. The slider is logarithmic (position = log(scale/min) / log(max/min)), so every step zooms by the same factor whether you're looking at the whole song or single beats; a linear slider would spend nearly all its travel on the close-up end. Fit lights up while the song is fitted. Then a refinement from using it: zooming out past the whole song only made the timeline unreadable, so the slider's left end is now the whole song (the fit scale, tracked as the window or the song's length changes), and reaching it by slider or − counts as Fit. The easy-to-miss "taller waveform" icon became a labelled three-way picker (small, medium, large) whose buttons are drawn as little waveforms of growing height, so the choice explains itself; the old remembered "tall" setting maps to medium. Lesson: a control should look like what it changes, and sliders over ranges that span orders of magnitude want a log scale.
- **The Song Builder as an experience (phase A).** Jason asked for the builder to be the app's highlight: fun, clear and powerful. The biggest change is the preview: a ▶ that plays the whole built song on the stage, following the recording's own clock when there is one (so lights follow the music; the wall clock fills in until the audio has loaded, and a recording that comes in after a live sample waits for its moment), a strip with a playhead and markers for each signature moment (`momentMarks`), a permanent line saying every answer styles the whole song, and a "what changed" note: each time a choice changes the built song, the sections are compared on the fields a choice can touch and the stage jumps to the one that changed most. The pages got clearer: the recording became a drop zone that says it's optional and what it's for, with "where does the song start" for a count-in; Structure has four ways in (keep this song's parts, a common shape, mark it while it plays, from scratch); Style splits into By genre and By vibe, and says out loud which parts a genre doesn't cover and which vibe fills them (previously a hidden vibe did it silently); Energy gained "Let the sections decide". Restyling needed `planFromSong` (a song's own parts as a plan, its final blackout folded into the ending moment, per-section tempo kept via `PlannedSection.bpm`), which also made the "replace this song?" confirmation unnecessary: nothing changes until Make the song, and Undo covers that. Lessons: tell people what scope a choice has, right where they make it; show the consequence of a choice the moment it's made; and an "optional" step should sell what you gain from it.
- **The Song Builder, phase B: power without clutter.** Band colors: `withBandColors` maps every color in a look to the nearest band color by hue, leaving low-saturation colors (whites) alone so blinders stay white; a look that collapses to one band color gets the next band color added in bigger parts, so there's still contrast. Two new arcs (quiet-loud-quiet, two peaks) and four new moments (lightning in the intro, build into the last chorus, spotlight the solo, a dark bridge), grouped as Openings, Big hits and Endings; moments with nothing to act on are dimmed rather than hidden, so people learn what they'd do. Shuffle the looks is a seed in the plan: the genre route picks another of the genre's looks for each kind of part (`genreLooksFor`), the vibe route another moving pattern, and the seed is mixed with a hash of the section kind so every chorus gets the same new take. The builder's answers are saved on the song (`Song.build`) for "Same style as…" and in local storage for the next song; band colors on the project. A new On stage step (how will you run it: QLC+ with the recording, one footswitch stepping, a pad per section, clicking, or skip) sets `control.cueing` as a starting point and says what to do next. "Make it and start another" reopens the builder on a new song once the dialog has closed (a ref, not a timer, because the dialog's close event arrives after the click). One bug worth remembering: a visually hidden checkbox (`position: absolute`) with no positioned ancestor sat far down the dialog's own box, so focusing it scrolled the whole dialog; `position: relative` on its label and `overflow: clip` on the dialog (which, unlike `hidden`, can't be scrolled by script) fixed it.
- **Bug from testing: a "still" bridge that wasn't.** Jason ticked "A dark, intimate bridge" and the wash lights kept trading sides every bar. The moment stopped the pattern, the heads and the color changes, but some moods (Warm, Lively, Colorful…) also swap the wash lights from side to side every bar or beat, and that comes from the mood, not from any section setting, so it carried on (in the preview and in the exported show alike). The fix gives both still moments (the dark bridge and the low intro) a shared `stillGlow`: the dim, still "ember" mood, keeping the section's own colors so it still fits the song, and no flashes (lightning, beat pulse) either. The new test checks the mood's wash behavior directly, across genres. Lesson: when a promise is about the whole result ("nothing moves"), test the whole result, including behavior a setting inherits from somewhere else.
- **Words matter: song, set, show file.** Jason noticed the builder's last step said "Here's your show" when it had built a song, and to him (sensibly) a show is the whole set. Renamed the step "Your song" and its heading "Here's your song", and added a short glossary near the top of the manual: a song is one piece of music and its lights; the set (or show) is the night's songs; the show file is QLC+'s .qxw; and QLC+'s own Show Manager "Shows" are timelines. Lesson: pick one meaning per word and hold to it, especially when the tool you integrate with uses the same word for something else.
- **More starting points for a song's structure.** Four templates became ten, each with a short hint of who it suits (the classic rock song with a bridge and a solo, a double-chorus finish, starting on the chorus, verses only, a jam with solos, build and drop). A template can now rename a kind of section (`names`: a dance track's pre-chorus is a "Build" and its chorus a "Drop") while keeping the kind, so the looks and energy still treat a drop as the big moment. One helper, `templateSections`, now names and numbers a template's parts for both the Songs page and the Song Builder, where before each had its own copy of the numbering.
- **The last step as a screening room.** Jason asked for the finished song to be the star. The "Your song" step drops the side panel: a big, centered stage sized to fit the dialog (`min(100%, (dialog height − everything else) × the stage's aspect ratio)`, so the transport and parts never need scrolling), a transport row (previous part, a big play/pause, next part, the time, the part playing and what it looks like, and Shuffle), and the song strip underneath grown into a labelled filmstrip that doubles as the section picker, so the separate grid of section cards could go. One control per job: the strip shows the parts and picks them, so nothing else needs to.
- **Bug from testing: the strip lied about time.** On "Your song", the stage and the part's name changed about halfway through each block. Playback was right; the strip was wrong. Its blocks were sized with `flex-grow` alone, which leaves `flex-basis: auto`, so each block started at the width of its name and only shared out the *leftover* space by length: short parts with long names grew, long parts shrank, and the playhead (placed by overall percentage) drifted away from the block it was in. The fix is `flex: <share> 1 0px` (a zero basis, so width comes from length alone) and drawing the playhead inside the part that's playing, at its fraction through that part, so the two can't disagree. It only showed once names were added to the blocks, which is why the small strip on the other steps looked fine. Lesson: a proportional bar must use `flex-basis: 0`, and an indicator should be positioned relative to the thing it indicates.
- **Stops inside a section, and chasers that fit their section.** Jason's song "First Time" has a hard stop in the middle of the intro: same part, a moment of silence, then on. Rather than split the section (which needs a link and makes one part two), a section now has `stops`: each a start beat, a length in beats (entered in beats, bars or seconds) and a style: blackout, freeze, a white hit then dark, or another look (another part's, or a library look, as Jason suggested). `sectionPhases` turns a section into look / stop / look… and the generator wraps them in a SingleShot chaser behind the section's cue (look, stop, look-again cutting straight in, the last holding until the next cue), so a stop costs no cue and lands exactly. To reuse the whole look-building code for a stop's look, the per-section body became a `lookOf(section)` function: build any section's look as a Collection. The preview does the same with a small wrapper that swaps the look at each phase edge. Freeze is honest about its limit: QLC+ can't capture a moving chase mid-frame, so it's the look held still. Chasers gained the reverse of "fit the section to it": **Fit inside the section** (per use, `SequenceUse.fit`) treats the section's length as a budget, shows a meter, flags each step that ends past the end, never changes anything by itself, and offers **Squeeze to fit** (`scaleToFit`: every fade and hold scaled by one factor, so the rhythm stays). Lesson: model the thing as the musician thinks of it (a stop inside a part, not two parts), then let the generator do the plumbing.
- **Bugs from testing stops on a real song (not to a click).** Three, each instructive. (1) Song bar numbers in the stop editor were the sum of section lengths, while the transport starts a new bar after a section that ends mid-bar: one bar off. Fix: both use `musicalPosition`. Lesson: one function for one count. (2) Overlapping stops: `stopsOf` pushed a later stop back to fit the earlier one, so a stop placed "at the playhead" right after another moved (47.2.1 became 47.2.75). Now each stop keeps the start you gave it and the earlier one is cut short (`cut`), and the editor edits the stops as entered while showing how they play. Lesson: never silently move what a person placed; shorten what they didn't pin. (3) The preview ran its own clock per section, restarted on play or seek; any path that moved the playhead without restarting it (seeking while playing, at first) left it drifting. Patching each path was whack-a-mole; the fix is structural: while the song plays, a section with stops reads the timeline's playhead (`PlayheadContext`) instead of keeping time itself. Lesson: one clock; everything else follows it.

**Files.** `src/ui/StagePreview.tsx`, `src/ui/PreviewWindow.tsx`, `src/ui/SongsPage.tsx` (`LookEditor`, `SectionPreview`, `Group`).

---

### Chapter 19. Songs: Mood and energy, Colors, and Individual lights

**On screen.**
- **Your presets** (above the cards): save a section's whole look under a name, start any section from one (or add a new section from one in the Add menu), and update or delete the preset a section came from.
- **Mood and energy:** the mood dropdown with groups, the energy meter, and per-kind **Brightness** sliders (Auto and Reset).
- **Colors:** the palette chips (up to 10); adding a gel or a custom color (the color wheel, one `AddColor` popover reused on every row); a + on each row that adds a color for just that kind of light; "Which lights get which color": Mix (all colors), or the colors you pick for each kind of light (one or several), or warm white; one color for the backdrop also colors its pattern; a new color is only used where you pick it; how often colors change: steady, with the section, or at each kind of light's own rate (`jobPalette`, `jobColorAt`, `colorRateOf`, `ratePeriodMs`, `stepsFor`). In the export, kinds of light at the same rate share one chaser of color looks and each other rate gets its own, all inside the section's collection. The design problem: a palette shared by the section, but chosen per kind of light, and stored by color rather than by position so removing a color doesn't scramble the rest.
- **Individual lights:**
  - A mini stage for picking lights: click, Shift-click, or "All moving heads"; dots mark lights with their own settings.
  - Settings for the selected lights: color (Auto, palette colors, warm white, any gel or a custom color), brightness, and "Off for this section".
  - "Keep in pattern" for a light that should stay in the pattern despite having its own color.
  - Resetting, and copying settings to every section of the same type or the whole song.

**Concepts.**
- Settings that layer from general to specific (mood → kind of light → individual light), and showing "Auto" honestly.
- Presets as data: which fields make up a "look" (`LOOK_KEYS`, `lookOf`) and which belong to the song (name, length, tempo); applying one so settings it doesn't have go back to their defaults (`applyLook`); deep copies so a preset never shares objects with a section (`structuredClone`).
- A generic `Dropdown` with swatches and groups; HSV color math for the wheel; range inputs styled to match.
- Selection state, including multi-select with modifier keys, and showing "Mixed" when the selected lights differ.
- Updating a map of settings without leaving empty entries behind.
- Copying settings across sections as a single undo step.
- Reusing a component (the mini stage) in a second place by adding optional props.
- Designing explanations into the interface.
- Visual hierarchy inside a card: card title, then part titles (`.subhead`, for "Brightness" and "Which lights get which color"), then field labels, each a clear step apart, with generous padding.

**A colored strobe on one light.** Strobe hits gained a color (`strobeColor`, the RGB matrix's color) and "Only the strobe on these lights" (`strobeOnly`, `strobeOnlyLights`): those lights keep their dimmer up but take black in the look and leave the pattern, so the matrix's flashes are all they show. Black rather than "off", because off lights sit out of effects and an off light's dimmer would be at 0. "The look's colors" (`strobeColor: "look"`, `LOOK_COLOR`): the strobe moves inside the look builder, which records the color each strobing light would have shown and writes one strobe matrix per color, all started together so they flash in step; since the look is rebuilt for each color step, the strobe follows color changes for free. A matrix has one color for its whole group, hence a group per color. A speed of 1, 2 or 4 flashes per beat (`strobeRate`): QLC+'s strobe script lights one step in every `frequency` (2 here, checked in its source), so a step lasts a beat ÷ (2 × flashes per beat). The preview draws the flashes on each chosen light in their color, at that rate, through the same per-light layers as chasers.

**Dark until the chaser.** A question from the band: an intro with no light except its chaser. No new setting was needed: switching every light off in Individual lights leaves the section's own look dark (dimmer 0, black), while the chaser's scenes still light them, since a chaser step at a higher dimmer wins (HTP) and its colors arrive later (LTP). What was missing was a quick way to pick every light, so the selection row gained "All lights".

**Files.** `src/ui/SongsPage.tsx` (`BrightnessEditor`, `ColorLayoutEditor`, `copyLights`), `src/ui/IndividualLights.tsx`, `src/ui/LightPicker.tsx` (`MiniStage`), `src/ui/ColorPicker.tsx` (`ColorWheel`, `PaletteEditor`), `src/core/model.ts` (`colorLayoutOf`, `lightLevels`, `LightSetting`, `sitsOut`), `src/core/presets.ts` (`MOODS`, `COLORS`, `COLOR_CHANGES`).

---

### Chapter 20. Songs: Pattern, Moving heads and Focus

**Needs special attention.** Read these deep dives first: [10. trigonometry for moving lights](deep-dives.md#dd-10) ●●●; [11. time, tempo and decimals](deep-dives.md#dd-11) ●.

**On screen.**
- **Pattern:** the grouped pattern list and **Runs on**. New sections start as a plain "Solid wash"; the mood's suggested pattern is one choice in the list ("The mood's pattern"), and older saved sections keep following it (`normalizeSection`).
- **Moving heads:** **Where they point**, listing home, your positions and suggested new ones; picking a new one creates it, and the chosen position's pan and tilt are set right there for every head (`PositionEditor`, shared with the Stage page). Then movement, **Size** (Small, Medium, Large, Huge at every level), how they move together, and speed (Auto from the energy, or one movement every 16 to 1 beats, `moverCycleBeats`), and a **Beam** area showing only what the heads have: zoom, strobe, gobo and prism (hidden when the rig has none). At Pro, **Exact shape** gives QLC+'s own EFX numbers with their QLC+ names: width, height, rotation, pan and tilt nudge (X and Y offset), and the fan between heads, each with an Auto button (`ShapeControls`).
- **Focus:** spotlighting a player, with sides disabled when no lights can do it.

**Concepts.** The light-picker chip and popover with a mini stage and a list view, tri-state "Select all", and positioning that flips and stays on screen; rules that adapt to any rig (`patternTargets`, `focusLights`); hiding what doesn't apply. Saved positions (`AimPosition`, `aimOf`): data that belongs to the rig but is chosen, created and edited from a section, one component reused on two pages, and what happens when a position is deleted. A lesson from testing: buttons that add something must not look like things that already exist. Finding beam channels from presets, groups and capability names (`zoom`, `gobo`, `prism`, `strobeRange`), and the hardware rule for stopping a strobe safely (`strobeOffValue`); why a head's position goes in its own scene with no fade and full pan/tilt speed (found when "X over the drums" crawled into place in QLC+); why a setting used in one section must be reset in the others (LTP channels hold their last value). One function for the movement's shape (`MoverShape`, `moverShapeAt`) used by both the export and the preview, so they can't disagree; QLC+'s width and height are travel each way from the middle, capped at 127 when a show loads (read from QLC+'s own `efx.cpp`, after a Huge sweep came out no wider than Large), so the shape is kept to 127 and to the room on each side; how fan becomes each head's EFX start offset. Another bug report from the rig: a circle every 2 beats at 138 BPM came out as a twitch, because the motors can't get round that fast. `efxPoint` and `efxTravel` trace QLC+'s own EFX shapes (from `efx.cpp`) to measure how far the busier motor travels per cycle, and `moverTiming` doubles the cycle, staying on the beat, until the slowest head can keep up, using its pan time from the Stage page (`panSeconds`). The export, the preview and a notice on the card all use it. A bug report from the rig: a head at tilt 128 points straight up, so a sweep only spins its beam in place. The card warns about it (`UPRIGHT_TILT`), the preview shrinks the movement the same way, and new heads start aimed away from straight up and over the crowd, a head turned to face the backdrop getting the mirror tilt (`defaultHome`, `isDefaultHome`; on the Flody a tilt below 128 leans the way the base faces), while a rig guessed again keeps the homes it has.

- Typing times like QLC+ (`DurationInput`, `formatDuration`, `parseDuration`): `10s200ms`, `1m05s`, `800ms`, plus `10.2s` and `1:30`; a bare number in the field's own unit; arrows to step, Shift for ten steps, Escape to undo the typing.

**Files.** `src/ui/LightPicker.tsx`, `src/ui/SongsPage.tsx` (pattern, mover and focus cards, `BeamControls`, `ShapeControls`, `MOVER_SIZES`), `src/ui/PositionsCard.tsx`, `src/core/rig.ts`, `src/core/fixture.ts` (beam channels).

---

**The preview from above, and heads calibrated** (added after the band asked for other views). A second view of the stage from above: every light in the show file where it sits, however many, and each moving head's beam as a wedge as long as it leans, moving around its shape. It needs each head's calibration, measured once on the rig and kept on the Stage page: pan and tilt range (read from the definition's `<Physical><Focus PanMax TiltMax/>` when it has them), the pan that faces the audience, and which way raising pan turns (`calibrationOf`, `beamDirection` in `src/core/aim.ts`: spherical coordinates, elevation from tilt and azimuth from pan, flipped when tilt passes the middle). The same directions make the audience view honest: lean is the beam's direction projected onto the audience's plane (`atan2`), and a beam aimed at you looks short. Copying one head's setup to every head of the same model, with the front pan only to heads facing the same way. SMIL `<animate attributeName="points">` moves a polygon through sampled shapes. Looping the section: patterns repeat forever but a chaser plays once from its delay, so the preview starts the section over at its end (a timer that calls `setCurrentTime(0)` every section length, measured from `getCurrentTime` so it stays in step), with a progress line along the bottom and a Loop switch remembered in the browser. A full-screen button with the Fullscreen API; the view choice remembered in the browser.

### Chapter 21. Songs: Effects, Chasers, and Start and end

**Needs special attention.** Read these deep dives first: [2. unions and narrowing](deep-dives.md#dd-2) ●; [11. time, tempo and decimals](deep-dives.md#dd-11) ●.

**On screen.**
- **Effects:** uniform tiles, On/Off, each effect's lights chip, and lightning's delay.
- **Chasers** (called Sequences in the code): your own step-by-step chasers. Add one from a quick start (Lightning, Chase across, Bounce, Sides take turns, Random flashes), an empty chaser, or a chaser imported from the show file; set when it starts; edit its run order and units (milliseconds or beats); play it in the preview. Steps sit in a table, one row each as in QLC+'s chaser editor, with fade in, hold and fade out typed right in the row (`DurationInput`) and when each step ends; below the table, the chosen step's lights on a mini stage, its color and brightness. The section's start delay shows as the table's first row. An earlier version laid the steps out as a horizontal strip with the times far below; why the table, sticky column headings and a height limit work better for 27 steps.
- **Start and end:** change instantly, fade or build; wait for a cue or move on after the section's length. Blackouts get cut-to-black and fade-to-black instead.
- **Extra channels (values from QLC+)** (Full mode, bottom of the Lights tab; it started under Effects and moved after the band tried it, since the preview can't show it and the values have to be found in QLC+'s Simple Desk; what Lightsmith adds is keeping them, since a re-export replaces hand edits to its scenes, and switching them off again in other sections): the channels of each kind of light that Lightsmith doesn't drive (a moving head's bee-eye and LED ring, a panel's programs and running direction), set by hand for the section, like the sliders in QLC+'s Simple Desk. One panel per fixture model and mode, so it works for any light in any rig; chips choose which of those lights an edit goes to, with "differs" when they don't agree. Each channel has a 0–255 slider, a number box, a dropdown of the definition's named ranges (choosing one sets the middle of its range; the dropdown names the range the value falls in) and a button to leave it unset. Runs of color channels (LED 1 R, G, B, W…) fold into small blocks with a color picker and "Same on all", so seven ring LEDs don't need 28 separate drags.

**Concepts.** Equal-height grids; choice cards as accessible radio groups; wording settings in user terms rather than QLC+ terms; how each choice becomes engine output (previewed here, implemented in Chapter 22).

**Concepts (chasers).** Naming: QLC+ has both Chasers (steps that run other functions) and Sequences (a chaser bound to one scene, each step that scene's values); Lightsmith's become a QLC+ chaser running one scene per look, so the screen calls them chasers. Tables for data people edit row by row: `<thead>` with sticky headings, a selected row with `aria-selected`, arrow keys to move between rows, inputs inside cells. Data shared by the whole project but used per section, each use with its own delay. Turning steps into QLC+ scenes (one per distinct look) and a chaser; why a looping sequence waits in an outer one-shot chaser; beats converted at the section's tempo (`toMs`). Reading someone else's work: importing a chaser from the show file, including chasers inside chasers and collections of scenes (merged the way QLC+ plays them: all at once, brightest wins), deciding what a scene lights (`sceneLook`), turning an opening pause into the delay, and reporting what didn't come across. Worked example: the band's "Hands Intro Lightning Sequence", imported step for step. One step, several colors: each step has a main color and per-light exceptions (`lightColors`, `stepLightColor`), kept tidy so the most used color is the main one (`tidyStepColors`); importing keeps each light's color from the scene instead of flattening it; in the editor you select lights on the plan, then pick a color, as on a lighting desk (an earlier version painted with a color picked first; selecting first proved clearer), with nothing selected meaning the whole step. Selection is kept apart from whether a light is lit: a dashed ring for selected, the lens in its color for lit. Who owns a chaser: they belong to the sections that use them. One remove button, and a chaser no section uses anymore leaves the project (Undo brings it back; `normalizeProject` drops ones left over from before). Reusing one from another section offers "the same one" or "a copy", and a shared chaser says where else it runs, with "Make a separate copy". Chaser against section length (`chaserFit`): start, one run, end, and the section's length in words, red when it runs past or stops early; its span drawn on the timeline block; "Fit the section to it" rounds up to whole bars. Naming colors for people (`colorName`): a gel's name, or for a mixed color its hex and the nearest named color by distance in RGB space, so two similar blues can be told apart. A key under the plan lists each color in the step with its lights (click to select them), and a light's tooltip says its color. The color row offers white, the chaser's own colors, the section's colors, and a + for any gel or color without leaving the tab. Moving heads take the chaser's color in their beams as well as their lenses, by drawing the chaser layers inside the beam's rotating group so they move with it. Telling the project's own chasers from ones in the show file in the add menu, and naming a fresh import of one imported before. A bug report from the band: a white flash after blue steps flashed blue in the preview, because each light was drawn in its first step's color; now each color a light takes gets its own layer, lit only on its own steps. Previewing a timeline with SMIL `keyTimes`, and replaying it: restarting the preview's clock at the playhead (`setCurrentTime`) so song playback and sequences line up, and bringing the preview into view before playing from further down the page.

**Concepts (extra channels).** Deciding what a light's "other" channels are (`extraChannels`): everything in the mode except what Lightsmith writes (dimmer, the main color, pan and tilt and their speed, the strobing shutter, zoom, gobo, prism), minus channels the definition marks as doing nothing and maintenance channels, since a reset mid-song stops the light for seconds. Storing them sparsely (`Section.extras`: fixture ID → channel → value). A bug from the band's first rig test: the bee-eye kept spinning after its section ended, because QLC+ holds a channel at its last value and the next section didn't write it. Now any channel set anywhere in the set is written by every section, at its resting value (`restingValue`: the definition's "No function"/"Off" range, else 0) where the section leaves it unset, the same way the strobe is switched off; `generateSet` passes the whole set (`neighbours`) so it also stops between songs and in the safe look. Grouping a run of color channels and naming it from the words the names share (`blockLabel`). Exporting them as their own scene with no fade, so an effect number jumps straight to the one asked for instead of sweeping through every effect on the way; the generator only writes channels that are still extra for that light, so a project moved to another rig can't drive a pan or a reset by accident. A CSS specificity bug along the way (deep dive 15). Copy look and look presets carry them (`LOOK_KEYS`). The preview doesn't draw them.

**Files.** `src/ui/SongsPage.tsx` (effects grid, `ChoiceCards`), `src/ui/ExtraChannels.tsx`, `src/core/fixture.ts` (`extraChannels`), `src/ui/Sequences.tsx`, `src/core/sequences.ts`, `src/core/presets.ts` (`EFFECTS`), `src/core/rig.ts` (`effectTargets`).

---

## Section E — Page 4: Export

### Chapter 22. The Export page and the generator

**Needs special attention.** Read these deep dives first: [2. unions and narrowing](deep-dives.md#dd-2) ●; [7. trees and recursion](deep-dives.md#dd-7) ●●; [8. idempotence](deep-dives.md#dd-8) ●●; [13. pure functions and tests](deep-dives.md#dd-13) ●; [17. DMX, HTP and LTP](deep-dives.md#dd-17) ●●.

**Goals.** Build the page that turns a song into QLC+ content, and the engine behind it.

**On screen.**
- **The song picker.**
- **What will be created.**
- **Errors and warnings.**
- **The buttons.** Download the updated show file, download the project file, and clear everything.

**Concepts.**
- The generator, step by step: the `Builder` pattern, removing a previous export, fixture groups, building each section's look (scenes, matrices, EFX, chasers), effects and blend modes, blackouts and fade-to-black, the song cue list, and Virtual Console buttons placed where they can be seen.
- How each light's final color and brightness is decided: the mood and energy, then its kind of light, then its own settings. Focus sits on top: its spotlight lights go warm white at full and everything else dims to half, and only a light switched off wins over Focus. Also which lights sit out the pattern and effects.
- Making exports repeatable: exporting twice gives one copy and keeps a frame the user moved.
- The whole set in one file (`generateSet`): each song generated in turn into the same workspace, then one solo frame with a page per song in set order (`Multipage`, named pages through `Shortcut`, a `Page` on each button). Why one solo frame (a button stops whatever was running, even from the song before) and why pages (QLC+ only answers external input for widgets on a frame's current page, so the same pad can start section 1 of whichever song is showing), checked against QLC+'s own source for both its interfaces. The set order and songs left out are kept in the project (`Setlist`, `setOrder`); two songs with the same name are refused, because a song's functions live in a folder named after it.
- Domain rules in code: the shutter trap, HTP vs LTP channels. A false alarm from the band's first export: a section without a strobe writes the strobe channel's "No function" value on purpose, so a strobe from an earlier section doesn't carry on (strobe is an LTP channel, holding its last value), and the shutter check now accepts that value instead of warning that the head may stay dark (`strobeOffValue`).
- Validation before download (`checkWorkspace`).
- Engine tests that prove all of the above.

**Files.** `src/ui/ExportPage.tsx`, `src/core/generate.ts`, `src/core/checks.ts`, `tests/core.test.ts`.

**Build it.** Build the generator for one section type end to end, export it, and open it in QLC+. Then add the rest.

### Chapter 22, part 2. Show control: MIDI from the stage

**Needs special attention.** Read these deep dives first: [4. renders, effects and cleanup](deep-dives.md#dd-4) ●●●; [9. bits and bytes](deep-dives.md#dd-9) ●●; [12. asynchronous code](deep-dives.md#dd-12) ●●; [14. module state and singletons](deep-dives.md#dd-14) ●.

**Goals.** Let pads, footswitches and amp presets run the show with nobody at the laptop, and write it all into QLC+.

**On screen.** The Show control step: listening for MIDI and the last message heard; Devices (name, QLC+ input universe, MIDI channel) and how QLC+ listens; Sections (one trigger per place in the song); Between songs (next, previous, a jump per song); Safe look and blackout, with the safe look's own color, brightness and heads (lit or dark) and a preview, since the band uses it as the look between songs (`SafeLookStyle`, `safeLookSong(style)`); the printable cheat sheet. On the Songs page, a section's own trigger in Start and end.

**Concepts.**
- How QLC+'s MIDI plugin numbers what it hears, read from its source: controllers 0-127, notes 128-255, program changes 384-511, and with "any channel" (Omni) the MIDI channel in the top bits (`qlcInputChannel`). Note off and a note on with velocity 0 are releases; an amp's program change arrives as a press with no release.
- Writing external inputs: `<Input>` on a button, inside `<Next>`, `<Previous>` and each page's `<Shortcut>` on a multipage frame, and the input patch's `midichannel` plugin parameter, which QLC+ applies when it opens the show (`setMidiListen`). Reading which devices are patched where (`inputPatchesOf`).
- Triggers by place in the song (`slots`) with a section's own as an override (`triggerFor`): one setup for the whole set, because QLC+ only answers widgets on the current page.
- Safe look built from an ordinary section (`safeLookSong`) and placed on every page, so the solo frame stops whatever was running; Blackout as QLC+'s own button action.
- Clash checks: two buttons on one page answering the same message, a section sharing a song-change message, devices that are gone, inputs not patched, and widgets you mapped yourself that change meaning when an input starts listening to any channel.
- Web MIDI in the browser (`useMidi`, `listenOnce`, `readMessage`): asking permission, ignoring clock and other system messages, and MIDI learn that adds the device it hears, matched to the QLC+ input with the same name (`deviceForHeard`). Chrome and Edge have it; elsewhere triggers are typed in.
- A print stylesheet for the cheat sheet.

**Step cueing** (added when the band found that a guitarist's scene switches repeat through a song: Clean starts every verse, so a button per section can't answer them; Clean would fire every verse's button at once). Two ways to cue, chosen on the Show control step and kept on the project (`ShowControl.cueing`):
- "A trigger per section" (`jump`): what Lightsmith did before. A solo frame of section buttons, each answering its own message. Best for a pad per section or an operator.
- "Step through each song" (`step`): each song's page holds a QLC+ **Cue List** on the song's chaser (one step per section; a linked section's step holds for its length, the rest hold until the next cue). Any of the song's cues presses the list's Next; Previous section steps back. The cues are the set-wide list (`ShowControl.cues`, learned one by one), Next section, and each section's own trigger, such as the sample pad that starts it, each once (`stepCuesFor`).
- Research, from QLC+'s source: a Cue List answers inputs for Next, Previous, Play and Stop, and ignores the release (value 0). Its "Next/Previous behaviour" decides what Next does when the list is stopped; Lightsmith uses "Run next" (1), so after the Safe look (which stops it, being in the same solo frame) the next cue carries on from where the song was rather than starting it over. QLC+ 5 keeps a list of input sources per control (`m_inputSources`), so several `<Input>`s under one `<Next>` all work; QLC+ 4 keeps one per control (`setInputSource` replaces), so only the last is heard. Lightsmith reads the show file's `<Creator><Version>` (`qlcMajorVersion`) and warns on a QLC+ 4 file with more than one cue, pointing to two fixes outside QLC+: have each device also send one shared message, or let a MIDI interface's mapper merge them.
- The two options looked into before choosing: hidden helper buttons (QLC+ buttons can't press a cue list's Next, so they can't relay a message to it) and merging messages in the MIDI interface (works everywhere, but depends on the band's hardware). QLC+ 5's multiple inputs plus the merging route for QLC+ 4 covers every band.
- The trade-off to explain to users: every cue moves the song on by one, so two players cueing one change at the same moment move it twice. Hence Previous section, and the advice to give each change to one player.

**Files.** `src/ui/ShowControlPage.tsx`, `src/ui/TriggerField.tsx`, `src/ui/midi.ts`, `src/core/model.ts` (`ShowControl`, `Trigger`, `stepCuesFor`), `src/core/workspace.ts` (`qlcMajorVersion`), `src/core/generate.ts` (`ControlInputs`, `cueListWidget`, `oneInputNote`), `tests/core.test.ts`.

**Build it.** Map one pad to section 1, export, and play it with QLC+ open. Then add next and previous song. Then switch to step cueing, learn two cues, export, and step through a song in QLC+ 5 with either one.

**The user manual.** A plain HTML page in `public/manual.html`, served beside the app and linked from the bottom of the menu: what each step does, the musical ideas behind the settings (position vs movement, size and speed), linking, the recording, and how to cue a show on stage, written for musicians rather than programmers. Why a static page rather than part of the React app: it loads instantly, prints, and can be read without opening a project.

**The project file.** One `.lightsmith` file carries everything to another computer: plain JSON with a header naming the format and its version (`bundleProject`, `readProjectFile` in `src/core/projectFile.ts`), the project, the QLC+ show file it was built on, and the fixture definitions you added (library ones are fetched again). Why a named format on open JSON rather than a secret one; refusing files from a newer version with a plain reason; still opening the `.json` projects saved before it existed; a Save project button in the left menu.

---

## Section F — Shipping and preparing for what's next

### Chapter 23. Building, testing and deploying

**Concepts.** Vite's dev server and production build; type-checking as a separate step; the `public/` folder and the fixture sync; GitHub Actions running tests, build and deploy to GitHub Pages; reading a failed CI log; lockfiles and `npm ci`; adding a linter.

**Files.** `vite.config.ts`, `package.json`, `.github/workflows/deploy.yml`, `scripts/sync-fixtures.mjs`.

**Build it.** Deploy your learner build to GitHub Pages with CI.

---

### Chapter 24. Code audit and refactoring notes

**Needs special attention.** Read these deep dives first: [13. pure functions and tests](deep-dives.md#dd-13) ●; [14. module state and singletons](deep-dives.md#dd-14) ●.

What's solid, what's tied to the browser, and what must change for a multi-user, server-backed product. Each finding has its location, the risk and the recommended fix, and points to the Part 2 chapter that picks it up.

**Already in good shape.** The engine has no browser dependencies and can run on a server unchanged. The data model is plain, serializable and versioned. Domain rules are documented and tested.

**Browser-only assumptions**
1. **Saving is `localStorage` only.** `store.ts` keys `lightsmith.project.v1`, `customDefs.v1` and `workspace.v1`. It's synchronous, limited to about 5 MB, tied to one browser, and holds the whole show file as text. *Fix:* a repository interface in front of storage. → Chapters 27, 29.
2. **Downloads are built in the browser** (`download()` in `store.ts`). → Chapter 30.
3. **The fixture library is fetched by relative URL** (`fixtures/index.json`). → Chapter 29.
4. **`window`, `document` and `navigator` used during render or at module load.** Examples: the reduced-motion check at the top of `StagePreview.tsx`, `navigator.platform` in `App.tsx`, and `PreviewWindow.tsx` reading `window` and `localStorage` in its initial state. These break under server rendering. → Chapters 25, 26.
5. **Module-level singletons** (`openDialog` in `ConfirmDialog.tsx`, the library cache in `store.ts`). On a server, module state is shared between users' requests. → Chapter 26.

**Coupling**

6. **`store.ts` handles everything:** saving, imports, the fixture library, rig syncing, undo and downloads. → Chapter 26.
7. **`SongsPage.tsx` is about 1,100 lines.** *Fix:* one component per file, plus `useTimelinePlayback` and `useResizeHandle` hooks. → Chapter 26.
8. **`generateSong` changes the workspace it's given.** *Fix:* clone it first on the server. → Chapter 30.

**Data and identity**

9. **IDs are time plus a counter** (`model.ts`), so they can collide across devices. → Chapters 26, 28.
10. **Nothing validates data at the boundary.** Loaded projects and uploaded XML are trusted. → Chapters 29, 30.
11. **Undo snapshots exist only in memory.** A shared project will need saved versions and conflict handling. → Chapter 29.

**Tooling**

12. **No UI tests or linter.** → Chapters 23, 34.
13. **No committed lockfile.** → Chapter 23.
14. **One 2,800-line stylesheet.** → Chapter 26.

**Build it.** Do refactors 1, 6, 7 and 9 now, in the Vite app. They make Part 2 much smaller.

---

# Part 2 — The blueprint for Next.js (full-stack)

Part 2 follows the same order as Part 1: foundations first, then each page again, showing what changes when it has a server, a database and accounts behind it.

## Section G — New foundations

### Chapter 25. The server comes back: Next.js for a PHP developer
- The PHP request/response cycle next to Next.js's: Server Components render on the server; Client Components run in the browser; `"use client"` marks the line between them, and only serializable data crosses it.
- File-based routing, layouts, dynamic segments, loading and error states. *Coming from PHP: one file per URL, layouts as includes.*
- Data fetching in async Server Components; caching and revalidation without magic.
- Where Lightsmith's parts will run: the engine on both sides, the editor as Client Components, loading and saving on the server.

### Chapter 26. Moving the project into Next.js
- The target structure:
  - `app/(marketing)/` for the public site and pricing.
  - `app/(app)/` for the signed-in app.
  - `app/api/` for webhooks, downloads and AI streaming.
  - `lib/core/` for today's engine, unchanged.
  - `lib/server/` for server-only code: database, auth, Stripe and AI.
  - `components/` for the split-up UI.
- The step-by-step ("strangler") migration: first run today's app as one client page, then move it over route by route.
- Fixing the audit's browser-only items, splitting the store, and React context instead of singletons.

### Chapter 27. Database and ORM
- Postgres with Prisma or Drizzle, compared with PDO and hand-written SQL; migrations as code.
- The schema:
  - `users`, `sessions`
  - `projects`
  - `rigs`
  - `songs`, with sections as JSONB or as rows, and the trade-offs of each
  - `show_files` and `fixture_definitions`, as metadata rows plus file storage
  - `subscriptions` and `entitlements`
  - `ai_requests`
- Object storage for `.qxw` and `.qxf` files.
- Replacing the `localStorage` repository with a server-backed one behind the same interface.

### Chapter 28. Authentication, authorization and secrets
- Sessions vs tokens, compared with PHP sessions; secure cookies.
- Choosing an auth approach (Auth.js, a hosted provider such as Clerk, or a minimal library).
- Protecting routes, and checking ownership in *every* query (`where id = ? and owner_id = ?`).
- Environment variables, compared with PHP's `.env`. The `NEXT_PUBLIC_` trap, the `server-only` package, and validating configuration at startup.

## Section H — The pages, rebuilt full-stack

### Chapter 29. Show file and Stage, with accounts
- Uploading shows and fixture definitions to storage: size limits and validation.
- Projects list and project pages; loading a project in a Server Component.
- Saving the rig and positions through Server Actions with Zod validation.
- The fixture library served from storage or a database.
- Autosave, saved versions, and conflicts between two tabs or devices.

### Chapter 30. Songs and Export on the server
- Saving songs and sections: autosave, optimistic updates, and how undo fits alongside saved versions.
- Running `generateSong` and `checkWorkspace` on the server against a cloned workspace.
- A download route that streams the `.qxw` back to the user.
- Playback and preview stay client-side, and why.

### Chapter 31. Payments with Stripe
- Products, prices, Checkout and the Customer Portal.
- The webhook route handler: read the raw body, verify the signature, process each event once, and update entitlements.
- Gating features on the server, for example the number of songs, exports, or AI credits.
- Test mode and the Stripe CLI.
- Keeping the secret key and webhook secret server-side.

### Chapter 32. AI features
- Why every AI call goes through your server: the API key, cost and abuse.
- Calling the Anthropic API from a Server Action or route handler, and streaming the answer.
- Structured output that must match Lightsmith's own types, validated with Zod before it touches a project; the preset tables as the model's menu of allowed choices.
- Example features: "Suggest a look for this section" and "Build a song from a description".
- Rate limits, credits tied to the user's plan, and usage logging.
- AI results applied as normal, undoable edits.

## Section I — Shipping the full-stack app

### Chapter 33. Deployment and operations
- Hosting options and what changes from GitHub Pages.
- Preview deployments, database migrations in CI, and environment setup.
- Logging, error monitoring, retrying webhooks, backups, and account deletion.

### Chapter 34. Testing the full-stack app
- The engine tests carry over unchanged.
- Integration tests for Server Actions against a test database.
- End-to-end tests with Playwright, including Stripe test mode: sign in, build a song, export it, and check the file.

### Chapter 35. Capstone: the migration plan
Eight shippable milestones:
1. Audit refactors in the Vite app.
2. Next.js shell.
3. Accounts.
4. Database saving.
5. Server exports.
6. Stripe.
7. AI.
8. Launch.

Each has a definition of done and a risk list. Plus: bringing existing browser-saved projects into accounts, and what to build versus buy.

---

## Appendices
- **A. PHP → TypeScript/Next.js phrasebook.** For example `$_SESSION`, `include`, PDO, `.env`, form posts and cron, each with its new equivalent.
- **B. Command cheat sheet.** npm, Git, Vite, Next.js, the ORM and the Stripe CLI.
- **C. Debugging guide.** Browser dev tools, React DevTools, reading TypeScript errors, and reading CI logs, plus the real bugs met while building Lightsmith and how each was tracked down (several are retold in the deep dives).
- **D. Glossary.** Including both lighting terms (DMX, HTP/LTP, fixture mode) and web terms (hydration, bundling, idempotency).
- **E. Further reading.** The official TypeScript, React, Vite, Next.js, Stripe and Anthropic documentation.

---

*Next: Chapter 1, once this outline is approved.*
- **Flash in the part's color.** A Flash stop can flash white or in the part's main color (`flashColor: "look"`, `mainColor`: the section's first own color, else its mood's first). The flash is the same white solid look with its colors swapped, so the generator and the preview need no new code; the timeline draws the stop in that color. Test: the look-colored flash takes the section's color, or the mood's when the section has none.
- **Bug from testing: stops that hit on time one play and late the next.** Jason placed stops on the music and found them off by varying amounts, depending on where he had clicked in the timeline. The cause was the browser, measured with a click track (a click on every second, jumps to set times, the clicks detected as they came out): an `<audio>` element seeks a variable-bitrate MP3 by estimating, landing up to 0.28 s early or late while reporting the exact time it was asked for. WAV, M4A and constant-bitrate MP3 were within about 30 ms. The playhead trusted that number, so the error moved with every jump. The fix, `SongPlayer` (in `songAudio.ts`): decode the recording once with the Web Audio API and play it from an `AudioBufferSourceNode`, which starts at an exact sample; the clock is the sound card's, read with `getOutputTimestamp` so it matches what you hear (it allows for the output delay, which Bluetooth headphones make large). It answers to the parts of an audio element the app used (`paused`, `currentTime`, `play`…), so the timeline and the Song Builder needed only small changes. Measured again: every format within a few hundredths of a second, jumping while stopped or playing. Lesson: when two things disagree, measure each against a known signal instead of reasoning about which is right; and a value an API reports is its promise, not proof.
- **Full screen showed stops later than the small preview.** Measured with the Long Animation Frames API: at full screen, frames took 50 ms (some up to 270), against 17 ms in the small preview, and almost none of it was the app's code. Switching effects off one at a time found the cause: the eight wide halo blurs (`feGaussianBlur`, 16 units), whose cost grows with the pixels they cover. Drawing the stage smaller and scaling it up didn't help (the browser draws at the final resolution anyway). Each halo is now the shape grown to where the blur reached and faded by a radial-gradient mask (`glow`), its centre dimmed by how much a blur would spread it (`erf`). Same picture side by side; full screen back to 60 frames a second.
- **Copying stops with a look.** Jason noticed "Copy look to" left stops behind. Not a decision anyone made: it copies the keys in `LOOK_KEYS`, and stops came later. Leaving them out is still the right default (a look is what a part looks like; stops are where its hits fall, and a verse doesn't share a chorus's hits), so the dialog gained an opt-in, "Also copy its stops", which replaces the targets' stops with fresh copies (`copiedStops`: new ids, and only what fits a shorter section). Lesson: when a list of "what counts as X" exists, adding a new kind of data means deciding, explicitly, whether it belongs on it.
- **Readable cards.** Jason found the titles inside a card ("Stops inside this section") lost on the page. A type scale with clear steps: card title 1.3rem, part title 1.12rem, body, then labels and hints at 0.85rem; hints a shade brighter (`--soft`, between `--muted` and `--faint`) with more line height. Each part after the first starts below a faint rule with room above it. Parts are built two ways (a title placed straight in the card, or a wrapper whose first child is the title), and one CSS rule covers both with `:has()`: `.group-body > :has(> .subhead:first-child)`. A title's description is pulled up under it, so space groups what belongs together. In passing: the Effects card showed two "More options" buttons (one for the effects' fine settings, one for chasers); `moreOf` makes one button per card that reveals every group.
- **A fade-in you could see.** Jason set his intro to fade in with the song's opening sample and saw nothing in the preview. The preview only faded from one section to the next while the song played, and skipped any fade with nothing before it (the first section) or with a blackout before it, though QLC+ fades those up from dark. Now `SectionPreview` works out what comes before a section (`before`: the previous section, or a dark stage, drawn as the stage with every light off rather than the "All lights off" panel) and fades from it whenever the section starts from its beginning: the song playing into it, Play pressed at its start, or a new ⟲ button beside Loop. And an exact fade length (`FadeLength`): the quick picks, plus a number in beats, bars or seconds, stored in beats so it follows the tempo.
- **Dark wasn't dark.** Jason's intro faded in from blue, not black. The preview's "dark stage" (under a fade from dark, and in a blackout stop) was a section of the Blackout type, and the preview drew it like any other: with its mood, "Dark", a dim deep blue. That mood only matters to QLC+ as what a blackout fades through; on stage a blackout is every light off. Now `SectionLook` draws a blackout as `darkStage` (every light off, no effects or chasers), and the haze, tinted by the mood, only glows when some light is on. Lesson: a stand-in value ("a blackout section") carries everything that type carries; check that what you borrowed looks the way you meant.
- **A Focus stop.** For Jason's solo riff while the band stops: a stop that leaves one place on stage lit. It reuses the section's Focus (`focus: Side`; `focusLights` picks the lights there, floor and front lights first), held still, and by default switches every other light off with per-light `off` settings. That needs the rig, so `stopLook` takes it as an optional argument, passed by the preview and the generator. "Dimmed, held still" is a section's Focus plus the backdrop dimmed too (`STOP_FOCUS_DIM`, tested equal to `FOCUS_DIM`, kept apart to avoid a circular import). In the preview, the haze takes the spot's warm white when only focus lights are on. The editor names the lights the focus lands on, and says so when the rig has none there.
- **The preview hid what the show played.** Jason's "First Time" started in QLC+ with lightning, though the preview showed a clean fade from dark. Reading his exported file (function by function, from the song's Show down) found it: the Intro had the Lightning effect on. The export was right; the preview was wrong twice over. It drew lightning as a mild flash every 4.5 s, first at 3 s in, where the show plays one burst at the start; and it drew it inside the section's picture, so a slow fade-in faded the strikes to nothing. Now the burst is one table, `LIGHTNING_BURST`, that the generator turns into a chaser and the preview into an SVG opacity animation (`burstFrames`: a snap is two keyframes at the same moment), begun after the section's lightning delay. And a fade-in fades only `.look-body`, the lights, so a strike goes over the top at full. Lesson: when a preview and an export describe the same thing, give them one source to read; and when the user's report and the preview disagree, look at the real artifact before reasoning about it.
- **Switching things off without losing them.** Jason wanted to try stops on and off without deleting them. A stop, and a chaser in a section, now has `off?: boolean`, with a small `OnOff` switch in its header. Off is decided in one place for each: `stopsOf` leaves switched-off stops out before it works out overlaps (so one that's off doesn't cut short the stop before it), and every reader of stops goes through it, so the show, the preview and the timeline agree; the generator, preview and coach skip a chaser use that's off. Switched off, a stop shows as a dashed outline on the timeline and stays editable. Where else would a switch fit? Effects and individual lights already have one (an effect's own toggle, a light's Off). Songs in a setlist are a candidate, asked about rather than built.
- **From stops to events (phase 1).** Jason pointed out that what he'd called stops are really anything that happens at a moment in a section. So they became **events**, in a tab of their own (`EventsEditor`, the card `events`, between Lights and Timing): a strip of the section's bars with one row per event, then one line per event with its On/Off switch, and one open at a time to edit, because a section with five full editors on one page was hard to read. The data didn't change (`stops` and `SectionStop` stay, so every saved project still opens); only the words did. A timeline badge click now asks the tab for its event (`ask`), since the editor isn't on the page until its tab is. And a bug fixed on the way: after an event, the section's look started over, so a chaser restarted from its first step and lightning or a blinder hit struck again. `resumeAt(s, ms)` picks the look up on the section's own clock: a chaser still waiting waits the rest of its delay, one already running gets a negative delay, which `sequenceChaser` turns into the rest of its run from that moment (the step it's in shortened, in its fade or its hold), then its loop as usual; one-off hits already past are left out. Only sections with something on a clock (`hasClock`) need a pick-up per event. The preview does the same by starting a pick-up at the section's time, not zero; and the preview's blinder is now one hit at the start, as in the show.
- **Events on chosen lights (phase 2).** An event can now change chosen lights (`lights`, fixture IDs; unset is every light, so every saved event still means what it did) and do more: a color, a brightness, or run a chaser. The model changed from "a list of stops, trimmed where they overlap" to slices: `sectionPhases` cuts the section at every moment an event starts or ends (and where a hit goes dark), each slice listing the events playing through it in start order; `phaseLook` builds the look for one slice: the latest whole-look event (or the section's own look, picked up on its clock), then each later event on chosen lights as per-light settings over it (`off`, `color`, `level`), and chaser events as layers with their delay from the event's start. Overlaps resolve by "later wins for the lights they share, and the earlier carries on", which is exactly what builds a moment from parts (a Focus with flashes inside it). The show builds each slice with the same `phaseLook` as the preview. The second idea is in the generator: QLC+ takes the brightest value any running function asks for (HTP), so a layer on top can't darken a light; slicing makes each stretch a complete look instead. But slicing restarts patterns and movement at every cut, so when events touch only some lights (`touchedLights`), the section's cue becomes a Collection of the untouched lights' look straight through (`lookOf(..., { except })`) and a chaser of slices of just the touched lights (`{ only }`). `lookOf` keeps each light's place among its kind while filtering, so a palette spread across the bars doesn't shift. Tests: the Chorus 3 moment (Focus, flashes inside, a bar off) light by light; one light cut while the straight-through look never sets it; a chaser event's delay.
- **Two names, two meanings.** Under the pinned preview, the small transport showed the playhead's section by name, which read as a caption for the preview, while the preview (stopped) showed the section being edited. Now each says what it is: the preview carries a label ("Chorus 3 · editing", or "▶ Playing: Verse 2" while it follows the song), and the transport says "Playhead in Intro", with **Jump to Chorus 3** when the two differ. Lesson: when two things on screen can disagree, label each with what it means rather than hoping position implies it.
- **Fades on events (phase 3).** An event can fade in and out (`fadeIn`, `fadeOut`, in beats). They become fades on the slices: `sectionPhases` gives a stretch `fadeInMs` where an event starts (its fade in) or ends (its fade out), at most the event's and the stretch's length. In the show, a chaser step's fade comes before its hold, so the hold is the stretch less the fade, keeping every step on time; and the step before fades out by the same amount, because a step's fade in only brings the new look up (the old one would otherwise cut, and a fade to dark would be a cut). In the preview, the stretch before stays underneath while the new one comes up over it, its lights only (`.look-body`), with a negative animation delay when the preview joins partway through. Testing the preview found a timing bug: it stepped to its next moment on a timer, and a timer that fired a hair early made it skip past a moment not yet reached (here, the start of a fade; it could have been a short flash). Now a moment is skipped only once it has passed.
- **A chaser builder, and moving heads in chasers.** Building a chaser step by step means thinking in steps; most people think in shapes ("from the middle out, smoothly, on the eighths"). `buildChaser(spec, rig)` turns a `ChaserSpec` (lights, shape, direction, colors, beats per step, feel, how it plays, where the heads point) into an ordinary `Sequence`: the lights sorted by their place across the stage, grouped per step by the shape, colored per step or per light (a rainbow is by position), and timed by the feel (snappy: hold only; smooth: half fade in, half hold, fading out under the next; trails: a long fade out behind). Eight ready-made chasers are just specs with the usual settings, so they and the builder can't disagree. The dialog (`ChaserBuilderDialog`) shows the draft on a dark stage (`darkStage`) or the section's look, restarting as you change an answer. Steps can point moving heads (`aim`, a named position or "home"): the export puts pan and tilt in the step's scene at full motor speed; the preview adds a second `animateTransform` to the head's beam, timed like the step colors (a snap is two keyframes at one moment, a fade a ramp), swinging back to the section's position after, as QLC+ does when the step's scene stops. A real limit, stated in the editor rather than hidden: a running movement (EFX) keeps writing pan and tilt, so a step's aim only holds when the section's heads are Still. Tests: every shape on five lights listed out of order, colors and feels, every ready-made chaser, aims handed out in turn, and the exported pan and tilt.
- **Bug: the preview pulsed the wrong lights.** Jason aimed Beat pulse at the backdrop and saw a wash light pulse instead. The export used his choice (`effectTargets`); the preview didn't: it dimmed every side light on the beat, whatever was chosen, and never touched the backdrop. Now the pulse is a layer like a chaser step or a strobe (`pulseLayer`, on `effectTargets(section, "beatPulse")`), drawn the way the show plays it: warm white for a fifth of a beat, fading over half. A test pins the export's side: the pulse scene lights exactly the chosen lights. The same lesson again: the preview had its own idea of an effect instead of the export's.
- **A class name that meant two things.** With no lights chosen, the light picker's chip came out as a tall, empty box. The chip marked that state with the class `empty`, and the app already had a global `.empty` for its big "nothing here yet" panels (padding 2.5rem, a column layout), which won: the label was squeezed out of sight. Found by asking the browser which rules matched the element, rather than reading the stylesheet. The modifier is now `none-chosen`, and the label says "No lights chosen". Lesson: a modifier class needs a name specific to its component, or a selector that includes it (`.lights-chip.empty` would have been fine; a bare `.empty` anywhere is a trap).
- **Bug: the light picker didn't open in the chaser builder.** The picker's panel is portalled to `document.body`, but the builder is a modal `<dialog>` (`showModal`), which the browser draws in the top layer, above everything in the page whatever its z-index, and makes the rest of the page inert. So the panel opened, out of sight and unclickable. Now it portals into `anchor.closest("dialog") ?? document.body`, and its Escape calls `preventDefault()` so it closes just the panel, not the dialog. Also: "custom" and "Use the usual lights" only make sense where there's a usual set (an effect, a pattern); in the builder and in an event it would have emptied the choice, so they're off there. Lesson: a modal dialog changes the rules for anything floating; test floating UI inside one.
- **Focus on chosen lights, and "as it is".** Jason wanted a spotlight on one wash light while everything else carried on. Focus had been whole-stage only: it picked its lights by place and darkened or dimmed the rest. Now `focusRest` has a third value, "as-is", and Focus works on chosen lights too; `restOf` gives the default (as it is with lights chosen, dark by place, so every saved Focus means what it did). Whether an event takes the whole stage is no longer "no lights chosen" but `isWhole`, which asks the event: a Focus that leaves the rest as it is changes only its own lights (`eventLights`: the chosen ones, or the lights at its place, which needs the rig, so `touchedLights` takes it). Those lights get full warm white as per-light settings, and in the show the rest run straight through. The UI had used `isWhole` to mean "lights chosen", which stopped being the same thing; it now asks about `lights` directly.
- **"Dimmed", still moving.** A fourth choice for a Focus's everything else (`focusRest: "dim-moving"`): the section's look itself, at half for every kind of light (`STOP_FOCUS_DIM`), patterns, movement and color changes running, with the focus lights full warm white. It takes the whole stage (`isWhole`), since dimming a light is changing it. Its effects and chasers are left out for the event: they're layers QLC+ plays at their own full level, and a pulse or a strobe at full through a dimmed stage would undo the point.
- **"Use playhead", either way round.** Jason's recording has 22 seconds before the song, and he expected "Use playhead" to make the music under the playhead the song's start. It did the opposite (begin the recording at the playhead, for music that comes in after a live sample). Both are useful, so both are there, named by what they do: **Song starts here** (start' = start − playhead, so the music under the playhead lands at 0, and the playhead follows it to 0) and **Recording starts here**. Lesson: a button named for its mechanism ("use playhead") leaves the user to guess the direction; name it for the outcome.
- **A row that broke.** Two buttons in place of one made the recording's row wrap, the remove button alone on a second line and the tools beside it out of line. Two fixes: the two buttons became one **Line up** menu (`ActionMenu`, the section menu made reusable), and the row's two groups wrap as groups: the recording's controls keep one line, and the timeline's tools (Section list, Snap, zoom), now in one `.timeline-tools` block, move together to a line of their own on the right when there isn't room. Checked by measuring at four window widths, not one. Lesson: flex-wrap on loose children wraps them one at a time; group what should move together.
- **"At the playhead" for lengths, too.** Finding a spot by ear and clicking is easier than counting beats, so every length that ends at a point in the music can be set from the playhead: an event's **Ends at the playhead** (length = playhead − start, on the nearest beat, with a toast if the playhead is before the event or past the section), a section's **Ends at the playhead** and **Starts at the playhead**, **Split at the playhead** (`splitStops` shares events between the halves: those before the cut are trimmed to it, those after shift back, one spanning it continues in the second half without its fade-in), and a chaser's start. A wrinkle: the section editor follows the playhead's section, so a section's own "Ends at" can only shorten it; "Starts at" (which sizes the section before) covers lengthening. Lesson: when one control can't reach a case because of how another feature behaves, add the mirror-image control rather than fight the other feature.
- **"Show" becomes "View mode", and moves.** Simple/Full only ever changed the section editor, but the switch sat in the sidebar, as if it changed the whole app, under a label ("Show") easily read as "the light show". It now sits at the top right of the Songs page as **View mode** ("mode" alone would clash with a fixture's channel mode). Each card that hides settings in Simple says **More in Full** in its header, visible even when folded. To keep the header marker and the card's "More options" button from disagreeing, both read one table of what each card hides (`hides`), instead of each call site listing its own. Also fixed: the switch's grid had three columns from when there were three levels, so the two buttons didn't fill it. Lesson: put a control next to what it changes, and name it for what it changes.
- **Screenshots kept current.** The README and Chapter 1 had fallen behind: the course tour still showed a Show file page that had become a bar on Stage, and no screenshot showed Events, the chaser builder, Show control or View mode. All were retaken by script (Playwright, 1440×900; the README at 1.5× for sharp text), from the demo and from the band's own project with its recording, and Chapter 1's tour was rewritten for the four steps it has now. Retaking them turned up a layout bug: with the Events tab, seven step tabs no longer fit a laptop-width editor, so "All" wrapped onto a row of its own. A container query (`cardnav`) now keeps them on one row between 520 and 660px by sharing the width and tightening each tab. Lesson: screenshots are a test; retaking them at a common size finds what testing at your own size doesn't.
- **A Virtual Console you can read.** Jason's set frame in QLC+ 5.2.2 was too small to read, the page selector cut "2. Hands of Another" short, and every song page had its own Safe look and Blackout: in a multipage frame, every widget belongs to a page. Reading QLC+'s source (the `QLC+_5.2.2` tag) settled what an export can control. It can set a widget's size, position, font and colors (`<Appearance>`, where a font is Qt's description: 16 fields in Qt 6, 10 in Qt 5) and add widgets such as labels. It can't change the page selector, which is fixed at `bigItemHeight` wide in 5.2.2 (later versions widen it with the frame), or a cue list's column widths and text size, which come from QLC+'s own UI scaling. So the set is now a solo frame holding a multipage **Songs** frame and one Safe look and one Blackout. A frame inside a solo frame passes its widgets' "function starting" signal up (`VCFrame::addWidgetToPageMap` → `hasSoloParent`), so those buttons still stop the running song. Each page opens with a large title label, and the frame is sized to fit beside the band's existing console (730 wide, against a 1920 page with a 1140-wide frame). Its old position is kept when the new size still fits the page, not just a laptop-sized corner. Lesson: before promising what a file format can do, read the reader's source for the version the user runs.
- **The layout the band chose, for every song.** Jason resized the set frame in QLC+ for the first song (a 1233 × 812 frame, a cue list of 874 × 609, With recording moved beside it, Safe look and Blackout at 120 pixels) and asked for every song's page to match. Those sizes are now the defaults. `learnSetLayout` also reads a set frame Lightsmith made before, as the user left it in QLC+, and applies the page with the largest cue list to every page. So a layout changed by hand on one page carries over to all of them, and to new songs, on the next export from that file. With no recordings, the cue list takes the With recording button's place, so the frame keeps its size. The first version measured from his saved file, against a laptop-sized guess, was too small. Lesson: when the user shows you the size they want, take it from their file rather than estimating.
- **Saying what a control does.** Three changes from one note of Jason's. Removing a recording now uses the trash icon and turns red on hover, like every other delete. "Line up", a name that didn't say what lines up with what, is now **Set from the playhead**, beside a field now called **Recording starts at**. Its items take the app's own phrasing, **Song starts at the playhead** and **Recording starts at the playhead**, and dropping the "Waveform" label (the three waveform icons say it) made room. Replaying a section already existed, as an unlabelled icon among the view toggles; now it's labelled **Replay**, and a **Replay section** button appears over the stage on hover, where your eyes already are while designing. It's hidden while the song plays (the song moves on by itself) and on touch screens. Lesson: a feature nobody finds doesn't exist; before building something new, check whether it's there and just hard to see.
- **"Start here": working on the project yourself.** Jason wanted to change text on the site himself, without risking what's live. The new `course/start-here-working-on-lightsmith.md` comes before Chapter 2. It covers one-time setup (GitHub Desktop, VS Code, Node 22, clone, `npm install`, `sync-fixtures`) and eleven steps from `main` to a branch, a local preview, checks, a commit, a pull request (where CI tests but doesn't deploy), a merge and back. GitHub Desktop and the Terminal sit side by side at each step. It adds where each kind of text lives, the three places words sit in a `.tsx` file, an undo table, and how to work alongside Claude pushing to `main`. Lesson: the safest first contribution is a branch and a pull request, because the deploy only happens on merge.
- **The course becomes a game.** Jason asked for a gamified course. Each chapter becomes a level: one line on what you'll be able to do, quests that are real changes to Lightsmith made through a branch and a pull request (so every quest also practises GitHub), badges earned by doing rather than reading, side quests for the optional material, and a quiz with answers folded away in `<details>`. Progress lives in the repo, in `course/progress.md`, a checklist whose ticks are themselves commits. "Start here" is now Level 0, the pilot: Toolbox (setup), Sign the guest book (a first commit somewhere harmless: the progress page), Fix something you've been meaning to (a real text change, live), Break it on purpose (undo before you need it), and a side quest that makes a merge conflict deliberately. Lesson: in a hands-on course, make the exercise the real thing.
- **Opening a show's folder.** A browser can't read the files next to one you've chosen, so a show file opened alone arrives without the definitions for lights the band made in QLC+ (all eight of Jason's). Lightsmith now opens a whole folder: dropped (walked with `webkitGetAsEntry`), or chosen with the File System Access API's `showDirectoryPicker` (a folder `<input webkitdirectory>` elsewhere). Chrome's picker starts beside the show file, remembered from `getAsFileSystemHandle` on a drop or `showOpenFilePicker`. The pure part is in `src/core/folder.ts` and tested. `showsInFolder` lists the show files newest first, marks Lightsmith's exports (functions under `Path="Lightsmith/…"`) and QLC+ autosaves, and skips files that don't parse. `definitionsFor` keeps only the `.qxf` files whose manufacturer and model a light uses, matched by contents not file name, the newer of two winning. A folder with several shows or projects asks which, with projects first. A show opened alone, with definitions missing, offers **Choose their folder**. With a copy of Jason's real folder (6 show files, an autosave, a project, 3 definitions), the right show opened with 8 of 8 lights ready; alone, 0 of 8. Lesson: when the platform says no ("you can't read beside a file"), ask for the bigger thing it does allow (the folder).
- **A click track with spoken cues.** Jason wanted himself and the drummer on a click, with a voice calling the sections, so First Time's stops and flashes land exactly. `src/core/click.ts` builds a plan from the song (every beat at each section's own tempo, a count-in, and where each word goes), renders it to samples, and writes a 16-bit WAV. A cue's words go on the beat a bar before its moment, with a countdown on the last beats; words that take longer than a beat shorten the countdown, and long ones move back a bar, so a phrase never talks over its own numbers. There's no text-to-speech in a browser that can write to a file, so the voice is one recording per phrase, kept in IndexedDB and shared by every song: from the microphone (`MediaRecorder`, silence trimmed so a word starts on its beat), or from files a Mac's `say` command makes, matched by file name. A phrase with no recording plays a chime, so the timing is audible from the start. Export adds a Show Manager timeline per song (the click from the top, the lights after the count-in) and a "▶ With click" button, and saves the click files straight into the show's folder with `showDirectoryPicker` in read-write mode. Lesson: when the platform can't do a step (speak to a file), find who can (the user's voice, or their Mac) and make that one step easy.
- **The show switches the band's gear.** Jason wanted the click timeline to change his Quad Cortex's scenes, with an AX8 and the drummer's Strike to follow. Reading QLC+'s source settled the design before any code. A universe patched to a MIDI port sends channel N as CC N-1, value halved, only when it changes. Intensity channels are zeroed every frame and fall back to 0 when a scene stops; LTP channels keep their last value, so the gear gets a QLC+ generic fixture with `ForcedLTP` and `ExcludeFade` on all 128 channels: the amp stays on its scene between sections, and a fade never sends the scenes in between. The output's Program Change mode, read in the CoreMIDI code, writes three bytes, which a receiver reads as two program changes, so presets and kits are left out. `src/core/gear.ts` adds the fixture and the universe, sets a patched output to Control Change on the device's channel, and builds each section's values; a section with gear plays as a collection of its look and a gear scene, so its button, the cue list and both timelines all send it. Because only changes are sent, the click timeline nudges the first section's values during the count-in. Lesson: when a feature rides on another program, read that program's source for what it really does; the manual wouldn't have shown the three-byte program change.
- **Click sounds and ways of counting in.** Jason asked for click styles like a DAW's, and for counts like "Chorus in 3, 2, 1" or "Chorus, ready, go", where only the count is on the beat. The plan now places the count first, ending on the last beat before the change, and fits the announcement just before it (a quarter of a beat clear), off the grid; a long name starts earlier instead of shortening the count, which made the old rule simpler. Six click sounds are synthesized in `clickSounds` (a beep, a woodblock's inharmonic partial, a stick's noise burst, a cowbell's two square-ish tones, a hi-hat's high-passed noise, a metronome's bell and tick), each normalized so switching sound doesn't change the volume, with noise from a fixed seed so the same song always renders the same file. Lesson: when a placement rule keeps growing exceptions, change what it's anchored to.
- **A click needs a grid.** Jason heard the "1" land on the change, not the beat before it. The click file, measured, was right on the demo; his own project explained it: 22 sections marked against a live recording, at lengths like 14.53 bars. The click restarted its beat grid at each section, so a change partway through a beat put the last beat a moment before it, and the count crowded the change. Now each section lasts a whole number of beats on the click and on the "with the click" timeline (`clickBeats`), so the grid never breaks, and the Export page lists sections that aren't whole bars, with one button (one undo) to round them, because with a click the band plays exactly the tempo and the bar counts have to be the real ones. Also the count's words ("in", "ready", "go") are listed apart from the cues, where they'd been lost alphabetically among section names. Lesson: when a user's result differs from your test, test with their data; the bug lived in a shape of input the demo never had.
- **Announcing the song.** Jason wanted each song's name called over a click that's already running, then a count into the first downbeat. The plan gained a lead-in: bars of click before the count-in, the name said after the first beat. "Just enough" works out the bars from the name's recorded length, the same way cues fit their words in, so a long title never talks over the count. The count-in can count up or down; either way its last word lands on the beat before the song, the rule every count in the click track now follows. The lead-in is part of `countInMs`, so QLC+'s "with the click" timeline starts the lights after it without any change of its own. Lesson: when a value is used everywhere (the moment the song starts), extend it rather than adding a second one beside it.
- **Count the bar, don't count down to it.** Playing along, Jason found the downbeat arrived as "go" ended. Placement wasn't the problem: the styles were. Guide tracks (Playback by MultiTracks) say the section's name on the one of the bar before and count that bar up, "Bridge, two, three, four": the numbers are the beats the player is already feeling, so the change is just the next one, while a countdown or "go" is a signal to react to, and a spoken word lasting most of a beat at 156 BPM leaves no time to. "Chorus, 2, 3, 4" is now the default count style, and the Mac voice speaks faster (210 words a minute) so every word fits inside its beat. Lesson: before tuning an implementation, check how the people who do this every day do it.
- **Duplicating a song.** Jason wanted a second First Time to line up to a click, keeping the live-marked original. `duplicateSong` deep-copies the song with `structuredClone`, gives every section, event and callout a new id, and remaps events that borrow another section's look (`look: { section }`) to the copy's own sections, since a copied reference would quietly point back into the original. The song's jump trigger stays with the original (one message, one song), and the title gets "(copy)", "(copy 2)" to stay unique, because two songs with the same name stop a set from exporting. In every set the copy sits right after the original but unticked, so exporting doesn't play both. Lesson: copying is easy; copying ids that other things point at is where the bugs hide.
- **A field too narrow for its number.** The section length on the Timing tab borrowed the events editor's layout class, which fixes the whole field (number and "bars") at 5rem; with the suffix and the browser's spin arrows inside, the number had 19 pixels for "128", which needs 50. It has its own class now, with the input as wide as every other number field. Measured before and after with `clientWidth` against `scrollWidth`, which tells you whether text fits without looking. Lesson: reusing a class for its look also reuses its sizes, which were chosen for somewhere else.
- **A metronome on the timeline.** For songs with no recording, Jason wanted to hear the beat while placing events. The click track's renderer already makes a song's click, so the metronome is that, with an `exact` option: each section at its precise length, as the timeline plays it, rather than rounded to whole beats as the click file is. The samples go straight into an `AudioBuffer` (no WAV round trip) inside the same `SongPlayer` that plays recordings, which counts time on the sound card's clock. With no recording the metronome becomes the playhead's clock, as a recording does; with one it follows the recording and is nudged back if it strays past 40 ms. It's rebuilt a quarter of a second after the song stops changing, so a drag doesn't re-render it sixty times a second. Tested without ears: the page's `AudioBufferSourceNode.start` was wrapped to log what started and from where (0.04 s at play, exactly 15.0 s after jumping to the section that starts there). Lesson: reuse the engine you have, and test audio by what it starts, not by listening.
- **A pass at phone size.** Jason asked for the app to be as usable as it can be on a phone, without designing for one. Every page was screenshotted at 390 × 844 with his project loaded, and a script listed any element ending past the screen's right edge. Most fixes were one `@media (max-width: 640px)` block: the sidebar header, which had become 40% of the screen, is now one row of icons with the four steps across; the transport's section name gets its own line; nested cards lose their padding and icon column so text gets the width; the sticky tab bar scrolls away (pinned, it covered a third of the screen); "Ctrl+K" and the palette's key hints go on touch screens (`hover: none`). One was a real bug: on narrow screens the Song Builder shared its height equally between its two stacked panes, so the questions overflowed onto the preview; `grid-auto-rows: max-content` gives each pane its own height. Checked at 1440 px afterwards that the laptop layout hadn't moved. Lesson: a measurement ("what ends past the edge?") finds layout bugs faster than looking, and scoping fixes to a media query keeps the main layout safe.
- **Fifty lights, not eight.** Jason's rig has eight lights; he asked how Lightsmith copes with 50 or more. Rather than guess, a test show of 60 (32 pars, 16 pixel bars, 12 moving heads, no 3D layout) went through the app. The list coped; the plan didn't: `defaultPosition` spread every light of a job across one row, so 32 pars piled into each other. Now a job with more than 12 lights takes staggered rows, growing away from its neighbours (the backdrop forward from the back wall, wash lights toward the front, front lights back from the edge, heads either side of their lane); the first spacing, 0.075 of the stage, still overlapped, so it's 0.11, settled by looking at the screenshots. The list, at 24 lights or more, has a find box and folds groups over eight; whether a group is open is worked out from the rig as it is now, with only the user's own clicks remembered (deciding at mount time folded nothing, because the list appears before the show file has loaded). Also from Jason's phone: the show file bar's text could shrink to nothing beside its buttons (`flex: 1` has a basis of 0), so its name and count read one letter at a time; a basis of 13rem makes the buttons wrap instead. Lesson: test at the scale someone else will use, not only at your own.
- **When a feature depends on a setting elsewhere, say so where it's used.** Jason couldn't hear the spoken cues with the metronome. A test that read the samples the metronome actually played showed silence at the cue with the click track off, a chime with it on and no recordings, and the word with recordings: working as built, but the condition lived on another page. The metronome's tooltip now says whether cues are on and, if not, exactly which switches turn them on; the click track's card points back to the metronome. Lesson: "it doesn't work" is sometimes "it doesn't tell you what it needs".
- **The metronome counts you in.** Jason heard the metronome but no announcement, count-in or cues. The cues were there (a test read them from the samples, with and without a recording); the metronome started on the song's first beat, so the count-in never played, and his song's first cue comes after a 25-bar intro, about 38 seconds in. Now, from the top, the metronome plays the announcement and count-in first, the playhead holding at 0:00 until the downbeat, then the song and recording start together. Making that work found a timing bug: a player told to jump while playing restarted its sound later than now by the output delay, but reported its position as if it hadn't, so the metronome and recording kept "drifting" and re-syncing every frame. A jump now starts that much further in, so it carries on seamlessly. Lesson: when two clocks keep correcting each other, check whether each one's idea of "now" is the same.
- **A fraction of a beat is the next downbeat.** Jason's countdown into Verse 1 landed on the verse. His Guitar Intro is 14.5275 bars, 58.11 beats; the click track rounds that to 58, but the metronome plays exact lengths to stay with the recording, so it clicked beat 58 and then started the verse 42 ms later. The countdown counted to that last click, so his "4" was in effect on the downbeat (with a double click right after). Now, in exact mode, a part beat under half a beat at a section's end gets no click of its own, and a countdown ignores any beat less than half a beat before its moment, so the count ends a real beat early. A script that printed each count's position in beats before the change, for his song, before and after, showed it moving from -0.11 to -1.11. Lesson: when content is measured against a grid, decide what a leftover fraction belongs to, or it lands somewhere you didn't mean.
- **"Starts at bar", and two ways of counting bars made one.** Jason asked to place a section at a bar by number. Sections sit end to end, so a start is really the length of the section before; the new field sets that length (`barsToStartAt`), and `sectionStartBar` gives the number shown. Testing it on his project found the transport disagreeing with itself: after sections marked on a recording (9.499 and 4.255 bars), the bar readout said the verse started on bar 15, but "Go to bar 15" landed inside the section before. The readout added up the fractional bars and rounded once; Go to bar rounded each section up, as the code's own comment said both should. Now both, and the new field, count each section's whole bars plus one for a part bar. Lesson: when two functions answer the same question, test them against each other; a test that converts one way and back (bar → time → bar) catches the drift.
- **Room after the count.** Jason found "Chorus in 3, 2, 1" and "ready, go" rushed: with "1" on the last beat before the change, he was reacting to the word and coming in late. There's no single right spacing, so it's a setting, `countGap` (0–3 beats): the countdown slots shift that many beats earlier, leaving plain clicks before the change. The guide-track style is left alone, because its "2, 3, 4" are the bar's own beats and moving them would make them wrong. Lesson: when a preference varies by player, make it a setting with the old behaviour as the default, and keep it out of the places where it would break the meaning.
- **Keep two players together by the clock they share, not by an estimate.** Jason heard the metronome stutter and drop out around the count-in. Headless Chrome reports the output delay perfectly steadily, so the tests never showed it; replacing `getOutputTimestamp` with one that jitters by a few tens of milliseconds, as real sound hardware does, reproduced it at once: the metronome and the recording each worked out where they were from that estimate, the jitter alone looked like drift over 40 ms, and the metronome restarted every half second, each restart an audible skip. Now each player also knows where it is on the audio context's own clock (`clockTime`: the offset it started at plus the context time since), which is exact and shared, so comparing them shows only real differences; the recording joins the count-in by that clock too. The time as heard is still what moves the playhead. Lesson: test timing code against a noisy clock, and never correct against a measurement noisier than the error you're correcting.
- **Line up the word, not the file.** Jason's count-in went "4, 3", a pause, then "2" and "1" at once. The plan was right (one word per beat, 385 ms apart at 156 BPM), and the tests showed the metronome playing once with no restart, which pointed at the recordings: a take that starts with a breath or mouth noise louder than the trim threshold (6% of the peak) keeps it, so the word comes late, and a slow "two" runs into "one". Now, when the click is rendered, each recording starts at the word itself (`wordOnset`: the first 10 ms at least a fifth as loud as the loudest, less 10 ms), which also fixes recordings already saved, and a word still sounding when the next is due fades out over 25 ms as it starts. The planner measures a word's length from the same point. Lesson: when you can't see the user's data, make the code robust to the likely flaws in it, and say what you assumed.
- **A default that fits where a section is.** Jason found the click announcing "Blackout, ready, go" at the end of the song, with nothing left to play. A blackout that ends the song now says nothing by default (`sectionCueText(s, endsSong)`); one mid-song, where the band does have to stop together, is still announced, and words typed on its Timing tab, or **Say its name**, bring the cue back. The text box's placeholder shows what will be said, so the default is visible rather than hidden. Lesson: a default can depend on context, as long as the screen shows what it resolved to.
- **Settings in groups, like a native app.** Jason found the Export page cluttered: every control laid out in one flow, with no telling where one topic ended. Three small components in `controls.tsx` now give any page the layout of a native settings window: `Panel` (a bold title and a line on what the group is for, over an inset box), `Row` (the setting's name and a short explanation on the left, the control on the right, hairlines between) and `SwitchRow` (a row whose switch is its control, the whole row clickable). The Export page became What to export, Songs in the set, Recordings, Click track, Sound, Start of each song, Spoken cues, Section lengths, Listen, Voice recordings and Project file; each control has one size inside rows, so a menu, buttons and a switch line up; long explanations moved into the rows they explain; the off-grid warning became a row with its button; and **Build show file** sits in a bar fixed to the bottom of the window, saying what it will build, with the result scrolled into view when it's ready. On a phone, rows stack name over control. Lesson: grouping is information, so decide the groups from what someone is trying to do (start a song, hear a cue), not from what the code happens to store.
- **Hierarchy you can see.** Jason liked the rows but not that the click track's groups sat at the same level as the click track itself. Most modern settings screens show a parent either as its own page (a row you drill into) or as one titled container around its children; drilling in would hide settings he wants beside the export, so it's the container. `PageSection` is a top-level part of a page: a larger heading, an optional switch beside it (the click track's on/off now lives there, and off collapses it to its heading), and its groups inside one bordered box; groups inside take smaller headings and a lighter box, so each level reads as one step down. `Panel` can now be collapsible (Voice recordings, the long list, starts closed with its count showing) and untitled (the first group under a heading). The Export page has three sections: What to export (with the play-along switch, an export option), Click track and Project file. Lesson: when someone says a design is "cluttered", ask which of grouping, density or hierarchy is wrong; here the density was fine and only the hierarchy was missing.
- **One pattern, a second page.** Show control got the Export page's structure: sections for Devices, Sections, Songs, Safe look and blackout, Your gear and the Cheat sheet, each with its groups inside. Lists became rows in a box (a device is its name on the left and its input, channel and delete on the right, labelled inline; a section slot is "Section 3" with the songs' names under it and its trigger on the right), the safe look's preview sits at the top of its group with its settings as rows, and the cheat sheet is a box per song, which prints as boxes on white. Reusing `PageSection`, `Panel` and `Row` meant nearly all the work was in the page itself, plus a few rules for things that only this page has (trigger fields in rows, inline labels). Lesson: once a layout is a set of components, applying it is mostly deciding the groups, and the groups come from what the person is setting up, not from the order the code grew in.
- **Show, don't describe.** Jason couldn't picture the grouped layout on the Songs page, and worried it would make the editor bland. Rather than a mockup, the Timing tab was rebuilt for real on a branch and screenshotted beside the current one, on a section of his own project, so the choice was between two real screens. It kept what gives the editor its character (the colored tabs, the big choice cards) and grouped the rest: Length and tempo as rows (tempo with Tap, length with its time signature, the time, the starting bar, and Start here / End here from the playhead), then Coming in, Moving on, On stage and On the click track, each a titled box. He approved it and the branch was merged. Lesson: for a visual decision, a screenshot of the real thing in the person's own data beats any description, and building it on a branch keeps it cheap to throw away.
- **The Look tab in groups.** Mood and Energy became two rows of one box (the note on what follows the mood moved under the name, where it explains the menu); Brightness, Palette (with Switch between colors and Crossfade as rows) and Which lights get which color became titled boxes, with each editor's own heading hidden inside a titled box so nothing is said twice. Building it found a styling leak: the rule that gives a row's control its standard size matched every button inside the row, so the color swatches grew and their rows wrapped; it now matches only the row's own control (`.prow-control > button`). Lesson: write layout rules for the slot, not for everything that might be put in it.
- **Motion, and a layout rule that bends.** The Moving heads card became Where they point (the position, with its pan/tilt editor in the same box), How they move (Movement, Size, Together, Speed, and the folded Fine-tune the shape) and Beam. The comparison screenshots caught two problems: rows were a two-column grid, so a wide control (six speed choices) squeezed its name into a column one word wide; rows are now a wrapping flex line where the name takes at least 13rem and a control that won't fit beside it drops below. And the exact-shape number boxes were narrower than their numbers (175 showed as 17), now sized to their column. Lesson: a layout that holds for the controls you designed with will meet wider ones; let it reflow rather than squeeze.
- **Accents: group only what's loose.** The effect tiles already carry their own design, so they stayed; Strobe hits' settings (color, speed, only the strobe) became a titled group of rows, and the speed row now says the flashes per second, which before only appeared on hover. Chasers stayed as they are, since its step editor has a layout of its own that a box would only cramp. Lesson: a redesign pass doesn't have to touch everything; leave alone what already works.
- **Lights and Events.** Focus became a titled group with one row (the stage-left note under its name), Individual lights and Extra channels titled groups. In an open event, the settings became rows separated by hairlines, each name in bold over its control with its note right under the name: before, a note sat under the control and read as the start of the next setting. The event editor's controls are wide (bar, beat and 16th) in a narrow column, so there the name sits over the control rather than beside it. Lesson: the same component can take a local layout where the content demands it, as long as the look (names, notes, hairlines) stays the same.
- **A handle to size the stage.** Jason asked to drag the line between the section settings and the stage preview, to make the stage bigger, never smaller than it is now, and never leaving the settings too narrow to use. The whole limit is one CSS expression: the stage column is `clamp(default, your width, 100% - 530px)`, where the default is the old `clamp(340px, 42%, 560px)`; a clamp whose maximum falls below its minimum gives the minimum, so a narrow window simply shows the default. The handle (`StageSplitter`) is a 10px grid column between the two, a `role="separator"` that takes pointer drags (with pointer capture, so a fast drag doesn't lose it), arrow keys and a double-click to reset; the width is kept in localStorage. Because the limits live in CSS, resizing the window never leaves a stored width out of range. Lesson: put limits where the layout is computed, and the code that sets the value doesn't have to keep re-checking them.
- **Half and half to start.** Jason asked for a 50/50 default. The CSS fallback for the dragged width changed from `0px` (which the clamp turned into the old default) to `50%`, so the stage starts at half and can still be dragged down to the old width; the handle now always stores what you drag to, since "the minimum" and "the default" are no longer the same thing. Lesson: when a default moves away from a limit, a value that used to mean both has to be split in two.
- **Variations you can see.** Jason couldn't tell three of the four variations from his own look. Measured on his project, he was right, for three reasons. The changes were one small step (energy 5 to 4; one moving pattern swapped for another); "other colors" only had to differ from his palette, so it could share most of it; and his sections dim the backdrop to 10% in a single color, which hides any pattern, so a new pattern changed nothing visible. Now each variation is a clear contrast: motion goes the other way (a fast pattern at double speed, colors changing two steps faster, big head moves for a calm section; a parked, steady look for a busy one), with the backdrop lit and in all the colors so the pattern can be seen; other colors come from the three palettes farthest in hue from the section's (`paletteDistance`, the mean distance from each color to the nearest of the other palette); and energy moves two steps, with effects. The dialog shows them 2 × 2, bigger, each with `variationChanges`: the list of exactly what it changes. Lesson: an option is only useful if you can see it's different; test it against real data, where settings you didn't think of (a dimmed backdrop) can hide the change.
- **A height handle for the timeline.** Jason asked for a handle between the timeline and the editor. The page scrolls, so the height isn't shared between two panes as the stage width is; what the handle really sets is how much detail the timeline shows. It already had three waveform sizes, so those became steps of one continuous value: the extra height in px (`--tl-extra`), which the handle under the timeline drags (0 to 210, or 300 with a recording: about 2.5 times), and the small, medium and large buttons set to 0, 94 and 188 (their old heights), lighting up when the handle sits on one. With a recording the extra goes 70% to the waveform and 30% to the blocks; without one, all to the blocks. The old setting migrates. Building it hit a classic: the new line read `audio` above the `const audio` it depended on, a temporal-dead-zone error that blanked the page; the browser test caught it at once. Lesson: when two controls set the same thing, make one value and let both drive it.
- **Fewer steps between Lightsmith and QLC+.** Exporting used to end in Downloads: rename, move, copy click files and recordings beside the show, then open QLC+ and find the file. Now the Export page remembers a **Show folder** (the File System Access API in Chrome and Edge: `showDirectoryPicker`, the folder's handle kept in IndexedDB, write permission asked again from a click once a visit) and saves the show file, click files, recordings the folder doesn't have, and a launcher straight into it. The launcher uses QLC+'s own command line, read from its source: `-o` the show, `-f` full screen, and `-p` Operate mode in QLC+ 4 only, since QLC+ 5's parser rejects options it doesn't know. Two browser limits shaped it: a browser can't mark a file executable, so the Mac launcher is a Terminal settings file (`.terminal`) whose command runs when it's opened, not a `.command`; and a browser can't know where the folder is on disk, so the launcher finds the show by its exact name with Spotlight (`mdfind`), the newest if there are copies. The launcher's script is tested by running it in bash against a pretend Mac (stubbed `mdfind`, `stat`, `open`, a fake QLC+ 4 and 5), including a show name with an apostrophe. Lesson: when a platform won't let you do something directly, look for a file type the OS already trusts to do it.
- **The Stage page's light settings in groups.** The last page with loose settings: a selected light's panel now has Job, Placement (where it is, mounting, which way it stands or faces), and for moving heads Home position, How fast it moves and Where it faces, each a titled box of rows. The column is narrow, so names sit over their controls (a switch stays beside its name), and long explanations were split between the group's description and the row they explain. The comparison also showed the old Home position number boxes cutting 128 to "12"; in rows they have room. Lesson: a pattern used across an app has to bend for its narrowest container; decide the narrow form once, in CSS scoped to that container.
- **A stacked row's height bug, found by a screenshot for the guide.** Retaking the rig-test guide's pictures showed a gap under a hint in the section's gear group: in a stacked row (name over control, `flex-direction: column`), the name's `flex: 1 1 13rem`, meant as a minimum width beside a control, became a minimum *height*. Stacked rows now size their parts to their content. The gear group itself became rows too (each modeler's scene on its own row, any other control change below). Lesson: a flex-basis means width or height depending on the direction; when one class can flip direction, reset it there.
- **Aiming a real head from Lightsmith.** Setting a home position meant guessing numbers, exporting, opening QLC+ and looking. QLC+'s web access (`-w`, read from its source: a WebSocket on port 9999 at `/qlcplusWS`) takes `CH|<absolute channel>|<value>` to set a Simple Desk channel and `QLC+API|sdResetChannel|<channel>` to hand it back. The launcher now starts QLC+ with `-w`, and **Aim on the rig** opens the socket: dragging pan or tilt sends that head's pan and tilt (fine channels 0), opens its dimmer and shutter and makes it white so the beam shows, throttled to one message per 40 ms; Stop resets every channel it touched. The channel math is a pure function tested with a profile; the browser check swaps `WebSocket` for a recorder and reads what was sent. The same change fixed the Mac launcher being blocked by Gatekeeper every export: a file a browser writes is quarantined, and macOS remembers "Open Anyway" per file, so Lightsmith now leaves an unchanged launcher alone. Lesson: before building a bridge, read the other program's source; the door may already be there.
