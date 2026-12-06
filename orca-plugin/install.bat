@echo off
chcp 65001 >nul
title Snapmaker Orca WebView 侧栏集成插件 - 安装
powershell.exe -NoProfile -ExecutionPolicy Bypass -File "%~dp0install.ps1"
if errorlevel 1 pause
