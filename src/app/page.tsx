import type { Metadata } from "next";
import { Section } from "@/components/section";
import { SongCard } from "@/components/cards/song-card";
import { PlaylistCard } from "@/components/cards/playlist-card";
import { AlbumCard } from "@/components/cards/album-card";
import { SongCardSkeleton } from "@/components/ui/skeleton";
import { LikedSongsCard } from "@/components/home/liked-songs-card";
import { RecentlyPlayedSection } from "@/components/home/recently-played-section";
import { ForYouSection } from "@/components/home/for-you-section";
import {
  AMHARIC_HOME_QUERIES,
  dedupeSongs,
  getAmharicSongs,
  getEnglishHomeSongs,
  safe,
  searchAlbums,
  searchPlaylists,
  searchRemixSongs,
} from "@/lib/api";
import { APP_NAME } from "@/lib/constants";

export const metadata: Metadata = {
  title: `${APP_NAME} — Free Music Streaming`,
  description:
    "Stream and download high-quality songs from the JioSaavn catalog. Trending now, top charts, new releases and editorial playlists.",
};

export const revalidate = 3600;

export default async function HomePage() {
  const [songs, albums, playlists, remixes, amharic] = await Promise.all([
    safe(getEnglishHomeSongs(14), []),
    safe(searchAlbums("english", 1, 24, { revalidate: 3600 }), [])
      .then((list) => list.filter((a) => a.language === "english")),
    safe(searchPlaylists("english", 1, 24, { revalidate: 3600 }), [])
      .then((list) => list.filter((p) => p.language === "english")),
    Promise.all([
      safe(searchRemixSongs("english remix", 24), []),
      safe(searchRemixSongs("club mix english", 16), []),
    ]).then((lists) =>
      dedupeSongs(lists.flat())
        .sort((a, b) => (b.playCount ?? 0) - (a.playCount ?? 0))
        .slice(0, 14)
    ),
    safe(getAmharicSongs(14, AMHARIC_HOME_QUERIES), []),
  ]);

  const loading =
    !songs.length &&
    !albums.length &&
    !playlists.length &&
    !remixes.length &&
    !amharic.length;

  return (
    <div className="space-y-14 pb-6">
      <LikedSongsCard />

      <ForYouSection />
      <RecentlyPlayedSection />

      {loading ? (
        <div className="space-y-12">
          {[0, 1, 2].map((i) => (
            <div key={i} className="space-y-4">
              <div className="h-7 w-48 animate-pulse rounded-lg bg-white/5" />
              <div className="flex gap-4 overflow-hidden">
                {Array.from({ length: 5 }).map((_, j) => (
                  <SongCardSkeleton key={j} />
                ))}
              </div>
            </div>
          ))}
        </div>
      ) : (
        <>
          {songs.length > 0 && (
            <Section
              title="Trending English songs"
              subtitle="What English listeners are streaming"
              href="/search?q=top%20charts&type=songs"
            >
              {songs.slice(0, 14).map((song) => (
                <SongCard key={song.id} song={song} context={songs} />
              ))}
            </Section>
          )}

          {remixes.length > 0 && (
            <Section
              title="Remixes & mashups"
              subtitle="Club edits and alternate versions"
              href="/remixes"
            >
              {remixes.map((song) => (
                <SongCard key={song.id} song={song} context={remixes} />
              ))}
            </Section>
          )}

          {amharic.length > 0 && (
            <Section
              title="Amharic songs"
              subtitle="Classics, gospel, modern hits and Ante Lij"
              href="/amharic"
            >
              {amharic.map((song) => (
                <SongCard key={song.id} song={song} context={amharic} />
              ))}
            </Section>
          )}

          {albums.length > 0 && (
            <Section
              title="New English albums"
              subtitle="Latest English album releases"
              href="/search?q=english&type=albums"
            >
              {albums.slice(0, 14).map((album) => (
                <AlbumCard key={album.id} album={album} />
              ))}
            </Section>
          )}

          {playlists.length > 0 && (
            <Section
              title="English playlists"
              subtitle="Curated English mixes"
              href="/search?q=english&type=playlists"
            >
              {playlists.slice(0, 14).map((playlist) => (
                <PlaylistCard key={playlist.id} playlist={playlist} />
              ))}
            </Section>
          )}

          {songs.length === 0 && (
            <p className="py-10 text-center text-sm text-zinc-500">
              Could not load music right now — try again in a moment.
            </p>
          )}
        </>
      )}
    </div>
  );
}
