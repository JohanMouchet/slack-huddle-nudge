import { ArrowRight } from "lucide-react";
import { APP_NAME } from "../../../src/nudge_logic";
import { installUrl } from "../links";

export function PageHeader() {
  return (
    <header className="flex shrink-0 flex-col items-center gap-5 px-6 pb-16 pt-10 text-center">
      <h1 className="font-display text-3xl font-bold tracking-[-0.012em] text-balance text-heading md:text-5xl">
        {APP_NAME}
      </h1>
      <a
        href={installUrl}
        className="inline-flex items-center gap-2 rounded bg-cta px-4 py-3.5 text-xs font-bold whitespace-nowrap sm:px-5 sm:text-sm uppercase tracking-[0.05em] text-white transition hover:bg-cta-hover focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-cta"
      >
        Install it free
        <ArrowRight className="size-4" />
      </a>
    </header>
  );
}
