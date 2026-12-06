@echo off
chcp 65001 >nul
title Snapmaker Orca WebView Sidebar Plugin - Uninstall
powershell.exe -NoProfile -ExecutionPolicy Bypass -File "%~dp0uninstall.ps1"
if errorlevel 1 pause