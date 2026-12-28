import { CheckIcon, CopyIcon } from "lucide-react";
import { useRef, useState } from "react";
import type { UiText } from "../../shell/i18n/ui-text";
import { Announcement } from "../../shell/panels/announcement";
import {
  InputGroup,
  InputGroupAddon,
  InputGroupButton,
  InputGroupInput,
} from "../../shell/ui/components/input-group";

export interface PullCommandProps {
  model: string;
  text: UiText;
  copy(text: string): Promise<boolean>;
}

export function PullCommand({ model, text, copy }: PullCommandProps) {
  const field = useRef<HTMLInputElement>(null);
  const [feedback, setFeedback] = useState<"card.copied" | "card.copyFailed">();
  const command = `ollama pull ${model}`;
  const copied = feedback === "card.copied";
  const label = text.translate(copied ? "card.copied" : "common.copy");

  const copyCommand = async (): Promise<void> => {
    const done = await copy(command);

    setFeedback(done ? "card.copied" : "card.copyFailed");

    if (!done) field.current?.select();
  };

  return (
    <>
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
            onClick={() => void copyCommand()}
          >
            {copied ? <CheckIcon /> : <CopyIcon />}
          </InputGroupButton>
        </InputGroupAddon>
      </InputGroup>
      {feedback !== undefined && <Announcement message={text.translate(feedback)} />}
    </>
  );
}
