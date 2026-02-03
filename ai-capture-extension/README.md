# 🎯 AI Capture Extension

**Capture web flows (HTTP + User Actions + DOM + Screenshots) for AI-powered automation script generation.**

A Firefox extension that records complete web interaction flows and exports them in a structured JSON format optimized for AI analysis and automation script generation.

---

## ✨ Features

| Feature | Description |
|---------|-------------|
| **HTTP Traffic Capture** | Records all requests/responses with headers and bodies |
| **User Action Tracking** | Captures clicks, inputs, form submissions, navigation |
| **Element Selectors** | Generates CSS and XPath selectors for each interaction |
| **Screenshot Capture** | Auto-captures on page load, manual capture available |
| **Dynamic Value Detection** | Identifies tokens, cookies, session IDs automatically |
| **Privacy Redaction** | Masks passwords and sensitive data before export |
| **Structured Export** | AI-optimized JSON format for automation generation |

---

## 📦 Installation

### Method 1: Temporary Installation (Development)

1. Open Firefox
2. Navigate to `about:debugging#/runtime/this-firefox`
3. Click **"Load Temporary Add-on..."**
4. Select the `manifest.json` file from this extension folder

### Method 2: Permanent Installation

1. Zip all extension files
2. Rename `.zip` to `.xpi`
3. Open Firefox → Menu → Add-ons → Gear icon → Install Add-on From File

---

## 🚀 Usage

### Recording a Flow

1. **Click the extension icon** in your toolbar
2. **Click "Start Recording"** - the indicator turns red
3. **Perform your web flow** (login, checkout, etc.)
4. **Click "Stop Recording"** when done

### Capturing Screenshots

- **Automatic**: Screenshots are taken on each page load
- **Manual**: Click the 📷 button during recording for additional captures

### Exporting Data

1. After stopping recording, the Export section appears
2. Choose whether to include screenshots (larger file size)
3. Click **"Download JSON"** or **"Copy to Clipboard"**

---

## 📄 Output Format

The exported JSON contains:

```json
{
  "session_id": "uuid",
  "start_time": "ISO timestamp",
  "end_time": "ISO timestamp",
  "target_url": "starting URL",
  "events": [
    {
      "type": "user_action",
      "action": "click",
      "element": {
        "tag": "button",
        "selector": { "css": "#submit", "xpath": "//*[@id='submit']" },
        "text": "Submit"
      }
    },
    {
      "type": "http_request",
      "method": "POST",
      "url": "/api/login",
      "headers": {...},
      "body": {...}
    },
    {
      "type": "http_response",
      "status": 200,
      "headers": {...}
    },
    {
      "type": "screenshot",
      "label": "page_load",
      "data": "base64..."
    }
  ],
  "summary": {
    "total_http_requests": 15,
    "total_user_actions": 8,
    "pages_visited": ["url1", "url2"],
    "dynamic_values_detected": [
      { "name": "csrf_token", "occurrences": 3 }
    ]
  }
}
```

---

## 🤖 AI Integration

Use the exported JSON with the `capture_automation.md` prompt to generate automation scripts:

1. Export your capture session
2. Send to your AI assistant with the prompt
3. AI analyzes and generates Python/Playwright scripts

---

## ⚠️ Privacy & Security

- **Passwords are automatically redacted** before export
- **Sensitive headers** (Authorization, Cookies) are masked
- **All data stays local** - nothing is sent to external servers
- Use only on systems you own or have permission to test

---

## 🛠️ Technical Details

| Component | Technology |
|-----------|------------|
| HTTP Capture | `webRequest` API |
| User Actions | Content script DOM events |
| Screenshots | `tabs.captureVisibleTab()` |
| Storage | In-memory (session only) |
| Export | JSON download / Clipboard |

---

## 📂 File Structure

```
ai-capture-extension/
├── manifest.json           # Extension configuration
├── README.md               # This file
├── background/
│   └── background.js       # HTTP capture, session management
├── content/
│   └── content.js          # User action tracking
├── popup/
│   ├── popup.html          # Control panel UI
│   ├── popup.css           # Styling
│   └── popup.js            # UI logic
└── icons/
    ├── icon-48.png
    └── icon-96.png
```

---

## 📜 License

MIT License - Free for personal and commercial use.

---

**Built with ❤️ by AntiGravity**
