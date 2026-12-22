import { CheckIcon, CopyIcon } from "lucide-react";
import { useState } from "react";
import { t } from "../i18n/t";
import {
  InputGroup,
  InputGroupAddon,
  InputGroupButton,
  InputGroupInput,
} from "../ui/components/input-group";
import { Tipped } from "./tipped";

export interface CommandLineProps {
  text: string;
}

export function CommandLine({ text }: CommandLineProps) {
  const [copied, setCopied] = useState(false);
  const label = copied ? t("options.provider.copied") : t("common.copy");

  const copy = (): void => {
    void navigator.clipboard.writeText(text).then(() => setCopied(true));
  };

  return (
    <InputGroup>
      <InputGroupInput readOnly value={text} aria-label={t("options.provider.command")} />
      <InputGroupAddon align="inline-end">
        <Tipped tip={label}>
          <InputGroupButton size="icon-xs" aria-label={label} onClick={copy}>
            {copied ? <CheckIcon /> : <CopyIcon />}
          </InputGroupButton>
        </Tipped>
      </InputGroupAddon>
    </InputGroup>
  );
}
