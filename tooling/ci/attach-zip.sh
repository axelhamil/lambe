#!/usr/bin/env bash
set -euo pipefail

zip="$1"
name="$(basename "$zip")"
marker="## Install"

gh release upload "$TAG_NAME" "$zip" --clobber --repo "$GITHUB_REPOSITORY"

notes="$(gh release view "$TAG_NAME" --repo "$GITHUB_REPOSITORY" --json body --jq .body)"

if grep -qxF "$marker" <<< "$notes"; then
  exit 0
fi

gh release edit "$TAG_NAME" --repo "$GITHUB_REPOSITORY" --notes-file - <<NOTES
$notes

$marker

1. Download [$name](https://github.com/$GITHUB_REPOSITORY/releases/download/$TAG_NAME/$name) and unzip it in a folder you will keep.
2. Open \`chrome://extensions\`, turn on **Developer mode**, click **Load unpacked** and pick that folder.

To update, replace the contents of the folder, then click the reload icon of Lambë in \`chrome://extensions\`. The [README](https://github.com/$GITHUB_REPOSITORY#install) covers the rest.
NOTES
