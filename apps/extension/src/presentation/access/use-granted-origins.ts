import { Option } from "@lambe/kernel/option";
import { useEffect, useState } from "react";
import { useOptions } from "../shell/options-page/options-context";

export function useGrantedOrigins(): Option<string[]> {
  const { reads } = useOptions();
  const [granted, setGranted] = useState(Option.none<string[]>());

  useEffect(() => {
    const refresh = (): void => {
      void reads.grantedOrigins().then((origins) => setGranted(Option.some(origins)));
    };

    refresh();

    return reads.onGrantsChanged(refresh);
  }, [reads]);

  return granted;
}
