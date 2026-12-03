@echo off
chcp 65001 >nul
cd /d "%~dp0"
echo Dang dua web FBTQ Sales Coach len Cloudflare...
echo.
call wrangler pages deploy --branch main
echo.
if errorlevel 1 (echo LOI: chup man hinh nay gui lai de duoc ho tro.) else (echo XONG! Mo https://fbtq-sales-coach.pages.dev va bam Ctrl+F5.)
echo.
pause
