"""
SSSTIK HTTP-Only TikTok Downloader
===================================

Direct HTTP API approach derived from capture data.
No browser required - uses requests to ssstik.io API.

API Details (from capture):
- Endpoint: POST https://ssstik.io/abc?url=dl
- Headers: HX-Request, HX-Trigger, HX-Target, HX-Current-URL
- Body: id={tiktok_url}&locale=en&tt={token}

Note: The 'tt' token is dynamic and may require browser visit to obtain.
This script attempts to fetch it from the page first.

Usage:
    python ssstik_http.py "https://www.tiktok.com/@user/video/123456789"

Requirements:
    pip install httpx beautifulsoup4
"""

import asyncio
import sys
import re
import logging
from datetime import datetime
from pathlib import Path
from typing import Optional, Tuple

logging.basicConfig(
    level=logging.INFO,
    format='%(asctime)s - %(levelname)s - %(message)s'
)
logger = logging.getLogger(__name__)

try:
    import httpx
except ImportError:
    logger.error("httpx not installed. Run: pip install httpx")
    sys.exit(1)

try:
    from bs4 import BeautifulSoup
except ImportError:
    logger.error("beautifulsoup4 not installed. Run: pip install beautifulsoup4")
    sys.exit(1)


class SsstikHTTPDownloader:
    """
    HTTP-based TikTok downloader using ssstik.io API.
    
    Derived from captured traffic:
    POST https://ssstik.io/abc?url=dl
    Content-Type: application/x-www-form-urlencoded
    Body: id={url}&locale=en&tt={token}
    """
    
    BASE_URL = "https://ssstik.io"
    PAGE_URL = "https://ssstik.io/en-1"
    API_URL = "https://ssstik.io/abc?url=dl"
    DOWNLOAD_DIR = Path("./downloads")
    
    def __init__(self):
        self.token: Optional[str] = None
        self.cookies: dict = {}
        self.DOWNLOAD_DIR.mkdir(exist_ok=True)
    
    async def _get_token(self, client: httpx.AsyncClient) -> str:
        """
        Fetch the 'tt' token from ssstik.io page.
        The token is required for API requests.
        """
        logger.info("Fetching page token...")
        
        response = await client.get(self.PAGE_URL)
        
        if response.status_code != 200:
            raise Exception(f"Failed to load page: {response.status_code}")
        
        html = response.text
        
        # Try to find the 'tt' token in the page
        # Pattern from capture: tt=YTRLakU1
        patterns = [
            r"name=['\"]tt['\"].*?value=['\"]([^'\"]+)['\"]",
            r"tt\s*[:=]\s*['\"]([^'\"]+)['\"]",
            r"data-tt=['\"]([^'\"]+)['\"]"
        ]
        
        for pattern in patterns:
            match = re.search(pattern, html, re.IGNORECASE)
            if match:
                token = match.group(1)
                logger.info(f"Found token: {token}")
                return token
        
        # Try BeautifulSoup for form hidden inputs
        soup = BeautifulSoup(html, 'html.parser')
        
        # Look for hidden input with name 'tt'
        tt_input = soup.find('input', {'name': 'tt'})
        if tt_input and tt_input.get('value'):
            token = tt_input['value']
            logger.info(f"Found token from form: {token}")
            return token
        
        # Look in script tags
        for script in soup.find_all('script'):
            if script.string and 'tt' in script.string:
                match = re.search(r"tt\s*[:=]\s*['\"]([^'\"]+)['\"]", script.string)
                if match:
                    token = match.group(1)
                    logger.info(f"Found token from script: {token}")
                    return token
        
        raise Exception("Could not find 'tt' token on page")
    
    async def _fetch_download_links(
        self, 
        client: httpx.AsyncClient, 
        tiktok_url: str, 
        token: str
    ) -> Tuple[str, str]:
        """
        Call the ssstik.io API to get download links.
        
        Returns:
            Tuple of (video_url, author_username)
        """
        logger.info("Calling ssstik.io API...")
        
        # Build request matching captured data
        data = {
            'id': tiktok_url,
            'locale': 'en',
            'tt': token
        }
        
        headers = {
            'Content-Type': 'application/x-www-form-urlencoded',
            'HX-Request': 'true',
            'HX-Trigger': '_gcaptcha_pt',
            'HX-Target': 'target',
            'HX-Current-URL': self.PAGE_URL,
            'Origin': self.BASE_URL,
            'Referer': self.PAGE_URL
        }
        
        response = await client.post(
            self.API_URL, 
            data=data, 
            headers=headers
        )
        
        if response.status_code != 200:
            raise Exception(f"API request failed: {response.status_code}")
        
        html = response.text
        soup = BeautifulSoup(html, 'html.parser')
        
        # Look for download links
        download_url = None
        author = "unknown"
        
        # Pattern from capture: https://tikcdn.io/ssstik/{video_id}?st={token}&e={expiry}
        links = soup.find_all('a', href=True)
        
        for link in links:
            href = link['href']
            text = link.get_text().lower()
            
            # Prioritize 'without watermark' links
            if 'tikcdn.io' in href or '.mp4' in href:
                if 'without' in text or 'no watermark' in text:
                    download_url = href
                    logger.info("Found 'without watermark' link")
                    break
                elif not download_url:
                    download_url = href
        
        # Try to find author/username
        author_elem = soup.find(class_=re.compile(r'author|username|name', re.I))
        if author_elem:
            author = author_elem.get_text().strip()
        
        if not download_url:
            # Debug: save response for inspection
            debug_path = self.DOWNLOAD_DIR / f"debug_response_{datetime.now().strftime('%H%M%S')}.html"
            debug_path.write_text(html)
            logger.warning(f"Debug response saved: {debug_path}")
            raise Exception("No download link found in API response")
        
        # Ensure URL is absolute
        if download_url.startswith('//'):
            download_url = 'https:' + download_url
        elif download_url.startswith('/'):
            download_url = self.BASE_URL + download_url
        
        return download_url, author
    
    async def download_video(self, tiktok_url: str) -> dict:
        """
        Download a TikTok video via ssstik.io HTTP API.
        
        Args:
            tiktok_url: The TikTok video URL
            
        Returns:
            dict with download result
        """
        result = {
            'success': False,
            'url': tiktok_url,
            'download_path': None,
            'error': None,
            'timestamp': datetime.now().isoformat()
        }
        
        async with httpx.AsyncClient(
            follow_redirects=True,
            timeout=60.0,
            headers={
                'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64; rv:147.0) Gecko/20100101 Firefox/147.0',
                'Accept-Language': 'en-US,en;q=0.9'
            }
        ) as client:
            try:
                # Step 1: Get token from page
                token = await self._get_token(client)
                
                # Step 2: Fetch download links from API
                download_url, author = await self._fetch_download_links(
                    client, tiktok_url, token
                )
                
                logger.info(f"Download URL: {download_url[:80]}...")
                
                # Step 3: Download the video
                logger.info("Downloading video...")
                
                video_response = await client.get(
                    download_url,
                    headers={'Referer': 'https://ssstik.io/'}
                )
                
                if video_response.status_code != 200:
                    raise Exception(f"Download failed: {video_response.status_code}")
                
                # Extract video ID for filename
                video_id = self._extract_video_id(tiktok_url)
                filename = f"ssstik_{video_id}_{datetime.now().strftime('%Y%m%d_%H%M%S')}.mp4"
                download_path = self.DOWNLOAD_DIR / filename
                
                with open(download_path, 'wb') as f:
                    f.write(video_response.content)
                
                file_size = download_path.stat().st_size
                size_mb = file_size / 1024 / 1024
                
                logger.info(f"✅ Downloaded: {filename} ({size_mb:.2f} MB)")
                
                result['success'] = True
                result['download_path'] = str(download_path)
                result['author'] = author
                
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
            r'(\d{19})'
        ]
        
        for pattern in patterns:
            match = re.search(pattern, url)
            if match:
                return match.group(1)
        
        return datetime.now().strftime('%Y%m%d%H%M%S')


async def main():
    if len(sys.argv) < 2:
        print("""
SSSTIK HTTP Downloader (No Browser Required)
=============================================

Usage:
    python ssstik_http.py <tiktok_url>

Example:
    python ssstik_http.py "https://www.tiktok.com/@user/video/123456789"

Note: This uses direct HTTP requests. If it fails due to anti-bot measures,
use the browser-based ssstik_downloader.py instead.
        """)
        sys.exit(1)
    
    tiktok_url = sys.argv[1]
    logger.info(f"TikTok URL: {tiktok_url}")
    
    downloader = SsstikHTTPDownloader()
    result = await downloader.download_video(tiktok_url)
    
    if result['success']:
        print(f"\n{'='*50}")
        print(f"✅ SUCCESS!")
        print(f"   Downloaded: {result['download_path']}")
        print(f"{'='*50}")
    else:
        print(f"\n{'='*50}")
        print(f"❌ FAILED: {result['error']}")
        print(f"   Try browser-based version: ssstik_downloader.py")
        print(f"{'='*50}")
        sys.exit(1)


if __name__ == '__main__':
    asyncio.run(main())
