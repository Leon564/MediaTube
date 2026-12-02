import { tmpdir } from "os";
import { checkAndAddMP3, randomId } from "../tools/utils";
import { readFileSync, unlinkSync, renameSync } from "fs";
import { Mp3Response, Mp3Options } from "../interfaces/types";
import youtubeScrap from "./youtubeScrap";
import Jimp from "jimp";
import Ffmpeg from "fluent-ffmpeg";
import readline from "readline";
import { Quality } from "@distube/ytdl-core";
import sanitize from "sanitize-filename";
import validator from "validator";
import { Readable } from "stream";
import { ytdlFor } from "./ytdl";
class YoutubeMp3 {
  constructor(private options: Mp3Options) {
    this.options.OfficialAudio = this.options.OfficialAudio !== false;
  }

  static async get(options: Mp3Options) {
    return new YoutubeMp3(options);
  }

  async start(): Promise<Mp3Response> {
    if (!this.options.query)
      throw new Error("No query provided (can also be a url)");

    const query = validator.isURL(this.options.query)
      ? this.options.query
      : `${this.options.query}${
          this.options.OfficialAudio ? " (official audio)" : ""
        }`;

    const song = await youtubeScrap.findOneVideo({
      query,
      limit: this.options.limit || 600,
    });

    if (!song) throw new Error("No video found or is to long");

    let filename = this.options.path
      ? `${this.options.path}/${sanitize(song?.title!)}.mp3`
      : `${tmpdir}/${sanitize(song?.title!)}.mp3`;

    const progressTitle = song.title;
    const video = ytdlFor(this.options.cookies).download(song.id, {
      quality: this.options.AudioQuality || Quality.HighestAudio,
      // Audio alone first; a file with video too only if no client offers that.
      filter: [{ hasAudio: true, hasVideo: false }, { hasAudio: true }],
      onProgress: ({ downloaded, total }) => {
        if (!process.stdout.isTTY) return;
        readline.cursorTo(process.stdout, 0);
        const pct = total ? Math.floor((downloaded / total) * 100) : undefined;
        process.stdout.write(
          `${progressTitle} ${pct === undefined ? `${downloaded} bytes` : `${pct}%`} downloaded`
        );
        if (pct === 100) process.stdout.write("\n");
      },
    });

    const chanel = (song?.channel || "Unknown")
      .replace(/vevo/i, "")
      .replace(/Official YouTube Channel/i, "");

    const file = await this.download({
      artist: chanel,
      audioBitRate: this.options.audioBitRate || "160",
      path: filename!,
      title: sanitize(song.title.replace(":", "-")),
      video: video,
      timeout: this.options.timeout || 60000,
    });

    if (this.options.cover) {
      await this.addPictureToMP3({
        mp3FilePath: file,
        outputFilePath: filename!,
        pictureFilePath: song.resizedThumbnail,
      });
    }
    if (!this.options.path) {
      const buffer = readFileSync(file);
      unlinkSync(file);
      return {
        Buffer: buffer,
        title: song.title,
        artist: chanel,
        thumbnail: song.thumbnail,
      };
    }

    return {
      file,
      title: song.title,
      artist: chanel,
      thumbnail: song.thumbnail,
    };
  }

  private async processImage(picture: string) {
    const pictureImage = await Jimp.read(picture);

    const squareSize =
      Math.min(pictureImage.getWidth(), pictureImage.getHeight()) / 1.35;
    const x = (pictureImage.getWidth() - squareSize) / 2;
    const y = (pictureImage.getHeight() - squareSize) / 2;
    pictureImage.crop(x, y, squareSize, squareSize);

    const processedPicturePath = `${tmpdir}/thumb-${randomId()}.jpg`;
    await pictureImage.writeAsync(processedPicturePath);

    return {
      processedPicturePath,
      delete: () => {
        unlinkSync(processedPicturePath);
      },
    };
  }

  private async addPictureToMP3({
    mp3FilePath,
    pictureFilePath,
    outputFilePath,
  }: {
    mp3FilePath: string;
    pictureFilePath: string;
    outputFilePath: string;
  }) {
    try {
      let thumbnail = await this.processImage(pictureFilePath);

      let newFileName = mp3FilePath + Date.now() + ".bak";
      renameSync(mp3FilePath, newFileName);
      return new Promise((resolve, reject) => {
        Ffmpeg()
          .input(newFileName)
          .input(thumbnail.processedPicturePath)
          .outputOptions(
            "-map",
            "0",
            "-map",
            "1",
            "-c",
            "copy",
            "-id3v2_version",
            "3",
            "-metadata",
            'comment="Cover (front)"'
          )
          .output(outputFilePath)
          .on("end", () => {
            //console.log('Picture added successfully!')
            // Eliminar el archivo de imagen procesada
            thumbnail.delete();
            unlinkSync(newFileName);
            resolve(mp3FilePath);
          })
          .on("error", (err) => {
            console.error("Error adding picture:", err);
            thumbnail.delete();
            renameSync(newFileName, mp3FilePath);
            reject(err);
          })
          .run();
      });
    } catch (error) {
      console.error("Error processing picture:", error);
    }
  }

  private async download({
    audioBitRate,
    path,
    title,
    artist,
    video,
    timeout = 60000,
  }: {
    audioBitRate: string;
    artist: string;
    video: Readable;
    path: string;
    title: string;
    timeout: number;
  }): Promise<string> {
    return new Promise((resolve, reject) => {
      if (!artist) {
        artist = "Unknown";
        if (title.indexOf("-") > -1) {
          let temp = title.split("-");
          if (temp.length >= 2) {
            artist = temp[0].trim();
            title = temp[1].trim();
          }
        } else {
          title = title;
        }
      }

      const outputOptions = [
        "-id3v2_version",
        "4",
        "-metadata",
        `title=${title}`,
        "-metadata",
        `artist=${artist}`,
      ];

      // `timeout` is how long the download may go without receiving bytes before it gives up.
      let stall: NodeJS.Timeout | undefined;
      const armStall = () => {
        clearTimeout(stall);
        stall = setTimeout(
          () => video.destroy(new Error(`Download stalled for ${timeout} ms`)),
          timeout
        );
      };
      const finish = (error?: Error) => {
        clearTimeout(stall);
        error ? reject(error) : resolve(path);
      };

      video.on("data", armStall);
      video.on("error", (err) => finish(err));
      armStall();

      Ffmpeg({ source: video })
        .audioBitrate(audioBitRate)
        .outputOptions(...outputOptions)
        .toFormat("mp3")
        .audioCodec("libmp3lame")
        .save(path)
        .on("end", () => finish())
        .on("error", (err) => {
          video.destroy();
          finish(err);
        });
    });
  }
}

export default YoutubeMp3;
