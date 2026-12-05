# Contributing

This page is for changing the app itself. To install it in your workspace, see
the [README](README.md).

## How the project is laid out

This is a classic Slack app that runs on Cloudflare Workers, built with
[slack-cloudflare-workers](https://github.com/slack-edge/slack-cloudflare-workers)
and stored in Cloudflare D1. Slack sends events, the slash command and form
submissions to one URL, `/slack/events`.

| Path                           | What it is                                                                                                       |
| ------------------------------ | ---------------------------------------------------------------------------------------------------------------- |
| `src/index.ts`                 | The Worker. Routes Slack requests, drops retries and events that aren't a person's thread reply, runs the purge. |
| `src/nudge_logic.ts`           | Every rule, threshold and message. No Slack or D1 calls, so it can be tested directly.                           |
| `src/check_and_nudge.ts`       | Runs on each person's thread reply. Reads settings, looks at the thread, decides, and posts the nudge.           |
| `src/setup_modal.ts`           | Builds the `/huddle-nudge` form and reads its submission.                                                        |
| `src/save_channel_settings.ts` | Runs after the form is saved. Joins the channel when turning on, saves, and confirms.                            |
| `src/store.ts`                 | D1 access.                                                                                                       |
| `src/slack_client.ts`          | The few Slack API calls the app makes. Returns errors instead of throwing, and never retries.                    |
| `migrations/`                  | D1 schema.                                                                                                       |
| `manifest.json`                | The Slack app's name, permissions, events and URLs.                                                              |
| `wrangler.jsonc`               | The Worker's configuration: D1 binding, required secrets, daily purge.                                           |
| `test/`                        | One test file per source file. Tests run inside the Workers runtime against a local D1.                          |
| `docs/`                        | The landing page, published to GitHub Pages. A separate React and Vite project with its own `package.json`.      |

Handlers take their dependencies (store, Slack client, clock, logger) as
arguments, so tests pass a fake Slack client and a real local D1.

## Set up

You need [Node.js](https://nodejs.org/) 22.12 or later and Git.

```sh
git clone https://github.com/JohanMouchet/slack-huddle-nudge.git
cd slack-huddle-nudge
npm install
```

## Test

```sh
npm test
npm run check
```

`npm test` runs Biome (format, lint and import order) and then the tests.
`npm run check` regenerates the Worker types and type-checks the project. CI
runs both on every push and pull request to `main`, and both must pass.
`npx biome check --write` fixes formatting.

The tests need no Slack workspace and no Cloudflare account. They use synthetic
secrets and a local D1 database.

## Run it locally

Work in a
[Slack developer sandbox](https://docs.slack.dev/tools/developer-sandboxes),
never a workspace with real people in it. Testing the default minimum of two
people needs a second member in the sandbox.

1. Create a Slack app in the sandbox from `manifest.json`, as in the README.
2. Put its signing secret and bot token in a `.dev.vars` file in the project
   folder. It is ignored by Git. Never commit it.

   ```
   SLACK_SIGNING_SECRET=...
   SLACK_BOT_TOKEN=xoxb-...
   ```

3. Create the local database tables and start the Worker:

   ```sh
   npm run db:migrate:local
   npm run dev
   ```

The Worker listens on `http://localhost:8787/slack/events`. Slack needs a public
URL to reach it, such as a
[Cloudflare Tunnel](https://developers.cloudflare.com/cloudflare-one/networks/connectors/cloudflare-tunnel/).
Point the three URLs in the Slack app's manifest at the tunnel's address
followed by `/slack/events`. Alternatively, deploy your copy as in the README and watch it with
`npx wrangler tail`.

To read what the app stored locally:

```sh
npx wrangler d1 execute DB --local --command "SELECT * FROM channel_settings"
npx wrangler d1 execute DB --local --command "SELECT * FROM nudged_threads"
```

## Landing page

`docs/` holds the project's landing page: a mock Slack window where a thread
runs long and the app steps in, then a short pitch. It is a separate React,
Vite and Tailwind project, so the Worker doesn't carry its dependencies.

```sh
cd docs
npm install
npm run dev
```

`npm run build` type-checks it and writes the site to `docs/dist`. The app's
name and the nudge's wording come from `src/nudge_logic.ts`, so the mock
always shows what the app really posts. The page's install link is in
`docs/src/links.ts`.

The "Landing page" workflow builds it on pull requests that touch it, and
deploys it to GitHub Pages on pushes to `main`. GitHub Pages must be set once to
deploy from GitHub Actions, in the repository's Settings, Pages.

The root `npm test` runs Biome over `docs/` too.

## Keeping usage low

The app runs on Cloudflare's free plan, which meters requests, CPU time per
request and D1 rows. Keep these properties when changing it:

- Events that aren't a person's thread reply, and Slack's retries, are answered
  before any D1 or Slack call.
- A reply makes one D1 batch read. Already-nudged threads and channels that are
  off stop there.
- A one-message read of the thread (`limit: 1`) stops most other replies
  before the full read.
- One D1 row is written per nudged thread, never per reply.
- Slack calls are not retried. The next reply checks the thread again.

## Code style

- Snake-case filenames.
- No code comments. Make the code explain itself with clear names, tests and
  types. Put the reason for a change in the pull request description.
- Keep rules and wording in `src/nudge_logic.ts`, with tests, rather than in the
  handlers.

## Coding agents

`AGENTS.md` gives coding agents the same guidance as this page. For Slack
work, Slack publishes agent skills in the
[Slack MCP and Skills Plugin](https://docs.slack.dev/ai/slack-skills-plugin/).
In Claude Code:

```
/plugin marketplace add slackapi/slack-skills-plugin
/plugin install slack@slack
```
