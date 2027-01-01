import type { AppConfig, ChannelRef, LatestItem, RoutineConfig } from "@/lib/types";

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
 * Novena a Nossa Senhora das Graças, one day behind Pe. Alex.
 * His 1º dia went up the night of 17 Nov; that day was prayed on 19 Nov.
 * The slot runs 20–27 Nov, so the 20th plays the 2º dia and the 27th the 9º.
 * An episode goes up around 23:00 in São Paulo the evening before his day, so
 * 48h keeps his current day and the one before it; oldest is the day behind.
 */
function gracasNovena(
  prefix: "morning" | "afternoon",
  schedule: { weekdaysOnly?: true; weekendsOnly?: true },
): LatestItem {
  return {
    id: `${prefix}-novena-gracas`,
    kind: "latest",
    label: "Novena a Nossa Senhora das Graças",
    ...schedule,
    channel: PADRE_ALEX,
    maxVideos: 1,
    maxAgeHours: 48,
    titleFilter: "nossa senhora das graças",
    matchPreference: "oldest",
    required: false,
    activeFrom: "2026-11-20",
    activeUntil: "2026-11-27",
  };
}

/**
 * Advento com Maria — daily Advent prayer with Pe. Alex.
 * Titles look like "Advento com Maria - 29/11". Day 1 went up the night of
 * 28 Nov (03:00 UTC on the 29th); each episode is for that calendar day.
 * Advent runs through Christmas Eve. A 30h window keeps only today's upload.
 */
function adventoComMaria(
  prefix: "morning" | "afternoon",
  schedule: { weekdaysOnly?: true; weekendsOnly?: true },
): LatestItem {
  return {
    id: `${prefix}-advento-com-maria`,
    kind: "latest",
    label: "Advento com Maria",
    ...schedule,
    channel: PADRE_ALEX,
    maxVideos: 1,
    maxAgeHours: 30,
    titleFilter: "advento com maria",
    required: false,
    activeFrom: "2026-11-29",
    activeUntil: "2026-12-24",
  };
}

/**
 * Novena de Natal 2026 — daily Christmas novena with Pe. Alex.
 * Titles look like "1º dia - Novena de Natal 2026". Day 1 went up around
 * 01:30 UTC on 15 Dec; each episode is for that calendar day. Nine days run
 * through 23 Dec. A 30h window keeps only today's upload.
 */
function novenaDeNatal(
  prefix: "morning" | "afternoon",
  schedule: { weekdaysOnly?: true; weekendsOnly?: true },
): LatestItem {
  return {
    id: `${prefix}-novena-natal`,
    kind: "latest",
    label: "Novena de Natal 2026",
    ...schedule,
    channel: PADRE_ALEX,
    maxVideos: 1,
    maxAgeHours: 30,
    titleFilter: "novena de natal",
    required: false,
    activeFrom: "2026-12-15",
    activeUntil: "2026-12-23",
  };
}

/**
 * Dozena de Oração 2027 — twelve days of prayer for the new year with Pe. Alex.
 * Titles look like "1º dia - 12 dias de oração pelo ano de 2027". Day 1 went up
 * at midnight in São Paulo on 1 Jan (03:00 UTC); each episode is for that
 * calendar day. Twelve days run through 12 Jan. A 30h window keeps only
 * today's upload.
 */
function dozenaDeOracao(
  prefix: "morning" | "afternoon",
  schedule: { weekdaysOnly?: true; weekendsOnly?: true },
): LatestItem {
  return {
    id: `${prefix}-dozena-oracao`,
    kind: "latest",
    label: "Dozena de Oração 2027",
    ...schedule,
    channel: PADRE_ALEX,
    maxVideos: 1,
    maxAgeHours: 30,
    titleFilter: "12 dias de oração",
    required: false,
    activeFrom: "2027-01-01",
    activeUntil: "2027-01-12",
  };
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
    gracasNovena("morning", { weekendsOnly: true }),
    adventoComMaria("morning", { weekendsOnly: true }),
    novenaDeNatal("morning", { weekendsOnly: true }),
    dozenaDeOracao("morning", { weekendsOnly: true }),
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
    gracasNovena("afternoon", { weekdaysOnly: true }),
    adventoComMaria("afternoon", { weekdaysOnly: true }),
    novenaDeNatal("afternoon", { weekdaysOnly: true }),
    dozenaDeOracao("afternoon", { weekdaysOnly: true }),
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
