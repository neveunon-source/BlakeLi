#!/usr/bin/env bash
# 一键上线：构建 → 全部检查 → 提交推送 → 等 GitHub Pages 部署完
# 用法：dev/ship.sh "排好 3.x：一句话说明"   （第二行起可以写细节和署名，整段原样作为提交说明）
set -euo pipefail
cd "$(dirname "$0")/.."
[ -n "${1:-}" ] || { echo '缺提交说明：dev/ship.sh "排好 3.x：……"'; exit 1; }
python3 dev/build.py
node dev/test.js || { echo '✗ 检查没通过，没有上线'; exit 1; }
git add -A
git commit -q -m "$1"
git push -q origin main 2>&1 | grep -v 'moved\|new location\|^remote: *$' || true
H=$(git rev-parse HEAD)
for i in $(seq 1 40); do
  r=$(gh api "repos/neveunon-source/BlakeLi/commits/$H/check-runs" --jq '[.check_runs[]|.name+":"+.status+":"+(.conclusion//"")]|join(" ")' 2>/dev/null || true)
  case "$r" in
    *deploy:completed:success*) echo "✓ 已上线 ${H:0:7}  $(sed -n "s/^const C = '\(.*\)';/\1/p" sw.js)"; exit 0;;
    *failure*|*cancelled*) echo "✗ 部署失败：$r"; exit 1;;
  esac
  sleep 5
done
echo "✗ 等了 200 秒还没部署完：$r"; exit 1
