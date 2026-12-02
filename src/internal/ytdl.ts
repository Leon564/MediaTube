import { Client, Ytdl } from "@distube/ytdl-core";
import { Cookies } from "../interfaces/types";

/**
 * A cookie export (`[{ name, value }]`, as the browser extensions save it) or a ready `Cookie` header,
 * turned into the header string @distube/ytdl-core v5 takes.
 */
export function cookieHeader(cookies?: Cookies): string | undefined {
  if (!cookies) return undefined;
  if (typeof cookies === "string") return cookies.trim() || undefined;
  const header = cookies
    .filter((c) => c && c.name && c.value !== undefined)
    .map((c) => `${c.name}=${c.value}`)
    .join("; ");
  return header || undefined;
}

const instances = new Map<string, Ytdl>();

/**
 * One `Ytdl` per cookie and purpose, reused across downloads so the player and PO tokens stay cached.
 * `muxed` asks the clients that still serve files with audio and video together.
 */
export function ytdlFor(cookies: Cookies | undefined, muxed = false): Ytdl {
  const cookie = cookieHeader(cookies);
  const key = `${muxed ? "muxed" : "default"}|${cookie ?? ""}`;
  let yt = instances.get(key);
  if (!yt) {
    yt = new Ytdl({
      ...(cookie ? { cookie } : {}),
      ...(muxed ? { clients: [Client.WebEmbedded, Client.Tv] } : {}),
    });
    instances.set(key, yt);
  }
  return yt;
}
