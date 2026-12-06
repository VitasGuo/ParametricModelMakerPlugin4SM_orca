@echo off
chcp 65001 >nul
title Snapmaker Orca WebView Sidebar Plugin - Install
powershell.exe -NoProfile -ExecutionPolicy Bypass -File "%~dp0install.ps1"
if errorlevel 1 pause