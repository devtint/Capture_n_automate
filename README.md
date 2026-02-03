# 🎯 Capture & Automate

> **Capture web interactions → Analyze with AI → Generate automation scripts**

A powerful toolkit for capturing browser sessions and automatically generating Python automation scripts. Perfect for web scraping, testing, and workflow automation.

![Firefox Extension](https://img.shields.io/badge/Firefox-Extension-FF7139?logo=firefox-browser)
![Python](https://img.shields.io/badge/Python-3.12+-3776AB?logo=python)
![Playwright](https://img.shields.io/badge/Playwright-Automation-45ba4b?logo=playwright)

---

## 🚀 Overview

This project provides an end-to-end solution for web automation:

1. **📸 Capture** - Firefox extension records HTTP traffic, user interactions, and DOM state
2. **🤖 Analyze** - AI prompt template for analyzing captured data
3. **⚡ Automate** - Generated Python scripts from captured sessions

## 📁 Project Structure

```
Capture_n_automate/
├── ai-capture-extension/     # Firefox browser extension
│   ├── manifest.json         # Extension manifest
│   ├── background/           # Service worker (HTTP capture)
│   ├── content/              # Content script (user actions)
│   └── popup/                # Extension UI
├── ssstik_automation/        # Example: TikTok downloader
│   ├── ssstik_downloader.py  # Browser-based (Playwright)
│   ├── ssstik_http.py        # HTTP-only (faster)
│   └── requirements.txt      # Python dependencies
└── capture_automation.md     # AI analysis prompt template
```

---

## 📸 AI Capture Extension

A Firefox extension that captures comprehensive web session data for AI-powered automation generation.

### Features

| Feature | Description |
|---------|-------------|
| 🌐 **HTTP Traffic** | Records all requests/responses with headers & body |
| 🖱️ **User Actions** | Tracks clicks, inputs, navigation, form submissions |
| 🎯 **Smart Selectors** | Generates CSS, XPath, and attribute-based selectors |
| 📷 **Screenshots** | Captures page state at key moments |
| 🔐 **Privacy First** | Auto-redacts passwords, tokens, and sensitive data |
| 🔍 **Dynamic Values** | Detects tokens, session IDs, and timestamps |

### Installation

1. Open Firefox and navigate to `about:debugging`
2. Click **"This Firefox"** → **"Load Temporary Add-on"**
3. Select `ai-capture-extension/manifest.json`

### Usage

1. Click the extension icon in Firefox toolbar
2. Click **"Start Recording"**
3. Perform your web workflow
4. Click **"Stop Recording"**
5. Export the JSON capture file

### Output Format

```json
{
  "session_id": "uuid",
  "start_time": "ISO timestamp",
  "target_url": "https://example.com",
  "events": [
    {"type": "user_action", "action": "click", "element": {...}},
    {"type": "http_request", "method": "POST", "url": "..."},
    {"type": "http_response", "status": 200, ...}
  ],
  "summary": {
    "total_http_requests": 42,
    "total_user_actions": 8,
    "dynamic_values_detected": [...]
  }
}
```

---

## 🤖 AI Analysis Prompt

The `capture_automation.md` file contains a comprehensive prompt template for analyzing captured sessions with AI (Claude, GPT-4, Gemini).

### 5-Phase Analysis

| Phase | Purpose |
|-------|---------|
| **Phase 1** | Full capture analysis - sequence, causality, selectors |
| **Phase 2** | Mode selection (HTTP vs Browser) and test design |
| **Phase 3** | Build automation script with configuration |
| **Phase 4** | Validation script design |
| **Phase 5** | Stability testing recommendations |

### Usage

1. Export capture JSON from the extension
2. Provide the JSON + `capture_automation.md` to your AI assistant
3. AI generates a complete Python automation script

---

## ⚡ Example: SSSTIK Automation

A real-world example generated from captured session data.

### Quick Start

```bash
cd ssstik_automation
pip install -r requirements.txt
playwright install firefox
```

### Download TikTok Videos

```bash
# HTTP method (fast, no browser)
python ssstik_http.py "https://www.tiktok.com/@user/video/123456789"

# Browser method (handles JavaScript)
python ssstik_downloader.py "https://www.tiktok.com/@user/video/123456789"

# Batch download from file
python ssstik_downloader.py --file urls.txt
```

### How It Was Built

1. **Captured** the ssstik.io download flow with the extension
2. **Analyzed** the JSON with the AI prompt
3. **Generated** the Python scripts automatically

---

## 🛠️ Tech Stack

| Component | Technology |
|-----------|------------|
| Extension | Firefox WebExtensions API |
| Backend Scripts | Python 3.12+ |
| Browser Automation | Playwright |
| HTTP Client | httpx (async) |
| HTML Parsing | BeautifulSoup4 |

---

## 📋 Requirements

### Firefox Extension
- Firefox 109+ (Manifest V2)
- No additional dependencies

### Python Scripts
```bash
pip install playwright httpx beautifulsoup4
playwright install firefox
```

---

## 🔒 Security & Privacy

- All capture processing happens **locally** in your browser
- Sensitive data (passwords, tokens) are **auto-redacted**
- No data is sent to external servers
- Captured files stay on your machine

---

## 📜 License

MIT License - Use freely, contribute back!

---

## 🤝 Contributing

1. Fork the repository
2. Create a feature branch
3. Make your changes
4. Submit a pull request

---

## 📧 Author

**devtint**

---

<p align="center">
  <strong>Capture → Analyze → Automate</strong><br>
  <em>Turn browser sessions into Python scripts with AI</em>
</p>
