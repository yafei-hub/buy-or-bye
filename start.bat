@echo off
chcp 65001 >nul
cd /d "%~dp0"
title Buy or Bye - 脑内董事会

where node >nul 2>nul
if errorlevel 1 (
  echo 没有检测到 Node.js，请先安装 Node.js（22 或更高版本）：https://nodejs.org/
  pause
  exit /b 1
)

if not exist node_modules (
  echo 首次运行，正在安装依赖，大约需要 2-3 分钟，请耐心等待...
  call npm install --no-audit --no-fund
  if errorlevel 1 (
    echo 依赖安装失败，请检查网络后重试。
    pause
    exit /b 1
  )
)

echo 正在构建网站（大约 30-60 秒，请勿关闭窗口）...
call npm run build
if errorlevel 1 (
  echo 构建失败，请把上面的红色报错信息截图发给开发者。
  pause
  exit /b 1
)

echo.
echo 网站已就绪：http://localhost:3000
echo 使用期间请不要关闭本窗口；关闭窗口或按 Ctrl+C 即停止网站。
echo.
start "" http://localhost:3000
call npm run start
pause
