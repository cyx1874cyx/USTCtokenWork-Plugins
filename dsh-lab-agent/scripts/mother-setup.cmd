@echo off
setlocal EnableExtensions DisableDelayedExpansion
chcp 65001 >nul

set "SCRIPT=%~dp0mother-setup.mjs"
set "NODE=node"
where node.exe >nul 2>nul
if errorlevel 1 (
  for /d %%D in ("%USERPROFILE%\.dsh\dsh-runtimes\*") do (
    if exist "%%D\dependencies\node\bin\node.exe" set "NODE=%%D\dependencies\node\bin\node.exe"
  )
)
if "%NODE%"=="node" (
  where node.exe >nul 2>nul
  if errorlevel 1 (
    echo [ERROR] 未找到 Node.js。请安装 Node.js 20+，或从 DSH 运行时目录运行本脚本。
    exit /b 1
  )
)

"%NODE%" "%SCRIPT%" %*
set "EXIT_CODE=%ERRORLEVEL%"
if "%EXIT_CODE%"=="0" (
  echo.
  echo 完成。
) else (
  echo.
  echo 失败，退出码 %EXIT_CODE%。
)
if not "%NO_PAUSE%"=="1" pause
exit /b %EXIT_CODE%