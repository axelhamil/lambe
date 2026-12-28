import type { Option } from "@lambe/kernel/option";
import { useId } from "react";
import type { UiText } from "../../shell/i18n/ui-text";
import { FieldLabel } from "../../shell/ui/components/field";
import { Switch } from "../../shell/ui/components/switch";
import { LabeledRow } from "../../shell/ui/labeled-row";

export interface CaptionStartEvents {
  onStartAlways(on: boolean): void;
  onStartChannel(on: boolean): void;
}

export interface CaptionStartView {
  always: boolean;
  channel: Option<boolean>;
}

export interface CaptionStartRowProps extends CaptionStartEvents {
  view: CaptionStartView;
  text: UiText;
}

interface StartSwitchProps {
  label: string;
  checked: boolean;
  onChange(on: boolean): void;
}

function StartSwitch({ label, checked, onChange }: StartSwitchProps) {
  const id = useId();

  return (
    <div className="flex h-8 items-center gap-2">
      <Switch id={id} aria-label={label} checked={checked} onCheckedChange={onChange} />
      <FieldLabel htmlFor={id} className="font-normal">
        {label}
      </FieldLabel>
    </div>
  );
}

export function CaptionStartRow(props: CaptionStartRowProps) {
  const { view, text, onStartAlways, onStartChannel } = props;

  return (
    <LabeledRow label={text.translate("youtube.start.label")}>
      <div className="flex flex-wrap gap-x-4">
        {view.channel.isSome() && (
          <StartSwitch
            label={text.translate("youtube.start.channel")}
            checked={view.channel.unwrapOr(false)}
            onChange={onStartChannel}
          />
        )}
        <StartSwitch
          label={text.translate("youtube.start.always")}
          checked={view.always}
          onChange={onStartAlways}
        />
      </div>
    </LabeledRow>
  );
}
