@echo off
REM Use a global Node.js if available. Otherwise use OPENMIND_NODE (folder containing node.exe),
REM with a fallback to the portable install used on the original development machine.
where node >nul 2>nul
if errorlevel 1 (
  if defined OPENMIND_NODE (
    set "PATH=%OPENMIND_NODE%;%PATH%"
  ) else if exist "C:\Users\tdktaung\AppData\Local\Temp\opencode\node-v22.24.0-win-x64\node.exe" (
    set "PATH=C:\Users\tdktaung\AppData\Local\Temp\opencode\node-v22.24.0-win-x64;%PATH%"
  ) else (
    echo Node.js 18+ not found. Install Node.js or set OPENMIND_NODE to the folder containing node.exe.
    exit /b 1
  )
)
call npm run dev %*
