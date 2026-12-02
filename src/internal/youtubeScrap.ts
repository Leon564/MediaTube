import { Client, MusicClient, MusicSongCompact } from "youtubei";
import { parseVideoId } from "@distube/ytdl-core";
import {
  MusicSearchParams as ItemSearchParams,
  MusicSearchResult,
  VideoSearchResult,
} from "../interfaces/types";
import { writeFileSync } from "fs";

export interface Options {
  query: string;
  limit?: number;
}

class YoutubeScrap {
  /** The video ID of a YouTube URL; anything else (a bare ID included) comes back as is and is searched. */
  private getVideoId(q: string): string {
    return parseVideoId(q) ?? q;
  }

  private changeImageResolution(
    url: string,
    width: number,
    height: number
  ): string {
    const regex = /(=w)\d+(-h)\d+/;
    return url.replace(regex, `$1${width}$2${height}`);
  }

  async findOneVideo({
    limit,
    query,
  }: {
    limit: number;
    query: string;
  }): Promise<VideoSearchResult | null> {
    try {
      const youtube = new Client();
      const result: any =
        this.getVideoId(query) !== query
          ? await youtube.getVideo(this.getVideoId(query))
          : await youtube.findOne(this.getVideoId(query), {
              type: "video",
              sortBy: "relevance",
            });

      if (!result || result.duration > limit) return null;

      const thumbnail = result?.thumbnails[result.thumbnails.length - 1].url;

      return {
        title: result.title,
        url: `https://youtu.be/${result.id}`,
        thumbnail: thumbnail as string,
        resizedThumbnail: this.changeImageResolution(
          thumbnail,
          500,
          500
        ) as string,
        id: result.id as string,
        duration: result.duration as string,
        // YouTube's search results stopped carrying the channel (youtubei 1.8.x leaves it undefined).
        channel: (result.channel?.name ?? "Unknown") as string,
        description: result.description as string,
        uploaded: result.uploadedAt as string,
        views: result.viewCount as string,
      };
    } catch (error) {
      console.error(error);
      return null;
    }
  }
}

export default new YoutubeScrap();
