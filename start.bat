@echo off
cd /d "%~dp0"
where node >nul 2>nul || (echo Node.js is needed. Install the LTS version from https://nodejs.org and run this again. & pause & exit /b 1)
if not exist node_modules (echo Installing. This happens once and takes a few minutes... & call npm ci --no-fund --no-audit || (pause & exit /b 1))
node scripts\start.mjs
pause
