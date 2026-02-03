# SSSTIK TikTok Video Downloader
**Generated from AI Capture Extension Data**

This automation was built by analyzing captured browser traffic from ssstik.io using the AI Capture Extension.

## 📋 Overview

Two download approaches are provided:

| Script | Method | Speed | Reliability |
|--------|--------|-------|-------------|
| `ssstik_downloader.py` | Browser (Playwright) | Slower | High |
| `ssstik_http.py` | Direct HTTP | Fast | Medium* |

*HTTP method may fail if site has anti-bot protection.

## 🚀 Quick Start

### 1. Install Dependencies
```bash
cd ssstik_automation
pip install -r requirements.txt
playwright install firefox
```

### 2. Download a Video

**Browser method (recommended):**
```bash
python ssstik_downloader.py "https://www.tiktok.com/@user/video/123456789"
```

**HTTP method (faster):**
```bash
python ssstik_http.py "https://www.tiktok.com/@user/video/123456789"
```

### 3. Options

```bash
# Show browser window (for debugging)
python ssstik_downloader.py "URL" --visible

# Batch download from file
python ssstik_downloader.py --file urls.txt
```

## 📁 Output

Downloaded videos are saved to `./downloads/` with naming format:
```
ssstik_{VIDEO_ID}_{TIMESTAMP}.mp4
```

## 🔍 Capture Analysis

This automation was derived from analyzing the following captured flow:

### User Actions
1. **Click** input field `#main_page_text`
2. **Input** TikTok URL
3. **Click** Download button
4. **Form Submit** `#_gcaptcha_pt`

### API Endpoint
```
POST https://ssstik.io/abc?url=dl
Content-Type: application/x-www-form-urlencoded

Body:
- id: {tiktok_url}
- locale: en
- tt: {dynamic_token}
```

### Download Pattern
```
https://tikcdn.io/ssstik/{VIDEO_ID}?st={TOKEN}&e={EXPIRY_TIMESTAMP}
```

## ⚠️ Notes

- The `tt` token is dynamic and refreshed periodically
- Downloads may expire after ~6 hours (based on `e=` parameter)
- Some videos may require CAPTCHA solving (browser method handles this better)

## 📝 License

For educational purposes only. Respect TikTok's Terms of Service.
