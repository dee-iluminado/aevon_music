import type { Song } from "@/lib/types";

/**
 * Tracks supplied by the user rather than the JioSaavn catalog. They are
 * served from /public/tracks so streaming and downloading work on every
 * platform (web, Windows desktop, and any WebView) without a third-party host.
 */
const TRACK_PATH = "/tracks/mikaya-behailu-ante-lij.mp3";

export const MIKAYA_ARTIST_ID = "4763262";

export const LOCAL_TRACKS: Song[] = [
  {
    id: "local-mikaya-ante-lij",
    title: "Ante Lij",
    album: "",
    artists: ["Mikaya Behailu"],
    image:
      "https://c.saavncdn.com/577/Shemametew-English-2007-20181020024605-500x500.jpg",
    imageSizes: {
      "50x50":
        "https://c.saavncdn.com/577/Shemametew-English-2007-20181020024605-50x50.jpg",
      "150x150":
        "https://c.saavncdn.com/577/Shemametew-English-2007-20181020024605-150x150.jpg",
      "500x500":
        "https://c.saavncdn.com/577/Shemametew-English-2007-20181020024605-500x500.jpg",
    },
    duration: 363,
    language: "amharic",
    downloadUrl: [{ quality: "320kbps", url: TRACK_PATH }],
    mediaUrl: TRACK_PATH,
  },
];

export function getLocalTrack(id: string): Song | null {
  return LOCAL_TRACKS.find((song) => song.id === id) ?? null;
}

export function localTracksForArtist(artistId: string): Song[] {
  return artistId === MIKAYA_ARTIST_ID ? LOCAL_TRACKS : [];
}

export function localTracksForQuery(query: string): Song[] {
  const q = query.trim().toLowerCase();
  if (q.length < 3) return [];
  return LOCAL_TRACKS.filter((song) =>
    [song.title, ...song.artists].some((value) =>
      value.toLowerCase().includes(q)
    )
  );
}
