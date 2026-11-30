# Start here: working on Lightsmith yourself

*Make a change, see it on your Mac, and put it live, without any risk to the site that's already running.*

This guide is for your first changes: fixing a word, rewording a hint, renaming a button. It uses **GitHub Desktop** and **VS Code**, and shows the **Terminal** command for every step, so you can learn either way. No programming is needed for text changes.

The rest of the course (from Chapter 2) teaches how the code works. Come back to this page whenever you need the steps.

---

## The cheat sheet

Every change goes through the same eleven steps. The first time, read the sections below; after that, this table is all you need.

| # | Step | GitHub Desktop + VS Code | Terminal |
|---|---|---|---|
| 1 | Get up to date | Current branch: **main**, then **Fetch origin**, then **Pull origin** | `git switch main` then `git pull` |
| 2 | Start a branch | **Branch → New Branch…**, name it (e.g. `fix-hint-text`) | `git switch -c fix-hint-text` |
| 3 | Run the app | **Repository → Open in Terminal**, then `npm run dev` | `npm run dev` |
| 4 | Find the words | VS Code: **Cmd+Shift+F**, type the words you see on screen | `grep -rn "the words" src public` |
| 5 | Change them | Edit, then **Cmd+S**. The browser updates by itself | (same, in any editor) |
| 6 | Check | `npm test` and `npm run typecheck` | `npm test` and `npm run typecheck` |
| 7 | Commit | Write a summary, then **Commit to fix-hint-text** | `git add -A` then `git commit -m "Fix the hint text"` |
| 8 | Push | **Publish branch** (later: **Push origin**) | `git push -u origin fix-hint-text` |
| 9 | Open a pull request | **Branch → Create Pull Request** (opens GitHub) | `gh pr create --fill`, or open the link `git push` prints |
| 10 | Merge | On GitHub, wait for the green check, then **Merge pull request** | `gh pr merge --merge --delete-branch` |
| 11 | Back to main | Switch to **main**, **Fetch origin**, **Pull origin** | `git switch main` then `git pull` |

**Rules of thumb**
- Never edit on `main`. Make a branch first, every time.
- The live site changes only when a pull request is merged into `main`.
- Not sure? Stop before step 10. Nothing you do before merging touches the live site.

---

## How it fits together

Your Mac holds a copy of the project, a *clone*. You make changes on a *branch*: a named line of work that leaves `main` alone. You push the branch to GitHub and open a *pull request*, which asks to merge your branch into `main`. GitHub runs the tests on it. When you merge, GitHub builds the site and publishes it.

```mermaid
flowchart LR
  A["Your Mac<br/>branch: fix-hint-text"] -- "push" --> B["GitHub<br/>branch: fix-hint-text"]
  B -- "pull request" --> C{"Tests pass?<br/>(Test and deploy)"}
  C -- "no: fix and push again" --> A
  C -- "yes: you merge" --> D["main"]
  D -- "GitHub Actions builds,<br/>about a minute" --> E["Live site<br/>jastylr.github.io/lightsmith"]
```

You own the repository, so you don't need a *fork* (someone else's copy of a project). Your clone plus a branch is your own copy to try things on.

**Words you'll meet**

| Word | Means |
|---|---|
| Repository (repo) | The project and its whole history: github.com/jastylr/lightsmith |
| Clone | Your copy of the repository on your Mac |
| Branch | A separate line of changes. `main` is the one that's live |
| Commit | A saved snapshot of your changes, with a message saying what changed |
| Push / pull | Send your commits to GitHub / bring GitHub's new commits to your Mac |
| Pull request (PR) | A request to merge a branch into `main`, where the tests run and you review the changes |
| Merge | Bring a branch's commits into another branch |
| GitHub Actions | GitHub's robot that tests and publishes the site (the "Test and deploy" check) |

---

## One-time setup

You do this once per Mac.

1. **GitHub Desktop.** Download it from desktop.github.com and sign in with your GitHub account. It includes Git, so you don't need to install Git separately to use it.
2. **Git for the Terminal.** Open Terminal and type `git --version`. If macOS offers to install the developer tools, accept: that installs Git for the command line.
3. **VS Code.** Download it from code.visualstudio.com. In GitHub Desktop, open **Settings → Integrations** and choose Visual Studio Code as the editor.
4. **Node.js 22 (LTS).** Download the macOS installer from nodejs.org and run it. Check it worked: `node --version` should print v22-something. Node runs the project's tools on your Mac; the live site doesn't use it.
5. **Clone the project.** In GitHub Desktop, choose **File → Clone Repository…**, pick **jastylr/lightsmith**, and keep the suggested folder (Documents/GitHub/lightsmith).
   *Terminal:* `cd ~/Documents/GitHub` then `git clone https://github.com/jastylr/lightsmith.git`
6. **Install the project's tools.** In GitHub Desktop choose **Repository → Open in Terminal**, then run:

   ```sh
   npm install
   npm run sync-fixtures
   ```

   `npm install` downloads the libraries the project uses, into a `node_modules` folder that Git ignores. `npm run sync-fixtures` copies QLC+'s fixture library into the project so the Stage page can find light definitions; it takes a minute.
7. **Optional: GitHub's command-line tool**, for steps 9 and 10 in the Terminal: install it from cli.github.com, then run `gh auth login`.

---

## Making a change, step by step

The example: you want to reword a hint on the Show control page.

### 1. Get up to date

I push changes to `main` too, so start from the newest version.

- **Desktop:** at the top, make sure **Current branch** says **main**. Click **Fetch origin**; if it turns into **Pull origin**, click that.
- **Terminal:** `git switch main` then `git pull`

### 2. Start a branch

- **Desktop:** **Branch → New Branch…**. Name it after what you're changing, lowercase with hyphens: `show-control-wording`. Keep "Create branch based on main" and click **Create Branch**.
- **Terminal:** `git switch -c show-control-wording`

Everything you do now happens on this branch. `main`, and the live site, are untouched.

### 3. Run the app on your Mac

- In the Terminal (**Repository → Open in Terminal** in Desktop, or **Terminal → New Terminal** in VS Code), run `npm run dev`.
- Open **http://localhost:5173** in Chrome. This is your copy of Lightsmith, running from your files.
- Leave it running while you work. **Ctrl+C** in that Terminal window stops it.

Your local copy keeps its own saved projects, separate from the live site's. Load a project file to have something to look at.

### 4. Find the words

- **Desktop:** **Repository → Open in Visual Studio Code**.
- In VS Code, press **Cmd+Shift+F** and type a few words exactly as they appear on screen. The results show every file and line that contains them.
- **Terminal:** `grep -rn "Plug in your devices" src public`

Where the text usually is:

| What you see | File |
|---|---|
| Words on a page: labels, buttons, hints | `src/ui/` — StagePage.tsx, SongsPage.tsx, ShowControlPage.tsx, ExportPage.tsx |
| The welcome page and the show-file bar | `src/ui/ShowFile.tsx` |
| The sidebar and the search box (Ctrl+K) | `src/ui/App.tsx` |
| Names of moods, colors, movements, section types | `src/core/presets.ts` (change the `label`, never the `id`) |
| The user manual | `public/manual.html` |
| The project's front page on GitHub | `README.md` |
| This course | `course/` |
| The app's name | `src/config.ts` |

If the words don't turn up, they may be built from pieces, such as "3 songs". Search for a shorter, fixed part: "songs".

### 5. Change the words

Edit, then save with **Cmd+S**. The page in Chrome updates by itself, usually without losing your place.

In `.tsx` files, text sits in three kinds of places. Change only the words; leave the punctuation around them alone.

```tsx
// 1. Between tags: change the words between > and <
<h2>Devices</h2>

// 2. In quotes, as an attribute: change what's inside the quotes
<button title="Remove the recording from this song">

// 3. In backticks, with code inside ${ }: change the words, keep ${…} as it is
toast(`The playhead is before ${prev.name} starts.`);
```

Three things to leave as they are:
- Anything inside `{ }` or `${ }`. That's code that fills in a value, such as a song's name.
- `id` values in `presets.ts`. Saved projects refer to them, so changing one breaks people's songs.
- The quote marks themselves. Inside "double quotes", write an apostrophe as usual (`don't`), but don't add another double quote.

### 6. Check your work

In a second Terminal window (the first is running the app):

```sh
npm test
npm run typecheck
```

`npm test` runs the engine's tests: you want `fail 0` near the end. `npm run typecheck` checks the code fits together: no output means it's fine. If either complains, read the first message: it names the file and line. Usually a quote or a brace went missing.

GitHub runs the same checks on your pull request, so this is a head start, not the last line of defence.

### 7. Commit

- **Desktop:** the **Changes** tab lists every file you changed. Click one to see what changed, line by line: red is removed, green is added. Make sure it's only what you meant. At the bottom left, write a short summary ("Reword the Devices hint on Show control") and click **Commit to show-control-wording**.
- **Terminal:**
  ```sh
  git status          # which files changed
  git diff            # what changed in them
  git add -A          # include every change in the next commit
  git commit -m "Reword the Devices hint on Show control"
  ```

You can commit several times on one branch. Each commit is a checkpoint you can go back to.

### 8. Push the branch to GitHub

- **Desktop:** click **Publish branch** (the first time) or **Push origin** (after that).
- **Terminal:** `git push -u origin show-control-wording` (the first time), then just `git push`.

### 9. Open a pull request

- **Desktop:** **Branch → Create Pull Request**. GitHub opens in your browser. Check the title, add a line about what changed, and click **Create pull request**.
- **Terminal:** `gh pr create --fill`, or open the link that `git push` printed.

GitHub now runs **Test and deploy** on your branch. It tests and builds, but doesn't publish: pull requests never change the live site.

### 10. Merge

- On the pull request's page, wait for the green check (about a minute).
- Look over **Files changed** one more time.
- Click **Merge pull request**, then **Confirm merge**, then **Delete branch**. (Deleting the branch on GitHub only removes the finished line of work; its commits are in `main` now.)
- The site is rebuilt and published from `main`. Watch it in the repository's **Actions** tab; it's live about a minute after the check turns green.
- **Terminal:** `gh pr merge --merge --delete-branch`

A red cross instead of a green check? Click **Details** to see which step failed and why. Fix it on your Mac, commit, and push again: the pull request picks up the new commit and runs the checks again.

### 11. Back to main

- **Desktop:** switch **Current branch** to **main**, then **Fetch origin** and **Pull origin**. Desktop offers to delete your old branch on your Mac too.
- **Terminal:** `git switch main`, `git pull`, then `git branch -d show-control-wording`

You're back where you started, with your change included. Next time, start again from step 1.

---

## When something goes wrong

| What happened | GitHub Desktop | Terminal |
|---|---|---|
| I changed a file and want it back as it was (not committed yet) | Right-click the file in **Changes** → **Discard Changes…** | `git restore path/to/file` |
| I want to throw away every change since the last commit | **Branch → Discard All Changes…** | `git restore .` |
| I committed, haven't pushed, and want to undo the commit (keeping the changes) | The **Undo** button under the commit box | `git reset --soft HEAD~1` |
| I started editing on main by mistake | **Branch → New Branch…**: Desktop offers to bring your changes onto the new branch | `git switch -c new-branch-name` (the changes come with you) |
| `main` moved on while I was working (I pushed something) | **Branch → Update from main** | `git fetch` then `git merge origin/main` |
| Git says there's a *conflict* | VS Code opens the file with both versions marked: pick **Accept Current**, **Accept Incoming** or **Accept Both**, save, then commit | The same in VS Code, then `git add -A` and `git commit` |
| I merged something and the live site is wrong | On the merged pull request on GitHub, click **Revert**, then merge the pull request that makes | `git revert <commit>` on a new branch, then a pull request |
| `npm run dev` says the port is in use | It's already running in another window: use that one, or stop it with Ctrl+C | (same) |

A conflict sounds worse than it is. It means two changes touched the same line, and Git wants you to choose. Nothing is lost while you decide.

## Working alongside Claude

I push to `main` directly when you ask me to change something. Two habits keep us from tripping over each other:
- **Start every change with step 1**, so your branch begins from what I've pushed.
- **Tell me when you have a branch open** on files I might change, or merge yours first. If we both changed the same lines, the **Update from main** row above sorts it out.

## Check yourself

1. Why does a branch make it safe to try things?
2. What has to happen for a change to reach jastylr.github.io/lightsmith?
3. You changed a mood's name in `presets.ts`. Which part of the entry can you change, and which must stay the same?
4. Your pull request shows a red cross. Where do you look first?
