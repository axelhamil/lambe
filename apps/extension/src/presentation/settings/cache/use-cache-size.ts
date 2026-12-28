import type { CacheSize } from "@lambe/batches/infrastructure/cache/storage-translation-cache";
import { Option } from "@lambe/kernel/option";
import { useEffect, useState } from "react";
import { useOptions } from "../../shell/options-page/options-context";

export interface CacheUsage {
  size: Option<CacheSize> | undefined;
  clear(): Promise<Option<CacheSize>>;
}

export function useCacheSize(): CacheUsage {
  const { actions, reads } = useOptions();
  const [size, setSize] = useState<Option<CacheSize> | undefined>(undefined);

  useEffect(() => {
    void readSize(reads.cacheSize).then(setSize);
  }, [reads]);

  const clear = async (): Promise<Option<CacheSize>> => {
    await actions.clearTranslationCache
      .execute()
      .catch((cause: unknown) =>
        console.warn("Lambë could not clear the translation cache.", cause),
      );

    const left = await readSize(reads.cacheSize);

    setSize(left);

    return left;
  };

  return { size, clear };
}

async function readSize(cacheSize: () => Promise<CacheSize>): Promise<Option<CacheSize>> {
  try {
    return Option.some(await cacheSize());
  } catch (cause) {
    console.warn("Lambë could not read the translation cache size.", cause);

    return Option.none();
  }
}
