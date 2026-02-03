/**
 * AI Capture Extension - Content Script
 * Handles user interaction tracking (clicks, inputs, form submissions)
 * Runs in the context of web pages
 */

// ============================================
// STATE
// ============================================

let isRecording = false;
let lastInputValues = new Map();

// ============================================
// ELEMENT SELECTOR GENERATION
// ============================================

function getElementSelector(element) {
    if (!element || element === document) return null;

    // Try ID first
    if (element.id) {
        return {
            css: `#${CSS.escape(element.id)}`,
            xpath: `//*[@id="${element.id}"]`,
            type: 'id'
        };
    }

    // Try unique attributes
    const uniqueAttrs = ['data-testid', 'data-cy', 'data-test', 'name', 'aria-label'];
    for (const attr of uniqueAttrs) {
        const value = element.getAttribute(attr);
        if (value) {
            return {
                css: `[${attr}="${CSS.escape(value)}"]`,
                xpath: `//*[@${attr}="${value}"]`,
                type: attr
            };
        }
    }

    // Build CSS path
    const path = [];
    let current = element;

    while (current && current !== document.body && path.length < 5) {
        let selector = current.tagName.toLowerCase();

        if (current.className && typeof current.className === 'string') {
            const classes = current.className.trim().split(/\s+/).filter(c => c && !c.includes(':'));
            if (classes.length > 0) {
                selector += '.' + classes.slice(0, 2).map(c => CSS.escape(c)).join('.');
            }
        }

        // Add nth-child if needed for uniqueness
        const siblings = current.parentElement?.children;
        if (siblings && siblings.length > 1) {
            const sameTagSiblings = Array.from(siblings).filter(s => s.tagName === current.tagName);
            if (sameTagSiblings.length > 1) {
                const index = sameTagSiblings.indexOf(current) + 1;
                selector += `:nth-of-type(${index})`;
            }
        }

        path.unshift(selector);
        current = current.parentElement;
    }

    return {
        css: path.join(' > '),
        xpath: generateXPath(element),
        type: 'path'
    };
}

function generateXPath(element) {
    if (!element) return '';
    if (element.id) return `//*[@id="${element.id}"]`;

    const parts = [];
    let current = element;

    while (current && current.nodeType === Node.ELEMENT_NODE) {
        let index = 1;
        let sibling = current.previousSibling;

        while (sibling) {
            if (sibling.nodeType === Node.ELEMENT_NODE && sibling.tagName === current.tagName) {
                index++;
            }
            sibling = sibling.previousSibling;
        }

        const tagName = current.tagName.toLowerCase();
        parts.unshift(`${tagName}[${index}]`);
        current = current.parentNode;

        if (parts.length > 6) break;
    }

    return '/' + parts.join('/');
}

// ============================================
// ELEMENT INFO EXTRACTION
// ============================================

function getElementInfo(element) {
    if (!element) return null;

    const selector = getElementSelector(element);
    const rect = element.getBoundingClientRect();

    return {
        tag: element.tagName.toLowerCase(),
        selector: selector,
        text: (element.innerText || element.textContent || '').slice(0, 100).trim(),
        value: element.value || null,
        type: element.type || null,
        name: element.name || null,
        placeholder: element.placeholder || null,
        href: element.href || null,
        role: element.getAttribute('role') || null,
        ariaLabel: element.getAttribute('aria-label') || null,
        position: {
            x: Math.round(rect.x),
            y: Math.round(rect.y),
            width: Math.round(rect.width),
            height: Math.round(rect.height)
        }
    };
}

// ============================================
// VALUE REDACTION
// ============================================

function shouldRedactValue(element) {
    if (!element) return false;

    const sensitiveTypes = ['password'];
    const sensitiveNames = ['password', 'passwd', 'pwd', 'secret', 'ssn', 'creditcard', 'cvv', 'cvc'];

    const type = (element.type || '').toLowerCase();
    const name = (element.name || '').toLowerCase();
    const id = (element.id || '').toLowerCase();

    return sensitiveTypes.includes(type) ||
        sensitiveNames.some(s => name.includes(s) || id.includes(s));
}

function getRedactedValue(element) {
    if (shouldRedactValue(element)) {
        return '[REDACTED]';
    }
    return element.value || null;
}

// ============================================
// EVENT TRACKING
// ============================================

function sendUserAction(actionType, element, additionalData = {}) {
    if (!isRecording) return;

    const message = {
        action: 'userAction',
        actionType: actionType,
        element: getElementInfo(element),
        url: window.location.href,
        timestamp: Date.now(),
        ...additionalData
    };

    browser.runtime.sendMessage(message).catch(() => { });
}

// Click handler
document.addEventListener('click', (event) => {
    if (!isRecording) return;

    const target = event.target;

    sendUserAction('click', target, {
        value: target.tagName === 'A' ? target.href : null,
        button: event.button
    });
}, true);

// Input handler (debounced to capture final value)
document.addEventListener('input', (event) => {
    if (!isRecording) return;

    const target = event.target;
    const inputId = target.id || target.name || getElementSelector(target)?.css;

    // Store the latest value
    lastInputValues.set(inputId, {
        element: target,
        value: getRedactedValue(target),
        timestamp: Date.now()
    });
}, true);

// Blur handler (capture final input value)
document.addEventListener('blur', (event) => {
    if (!isRecording) return;

    const target = event.target;
    if (!['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName)) return;

    sendUserAction('input', target, {
        value: getRedactedValue(target),
        inputType: target.type || 'text'
    });
}, true);

// Change handler (for selects and checkboxes)
document.addEventListener('change', (event) => {
    if (!isRecording) return;

    const target = event.target;

    if (target.tagName === 'SELECT') {
        sendUserAction('select', target, {
            value: target.value,
            selectedText: target.options[target.selectedIndex]?.text
        });
    } else if (target.type === 'checkbox' || target.type === 'radio') {
        sendUserAction('toggle', target, {
            value: target.checked
        });
    }
}, true);

// Form submission handler
document.addEventListener('submit', (event) => {
    if (!isRecording) return;

    const form = event.target;
    const formData = {};

    // Collect form data
    const inputs = form.querySelectorAll('input, select, textarea');
    inputs.forEach(input => {
        const name = input.name || input.id;
        if (name) {
            formData[name] = shouldRedactValue(input) ? '[REDACTED]' : input.value;
        }
    });

    sendUserAction('form_submit', form, {
        formAction: form.action,
        formMethod: form.method,
        formData: formData
    });
}, true);

// Keyboard handler (for Enter key submissions)
document.addEventListener('keydown', (event) => {
    if (!isRecording) return;

    if (event.key === 'Enter' && event.target.tagName === 'INPUT') {
        sendUserAction('key_enter', event.target, {
            value: getRedactedValue(event.target)
        });
    }
}, true);

// Scroll handler (debounced)
let scrollTimeout;
document.addEventListener('scroll', () => {
    if (!isRecording) return;

    clearTimeout(scrollTimeout);
    scrollTimeout = setTimeout(() => {
        sendUserAction('scroll', document.documentElement, {
            scrollX: window.scrollX,
            scrollY: window.scrollY,
            scrollHeight: document.documentElement.scrollHeight
        });
    }, 500);
}, true);

// ============================================
// NAVIGATION TRACKING
// ============================================

// Track page visibility changes
document.addEventListener('visibilitychange', () => {
    if (!isRecording) return;

    sendUserAction('visibility_change', document.documentElement, {
        visible: document.visibilityState === 'visible'
    });
});

// Track hash changes (SPA navigation)
window.addEventListener('hashchange', (event) => {
    if (!isRecording) return;

    sendUserAction('navigation', document.documentElement, {
        from: event.oldURL,
        to: event.newURL,
        navigationType: 'hash'
    });
});

// Track popstate (browser back/forward)
window.addEventListener('popstate', () => {
    if (!isRecording) return;

    sendUserAction('navigation', document.documentElement, {
        url: window.location.href,
        navigationType: 'popstate'
    });
});

// ============================================
// DOM MUTATION OBSERVATION
// ============================================

const mutationObserver = new MutationObserver((mutations) => {
    if (!isRecording) return;

    // Look for significant DOM changes (modals, dynamic content)
    for (const mutation of mutations) {
        if (mutation.type === 'childList' && mutation.addedNodes.length > 0) {
            for (const node of mutation.addedNodes) {
                if (node.nodeType === Node.ELEMENT_NODE) {
                    // Check for modal/dialog patterns
                    const isModal =
                        node.getAttribute('role') === 'dialog' ||
                        node.classList?.contains('modal') ||
                        node.classList?.contains('popup') ||
                        node.classList?.contains('overlay');

                    if (isModal) {
                        sendUserAction('modal_opened', node, {
                            modalType: node.getAttribute('role') || 'unknown'
                        });
                    }
                }
            }
        }
    }
});

// ============================================
// MESSAGE HANDLING
// ============================================

browser.runtime.onMessage.addListener((message, sender, sendResponse) => {
    switch (message.action) {
        case 'startRecording':
            isRecording = true;
            lastInputValues.clear();

            // Start observing DOM mutations
            mutationObserver.observe(document.body, {
                childList: true,
                subtree: true
            });

            // Send initial page state
            sendUserAction('recording_started', document.documentElement, {
                title: document.title,
                url: window.location.href
            });

            console.log('[AI Capture] Content script recording started');
            sendResponse({ success: true });
            break;

        case 'stopRecording':
            isRecording = false;
            mutationObserver.disconnect();

            console.log('[AI Capture] Content script recording stopped');
            sendResponse({ success: true });
            break;

        case 'getPageInfo':
            sendResponse({
                url: window.location.href,
                title: document.title,
                readyState: document.readyState
            });
            break;
    }

    return true;
});

// ============================================
// INITIALIZATION
// ============================================

console.log('[AI Capture] Content script loaded on:', window.location.href);
