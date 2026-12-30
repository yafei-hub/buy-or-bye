@echo off
chcp 65001 >nul
cd /d "%~dp0"
title Buy or Bye - 临时公网分享

where ssh >nul 2>nul
if errorlevel 1 (
  echo 没有找到系统自带的 ssh 客户端，无法生成公网链接。
  echo 请在 Windows“设置 - 系统 - 可选功能”中安装 OpenSSH 客户端后重试。
  pause
  exit /b 1
)

echo 请先双击 start.bat 启动网站（http://localhost:3000），并保持它在另一个窗口运行。
echo.
echo 正在通过 localhost.run 生成临时公网链接，几秒后会出现一个
echo    https://xxxxxxxx.app.lhr.life
echo 的网址，把它发给别人即可访问（手机、电脑都能打开）。
echo 注意：关闭本窗口或重启电脑后链接会失效，再次运行本脚本会得到新链接。
echo.
ssh -o StrictHostKeyChecking=accept-new -o ServerAliveInterval=30 -o ExitOnForwardFailure=yes -R 80:localhost:3000 nokey@localhost.run
pause
