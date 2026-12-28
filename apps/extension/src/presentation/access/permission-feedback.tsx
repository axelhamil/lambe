import { Option } from "@lambe/kernel/option";
import { InfoIcon, ShieldAlertIcon } from "lucide-react";
import { useState } from "react";
import { t } from "../shell/i18n/t";
import { toastResult } from "../shell/options-page/saved-toast";
import { Alert, AlertDescription } from "../shell/ui/components/alert";
import { Button } from "../shell/ui/components/button";
import {
  Item,
  ItemActions,
  ItemContent,
  ItemDescription,
  ItemMedia,
  ItemTitle,
} from "../shell/ui/components/item";
import { type Change, changeNoticeOf } from "./permission-notice";

export interface PermissionMissingProps {
  site?: string;
  onRegrant(): void;
}

export interface ChangeNoticeProps {
  notice: Option<string>;
}

export function useChangeFeedback() {
  const [notice, setNotice] = useState(Option.none<string>());

  const follow = (
    change: Promise<Change>,
    success: string | Promise<string> = t("options.shell.saved"),
  ): void => {
    void Promise.all([change, success]).then(([result, message]) => {
      setNotice(changeNoticeOf(result));

      toastResult(result, message);
    });
  };

  return { notice, follow };
}

export function PermissionMissing({ site, onRegrant }: PermissionMissingProps) {
  const regrant = t("options.sites.regrant");

  return (
    <Item variant="muted" size="sm" data-permission="missing">
      <ItemMedia>
        <ShieldAlertIcon />
      </ItemMedia>
      <ItemContent>
        <ItemTitle>{t("options.sites.permissionMissing")}</ItemTitle>
        {site === undefined && (
          <ItemDescription className="line-clamp-none">
            {t("options.sites.permissionMissingBody")}
          </ItemDescription>
        )}
      </ItemContent>
      <ItemActions>
        <Button
          size="sm"
          variant="outline"
          aria-label={site && `${regrant}, ${site}`}
          onClick={onRegrant}
        >
          {regrant}
        </Button>
      </ItemActions>
    </Item>
  );
}

export function ChangeNotice({ notice }: ChangeNoticeProps) {
  if (notice.isNone()) return null;

  return (
    <Alert role="status">
      <InfoIcon />
      <AlertDescription>{notice.unwrap()}</AlertDescription>
    </Alert>
  );
}
