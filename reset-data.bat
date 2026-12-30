@echo off
chcp 65001 >nul
cd /d "%~dp0"
title Buy or Bye - 重置演示数据

echo 本操作会把演示数据恢复到初始状态（配置版本回到 v1，测试期间的事件与改动会被清空）。
echo 请先关闭正在运行的 start.bat 窗口，然后再执行本操作。
echo.
choice /c YN /m "确定要重置数据吗"
if errorlevel 2 exit /b 0
call npm run seed
echo.
echo 完成。之后重新运行 start.bat 即可。
pause
