#!/usr/bin/env bash
# Linux x64, using the official open-source binary without a service account.
set -euo pipefail
work=$(mktemp -d)
trap 'rm -rf -- "$work"' EXIT
version=8.30.1
curl --fail --silent --show-error --location --proto '=https' --proto-redir '=https' \
  "https://github.com/gitleaks/gitleaks/releases/download/v$version/gitleaks_${version}_linux_x64.tar.gz" \
  -o "$work/tool.tar.gz"
echo "551f6fc83ea457d62a0d98237cbad105af8d557003051f41f3e7ca7b3f2470eb  $work/tool.tar.gz" | sha256sum -c -
tar -xzf "$work/tool.tar.gz" -C "$work" gitleaks
# Export only the index. This includes staged files and excludes .git, dependencies and private scratch data.
git checkout-index --all --prefix="$work/index/"
"$work/gitleaks" dir "$work/index" --no-banner --redact=100
if [[ -n ${BASE_SHA:-} && ! $BASE_SHA =~ ^0+$ ]]; then
  [[ $BASE_SHA =~ ^[0-9a-f]{40}$ ]] || exit 2
  git cat-file -e "$BASE_SHA^{commit}"
  "$work/gitleaks" git --redact=100 --no-banner --log-opts="$BASE_SHA..HEAD" .
fi
