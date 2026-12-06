@echo off
chcp 65001 >nul
title Snapmaker Orca WebView 侧栏集成插件 - 卸载
powershell.exe -NoProfile -ExecutionPolicy Bypass -File "%~dp0uninstall.ps1"
if errorlevel 1 pause
