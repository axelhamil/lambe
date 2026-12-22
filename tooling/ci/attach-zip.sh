#!/usr/bin/env bash
set -euo pipefail

zip="$1"
name="$(basename "$zip")"
marker="## Install"

add_install_steps() {
  local notes
  notes="$(gh release view "$TAG_NAME" --repo "$GITHUB_REPOSITORY" --json body --jq .body)"

  if grep -qxF "$marker" <<< "$notes"; then
    return
  fi

  gh release edit "$TAG_NAME" --repo "$GITHUB_REPOSITORY" --notes-file - <<NOTES
$notes

$marker

1. Download [$name](https://github.com/$GITHUB_REPOSITORY/releases/download/$TAG_NAME/$name) and unzip it in a folder you will keep.
2. Open \`chrome://extensions\`, turn on **Developer mode**, click **Load unpacked** and pick that folder.

To update, replace the contents of the folder, then click the reload icon of Lambë in \`chrome://extensions\`. The [README](https://github.com/$GITHUB_REPOSITORY#install) covers the rest.
NOTES
}

mark_as_latest() {
  local newest
  newest="$(gh release list --repo "$GITHUB_REPOSITORY" --limit 100 --json tagName --jq '.[].tagName' | sort -V | tail -n 1)"

  if [ "$TAG_NAME" = "$newest" ]; then
    gh release edit "$TAG_NAME" --repo "$GITHUB_REPOSITORY" --prerelease=false --latest
  else
    gh release edit "$TAG_NAME" --repo "$GITHUB_REPOSITORY" --prerelease=false
  fi
}

gh release upload "$TAG_NAME" "$zip" --clobber --repo "$GITHUB_REPOSITORY"
add_install_steps
mark_as_latest
