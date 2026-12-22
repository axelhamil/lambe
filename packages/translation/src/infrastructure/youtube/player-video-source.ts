import { Option } from "@lambe/kernel/option";
import { z } from "zod";
import type { WatchedVideoSource } from "../../application/ports/watched-video-source";
import { ChannelId } from "../../domain/caption/value-objects/channel-id.vo";
import { VideoId } from "../../domain/caption/value-objects/video-id.vo";
import type { WatchedVideo } from "../../domain/caption/watched-video";
import { LanguageCode } from "../../domain/language/value-objects/language-code.vo";
import { askPlayer } from "./ask-player";
import { VIDEO_ANSWER_EVENT, VIDEO_QUESTION_EVENT } from "./player-video-relay";

const GENERATED = "asr";

const ORIGINAL_AUDIO = /^(.+)\.4$/;

const tracksSchema = z.object({
  captionTracks: z
    .array(z.object({ languageCode: z.string(), kind: z.string().optional() }))
    .default([]),
  audioTracks: z.array(z.object({ audioTrackId: z.string().optional() })).default([]),
});

const playerSchema = z.object({
  videoDetails: z.object({
    videoId: z.string(),
    channelId: z.string().default(""),
    author: z.string().default(""),
    title: z.string().default(""),
    shortDescription: z.string().default(""),
    isLive: z.boolean().default(false),
  }),
  captions: z.object({ playerCaptionsTracklistRenderer: tracksSchema.optional() }).optional(),
});

type Tracks = z.output<typeof tracksSchema>;

type Player = z.output<typeof playerSchema>;

function playerFrom(answer: unknown): Option<Player> {
  if (typeof answer !== "string") return Option.none();

  try {
    return Option.fromNullable(playerSchema.safeParse(JSON.parse(answer)).data);
  } catch {
    return Option.none();
  }
}

function originalCodesOf({ captionTracks, audioTracks }: Tracks): string[] {
  if (captionTracks.length === 0) return [];

  const generated = captionTracks.filter((track) => track.kind === GENERATED);

  if (generated.length > 0) return generated.map((track) => track.languageCode);

  const spoken = audioTracks.flatMap(
    ({ audioTrackId }) => ORIGINAL_AUDIO.exec(audioTrackId ?? "")?.[1] ?? [],
  );

  return spoken.length > 0 ? spoken : captionTracks.map((track) => track.languageCode);
}

function videoOf({ videoDetails, captions }: Player): Option<WatchedVideo> {
  const id = VideoId.create(videoDetails.videoId);

  if (id.isFailure) return Option.none();

  const channelId = ChannelId.create(videoDetails.channelId);
  const tracks = captions?.playerCaptionsTracklistRenderer;
  const codes = tracks === undefined ? [] : originalCodesOf(tracks);

  return Option.some({
    id: id.getValue(),
    channel: channelId.isSuccess
      ? Option.some({ id: channelId.getValue(), name: videoDetails.author })
      : Option.none(),
    title: videoDetails.title,
    author: videoDetails.author,
    description: videoDetails.shortDescription,
    live: videoDetails.isLive,
    originalLanguages: codes
      .map((code) => LanguageCode.create(code))
      .flatMap((code) => (code.isSuccess ? [code.getValue()] : [])),
  });
}

export class PlayerVideoSource implements WatchedVideoSource {
  public constructor(private readonly doc: Document) {}

  public current(): Option<WatchedVideo> {
    const answer = askPlayer(this.doc, {
      question: VIDEO_QUESTION_EVENT,
      answer: VIDEO_ANSWER_EVENT,
    });

    return playerFrom(answer).flatMap(videoOf);
  }
}
