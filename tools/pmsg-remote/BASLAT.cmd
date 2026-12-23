@echo off
cd /d "%~dp0"
where python >nul 2>&1
if errorlevel 1 (
  py -3 remote.py --open
) else (
  python remote.py --open
)
pause
