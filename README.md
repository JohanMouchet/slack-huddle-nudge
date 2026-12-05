# Huddle Nudge

A Slack app that notices when a thread is turning into a meeting. Once a thread
reaches a set number of replies with two or more people in it, the app posts one
message suggesting a huddle, with a link that starts one.

> :headphones: This thread has reached 15 replies. It might be quicker to talk
> it through. Start a huddle

You host it yourself on [Cloudflare Workers](https://workers.cloudflare.com/),
on Cloudflare's free plan. It works on every Slack plan, including the free one.
Each copy serves one Slack workspace.

- [How it decides](#how-it-decides)
- [What it costs](#what-it-costs)
- [Privacy](#privacy)
- [Before you install](#before-you-install)
- [Install](#install)
- [Turn it on in a channel](#turn-it-on-in-a-channel)
- [Update](#update)
- [Customise](#customise)
- [Limits](#limits)
- [Troubleshooting](#troubleshooting)
- [Uninstall](#uninstall)
- [Contributing](#contributing)
- [Licence](#licence)

## How it decides

- It only watches public and private channels it has been added to. Never
  direct messages.
- It counts replies in a thread written by people. Messages from bots and apps
  are ignored.
- By default it needs at least two people in the thread: the person who
  started it and at least one other person replying. Each channel can raise
  this, up to 20 people.
- Each channel has its own threshold, from 2 to 500 replies. The default is 15.
- Nudges can be turned off in a channel without removing the bot.
- It nudges a thread once. Records of nudged threads are kept for 180 days.

The huddle starts in the channel, not inside the thread.

## What it costs

Nothing, for most workspaces. Cloudflare's free plan allows 100,000 Worker
requests a day. The app uses one request for every message posted, edited or
deleted in the channels it is in, whether or not it is a thread reply, plus two
for each use of the setup form. Slack sends every message in those channels and
can't filter them first.

Its database use stays far below the free plan's limits: two row reads for each
thread reply and one row written for each thread it nudges.

If your watched channels see more than about 100,000 messages a day, requests
past the limit fail until the next day, and Cloudflare's paid plan would be
needed.

## Privacy

- **Receives:** every message posted in the channels the bot is a member of,
  because Slack sends them all. It ignores everything except replies in
  threads.
- **Reads:** the messages in a thread when someone replies to it, to count
  replies and people.
- **Stores:** in a database in your own Cloudflare account, each configured
  channel's id, threshold, minimum number of people, on/off setting, and who
  saved them last and when, plus the channel id and timestamp of each thread it
  has nudged. It never stores message text. Nudged-thread records are deleted
  after 180 days.
- **Logs:** one line per thread reply it checks, with the channel id, the
  thread's timestamp and the outcome. No message text. Cloudflare keeps Worker
  logs for a few days.
- **Sends:** nothing outside Slack and your Cloudflare account.
- **Permissions:** post messages, read message history in public and private
  channels it is in, join public channels, and add a slash command.

## Before you install

You need:

- A Slack workspace, on any plan, where you can create and install apps. If your
  admins approve apps, they will need to approve this one.
- A [Cloudflare account](https://dash.cloudflare.com/sign-up). The free plan is
  enough.
- [Node.js](https://nodejs.org/) 22.12 or later, on the computer you install
  from.
- [Git](https://git-scm.com/downloads).

You install it once, from a terminal. After that, everyone in the workspace uses
it from Slack.

## Install

1. Download the app and its dependencies:

   ```sh
   git clone https://github.com/JohanMouchet/slack-huddle-nudge.git
   cd slack-huddle-nudge
   npm install
   ```

2. Sign in to Cloudflare, and follow the prompts in your browser:

   ```sh
   npx wrangler login
   ```

3. Find your `workers.dev` subdomain. In the
   [Cloudflare dashboard](https://dash.cloudflare.com/), open **Workers &
   Pages**. It is shown as `<your-subdomain>.workers.dev`. If you have never
   used Workers, the dashboard asks you to choose one.

4. In `manifest.json`, replace `YOUR-SUBDOMAIN` with your subdomain. It appears
   three times. Your app's address becomes
   `https://huddle-nudge.<your-subdomain>.workers.dev/slack/events`.

5. Create the Slack app. Go to
   [api.slack.com/apps](https://api.slack.com/apps), choose **Create New App**,
   then **From a manifest**. Pick your workspace and paste the contents of
   `manifest.json`. Slack may warn that it can't reach the request URL yet.
   That is expected: the Worker isn't running yet.

6. On the app's **Install App** page, install it to your workspace. Keep that
   page open: you need its **Bot User OAuth Token**, which starts with `xoxb-`.
   The **Signing Secret** is on the **Basic Information** page.

7. Give the two values to Cloudflare. Each command asks you to paste one. If it
   offers to create the Worker, answer yes.

   ```sh
   npx wrangler secret put SLACK_SIGNING_SECRET
   npx wrangler secret put SLACK_BOT_TOKEN
   ```

8. Deploy the Worker. The first deploy also creates its database and writes
   the database's id into `wrangler.jsonc`. Keep that change.

   ```sh
   npx wrangler deploy
   ```

9. Create the database tables:

   ```sh
   npx wrangler d1 migrations apply DB --remote
   ```

10. Back in the Slack app's settings, open **Event Subscriptions** and click
    **Retry** next to the request URL until it shows **Verified**, then save.

11. Optional: on the **Basic Information** page, upload `assets/icon.png` as the
    app icon.

## Turn it on in a channel

- **Public channel:** type `/huddle-nudge` in that channel, choose a
  threshold and the minimum number of people, and save. The bot joins and
  posts a confirmation.
- **Private channel:** invite the bot first with
  `/invite @Huddle Nudge`, then run `/huddle-nudge`.
  If you run it first, the bot sends you a direct message reminding you to
  invite it.
- **Keep the default:** invite the bot with `/invite` and skip setup. It uses a
  threshold of 15 and a minimum of two people.
- **Change the settings:** run `/huddle-nudge` again in that channel.
- **Pause it:** run `/huddle-nudge` in that channel and choose **Off**. The
  bot stays in the channel and keeps its settings for when you turn it back
  on.
- **Remove it:** type `/remove @Huddle Nudge` in the channel.

Run `/huddle-nudge` in the channel you want to change. The form starts with
the settings of the channel you type it in, so picking a different channel in
the form saves those settings over the other channel's.

Anyone in the workspace can change any channel's settings. The bot posts a
message in the channel each time, naming who changed them.

## Update

Your copy has changes of its own: your subdomain in `manifest.json`, the
database id in `wrangler.jsonc` and anything you customised. Commit them
first so Git can merge the update into them. From the app's folder:

```sh
git commit -am "My settings"
git pull --no-rebase
npm install
npx wrangler d1 migrations apply DB --remote
npx wrangler deploy
```

If Git reports a conflict, keep your own values in those files and commit
again. If the update changed `manifest.json`, paste it into the Slack app's
**App Manifest** page, keeping your subdomain, and reinstall the app if Slack
asks.

## Customise

The defaults, the limits on each setting and every message the bot posts are in
[`src/nudge_logic.ts`](src/nudge_logic.ts). Edit that file in your copy, run
`npm run check` to catch mistakes, then run `npx wrangler deploy` again.

## Limits

- Every message in a channel the bot is in uses one Worker request. See
  [What it costs](#what-it-costs).
- It reads up to 1,000 messages of a thread. Longer threads count only those.
- In very busy workspaces Slack may rate limit the thread lookups. A nudge is
  then posted on a later reply instead.
- A long thread that existed before the bot joined, or before nudges were
  turned back on, is nudged on its next reply.
- The huddle link opens a huddle in the channel, not in the thread.
- One copy serves one workspace. This app is not listed on the Slack
  Marketplace.

## Troubleshooting

To see what the app is doing, run this from the app's folder and reply in a
thread:

```sh
npx wrangler tail
```

Each checked reply prints a line such as `reason=below_threshold`. The reasons
are `already_nudged`, `disabled`, `below_threshold`, `too_few_people` and
`nudged`.

- **`wrangler deploy` says secrets are missing.** Run step 7 of the install.
- **Slack can't verify the request URL.** Check that the deploy in step 8
  finished, that both secrets are set, and that the subdomain in
  `manifest.json` matches yours. The URL must end in `/slack/events`.
- **`no such table` or `no such column` in the logs.** Run
  `npx wrangler d1 migrations apply DB --remote`.
- **Nothing happens in a private channel.** Invite the bot with
  `/invite @Huddle Nudge`. It can't join private channels by itself.
- **The slash command says it failed.** Check the logs for an error line, and
  check that the slash command's URL in the Slack app settings matches the
  Worker's.

## Uninstall

1. In the Slack app's settings, on the **Basic Information** page, choose
   **Delete App**.
2. Delete the Worker and its database:

   ```sh
   npx wrangler delete
   npx wrangler d1 delete huddle-nudge
   ```

## Contributing

To change the app, run it locally or run its tests, see
[CONTRIBUTING.md](CONTRIBUTING.md).

## Licence

[MIT](LICENSE). Built with
[slack-cloudflare-workers](https://github.com/slack-edge/slack-cloudflare-workers).
Not affiliated with or endorsed by Slack or Cloudflare.
