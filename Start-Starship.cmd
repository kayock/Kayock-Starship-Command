@echo off
setlocal
cd /d "%~dp0"
where py >nul 2>nul
if %errorlevel% equ 0 (
    py -3 "%~dp0launch-local.py"
) else (
    python "%~dp0launch-local.py"
)
if errorlevel 1 (
    echo The full local game needs Python 3. You can also open the standalone Part IV HTML directly.
    pause
)
