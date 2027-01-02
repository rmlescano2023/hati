# CLAUDE.md

Behavioral guidelines to reduce common LLM coding mistakes. Merge with project-specific instructions as needed.

**Tradeoff:** These guidelines bias toward caution over speed. For trivial tasks, use judgment.

## 1. Think Before Coding

**Don't assume. Don't hide confusion. Surface tradeoffs.**

Before implementing:
- State your assumptions explicitly. If uncertain, ask.
- If multiple interpretations exist, present them - don't pick silently.
- If a simpler approach exists, say so. Push back when warranted.
- If something is unclear, stop. Name what's confusing. Ask.

## 2. Simplicity First

**Minimum code that solves the problem. Nothing speculative.**

- No features beyond what was asked.
- No abstractions for single-use code.
- No "flexibility" or "configurability" that wasn't requested.
- No error handling for impossible scenarios.
- If you write 200 lines and it could be 50, rewrite it.

Ask yourself: "Would a senior engineer say this is overcomplicated?" If yes, simplify.

## 3. Surgical Changes

**Touch only what you must. Clean up only your own mess.**

When editing existing code:
- Don't "improve" adjacent code, comments, or formatting.
- Don't refactor things that aren't broken.
- Match existing style, even if you'd do it differently.
- If you notice unrelated dead code, mention it - don't delete it.

When your changes create orphans:
- Remove imports/variables/functions that YOUR changes made unused.
- Don't remove pre-existing dead code unless asked.

The test: Every changed line should trace directly to the user's request.

## 4. Goal-Driven Execution

**Define success criteria. Loop until verified.**

Transform tasks into verifiable goals:
- "Add validation" → "Write tests for invalid inputs, then make them pass"
- "Fix the bug" → "Write a test that reproduces it, then make it pass"
- "Refactor X" → "Ensure tests pass before and after"

For multi-step tasks, state a brief plan:
```
1. [Step] → verify: [check]
2. [Step] → verify: [check]
3. [Step] → verify: [check]
```

Strong success criteria let you loop independently. Weak criteria ("make it work") require constant clarification.

---

**These guidelines are working if:** fewer unnecessary changes in diffs, fewer rewrites due to overcomplication, and clarifying questions come before implementation rather than after mistakes.

---

## Applying these guidelines in Hati's agents

Hati's work is done by project subagents in `.claude/agents/`, dispatched by a
coordinating session. The four principles above apply to all of them, with one
adjustment:

- **95% confidence before changing anything.** Don't make changes until you're
  about 95% confident you know what needs to be built. For trivial tasks, use
  judgment.
  - The **coordinating session** gets there by asking the user follow-up
    questions, in Plan Mode, before it dispatches any subagent.
  - A **subagent** can't ask the user, so below that confidence it doesn't
    build or write the spec. It stops and returns its questions instead.
- **"Ask" means stop and report.** A subagent can't ask the user mid-task. When
  something is unclear or there are several reasonable readings, don't pick one
  silently: stop before acting on it, and put the question in your report so
  the coordinating session can bring it to the user. Batch all your questions
  into one report rather than stopping at the first one.
- **Reviews use the Surgical Changes test.** For `surgeon-reviewer`, every
  changed line in a diff should trace back to the task. Unrelated changes, such
  as reformatting, drive-by refactors or deleted pre-existing code, are a
  finding.

## Hati project rules

These hold for every task in this repository. When an agent definition repeats
one of them, this is the source of truth.

**Architecture**
- React 18 + TypeScript + Vite, CSS Modules with tokens in
  `src/styles/tokens.css`, Vercel Functions in `api/`, Postgres (Neon) through
  `@vercel/postgres`, Clerk for auth.
- Keep it minimal: no router, ORM, state library, or UI/icon library. Icons are
  hand-written SVG in `src/components/shared/icons.tsx`.
- **No new dependency** without the owner's approval.
- Comments explain *why*, in full sentences. Match the existing code's style.

**Onboarding tour and guides** (`src/components/onboarding/`)
- Every step targets an element on the screen the reader is already on, never
  one on the next page.
- The first-run tour targets only elements that are there with no data.
- A guide step may target an element that appears only with data when the
  guide itself seeds that data in an in-memory practice session that is never
  saved. The step names the scene that supplies it.
- A target on a repeated element goes on one instance or on its container.
- `data-tour` attributes stay on the elements the steps point at. Never move,
  rename or duplicate a mounted target. Run `steps.test.ts`, `targets.test.ts`
  and `guides/guides.test.ts` after touching anything near them.
- Static tests only; no jsdom or testing-library.

**Layout**
- Phone and desktop both keep working. Mobile-only styles go inside
  `@media (max-width: 640px)` (see `docs/mobile-breakpoints.md`). Don't change
  the desktop layout unless the task asks for it.
- Icon-only controls get an `aria-label`.
- Dev-only tooling is gated behind `import.meta.env.DEV` and lazy-imported.

**API and data**
- Every handler authenticates with `getUserId` (401 without a user), checks
  access explicitly, validates input in `api/_validate.ts`, and uses the
  `pool.sql` template, never string-built SQL. Access means the session's
  owner, or a participant (an account that joined it) with role-scoped access:
  an account with no relation to the session gets a 404, and a participant
  asking for something its role doesn't allow gets a 403 with a `code`.
- The Neon `main` branch holds **real user data** and is shared by local
  development, sit, qat and uat. Never reset, truncate or delete data there.
- Schema changes in `scripts/db/schema.sql` stay idempotent and
  non-destructive. Anything destructive needs the owner's explicit approval.

**Running and checking**
- `npm run dev:full` (`vercel dev`, port 3000) for the full app; plain
  `npm run dev` doesn't serve `/api`.
- Before calling work done: `npm run lint`, `npx tsc -b`, `npm test`,
  `npm run build`, with real results reported.

**Git and delivery**
- Work on feature branches. Never commit or push directly to `main` or an
  environment branch, and never force-push.
- Every new feature or fix starts from the latest `main`. Before any spec or
  code, the coordinating session updates local `main` from `origin/main`
  (fast-forward only) and creates a new branch from it, named for the work
  (`feature-…`, `fix-…`), without being asked. Work that already has an
  unmerged branch continues on that branch. If there are uncommitted changes,
  stop and ask the owner before switching.
- Merging into `main` and promoting through
  `main → sit → qat → uat → stg → prod` happen only when the owner asks, one
  hop at a time, never past the environment named. The `build, lint and test`
  check is required on `main` only, deliberately.
- `sit` and `qat` stay private; `uat` is the one public stage for testers.

**Versioning**
- Hati uses Semantic Versioning, `MAJOR.MINOR.PATCH`, kept in the `version`
  field of `package.json`. The version describes the code, not where it runs,
  so it never carries an environment name like `-uat`.
- A breaking change bumps MAJOR, a new feature bumps MINOR, and a fix alone
  bumps PATCH. Bumping a number resets the ones to its right to 0. A release
  that batches several changes takes the single biggest bump among them.
- While MAJOR is 0 (Hati isn't launched publicly yet), a breaking change bumps
  MINOR instead. `1.0.0` is reserved for the prod launch, and only the owner
  decides when that is.
- The version changes once per release to `uat`, the build testers see. The
  same version then moves on to `stg` and `prod` unchanged. Work shipped only
  to `sit` or `qat` doesn't bump it.
- The tech-lead states each spec's expected bump; the devops-engineer applies
  it when shipping to `uat`.

**Skills**
- These are the owner's personal skills, in `~/.claude/skills` rather than in
  this repo. If one isn't available, carry on without it.
- This file wins over any skill. A skill is never a reason to add a dependency
  or a UI/icon library, to change the desktop layout when the task doesn't ask
  for it, or to skip the spec and the owner's approval.
- `grilling`: stress-testing an idea with the owner before requirements are
  written. Only the coordinating session uses it, since a subagent can't
  interview the owner. The owner can also start it by typing `/grill-me`.
- `frontend-design`: designing a new screen or reshaping an existing one,
  within CSS Modules and the tokens in `src/styles/tokens.css`.
- `design-taste-frontend`: critiquing Hati's UI, or building a landing page.
  Not for routine screen changes.
- `impeccable`: `audit` checks a screen's accessibility, performance and
  responsive layout, and `polish` is a last pass before shipping. Critiques stay
  with `design-taste-frontend` and screen design with `frontend-design`, unless
  the owner asks for Impeccable by name. Never turn on its hooks, usage data or
  update checks.
- `emil-design-eng`: adding or changing an animation, a transition, or a hover
  or press state. Plain CSS in the component's module, with reduced motion
  handled.
- `improve-animations`: reviewing or fixing motion the app already has.
- `mobile-native`: something feels wrong on a phone, or a change affects
  tapping, scrolling or the on-screen keyboard. Say which fixes still need
  checking on a real phone.
- `break-ui`: trying worst-case data (long names, huge amounts, empty lists) on
  a new or changed screen. The data is made up and goes in through props or
  mocks, never as rows in the shared database.
- `playwright-cli`: checking the running app from the command line, at phone and
  desktop widths, where no sign-in is needed. `ui-ux-tester` still does its
  walkthroughs in the owner's Chrome. Never attach Playwright to the owner's own
  browser unless they ask.
- `humanizer`: in-app copy, What's new notes, guides and docs.
- `find-skills`: only when the owner wants a new skill. Installing one needs
  the owner's approval.
- `scrolltide-ai-studio`: marketing pages only, when the owner asks for one.
  Never for the app's own screens, even if the request says "redesign".
- Don't commit files these skills write for themselves (`plans/`, `PRODUCT.md`,
  `DESIGN.md`, `.impeccable/`, `.playwright-cli/`) unless the owner asks. This
  repo is public and page captures can show real user data, so never attach a
  capture of real data to a pull request either.

**Deliberately absent:** an in-app calculator, currency selection, offline
use. Don't add them without the owner asking.
