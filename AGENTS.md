# AGENTS.md

This file provides guidance to coding agents when working with code in this
repository.

## What This Is

Huddle Nudge, a classic Slack app that the installer hosts on Cloudflare
Workers, built with TypeScript, `slack-cloudflare-workers` and Cloudflare D1.
It posts one message in a long thread suggesting a huddle, once the thread
reaches a per-channel reply threshold with a per-channel minimum of people in
it, two by default. Nudges can be turned off per channel.

- Decision rules, thresholds and message text live in `src/nudge_logic.ts`,
  with no Slack or D1 calls, so they can be tested directly.
- `src/check_and_nudge.ts` runs on every thread reply written by a person.
- `src/setup_modal.ts` and `src/save_channel_settings.ts` run the
  `/huddle-nudge` form.
- `src/index.ts` drops retries and events that aren't a person's thread reply
  before any D1 or Slack call. Keep it that way: the app must fit Cloudflare's
  free plan.
- `docs/` is the landing page, a separate React and Vite project published to
  GitHub Pages. It imports the app's name and wording from
  `src/nudge_logic.ts`. Build it with `npm run build` in `docs/`.
- One workspace per deployment. No OAuth, no multi-workspace distribution, no
  Socket Mode.
- Test only in a developer sandbox, never a workspace with real people in it.
- Never print, log or commit `SLACK_BOT_TOKEN` or `SLACK_SIGNING_SECRET`.
  Locally they live in `.dev.vars`, which is ignored by Git.
- `README.md` is for people installing the app. Development guidance belongs in
  `CONTRIBUTING.md`, which has the project layout and local run steps.

## Slack Plugin

To install the Slack plugin for your coding agent, follow
[Coding agents](./CONTRIBUTING.md#coding-agents) in CONTRIBUTING.md.

## Before you finish

Run `npm test` (Biome, then tests) and `npm run check` (type check). CI runs
both on every PR. If you changed `docs/` or `src/nudge_logic.ts`, also run
`npm run build` in `docs/`.

## Code Style

- Snake-case filenames
- One test file per source file, in `test/`
- No code comments. Make the code explain itself with clear names, tests, or
  types. Put the reason for a change in the PR description.
