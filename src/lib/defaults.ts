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

/** Pre-recorded Novena ao Anjo da Guarda (day 2 = 2026-09-24). */
const ANJO_DA_GUARDA_DAYS: { day: number; date: string; videoId: string }[] = [
  { day: 1, date: "2026-09-23", videoId: "kt7hi-sHrgQ" },
  { day: 2, date: "2026-09-24", videoId: "0TXUF3QP_Qs" },
  { day: 3, date: "2026-09-25", videoId: "jfgLKH1IpgI" },
  { day: 4, date: "2026-09-26", videoId: "JG8-dl08Gjo" },
  { day: 5, date: "2026-09-27", videoId: "rLn3qqvqqOc" },
  { day: 6, date: "2026-09-28", videoId: "kstKcWXICdo" },
  { day: 7, date: "2026-09-29", videoId: "6Y02Nguv_uY" },
  { day: 8, date: "2026-09-30", videoId: "EYzfAqQ8spU" },
  { day: 9, date: "2026-10-01", videoId: "2ErUSttjiho" },
];

function anjoDaGuardaSlots(
  prefix: "morning" | "afternoon",
  schedule: { weekdaysOnly?: true; weekendsOnly?: true },
): FixedItem[] {
  return ANJO_DA_GUARDA_DAYS.map(({ day, date, videoId }) => ({
    id: `${prefix}-novena-anjo-${day}`,
    kind: "fixed" as const,
    label: `${day}º dia - Novena ao Anjo da Guarda`,
    ...schedule,
    videoId,
    cached: {
      videoId,
      title: `${day}º dia - Novena ao Anjo da Guarda`,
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
      id: "morning-quaresma",
      kind: "latest",
      label: "Quaresma de São Miguel",
      weekendsOnly: true,
      channel: PADRE_ALEX,
      maxVideos: 1,
      maxAgeHours: 22,
      titleFilter: "quaresma de são miguel",
      required: true,
    },
    {
      id: "morning-novena-miguel",
      kind: "latest",
      label: "Novena aos Arcanjos Miguel, Gabriel e Rafael",
      weekendsOnly: true,
      channel: PADRE_ALEX,
      maxVideos: 1,
      maxAgeHours: 24,
      titleFilter: "novena aos arcanjos",
      required: false,
      activeUntil: "2026-09-29",
    },
    ...anjoDaGuardaSlots("morning", { weekendsOnly: true }),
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
      id: "afternoon-quaresma",
      kind: "latest",
      label: "Quaresma de São Miguel",
      weekdaysOnly: true,
      channel: PADRE_ALEX,
      maxVideos: 1,
      // Published just after midnight, so it is already ~16h old by 16:00.
      maxAgeHours: 22,
      titleFilter: "quaresma de são miguel",
      required: true,
    },
    {
      id: "afternoon-novena-miguel",
      kind: "latest",
      label: "Novena aos Arcanjos Miguel, Gabriel e Rafael",
      weekdaysOnly: true,
      channel: PADRE_ALEX,
      maxVideos: 1,
      maxAgeHours: 24,
      titleFilter: "novena aos arcanjos",
      required: false,
      activeUntil: "2026-09-29",
    },
    ...anjoDaGuardaSlots("afternoon", { weekdaysOnly: true }),
  ],
};

export function defaultConfig(): AppConfig {
  return { routines: [structuredClone(MORNING), structuredClone(AFTERNOON)] };
}
