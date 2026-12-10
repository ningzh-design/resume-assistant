"""Bounded, read-only browser capture for the careers search command."""

import asyncio
import contextlib
import json
import re
import sys
from collections import deque
from datetime import datetime, timezone
from urllib.parse import urldefrag, urljoin, urlsplit


async def crawl(options):
    from crawl4ai import AsyncWebCrawler, BrowserConfig, CacheMode, CrawlerRunConfig
    config = CrawlerRunConfig(
        cache_mode=CacheMode.DISABLED,
        check_robots_txt=True,
        user_agent="ResumeAssistant/1.0",
        page_timeout=30000,
        wait_for=options.get("waitFor"),
        wait_for_timeout=10000,
        delay_before_return_html=1,
        scan_full_page=True,
        max_scroll_steps=5,
        excluded_tags=["nav", "footer"],
        verbose=False,
    )
    seed_url = urldefrag(options["url"])[0]
    seed = urlsplit(seed_url)
    # Explicit detail batches share this crawler; discovered links are never expanded.
    urls = options.get("urls", [seed_url]) if options["detail"] else [seed_url]
    pending = deque((url, 0) for url in urls)
    seen = set(urls)
    pages = []
    async with AsyncWebCrawler(config=BrowserConfig(
        headless=True, verbose=False, user_agent="ResumeAssistant/1.0",
    )) as crawler:
        while pending and len(pages) < options["maxPages"]:
            url, depth = pending.popleft()
            if pages:
                await asyncio.sleep(1)
            try:
                result = await crawler.arun(url, config=config)
                final_url = result.redirected_url or result.url
                links = result.links or {}
                pages.append({
                    "url": url, "finalUrl": final_url, "success": result.success,
                    "statusCode": result.status_code, "error": result.error_message,
                    "fetchedAt": datetime.now(timezone.utc).isoformat(),
                    "html": result.html if result.success else "",
                    "markdown": result.markdown.raw_markdown if result.markdown else "",
                    "links": links,
                })
                final = urlsplit(final_url)
                if options["detail"] or depth >= 2 or not result.success or (result.status_code or 200) >= 400 or (final.scheme, final.netloc) != (seed.scheme, seed.netloc):
                    continue
                for link in links.get("internal", []) + links.get("external", []):
                    try:
                        target = urldefrag(urljoin(final_url, link.get("href") or ""))[0]
                        parsed = urlsplit(target)
                    except ValueError:
                        continue
                    # ponytail: link hints can miss opaque URLs; use their direct URL with --detail.
                    if (parsed.scheme, parsed.netloc) != (seed.scheme, seed.netloc) or parsed.username or parsed.password:
                        continue
                    if target not in seen and re.search(r"job|career|vacanc|position|opening|recruit", target + " " + (link.get("text") or ""), re.I):
                        pending.append((target, depth + 1))
                        seen.add(target)
            except Exception as error:
                pages.append({"url": url, "success": False, "error": str(error)})
    return pages


if __name__ == "__main__":
    try:
        # Keep third-party progress messages out of the JSON protocol.
        with contextlib.redirect_stdout(sys.stderr):
            pages = asyncio.run(crawl(json.load(sys.stdin)))
        print(json.dumps(pages, ensure_ascii=False))
    except Exception as error:
        print(f"Crawl4AI: {error}", file=sys.stderr)
        sys.exit(1)
