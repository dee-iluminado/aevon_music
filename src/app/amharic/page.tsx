import type { Metadata } from "next";
import Link from "next/link";
import { ArrowLeft, Languages } from "lucide-react";
import { SongRow } from "@/components/song-row";
import { PlayAll } from "@/components/detail/play-all";
import { getAmharicSongs, safe } from "@/lib/api";
import { APP_NAME } from "@/lib/constants";

export const revalidate = 3600;

export const metadata: Metadata = {
  title: `Amharic Music — ${APP_NAME}`,
  description:
    "Stream and download Amharic songs for free on AEVON Music — classics, gospel, Hirut Bekele, Nhatty Man and Ante Lij by Mikaya Behailu.",
};

const COLLECTIONS = [
  { label: "Amharic classics", query: "Amharic classic" },
  { label: "Hirut Bekele", query: "Hirut Bekele" },
  { label: "Amharic gospel", query: "Amharic gospel" },
  { label: "Nhatty Man", query: "Nhatty Man" },
  { label: "Amharic oldies", query: "Amharic oldies" },
  { label: "Amharic dance", query: "Amharic dance" },
];

export default async function AmharicPage() {
  const songs = await safe(getAmharicSongs(80), []);

  return (
    <div className="space-y-10 pb-6">
      <header className="space-y-3">
        <Link
          href="/browse"
          className="inline-flex items-center gap-1.5 font-mono text-[10px] uppercase tracking-[0.22em] text-sub transition hover:text-fg"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          Browse
        </Link>
        <p className="mm-eyebrow flex items-center gap-2 font-mono text-[10px] uppercase tracking-[0.22em] text-sub">
          <Languages className="h-3.5 w-3.5 text-accent" />
          Amharic
        </p>
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div className="space-y-2">
            <h1 className="font-heading text-2xl font-semibold text-fg sm:text-3xl">
              Amharic Music
            </h1>
            <p className="max-w-xl text-sm text-sub">
              Amharic classics, gospel, modern hits and Ante Lij by Mikaya
              Behailu. Free to stream and download.
            </p>
          </div>
          {songs.length > 0 && (
            <div className="flex flex-wrap items-center gap-2">
              <PlayAll songs={songs} label="Play all" />
              <PlayAll songs={songs} label="Shuffle" variant="shuffle" />
            </div>
          )}
        </div>
      </header>

      <div className="flex flex-wrap gap-2">
        {COLLECTIONS.map((c) => (
          <Link
            key={c.label}
            href={`/search?q=${encodeURIComponent(c.query)}&type=songs`}
            className="rounded-full border border-line bg-panel-2/80 px-4 py-2 text-sm text-fg/85 transition hover:border-accent/40 hover:bg-accent/10 hover:text-accent"
          >
            {c.label}
          </Link>
        ))}
      </div>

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
          Could not load Amharic songs right now — try again in a moment.
        </p>
      )}
    </div>
  );
}
