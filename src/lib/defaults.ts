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

/**
 * 2024 Novena a Nossa Senhora da Divina Providência.
 * Novena started 2026-11-02 (day 1); pins begin at day 2 on 2026-11-03.
 */
const DIVINA_PROVIDENCIA_DAYS: { day: number; date: string; videoId: string }[] = [
  { day: 2, date: "2026-11-03", videoId: "FVQVIinZtM8" },
  { day: 3, date: "2026-11-04", videoId: "68G7wlP43us" },
  { day: 4, date: "2026-11-05", videoId: "YQgPPYAZEdE" },
  { day: 5, date: "2026-11-06", videoId: "1TKUaPehsR4" },
  { day: 6, date: "2026-11-07", videoId: "aoKaTiXhEss" },
  { day: 7, date: "2026-11-08", videoId: "BRavQOaHddQ" },
  { day: 8, date: "2026-11-09", videoId: "33itqPx8jaY" },
  { day: 9, date: "2026-11-10", videoId: "oix67Lsi21w" },
];

function divinaProvidenciaSlots(
  prefix: "morning" | "afternoon",
  schedule: { weekdaysOnly?: true; weekendsOnly?: true },
): FixedItem[] {
  return DIVINA_PROVIDENCIA_DAYS.map(({ day, date, videoId }) => ({
    id: `${prefix}-novena-divina-providencia-${day}`,
    kind: "fixed" as const,
    label: `${day}º dia - Novena a Nossa Senhora da Divina Providência`,
    ...schedule,
    videoId,
    cached: {
      videoId,
      title: `${day}º dia - Novena a Nossa Senhora da Divina Providência`,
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
    ...divinaProvidenciaSlots("morning", { weekendsOnly: true }),
    {
      id: "morning-terco-desatadora",
      kind: "fixed",
      label: "Milagroso Terço de Nossa Senhora Desatadora dos Nós",
      weekdaysOnly: true,
      videoId: "V9mwxGfFlVg",
      cached: {
        videoId: "V9mwxGfFlVg",
        title:
          "Milagroso Terço de Nossa Senhora Desatadora dos Nós - Instituto Hesed #ExercitodeSãoMiguel🛡️⚔️",
        channelTitle: "Ir Kelly Patricia OFICIAL / Instituto Hesed",
        publishedAt: "",
        thumbnailUrl: "https://i.ytimg.com/vi/V9mwxGfFlVg/hqdefault.jpg",
      },
    },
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
    ...divinaProvidenciaSlots("afternoon", { weekdaysOnly: true }),
    {
      id: "afternoon-terco-divina-providencia",
      kind: "fixed",
      label: "Terço da Divina Providência",
      weekdaysOnly: true,
      // Stays after every other afternoon slot, including novenas added later.
      alwaysLast: true,
      videoId: "p36exDegdCU",
      cached: {
        videoId: "p36exDegdCU",
        title: "Terço da Divina Providência",
        channelTitle: "Padre Alex Nogueira",
        publishedAt: "",
        thumbnailUrl: "https://i.ytimg.com/vi/p36exDegdCU/hqdefault.jpg",
      },
    },
  ],
};

export function defaultConfig(): AppConfig {
  return { routines: [structuredClone(MORNING), structuredClone(AFTERNOON)] };
}
