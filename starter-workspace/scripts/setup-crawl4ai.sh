#!/usr/bin/env bash
set -euo pipefail

CRAWL4AI_PROJECT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
CRAWL4AI_VENV="$CRAWL4AI_PROJECT_DIR/.venv-crawl4ai"
CRAWL4AI_PYTHON="${CRAWL4AI_PYTHON:-}"

if [[ -z "$CRAWL4AI_PYTHON" ]]; then
  for candidate in "$CRAWL4AI_VENV/bin/python" python3 python3.13 python3.12 python3.11 python3.10 \
    "$HOME/.cache/codex-runtimes/codex-primary-runtime/dependencies/python/bin/python3"; do
    if "$candidate" -c 'import sys; sys.exit(sys.version_info < (3, 10))' 2>/dev/null; then
      CRAWL4AI_PYTHON="$candidate"
      break
    fi
  done
fi
if [[ -z "$CRAWL4AI_PYTHON" ]] || ! "$CRAWL4AI_PYTHON" -c 'import sys; sys.exit(sys.version_info < (3, 10))'; then
  echo 'Python 3.10+ is required. Set CRAWL4AI_PYTHON to an existing Python executable.' >&2
  exit 1
fi

export CRAWL4_AI_BASE_DIRECTORY="$CRAWL4AI_PROJECT_DIR"
export PLAYWRIGHT_BROWSERS_PATH="$CRAWL4AI_PROJECT_DIR/.crawl4ai/browsers"
export XDG_CACHE_HOME="$CRAWL4AI_PROJECT_DIR/.crawl4ai/cache"
export PIP_CACHE_DIR="$CRAWL4AI_PROJECT_DIR/.crawl4ai/pip"
mkdir -p "$XDG_CACHE_HOME"
if [[ ! -x "$CRAWL4AI_VENV/bin/python" ]]; then
  "$CRAWL4AI_PYTHON" -m venv "$CRAWL4AI_VENV"
fi
"$CRAWL4AI_VENV/bin/python" -m pip install -r "$CRAWL4AI_PROJECT_DIR/requirements-crawl4ai.txt"
"$CRAWL4AI_VENV/bin/python" -m playwright install chromium
"$CRAWL4AI_VENV/bin/python" - <<'PY'
import asyncio
from importlib.metadata import version
from crawl4ai import AsyncWebCrawler, BrowserConfig, CacheMode, CrawlerRunConfig

async def check():
    async with AsyncWebCrawler(config=BrowserConfig(headless=True, verbose=False)) as crawler:
        result = await crawler.arun(
            url="raw:<html><body><h1>Crawl4AI local check</h1><p>Waiting for JavaScript.</p></body></html>",
            config=CrawlerRunConfig(
                cache_mode=CacheMode.BYPASS, word_count_threshold=1, verbose=False,
                js_code="document.querySelector('p').textContent = 'Job discovery is ready.'",
            ),
        )
        assert result.success, result.error_message
        assert "Job discovery is ready." in result.markdown.raw_markdown
    print(f"Crawl4AI {version('crawl4ai')}: Chromium, JavaScript and local extraction passed.")

asyncio.run(check())
PY
