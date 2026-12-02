import { Stream } from "stream";

/** One cookie of a browser export; extra fields (domain, path…) are ignored. */
export type Cookie = { name: string; value: string; [key: string]: unknown };

/** A cookie export or a ready `Cookie` header of a signed-in YouTube session. */
export type Cookies = Cookie[] | string;

type Options = {
  limit?: number;
  searchLimit?: number;
  audioBitRate?: string;
  query?: string;
  path?: string;
  ffmpegPath?: string;
  cover?: Boolean;
  timeout?: number;
  //custom cookies
  cookies?: Cookies;
};

export type Mp3Options = Options & {
  AudioQuality?: "highestaudio" | "lowestaudio";
  OfficialAudio?: Boolean;
};

export type Mp4Options = Options & {
  VideoQuality?: "highestvideo" | "lowestvideo";
  progress?: (progress: number) => void;
};

type DataResponse = {
  videoId?: string;
  title?: string;
  thumbnail?: string;
  artist?: string;
  error?: any;
};

export type Mp3Response = DataResponse & {
  Buffer?: Buffer;
  file?: string;
};

export type Mp4Response = DataResponse & {
  fileStream: Stream;
  videoUrl: string;
  path?: string | null;
};

export type MusicSearchParams = {
  query: string;
  limit: number;
};

export type MusicSearchResult = {
  title: string;
  url: string;
  thumbnail: string;
  artist: string;
  id: string;
  album: string;
};

export type VideoSearchResult = {
  title: string;
  url: string;
  thumbnail: string;
  resizedThumbnail: string;
  id: string;
  duration: string;
  views: string;
  uploaded: string;
  description: string;
  channel: string;
};
