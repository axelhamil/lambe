import { answerVideoQuestions } from "@lambe/captions/infrastructure/youtube/player/player-video-relay";
import { installTimedtextHook } from "@lambe/captions/infrastructure/youtube/timedtext/timedtext-hook";
import { createTimedtextRelay } from "@lambe/captions/infrastructure/youtube/timedtext/timedtext-relay";
import { defineContentScript } from "wxt/utils/define-content-script";

export default defineContentScript({
  registration: "runtime",
  runAt: "document_start",
  world: "MAIN",
  main() {
    installTimedtextHook(window, createTimedtextRelay(document).publish);
    answerVideoQuestions(document);
  },
});
