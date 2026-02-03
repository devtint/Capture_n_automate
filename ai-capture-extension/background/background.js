/**
 * AI Capture Extension - Background Script
 * Handles HTTP request/response capture using webRequest API
 */

// ============================================
// STATE MANAGEMENT
// ============================================

let isRecording = false;
let captureSession = null;
let requestBodyMap = new Map(); // Store request bodies by requestId
let pendingRequests = new Map(); // Track pending requests

// ============================================
// SESSION STRUCTURE
// ============================================

function createNewSession() {
  return {
    session_id: generateUUID(),
    start_time: new Date().toISOString(),
    end_time: null,
    target_url: null,
    browser: "Firefox",
    events: [],
    summary: {
      total_http_requests: 0,
      total_user_actions: 0,
      pages_visited: [],
      dynamic_values_detected: []
    }
  };
}

function generateUUID() {
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, function(c) {
    const r = Math.random() * 16 | 0;
    const v = c === 'x' ? r : (r & 0x3 | 0x8);
    return v.toString(16);
  });
}

// ============================================
// RECORDING CONTROL
// ============================================

function startRecording(tabId) {
  isRecording = true;
  captureSession = createNewSession();
  requestBodyMap.clear();
  pendingRequests.clear();
  
  // Get initial URL
  browser.tabs.get(tabId).then(tab => {
    captureSession.target_url = tab.url;
    captureSession.summary.pages_visited.push(tab.url);
  });
  
  // Notify content script
  browser.tabs.sendMessage(tabId, { action: 'startRecording' }).catch(() => {});
  
  // Update icon to indicate recording
  browser.browserAction.setIcon({
    path: {
      "48": "icons/icon-recording-48.png",
      "96": "icons/icon-recording-96.png"
    }
  }).catch(() => {
    // Fallback if recording icons don't exist
  });
  
  console.log('[AI Capture] Recording started:', captureSession.session_id);
  return captureSession.session_id;
}

function stopRecording() {
  isRecording = false;
  
  if (captureSession) {
    captureSession.end_time = new Date().toISOString();
    captureSession.summary.total_http_requests = captureSession.events.filter(e => e.type === 'http_request').length;
    captureSession.summary.total_user_actions = captureSession.events.filter(e => e.type === 'user_action').length;
    
    // Detect dynamic values
    detectDynamicValues();
  }
  
  // Reset icon
  browser.browserAction.setIcon({
    path: {
      "48": "icons/icon-48.png",
      "96": "icons/icon-96.png"
    }
  }).catch(() => {});
  
  console.log('[AI Capture] Recording stopped. Events captured:', captureSession?.events.length);
  return captureSession;
}

function getRecordingStatus() {
  return {
    isRecording,
    sessionId: captureSession?.session_id,
    eventCount: captureSession?.events.length || 0,
    startTime: captureSession?.start_time
  };
}

// ============================================
// DYNAMIC VALUE DETECTION
// ============================================

function detectDynamicValues() {
  if (!captureSession) return;
  
  const dynamicPatterns = [
    { name: 'csrf_token', patterns: [/csrf/i, /_token/i, /authenticity/i] },
    { name: 'session_id', patterns: [/session/i, /sess_id/i, /jsessionid/i] },
    { name: 'auth_token', patterns: [/bearer/i, /authorization/i, /auth_token/i, /access_token/i] },
    { name: 'nonce', patterns: [/nonce/i, /wp_nonce/i] },
    { name: 'timestamp', patterns: [/timestamp/i, /_ts/i, /time/i] }
  ];
  
  const detected = new Map();
  
  captureSession.events.forEach(event => {
    if (event.type === 'http_request' || event.type === 'http_response') {
      const searchTargets = [
        JSON.stringify(event.headers || {}),
        JSON.stringify(event.body || {}),
        event.url || ''
      ];
      
      searchTargets.forEach(target => {
        dynamicPatterns.forEach(({ name, patterns }) => {
          patterns.forEach(pattern => {
            if (pattern.test(target)) {
              if (!detected.has(name)) {
                detected.set(name, {
                  name,
                  first_seen: event.type,
                  occurrences: 1
                });
              } else {
                detected.get(name).occurrences++;
              }
            }
          });
        });
      });
    }
  });
  
  captureSession.summary.dynamic_values_detected = Array.from(detected.values());
}

// ============================================
// HTTP REQUEST CAPTURE
// ============================================

// Capture request headers and URL
browser.webRequest.onBeforeRequest.addListener(
  function(details) {
    if (!isRecording) return;
    if (shouldIgnoreRequest(details.url)) return;
    
    // Store request body if present
    if (details.requestBody) {
      let body = null;
      
      if (details.requestBody.raw) {
        try {
          const decoder = new TextDecoder('utf-8');
          const rawData = details.requestBody.raw.map(part => {
            if (part.bytes) {
              return decoder.decode(part.bytes);
            }
            return '';
          }).join('');
          body = rawData;
          
          // Try to parse as JSON
          try {
            body = JSON.parse(rawData);
          } catch (e) {
            // Keep as string
          }
        } catch (e) {
          body = '[Binary Data]';
        }
      } else if (details.requestBody.formData) {
        body = details.requestBody.formData;
      }
      
      requestBodyMap.set(details.requestId, body);
    }
    
    // Track pending request
    pendingRequests.set(details.requestId, {
      timestamp: Date.now() - new Date(captureSession.start_time).getTime(),
      url: details.url,
      method: details.method,
      type: details.type,
      tabId: details.tabId,
      frameId: details.frameId
    });
  },
  { urls: ["<all_urls>"] },
  ["requestBody"]
);

// Capture request headers
browser.webRequest.onBeforeSendHeaders.addListener(
  function(details) {
    if (!isRecording) return;
    if (shouldIgnoreRequest(details.url)) return;
    
    const pending = pendingRequests.get(details.requestId);
    if (pending) {
      pending.headers = headersArrayToObject(details.requestHeaders);
    }
  },
  { urls: ["<all_urls>"] },
  ["requestHeaders"]
);

// Capture response
browser.webRequest.onCompleted.addListener(
  function(details) {
    if (!isRecording) return;
    if (shouldIgnoreRequest(details.url)) return;
    
    const pending = pendingRequests.get(details.requestId);
    if (!pending) return;
    
    const requestBody = requestBodyMap.get(details.requestId);
    
    // Add HTTP request event
    const requestEvent = {
      type: 'http_request',
      event_id: generateUUID(),
      timestamp: pending.timestamp,
      method: pending.method,
      url: pending.url,
      resource_type: pending.type,
      headers: redactSensitiveHeaders(pending.headers || {}),
      body: redactSensitiveData(requestBody),
      tab_id: pending.tabId
    };
    
    captureSession.events.push(requestEvent);
    
    // Add HTTP response event
    const responseEvent = {
      type: 'http_response',
      event_id: generateUUID(),
      request_id: requestEvent.event_id,
      timestamp: Date.now() - new Date(captureSession.start_time).getTime(),
      status: details.statusCode,
      status_text: details.statusLine,
      headers: headersArrayToObject(details.responseHeaders),
      from_cache: details.fromCache
    };
    
    captureSession.events.push(responseEvent);
    
    // Cleanup
    requestBodyMap.delete(details.requestId);
    pendingRequests.delete(details.requestId);
  },
  { urls: ["<all_urls>"] },
  ["responseHeaders"]
);

// Handle failed requests
browser.webRequest.onErrorOccurred.addListener(
  function(details) {
    if (!isRecording) return;
    
    const pending = pendingRequests.get(details.requestId);
    if (!pending) return;
    
    const requestEvent = {
      type: 'http_request',
      event_id: generateUUID(),
      timestamp: pending.timestamp,
      method: pending.method,
      url: pending.url,
      resource_type: pending.type,
      headers: redactSensitiveHeaders(pending.headers || {}),
      body: redactSensitiveData(requestBodyMap.get(details.requestId)),
      error: details.error,
      tab_id: pending.tabId
    };
    
    captureSession.events.push(requestEvent);
    
    requestBodyMap.delete(details.requestId);
    pendingRequests.delete(details.requestId);
  },
  { urls: ["<all_urls>"] }
);

// ============================================
// HELPER FUNCTIONS
// ============================================

function shouldIgnoreRequest(url) {
  const ignorePatterns = [
    /^moz-extension:/,
    /^chrome-extension:/,
    /^about:/,
    /^data:/,
    /google-analytics\.com/,
    /googletagmanager\.com/,
    /facebook\.com\/tr/,
    /doubleclick\.net/,
    /\.woff2?$/,
    /\.ttf$/
  ];
  
  return ignorePatterns.some(pattern => pattern.test(url));
}

function headersArrayToObject(headersArray) {
  if (!headersArray) return {};
  
  const obj = {};
  headersArray.forEach(header => {
    obj[header.name] = header.value;
  });
  return obj;
}

function redactSensitiveHeaders(headers) {
  const sensitiveKeys = ['authorization', 'cookie', 'set-cookie', 'x-api-key', 'api-key'];
  const redacted = { ...headers };
  
  Object.keys(redacted).forEach(key => {
    if (sensitiveKeys.includes(key.toLowerCase())) {
      redacted[key] = '[REDACTED]';
    }
  });
  
  return redacted;
}

function redactSensitiveData(data) {
  if (!data) return data;
  if (typeof data !== 'object') return data;
  
  const sensitiveKeys = ['password', 'passwd', 'pwd', 'secret', 'token', 'api_key', 'apikey'];
  const redacted = JSON.parse(JSON.stringify(data));
  
  function redactObject(obj) {
    Object.keys(obj).forEach(key => {
      if (sensitiveKeys.some(sk => key.toLowerCase().includes(sk))) {
        obj[key] = '[REDACTED]';
      } else if (typeof obj[key] === 'object' && obj[key] !== null) {
        redactObject(obj[key]);
      }
    });
  }
  
  redactObject(redacted);
  return redacted;
}

// ============================================
// SCREENSHOT CAPTURE
// ============================================

async function captureScreenshot(tabId, label = 'manual') {
  if (!isRecording || !captureSession) return null;
  
  try {
    const dataUrl = await browser.tabs.captureVisibleTab(null, {
      format: 'jpeg',
      quality: 70
    });
    
    const screenshotEvent = {
      type: 'screenshot',
      event_id: generateUUID(),
      timestamp: Date.now() - new Date(captureSession.start_time).getTime(),
      label: label,
      data: dataUrl,
      tab_id: tabId
    };
    
    captureSession.events.push(screenshotEvent);
    console.log('[AI Capture] Screenshot captured:', label);
    
    return screenshotEvent.event_id;
  } catch (error) {
    console.error('[AI Capture] Screenshot failed:', error);
    return null;
  }
}

// ============================================
// MESSAGE HANDLING
// ============================================

browser.runtime.onMessage.addListener((message, sender, sendResponse) => {
  switch (message.action) {
    case 'startRecording':
      browser.tabs.query({ active: true, currentWindow: true }).then(tabs => {
        if (tabs[0]) {
          const sessionId = startRecording(tabs[0].id);
          sendResponse({ success: true, sessionId });
        }
      });
      return true;
      
    case 'stopRecording':
      const session = stopRecording();
      sendResponse({ success: true, session });
      return true;
      
    case 'getStatus':
      sendResponse(getRecordingStatus());
      return true;
      
    case 'getSession':
      sendResponse({ session: captureSession });
      return true;
      
    case 'captureScreenshot':
      browser.tabs.query({ active: true, currentWindow: true }).then(tabs => {
        if (tabs[0]) {
          captureScreenshot(tabs[0].id, message.label || 'manual').then(eventId => {
            sendResponse({ success: true, eventId });
          });
        }
      });
      return true;
      
    case 'userAction':
      if (isRecording && captureSession) {
        const actionEvent = {
          type: 'user_action',
          event_id: generateUUID(),
          timestamp: Date.now() - new Date(captureSession.start_time).getTime(),
          action: message.actionType,
          element: message.element,
          value: message.value,
          url: message.url,
          tab_id: sender.tab?.id
        };
        
        captureSession.events.push(actionEvent);
        
        // Track page visits
        if (message.actionType === 'navigation' && message.url) {
          if (!captureSession.summary.pages_visited.includes(message.url)) {
            captureSession.summary.pages_visited.push(message.url);
          }
        }
      }
      sendResponse({ success: true });
      return true;
      
    case 'exportSession':
      if (captureSession) {
        // Create export without large screenshot data if requested
        let exportData = captureSession;
        if (message.excludeScreenshots) {
          exportData = JSON.parse(JSON.stringify(captureSession));
          exportData.events = exportData.events.filter(e => e.type !== 'screenshot');
        }
        sendResponse({ success: true, data: exportData });
      } else {
        sendResponse({ success: false, error: 'No session to export' });
      }
      return true;
  }
});

// ============================================
// TAB NAVIGATION TRACKING
// ============================================

browser.tabs.onUpdated.addListener((tabId, changeInfo, tab) => {
  if (!isRecording || !captureSession) return;
  
  if (changeInfo.status === 'complete') {
    const navEvent = {
      type: 'page_load',
      event_id: generateUUID(),
      timestamp: Date.now() - new Date(captureSession.start_time).getTime(),
      url: tab.url,
      title: tab.title,
      tab_id: tabId
    };
    
    captureSession.events.push(navEvent);
    
    if (!captureSession.summary.pages_visited.includes(tab.url)) {
      captureSession.summary.pages_visited.push(tab.url);
    }
    
    // Auto-capture screenshot on page load
    captureScreenshot(tabId, 'page_load');
  }
});

console.log('[AI Capture] Background script loaded');
