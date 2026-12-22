import { answerVideoQuestions } from "@lambe/translation/infrastructure/youtube/player-video-relay";
import { installTimedtextHook } from "@lambe/translation/infrastructure/youtube/timedtext-hook";
import { createTimedtextRelay } from "@lambe/translation/infrastructure/youtube/timedtext-relay";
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
