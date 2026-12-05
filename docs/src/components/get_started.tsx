import type { ReactNode } from "react";
import {
  APP_NAME,
  DEFAULT_MIN_PEOPLE,
  DEFAULT_THRESHOLD,
  MAX_THRESHOLD,
  MIN_THRESHOLD,
  SETUP_COMMAND,
} from "../../../src/nudge_logic";
import { installUrl } from "../links";

function Command({ children }: { children: string }) {
  return (
    <code className="rounded bg-plum/10 px-1.5 py-0.5 font-mono text-[0.9em] whitespace-nowrap text-plum">
      {children}
    </code>
  );
}

const steps: { title: string; body: ReactNode }[] = [
  {
    title: "Add it to a channel",
    body: (
      <>
        In a public channel, type <Command>{SETUP_COMMAND}</Command>. In a
        private channel, first type <Command>{`/invite @${APP_NAME}`}</Command>,
        then <Command>{SETUP_COMMAND}</Command>.
      </>
    ),
  },
  {
    title: "Pick your settings",
    body: (
      <>
        Choose how many replies a thread needs before a nudge, from{" "}
        {MIN_THRESHOLD} to {MAX_THRESHOLD} ({DEFAULT_THRESHOLD} by default), and
        how many people must be in it ({DEFAULT_MIN_PEOPLE} by default). Save,
        and the bot posts a confirmation in the channel.
      </>
    ),
  },
  {
    title: "Keep talking",
    body: (
      <>
        When a thread reaches the threshold with enough people in it, {APP_NAME}{" "}
        replies once with a link to start a huddle. That's it.
      </>
    ),
  },
];

const changes: { label: string; how: ReactNode }[] = [
  {
    label: "Change the settings",
    how: (
      <>
        Run <Command>{SETUP_COMMAND}</Command> again.
      </>
    ),
  },
  {
    label: "Pause nudges",
    how: (
      <>
        Run <Command>{SETUP_COMMAND}</Command> and choose Off.
      </>
    ),
  },
  {
    label: "Remove it",
    how: (
      <>
        Type <Command>{`/remove @${APP_NAME}`}</Command> in the channel.
      </>
    ),
  },
];

export function GetStarted() {
  return (
    <section
      id="get-started"
      className="mx-auto max-w-5xl scroll-mt-8 px-6 pb-24 md:px-16"
    >
      <div className="text-center">
        <h2 className="font-display text-2xl font-bold tracking-[-0.012em] text-balance text-heading md:text-4xl">
          Get started
        </h2>
        <p className="mx-auto mt-4 max-w-2xl text-base text-balance text-heading md:text-lg">
          Someone{" "}
          <a href={installUrl} className="text-link underline">
            installs {APP_NAME}
          </a>{" "}
          in your workspace once. Then anyone can turn it on in their channels.
        </p>
      </div>

      <ol className="mt-12 grid gap-4 md:grid-cols-3">
        {steps.map((step, i) => (
          <li
            key={step.title}
            className="rounded-2xl bg-white p-6 shadow-[0_8px_32px_rgb(0_0_0/0.06)] ring-1 ring-black/5"
          >
            <span className="grid size-8 place-items-center rounded-full bg-cta font-display text-sm font-bold text-white">
              {i + 1}
            </span>
            <h3 className="mt-4 text-lg font-bold text-heading">
              {step.title}
            </h3>
            <p className="mt-2 leading-relaxed text-heading/80">{step.body}</p>
          </li>
        ))}
      </ol>

      <dl className="mx-auto mt-10 grid max-w-3xl gap-x-6 gap-y-3 text-heading sm:grid-cols-[max-content_1fr]">
        {changes.map(({ label, how }) => (
          <div key={label} className="contents">
            <dt className="font-bold">{label}</dt>
            <dd className="text-heading/80">{how}</dd>
          </div>
        ))}
      </dl>
    </section>
  );
}
