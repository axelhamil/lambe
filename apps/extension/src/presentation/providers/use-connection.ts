import type { ServerDraft } from "@lambe/providers/domain/server";
import { useEffect, useRef, useState } from "react";
import { useOptions } from "../shell/options-page/options-context";
import { type ConnectionView, connectionViewOf } from "./connection-view";

export interface ConnectionState {
  view: ConnectionView | undefined;
  testing: boolean;
  test(draft: ServerDraft): void;
  lookUp(draft: ServerDraft): void;
  forget(): void;
}

export function useConnection(): ConnectionState {
  const { actions, host } = useOptions();
  const [view, setView] = useState<ConnectionView>();
  const [testing, setTesting] = useState(false);
  const repliesCheck = useRef(new AbortController());

  useEffect(() => () => repliesCheck.current.abort(), []);

  const checkReplies = async (draft: ServerDraft, connected: ConnectionView): Promise<void> => {
    if (connected.kind !== "ok" || !connected.modelInstalled || draft.kind !== "ollama") return;

    const checking: ConnectionView = { ...connected, replies: "checking" };

    setView(checking);

    const mode = await actions.checkReplyMode.execute(draft, repliesCheck.current.signal);

    setView((current) => {
      if (current !== checking) return current;

      return mode === "one-by-one" ? { ...connected, replies: "oneByOne" } : connected;
    });
  };

  const test = (draft: ServerDraft): void => {
    repliesCheck.current.abort();
    repliesCheck.current = new AbortController();
    setTesting(true);
    void actions.testConnection
      .execute(draft)
      .finally(() => setTesting(false))
      .then((tested) => {
        const shown = connectionViewOf(tested, host.origin());

        setView(shown);

        return checkReplies(draft, shown);
      });
  };

  const lookUp = (draft: ServerDraft): void => {
    if (view !== undefined || testing) return;

    void actions.lookUpModels.execute(draft).then((found) => {
      const shown = found.map((listed) => connectionViewOf(listed, host.origin())).toUndefined();

      setView((current) => current ?? shown);
    });
  };

  return { view, testing, test, lookUp, forget: () => setView(undefined) };
}
