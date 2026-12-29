import type { Metadata } from "next";
import Link from "next/link";
import { ArrowLeft, Disc3, Sparkles } from "lucide-react";
import { Section } from "@/components/section";
import { SongCard } from "@/components/cards/song-card";
import { SongRow } from "@/components/song-row";
import { PlayAll } from "@/components/detail/play-all";
import { safe, searchRemixSongs } from "@/lib/api";
import { APP_NAME, REMIX_CATEGORIES } from "@/lib/constants";

export const revalidate = 3600;

export const metadata: Metadata = {
  title: `Remixes & Mashups — ${APP_NAME}`,
  description:
    "Discover free remixes, club mixes, mashups and DJ edits across English, Spanish, French and Italian music on AEVON Music.",
};

const TILE =
  "group relative flex h-24 flex-col justify-end overflow-hidden rounded-xl border border-line/70 bg-gradient-to-br from-panel-2 via-panel to-panel p-4 transition hover:border-accent/40 hover:from-accent/15 hover:to-panel sm:h-28";

export default async function RemixesPage({
  searchParams,
}: {
  searchParams: Promise<{ category?: string }>;
}) {
  const { category } = await searchParams;
  const active = REMIX_CATEGORIES.find((c) => c.slug === category);

  const chips = (
    <div className="flex flex-wrap gap-2">
      {REMIX_CATEGORIES.map((c) => {
        const selected = c.slug === active?.slug;
        return (
          <Link
            key={c.slug}
            href={`/remixes?category=${c.slug}`}
            className={
              selected
                ? "rounded-full border border-accent/50 bg-accent/15 px-4 py-2 text-sm font-medium text-accent"
                : "rounded-full border border-line bg-panel-2/80 px-4 py-2 text-sm text-fg/85 transition hover:border-accent/40 hover:bg-accent/10 hover:text-accent"
            }
          >
            {c.title}
          </Link>
        );
      })}
    </div>
  );

  if (active) {
    const songs = await safe(searchRemixSongs(active.query, 48), []);
    return (
      <div className="space-y-10 pb-6">
        <header className="space-y-3">
          <Link
            href="/remixes"
            className="inline-flex items-center gap-1.5 font-mono text-[10px] uppercase tracking-[0.22em] text-sub transition hover:text-fg"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            All remixes
          </Link>
          <p className="mm-eyebrow flex items-center gap-2 font-mono text-[10px] uppercase tracking-[0.22em] text-sub">
            <Disc3 className="h-3.5 w-3.5" />
            Remixes &amp; Mashups
          </p>
          <div className="flex flex-wrap items-end justify-between gap-4">
            <div className="space-y-2">
              <h1 className="font-heading text-2xl font-semibold text-fg sm:text-3xl">
                {active.title}
              </h1>
              <p className="text-sm text-sub">{active.subtitle}</p>
            </div>
            {songs.length > 0 && <PlayAll songs={songs} label="Play all" />}
          </div>
        </header>

        {chips}

        {songs.length > 0 ? (
          <div className="space-y-1">
            {songs.map((song, index) => (
              <SongRow
                key={song.id}
                song={song}
                index={index}
                context={songs}
              />
            ))}
          </div>
        ) : (
          <p className="py-10 text-center text-sm text-zinc-500">
            Could not load remixes right now — try again in a moment.
          </p>
        )}
      </div>
    );
  }

  const lists = await Promise.all(
    REMIX_CATEGORIES.map((c) => safe(searchRemixSongs(c.query, 14), []))
  );
  const any = lists.some((list) => list.length > 0);

  return (
    <div className="space-y-12 pb-6">
      <header className="space-y-2">
        <p className="mm-eyebrow flex items-center gap-2 font-mono text-[10px] uppercase tracking-[0.22em] text-sub">
          <Disc3 className="h-3.5 w-3.5" />
          Discover
        </p>
        <h1 className="font-heading text-2xl font-semibold text-fg sm:text-3xl">
          Remixes &amp; Mashups
        </h1>
        <p className="max-w-xl text-sm text-sub">
          Club mixes, DJ edits, mashups and alternate versions of your favourite
          tracks. All free to stream.
        </p>
      </header>

      {chips}

      <section className="space-y-4">
        <h2 className="flex items-center gap-2 font-heading text-lg font-semibold text-fg sm:text-xl">
          <Sparkles className="h-4.5 w-4.5 text-accent" />
          Pick a vibe
        </h2>
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
          {REMIX_CATEGORIES.map((c) => (
            <Link
              key={c.slug}
              href={`/remixes?category=${c.slug}`}
              className={TILE}
            >
              <span
                aria-hidden
                className="pointer-events-none absolute -right-6 -top-6 h-20 w-20 rounded-full bg-[radial-gradient(circle,rgb(var(--ember-rgb)/.16),transparent_70%)] opacity-0 transition-opacity group-hover:opacity-100"
              />
              <span className="relative text-base font-semibold text-fg group-hover:text-white">
                {c.title}
              </span>
              <span className="relative mt-0.5 text-xs text-sub">
                {c.subtitle}
              </span>
            </Link>
          ))}
        </div>
      </section>

      {any ? (
        REMIX_CATEGORIES.map((c, i) =>
          lists[i].length > 0 ? (
            <Section
              key={c.slug}
              title={c.title}
              subtitle={c.subtitle}
              href={`/remixes?category=${c.slug}`}
            >
              {lists[i].map((song) => (
                <SongCard key={song.id} song={song} context={lists[i]} />
              ))}
            </Section>
          ) : null
        )
      ) : (
        <p className="py-10 text-center text-sm text-zinc-500">
          Could not load remixes right now — try again in a moment.
        </p>
      )}
    </div>
  );
}
