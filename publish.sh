#!/usr/bin/env bash
# 烬芯回廊 EMBERCORE —— 一键发布到 GitHub
# 用法：cd /Users/chx/Games/embercore && bash publish.sh
set -e
OWNER="LvienOeria"
OWNER_LC="lvienoeria"     # Pages 域名用小写（兼容 macOS 自带 bash 3.2）
REPO="embercore"
VIS="public"

cd "$(dirname "$0")"
echo "==> 目录：$(pwd)"

# 清理预置仓库时残留的锁文件与临时对象（沙箱无删除权限，留到这里清）
find .git -name '*.lock' -delete 2>/dev/null || true
find .git/objects -name 'tmp_obj_*' -delete 2>/dev/null || true

if [ ! -d .git ]; then
  git init -b main
  git config user.name "$OWNER"
  git config user.email "${OWNER_LC}@users.noreply.github.com"
  echo "==> 已初始化 git 仓库"
fi

git add -A
if git diff --cached --quiet 2>/dev/null; then
  echo "==> 工作区无新变更（已有提交：$(git log --oneline -1))"
else
  git commit -m "chore: 更新" && echo "==> 已提交新变更"
fi

echo "==> 当前提交：$(git log --oneline -1)"
echo "==> 文件数：$(git ls-files | wc -l | tr -d ' ')"
echo ""

if command -v gh >/dev/null 2>&1; then
  echo "==> 检测到 gh CLI"
  gh auth status >/dev/null 2>&1 || gh auth login
  if gh repo view "$OWNER/$REPO" >/dev/null 2>&1; then
    echo "==> 远端仓库已存在，直接推送"
    git remote get-url origin >/dev/null 2>&1 || git remote add origin "https://github.com/$OWNER/$REPO.git"
    git push -u origin main
  else
    echo "==> 创建远端仓库并推送"
    gh repo create "$OWNER/$REPO" --"$VIS" --source=. --remote=origin --push \
      --description "网页版 2D 像素 Roguelike：元素共鸣 · 芯核替换 · 三重回廊。全部美术与音效程序化生成，零依赖。"
  fi
  echo "==> 开启 GitHub Pages（用 Actions 部署）"
  gh api -X POST "repos/$OWNER/$REPO/pages" -f "build_type=workflow" >/dev/null 2>&1 \
    || gh api -X PUT "repos/$OWNER/$REPO/pages" -f "build_type=workflow" >/dev/null 2>&1 \
    || echo "    （若失败：到 Settings → Pages 把 Source 手动设为 GitHub Actions）"
  echo ""
  echo "✅ 完成！"
  echo "   仓库：https://github.com/$OWNER/$REPO"
  echo "   试玩：https://$OWNER_LC.github.io/$REPO/   （Actions 跑完约 1 分钟后生效）"
else
  echo "未检测到 gh CLI，两种办法："
  echo ""
  echo "【A】装 gh（推荐，之后一条命令搞定）"
  echo "     brew install gh && gh auth login"
  echo "     然后重新运行：bash publish.sh"
  echo ""
  echo "【B】手动建仓库再推送"
  echo "     1. 打开 https://github.com/new"
  echo "        Repository name 填 $REPO，选 Public，"
  echo "        不要勾选 Add a README / .gitignore / license（本地已经有了）"
  echo "     2. 回到终端执行："
  echo "        git remote add origin https://github.com/$OWNER/$REPO.git"
  echo "        git push -u origin main"
  echo "     3. Settings → Pages，Source 选 \"GitHub Actions\""
  echo "        之后 https://$OWNER_LC.github.io/$REPO/ 即可在线试玩"
fi
