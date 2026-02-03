"""
SSSTIK TikTok Video Downloader Automation
==========================================

Generated from AI Capture Extension data.
Uses Playwright for browser automation to download TikTok videos
without watermark via ssstik.io

Capture Analysis Summary:
- Target Site: https://ssstik.io/en-1
- Input Field: #main_page_text
- Form: #_gcaptcha_pt
- API Endpoint: POST https://ssstik.io/abc?url=dl
- Download Pattern: https://tikcdn.io/ssstik/{VIDEO_ID}?st={TOKEN}&e={EXPIRY}

Usage:
    python ssstik_downloader.py "https://www.tiktok.com/@user/video/123456789"
    python ssstik_downloader.py "https://www.tiktok.com/@user/video/123456789" --visible
    python ssstik_downloader.py --file urls.txt

Requirements:
    pip install playwright httpx
    playwright install firefox
"""

import asyncio
import sys
import os
import re
import logging
from datetime import datetime
from pathlib import Path
from typing import Optional, List

# Configure logging
logging.basicConfig(
    level=logging.INFO,
    format='%(asctime)s - %(levelname)s - %(message)s'
)
logger = logging.getLogger(__name__)

try:
    from playwright.async_api import async_playwright, TimeoutError as PlaywrightTimeout
except ImportError:
    logger.error("Playwright not installed. Run: pip install playwright && playwright install firefox")
    sys.exit(1)

try:
    import httpx
except ImportError:
    logger.error("httpx not installed. Run: pip install httpx")
    sys.exit(1)


class SsstikDownloader:
    """
    Automates ssstik.io to download TikTok videos without watermark.
    
    Derived from captured browser session showing:
    1. Navigate to ssstik.io/en-1
    2. Click input field #main_page_text
    3. Input TikTok video URL
    4. Click Download button
    5. Wait for API response from POST /abc?url=dl
    6. Extract download link from tikcdn.io
    7. Download the video file
    """
    
    SSSTIK_URL = "https://ssstik.io/en-1"
    DOWNLOAD_DIR = Path("./downloads")
    
    # Selectors from capture analysis
    SELECTORS = {
        'input': '#main_page_text',
        'form': '#_gcaptcha_pt',
        'download_button': 'button.pure-button-primary',
        'download_button_text': 'span:has-text("Download")'
    }
    
    def __init__(self, headless: bool = True, timeout: int = 30000):
        """
        Initialize the downloader.
        
        Args:
            headless: Run browser in headless mode (default: True)
            timeout: Default timeout in milliseconds (default: 30000)
        """
        self.headless = headless
        self.timeout = timeout
        self.browser = None
        self.context = None
        self.page = None
        self.playwright = None
        
        # Ensure download directory exists
        self.DOWNLOAD_DIR.mkdir(exist_ok=True)
    
    async def __aenter__(self):
        """Async context manager entry."""
        await self.setup()
        return self
    
    async def __aexit__(self, exc_type, exc_val, exc_tb):
        """Async context manager exit."""
        await self.cleanup()
    
    async def setup(self):
        """Initialize browser and page with captured user agent."""
        logger.info("Starting Firefox browser...")
        
        self.playwright = await async_playwright().start()
        
        # Use Firefox as in the capture
        self.browser = await self.playwright.firefox.launch(
            headless=self.headless,
            slow_mo=50  # Slight delay for stability
        )
        
        # Create context matching capture data
        self.context = await self.browser.new_context(
            viewport={'width': 1280, 'height': 800},
            user_agent='Mozilla/5.0 (Windows NT 10.0; Win64; x64; rv:147.0) Gecko/20100101 Firefox/147.0',
            locale='en-US',
        )
        
        self.page = await self.context.new_page()
        self.page.set_default_timeout(self.timeout)
        
        # Listen for download links in network traffic
        self.captured_download_urls = []
        
        async def capture_download_urls(response):
            """Capture download URLs from network responses."""
            url = response.url
            if 'tikcdn.io/ssstik/' in url and response.status == 200:
                self.captured_download_urls.append(url)
                logger.info(f"Captured download URL: {url[:80]}...")
        
        self.page.on('response', capture_download_urls)
        
        logger.info("Browser ready")
    
    async def cleanup(self):
        """Close browser resources."""
        if self.browser:
            await self.browser.close()
        if self.playwright:
            await self.playwright.stop()
        logger.info("Browser closed")
    
    async def download_video(self, tiktok_url: str) -> dict:
        """
        Download a TikTok video via ssstik.io.
        
        Args:
            tiktok_url: The TikTok video URL
            
        Returns:
            dict with download result information:
            - success: bool
            - url: original TikTok URL
            - download_path: path to downloaded file (if successful)
            - error: error message (if failed)
            - timestamp: ISO timestamp
        """
        result = {
            'success': False,
            'url': tiktok_url,
            'download_path': None,
            'error': None,
            'timestamp': datetime.now().isoformat()
        }
        
        # Reset captured URLs
        self.captured_download_urls = []
        
        try:
            # Step 1: Navigate to ssstik.io (matching capture)
            logger.info(f"Step 1: Navigating to {self.SSSTIK_URL}")
            await self.page.goto(self.SSSTIK_URL, wait_until='networkidle')
            
            # Wait for page to be fully loaded
            await self.page.wait_for_load_state('domcontentloaded')
            await asyncio.sleep(1)  # Brief wait for JS initialization
            
            # Step 2: Click on input field (matches capture timestamp 2248ms)
            logger.info("Step 2: Clicking input field...")
            input_element = await self.page.wait_for_selector(
                self.SELECTORS['input'], 
                timeout=10000
            )
            await input_element.click()
            await asyncio.sleep(0.3)
            
            # Step 3: Fill the input with TikTok URL (matches capture timestamp 5376ms)
            logger.info("Step 3: Entering TikTok URL...")
            await input_element.fill(tiktok_url)
            await asyncio.sleep(0.5)
            
            # Step 4: Click Download button (matches capture timestamp 5472ms)
            logger.info("Step 4: Clicking Download button...")
            
            # Try multiple selectors for the download button
            download_button = None
            button_selectors = [
                self.SELECTORS['download_button'],
                'button:has-text("Download")',
                'form button[type="submit"]',
                '.pure-button-primary:has-text("Download")'
            ]
            
            for selector in button_selectors:
                try:
                    download_button = await self.page.wait_for_selector(
                        selector, 
                        timeout=5000
                    )
                    if download_button and await download_button.is_visible():
                        logger.info(f"Found button: {selector}")
                        break
                except PlaywrightTimeout:
                    continue
            
            if not download_button:
                raise Exception("Could not find Download button")
            
            await download_button.click()
            
            # Step 5: Wait for results (API responds around timestamp 6371ms in capture)
            logger.info("Step 5: Waiting for download links...")
            
            # Wait for the download area to appear or download links
            download_link = None
            
            try:
                # Look for download links in the result area
                await asyncio.sleep(3)  # Wait for AJAX response
                
                # Try to find download links
                link_selectors = [
                    'a[href*="tikcdn.io"]',
                    'a[href*=".mp4"]',
                    'a:has-text("Download")',
                    '.result a[href]',
                    'a.download-link'
                ]
                
                for selector in link_selectors:
                    try:
                        links = await self.page.query_selector_all(selector)
                        for link in links:
                            href = await link.get_attribute('href')
                            if href and ('tikcdn.io' in href or '.mp4' in href):
                                # Prefer links without watermark
                                text = await link.inner_text()
                                if 'without' in text.lower() or 'no watermark' in text.lower():
                                    download_link = href
                                    logger.info("Found 'without watermark' download link")
                                    break
                                elif not download_link:
                                    download_link = href
                        
                        if download_link:
                            break
                    except:
                        continue
                
                # If no link found directly, check captured network traffic
                if not download_link and self.captured_download_urls:
                    download_link = self.captured_download_urls[-1]
                    logger.info("Using download link from network traffic")
                
            except Exception as e:
                logger.warning(f"Error finding download links: {e}")
            
            if not download_link:
                # Take debug screenshot
                debug_path = self.DOWNLOAD_DIR / f"debug_{datetime.now().strftime('%Y%m%d_%H%M%S')}.png"
                await self.page.screenshot(path=str(debug_path))
                logger.warning(f"Debug screenshot saved: {debug_path}")
                raise Exception("Could not find download link")
            
            # Step 6: Download the video file
            logger.info("Step 6: Downloading video file...")
            
            # Extract video ID for filename
            video_id = self._extract_video_id(tiktok_url)
            filename = f"ssstik_{video_id}_{datetime.now().strftime('%Y%m%d_%H%M%S')}.mp4"
            download_path = self.DOWNLOAD_DIR / filename
            
            # Download using httpx with proper headers
            async with httpx.AsyncClient(
                follow_redirects=True, 
                timeout=120.0,
                headers={
                    'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64; rv:147.0) Gecko/20100101 Firefox/147.0',
                    'Referer': 'https://ssstik.io/'
                }
            ) as client:
                response = await client.get(download_link)
                
                if response.status_code == 200:
                    content_type = response.headers.get('content-type', '')
                    if 'video' in content_type or 'octet-stream' in content_type:
                        with open(download_path, 'wb') as f:
                            f.write(response.content)
                        
                        file_size = download_path.stat().st_size
                        size_mb = file_size / 1024 / 1024
                        logger.info(f"✅ Downloaded: {filename} ({size_mb:.2f} MB)")
                        
                        result['success'] = True
                        result['download_path'] = str(download_path)
                    else:
                        raise Exception(f"Unexpected content type: {content_type}")
                else:
                    raise Exception(f"Download failed with status: {response.status_code}")
            
        except Exception as e:
            error_msg = str(e)
            logger.error(f"❌ Error: {error_msg}")
            result['error'] = error_msg
        
        return result
    
    def _extract_video_id(self, url: str) -> str:
        """Extract video ID from TikTok URL."""
        patterns = [
            r'/video/(\d+)',
            r'/v/(\d+)',
            r'(\d{19})'  # 19-digit video ID
        ]
        
        for pattern in patterns:
            match = re.search(pattern, url)
            if match:
                return match.group(1)
        
        return datetime.now().strftime('%Y%m%d%H%M%S')


async def download_single(url: str, headless: bool = True) -> dict:
    """Download a single TikTok video."""
    async with SsstikDownloader(headless=headless) as downloader:
        return await downloader.download_video(url)


async def download_batch(urls: List[str], headless: bool = True) -> List[dict]:
    """Download multiple TikTok videos."""
    results = []
    async with SsstikDownloader(headless=headless) as downloader:
        for i, url in enumerate(urls, 1):
            logger.info(f"\n{'='*50}")
            logger.info(f"Processing video {i}/{len(urls)}")
            logger.info(f"{'='*50}")
            result = await downloader.download_video(url)
            results.append(result)
            
            # Brief pause between downloads
            if i < len(urls):
                await asyncio.sleep(2)
    
    return results


async def main():
    """Main entry point."""
    if len(sys.argv) < 2:
        print("""
SSSTIK TikTok Downloader (Generated from Capture Data)
=======================================================

Usage:
  python ssstik_downloader.py <tiktok_url> [--visible]
  python ssstik_downloader.py --file <urls.txt> [--visible]

Examples:
  python ssstik_downloader.py "https://www.tiktok.com/@user/video/123456789"
  python ssstik_downloader.py --file urls.txt --visible

Options:
  --visible    Show browser window (default: headless)
  --file       Read URLs from file (one per line)
        """)
        sys.exit(1)
    
    headless = '--visible' not in sys.argv
    
    # Check for file input
    if '--file' in sys.argv:
        file_idx = sys.argv.index('--file') + 1
        if file_idx >= len(sys.argv):
            print("Error: --file requires a filename")
            sys.exit(1)
        
        file_path = Path(sys.argv[file_idx])
        if not file_path.exists():
            print(f"Error: File not found: {file_path}")
            sys.exit(1)
        
        urls = [line.strip() for line in file_path.read_text().splitlines() if line.strip()]
        logger.info(f"Loaded {len(urls)} URLs from {file_path}")
        
        results = await download_batch(urls, headless=headless)
        
        # Print summary
        successful = sum(1 for r in results if r['success'])
        print(f"\n{'='*50}")
        print(f"BATCH COMPLETE: {successful}/{len(results)} successful")
        print(f"{'='*50}")
        
        for r in results:
            status = "✅" if r['success'] else "❌"
            path = r.get('download_path', r.get('error', 'Unknown'))
            print(f"{status} {r['url'][:50]}... -> {path}")
    
    else:
        # Single URL
        tiktok_url = sys.argv[1]
        
        if not ('tiktok.com' in tiktok_url or 'vm.tiktok.com' in tiktok_url):
            print("Warning: URL does not appear to be a TikTok URL")
        
        logger.info(f"TikTok URL: {tiktok_url}")
        logger.info(f"Mode: {'Headless' if headless else 'Visible'}")
        
        result = await download_single(tiktok_url, headless=headless)
        
        if result['success']:
            print(f"\n{'='*50}")
            print(f"✅ SUCCESS!")
            print(f"   Downloaded: {result['download_path']}")
            print(f"{'='*50}")
        else:
            print(f"\n{'='*50}")
            print(f"❌ FAILED: {result['error']}")
            print(f"{'='*50}")
            sys.exit(1)


if __name__ == '__main__':
    asyncio.run(main())
