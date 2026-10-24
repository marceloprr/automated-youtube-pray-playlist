import type { AppConfig, ChannelRef, FixedItem, RoutineConfig } from "@/lib/types";

export const DEFAULT_TIMEZONE = process.env.PRAYER_TIMEZONE || "America/New_York";
export const DEFAULT_LOCALE = process.env.PRAYER_LOCALE || "pt-BR";

/** Rádio Educadora FM 90.9, Jacarezinho-PR — airs "Manhã de Luz" every day. */
export const EDUCADORA: ChannelRef = {
  channelId: "UCCEa9iCV6pX3DhT0jEa78ZQ",
  title: "Educadora FM 90.9 de Jacarezinho-PR",
  handle: "@RadioEducadoradeJacarezinho",
  uploadsPlaylistId: "UUCEa9iCV6pX3DhT0jEa78ZQ",
  thumbnailUrl:
    "https://yt3.googleusercontent.com/ytc/AIdro_nOEinlbKNB1zVDEEkHu-mDb2s0CKnCiwkmxRuvRpPtmVU=s176-c-k-c0x00ffffff-no-rj",
};

/** Pe. Alex Nogueira's own channel — rosary in the morning, prayer in the afternoon. */
export const PADRE_ALEX: ChannelRef = {
  channelId: "UCVCYH3CK9T4SW3yuO4jNOyw",
  title: "Padre Alex Nogueira",
  handle: "@padrealexnogueira",
  uploadsPlaylistId: "UUVCYH3CK9T4SW3yuO4jNOyw",
};

/** Last year's (2025) Novena pelas Almas do Purgatório (day 1 = 2026-10-24). */
const ALMAS_PURGATORIO_DAYS: { day: number; date: string; videoId: string }[] = [
  { day: 1, date: "2026-10-24", videoId: "BPihcH2Y5LQ" },
  { day: 2, date: "2026-10-25", videoId: "9hPY3ILReZc" },
  { day: 3, date: "2026-10-26", videoId: "D4MWKReG_z0" },
  { day: 4, date: "2026-10-27", videoId: "qIwbimvZoVs" },
  { day: 5, date: "2026-10-28", videoId: "McEVMHud_ho" },
  { day: 6, date: "2026-10-29", videoId: "Gf6WR0nv3TQ" },
  { day: 7, date: "2026-10-30", videoId: "O4mx-Mjw0pg" },
  { day: 8, date: "2026-10-31", videoId: "x3BaF-dB-7E" },
  { day: 9, date: "2026-11-01", videoId: "IeVw-t7x0fo" },
];

function almasPurgatorioSlots(
  prefix: "morning" | "afternoon",
  schedule: { weekdaysOnly?: true; weekendsOnly?: true },
): FixedItem[] {
  return ALMAS_PURGATORIO_DAYS.map(({ day, date, videoId }) => ({
    id: `${prefix}-novena-almas-${day}`,
    kind: "fixed" as const,
    label: `${day}º dia - Novena pelas Almas do Purgatório`,
    ...schedule,
    videoId,
    cached: {
      videoId,
      title: `${day}º dia - Novena pelas Almas do Purgatório`,
      channelTitle: "Padre Alex Nogueira",
      publishedAt: "",
      thumbnailUrl: `https://i.ytimg.com/vi/${videoId}/mqdefault.jpg`,
    },
    activeFrom: date,
    activeUntil: date,
  }));
}

export const MORNING: RoutineConfig = {
  id: "morning",
  name: "Oração da Manhã",
  emoji: "sunrise",
  enabled: true,
  runAt: "05:45",
  timezone: DEFAULT_TIMEZONE,
  locale: DEFAULT_LOCALE,
  playlistMode: "rolling",
  titleTemplate: "Morning Pray ({duration})",
  descriptionTemplate:
    "Montada automaticamente todas as manhãs.\n\n{tracklist}\n\nAtualizada em {timestamp}.",
  privacy: "unlisted",
  retryUntil: "08:00",
  retryWindowHours: 4,
  items: [
    {
      id: "morning-daily",
      kind: "latest",
      label: "Manhã de Luz de hoje",
      channel: EDUCADORA,
      maxVideos: 1,
      maxAgeHours: 24,
      titleFilter: "manhã de luz",
      required: true,
    },
    {
      id: "morning-fixed-1",
      kind: "fixed",
      label: "Couraça de São Patrício",
      weekdaysOnly: true,
      videoId: "qHDPJxovEEU",
      cached: {
        videoId: "qHDPJxovEEU",
        title: "Oração da Couraça de São Patrício",
        channelTitle: "Padre Alex Nogueira",
        publishedAt: "",
        thumbnailUrl: "https://i.ytimg.com/vi/qHDPJxovEEU/mqdefault.jpg",
      },
    },
    {
      id: "morning-fixed-2",
      kind: "fixed",
      label: "Consagração a São José",
      weekdaysOnly: true,
      videoId: "W6TYXyApVq8",
      cached: {
        videoId: "W6TYXyApVq8",
        title: "Consagração a São José",
        channelTitle: "Padre Alex Nogueira",
        publishedAt: "",
        thumbnailUrl: "https://i.ytimg.com/vi/W6TYXyApVq8/mqdefault.jpg",
      },
    },
    {
      id: "morning-novena-judas",
      kind: "latest",
      label: "Novena a São Judas Tadeu",
      weekendsOnly: true,
      channel: PADRE_ALEX,
      maxVideos: 1,
      // One day behind the channel. An episode goes up around 23:00 in São
      // Paulo the evening before *his* day, so by Saturday 05:45 here the one
      // we want is about 32h old and his current one about 8h. 48h keeps those
      // two and drops the one before; oldest is the day we are behind.
      maxAgeHours: 48,
      titleFilter: "são judas tadeu",
      matchPreference: "oldest",
      required: false,
      activeFrom: "2026-10-20",
      activeUntil: "2026-10-28",
    },
    ...almasPurgatorioSlots("morning", { weekendsOnly: true }),
  ],
};

export const AFTERNOON: RoutineConfig = {
  id: "afternoon",
  name: "Oração da Tarde",
  emoji: "sun",
  enabled: true,
  weekdaysOnly: true,
  runAt: "16:00",
  timezone: DEFAULT_TIMEZONE,
  locale: DEFAULT_LOCALE,
  playlistMode: "rolling",
  titleTemplate: "Afternoon Pray ({duration})",
  descriptionTemplate:
    "Montada automaticamente com os vídeos publicados hoje.\n\n{tracklist}\n\nAtualizada em {timestamp}.",
  privacy: "unlisted",
  retryUntil: "17:00",
  retryWindowHours: 4,
  items: [
    {
      id: "afternoon-boa-noite",
      kind: "latest",
      label: "Boa noite, meu Jesus",
      weekdaysOnly: true,
      channel: PADRE_ALEX,
      maxVideos: 1,
      // Goes up around 15:45 in São Paulo, so a short window cannot reach
      // yesterday's episode even while the agent is still retrying.
      maxAgeHours: 8,
      titleFilter: "boa noite",
      required: true,
    },
    {
      id: "afternoon-novena-judas",
      kind: "latest",
      label: "Novena a São Judas Tadeu",
      weekdaysOnly: true,
      channel: PADRE_ALEX,
      maxVideos: 1,
      // Same one-day lag as the weekend copy. At 16:00 the episode he published
      // last night is ~18h old and the one from the night before ~42h, so the
      // oldest match inside 48h is the day behind him. The window closes on
      // the feast, 28 October.
      maxAgeHours: 48,
      titleFilter: "são judas tadeu",
      matchPreference: "oldest",
      required: false,
      activeFrom: "2026-10-20",
      activeUntil: "2026-10-28",
    },
    ...almasPurgatorioSlots("afternoon", { weekdaysOnly: true }),
  ],
};

export function defaultConfig(): AppConfig {
  return { routines: [structuredClone(MORNING), structuredClone(AFTERNOON)] };
}
