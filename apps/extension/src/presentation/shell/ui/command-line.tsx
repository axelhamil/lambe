import { CheckIcon, CopyIcon } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { copyText } from "../../../infrastructure/dom/copy-text";
import type { UiText } from "../i18n/ui-text";
import { Announcement } from "../panels/announcement";
import { FieldDescription } from "./components/field";
import {
  InputGroup,
  InputGroupAddon,
  InputGroupButton,
  InputGroupInput,
} from "./components/input-group";

export interface CommandLineProps {
  command: string;
  text: UiText;
}

const COPIED_MS = 2000;

export function CommandLine({ command, text }: CommandLineProps) {
  const field = useRef<HTMLInputElement>(null);
  const [outcome, setOutcome] = useState<"copied" | "refused">();
  const copied = outcome === "copied";
  const label = text.translate(copied ? "card.copied" : "common.copy");

  useEffect(() => {
    if (!copied) return;

    const timer = window.setTimeout(() => setOutcome(undefined), COPIED_MS);

    return () => window.clearTimeout(timer);
  }, [copied]);

  const copy = async (): Promise<void> => {
    const done = await copyText(command);

    setOutcome(done ? "copied" : "refused");

    if (!done) field.current?.select();
  };

  return (
    <div className="grid gap-1.5">
      <InputGroup>
        <InputGroupInput
          ref={field}
          readOnly
          className="text-sm"
          value={command}
          aria-label={text.translate("options.provider.command")}
        />
        <InputGroupAddon align="inline-end">
          <InputGroupButton
            size="icon-xs"
            aria-label={label}
            title={label}
            onClick={() => void copy()}
          >
            {copied ? <CheckIcon /> : <CopyIcon />}
          </InputGroupButton>
        </InputGroupAddon>
      </InputGroup>
      {copied && <Announcement message={label} />}
      {outcome === "refused" && (
        <FieldDescription role="alert">{text.translate("card.copyFailed")}</FieldDescription>
      )}
    </div>
  );
}
