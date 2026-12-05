export function Pitch() {
  return (
    <div className="bg-wash">
      <section className="mx-auto max-w-5xl px-6 pb-24 pt-16 md:px-16 md:pt-24">
        <div className="text-center">
          <h2 className="font-display text-2xl font-bold tracking-[-0.012em] text-balance text-heading md:text-4xl">
            Five minutes of talking beats fifty replies.
          </h2>
          <p className="mx-auto mt-4 max-w-2xl text-base text-balance text-heading md:text-lg">
            When a thread starts going in circles, the app posts one message
            suggesting a huddle. It runs free on Cloudflare and works on every
            Slack plan, including the free one.
          </p>
        </div>

        <figure className="mx-auto mt-16 grid max-w-3xl overflow-hidden rounded-2xl bg-white shadow-[0_8px_32px_rgb(0_0_0/0.06)] ring-1 ring-black/5 md:grid-cols-[13rem_1fr]">
          <div className="flex flex-col justify-center gap-1 border-b border-black/5 p-8 md:border-b-0 md:border-r">
            <span className="font-display text-5xl font-bold tracking-[-0.02em] text-cta">
              4 min
            </span>
            <span className="text-[15px] leading-snug text-heading">
              to settle a debate that had run for 11 days
            </span>
          </div>

          <div className="p-8 md:p-10">
            <blockquote className="text-xl leading-relaxed font-light text-heading md:text-[22px]">
              “We spent eleven days debating two shades of blue. Huddle Nudge
              settled it in four minutes. I’ve since learned French.”
            </blockquote>
            <figcaption className="mt-6 flex items-center gap-3">
              <span className="grid size-10 place-items-center rounded-full bg-linear-to-br from-amber-400 to-rose-500 font-black text-white">
                D
              </span>
              <span className="leading-tight">
                <span className="block font-bold text-heading">
                  Dana Whitfield
                </span>
                <span className="text-[15px] text-heading/75">
                  Chief Alignment Officer
                </span>
              </span>
            </figcaption>
          </div>
        </figure>
      </section>
    </div>
  );
}
