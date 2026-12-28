import type { Option } from "@lambe/kernel/option";
import type { WatchedVideo } from "../../domain/playback/watched-video";

export interface WatchedVideoSource {
  current(): Option<WatchedVideo>;
}
