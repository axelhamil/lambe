import type { Option } from "@lambe/kernel/option";
import type { LanguageCode } from "@lambe/translation/domain/language/value-objects/language-code.vo";
import type { VideoId } from "../sentence/value-objects/video-id.vo";
import type { ChannelId } from "./value-objects/channel-id.vo";

export interface VideoChannel {
  id: ChannelId;
  name: string;
}

export interface WatchedVideo {
  id: VideoId;
  channel: Option<VideoChannel>;
  title: string;
  author: string;
  description: string;
  live: boolean;
  originalLanguages: LanguageCode[];
}

export function needsTranslation(video: WatchedVideo, target: LanguageCode): boolean {
  return (
    !video.live &&
    video.originalLanguages.length > 0 &&
    !video.originalLanguages.some((language) => language.sharesPrimarySubtagWith(target))
  );
}
