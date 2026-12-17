#!/usr/bin/env bash
# 沙箱历史残留清理（部署专用）：删除 src/app/api 下所有不在本地白名单的 route.ts
# 背景：发布沙箱做增量同步——本地上传了更新文件但不会删除远端已删除的旧文件，
#       旧 route.ts 会引用已下线的函数导致 next build 编译失败。
# 用法：在部署 installCmd 开头执行 `bash scripts/stale-cleanup.sh`
set -u
cd "$(dirname "$0")/.." || exit 1
cd src/app/api || exit 1

WHITELIST=$(cat <<'EOF'
auth/login/route.ts
auth/logout/route.ts
auth/register/route.ts
cron/tick/route.ts
dev/tick/route.ts
loan/route.ts
replays/[id]/route.ts
replays/route.ts
run/assets/route.ts
run/auction/route.ts
run/box/route.ts
run/cards/route.ts
run/castskill/route.ts
run/flip/route.ts
run/loan/route.ts
run/next/route.ts
run/revive/route.ts
run/route.ts
run/spindoctor/route.ts
run/splurge/inquiry/route.ts
run/splurge/route.ts
run/start/route.ts
run/summary/route.ts
trade/route.ts
EOF
)

removed=0
for f in $(find . -type f -name "route.ts" | sed 's|^\./||'); do
  if ! printf '%s\n' "$WHITELIST" | grep -Fqx "$f"; then
    echo "[stale-cleanup] remove stale: $f"
    rm -f "$f"
    removed=$((removed + 1))
    d=$(dirname "$f")
    while [ "$d" != "." ] && [ "$d" != "/" ]; do
      rmdir "$d" 2>/dev/null || break
      d=$(dirname "$d")
    done
  fi
done
echo "[stale-cleanup] done, removed $removed stale route file(s)"
