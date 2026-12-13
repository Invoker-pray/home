#!/usr/bin/env bash

set -euo pipefail

cd "$(dirname "${BASH_SOURCE[0]}")"

BRANCH="$(git branch --show-current)"
if [[ -z "$BRANCH" ]]; then
  echo "错误：当前不在 Git 分支上，无法推送。" >&2
  exit 1
fi

REMOTE_URL="$(git remote get-url origin 2>/dev/null || true)"
EXPECTED_REMOTE_URL="git@github.com:Invoker-pray/home.git"

echo "=== 0. 检查 Home GitHub 仓库 ==="
if [[ "$REMOTE_URL" != "$EXPECTED_REMOTE_URL" ]]; then
  echo "错误：Home 仓库地址不正确。预期：$EXPECTED_REMOTE_URL；当前：${REMOTE_URL:-未配置}" >&2
  exit 1
fi
echo "验证 Home 仓库：$REMOTE_URL"
git ls-remote "$REMOTE_URL" HEAD >/dev/null
echo "Home 仓库地址正确且当前凭据可访问。"

echo
echo "=== 1. 提交并推送到 GitHub ==="
git add -A
if ! git diff --cached --quiet; then
  git commit -m "Update home site $(date '+%Y-%m-%d %H:%M:%S')"
else
  echo "没有待提交的文件变更。"
fi
git push -u origin "$BRANCH"

echo
echo "=== 2. 部署到 Cloudflare ==="
wrangler deploy

echo
echo "✅ 推送和部署完成： https://jiao.moe"
