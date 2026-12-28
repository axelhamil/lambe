import type { PageView } from "@lambe/settings/domain/pages/page-view";
import type { SaveSetting } from "../../settings/ports/save-setting";
import type { PageRequests } from "../services/page-requests";

export class ChoosePageViewUseCase {
  public constructor(
    private readonly requests: PageRequests,
    private readonly save: SaveSetting,
  ) {}

  public execute(pageView: PageView): Promise<void> {
    return this.requests.withConsent(async () => {
      await this.save({ kind: "page-view", pageView });
      await this.requests.show();
    });
  }
}
