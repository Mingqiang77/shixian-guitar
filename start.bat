@echo off
chcp 65001 >nul
cd /d "%~dp0"
title 拾弦 · 零基础吉他课

where node >nul 2>nul
if errorlevel 1 (
  echo.
  echo  没有找到 Node.js，所以麦克风调音器暂时无法使用。
  echo.
  echo  你仍然可以直接双击 index.html 浏览全部课程、
  echo  使用节拍器、和弦库和七天计划。
  echo.
  echo  如果想使用麦克风调音，请安装 Node.js 后再双击本文件。
  echo  下载地址：https://nodejs.org/
  echo.
  pause
  exit /b 1
)

node server.js
if errorlevel 1 (
  echo.
  echo  网站已停止。
  echo  如果刚才不是主动关闭，请把上面的提示截图或复制下来。
  echo.
  pause
)
