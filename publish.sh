#!/usr/bin/env bash
# 一键发布到 GitHub：初始化仓库 -> 提交 -> 创建远端 -> 推送
set -e
OWNER="LvienOeria"
OWNER_LC="lvienoeria"   # Pages 域名用小写（兼容 macOS 自带 bash 3.2）
REPO="embercore"
VIS="public"

cd "$(dirname "$0")"
echo "==> 目录：$(pwd)"

if [ ! -d .git ]; then
  git init -b main
  echo "==> 已初始化 git 仓库"
else
  git symbolic-ref -q HEAD >/dev/null || git checkout -b main
fi

git add -A
if git diff --cached --quiet 2>/dev/null; then
  echo "==> 没有新变更需要提交"
else
  git commit -m "feat: 烬芯回廊 EMBERCORE — 网页版像素 roguelike

三张地图、三个多阶段 Boss、16 枚可替换技能芯核、42 件遗物、
10 种元素反应。全部美术与音效程序化生成，零外部素材、零依赖。"
  echo "==> 已提交"
fi

if command -v gh >/dev/null 2>&1; then
  echo "==> 检测到 gh CLI，自动创建远端仓库并推送"
  gh auth status >/dev/null 2>&1 || gh auth login
  if gh repo view "$OWNER/$REPO" >/dev/null 2>&1; then
    echo "==> 远端仓库已存在，直接推送"
    git remote get-url origin >/dev/null 2>&1 || git remote add origin "https://github.com/$OWNER/$REPO.git"
    git push -u origin main
  else
    gh repo create "$OWNER/$REPO" --"$VIS" --source=. --remote=origin --push \
      --description "网页版 2D 像素 Roguelike：元素共鸣 · 芯核替换 · 三重回廊。全部美术与音效程序化生成，零依赖。"
  fi
  echo "==> 开启 GitHub Pages（Actions 部署）"
  gh api -X POST "repos/$OWNER/$REPO/pages" -f "build_type=workflow" >/dev/null 2>&1 \
    || gh api -X PUT "repos/$OWNER/$REPO/pages" -f "build_type=workflow" >/dev/null 2>&1 \
    || echo "    （Pages 可能已开启，或需要到 Settings → Pages 手动把 Source 设为 GitHub Actions）"
  echo ""
  echo "✅ 完成！"
  echo "   仓库：https://github.com/$OWNER/$REPO"
  echo "   试玩：https://$OWNER_LC.github.io/$REPO/  （Actions 跑完后生效，约 1 分钟）"
else
  cat <<'TIP'

未检测到 gh CLI。两种办法：

【A】装一下 gh（推荐，之后一条命令搞定）
    brew install gh && gh auth login
    然后重新运行： bash publish.sh

【B】手动建仓库再推送
    1. 打开 https://github.com/new
       Repository name 填 embercore，选 Public，
       不要勾选 Add a README / .gitignore / license（本地已经有了）
    2. 回到终端执行：
TIP
  echo "       git remote add origin https://github.com/$OWNER/$REPO.git"
  echo "       git push -u origin main"
  cat <<'TIP'
    3. 到 Settings → Pages，把 Source 设为 "GitHub Actions"
       之后 https://lvienoeria.github.io/embercore/ 就能在线试玩

TIP
fi
