/**
 * AI Capture Extension - Popup Script
 */

// DOM Elements
const statusIndicator = document.getElementById('statusIndicator');
const recordBtn = document.getElementById('recordBtn');
const screenshotBtn = document.getElementById('screenshotBtn');
const timerDisplay = document.getElementById('timerDisplay');
const timerValue = document.getElementById('timerValue');
const httpCount = document.getElementById('httpCount');
const actionCount = document.getElementById('actionCount');
const pageCount = document.getElementById('pageCount');
const duration = document.getElementById('duration');
const exportSection = document.getElementById('exportSection');
const dynamicSection = document.getElementById('dynamicSection');
const dynamicList = document.getElementById('dynamicList');
const downloadBtn = document.getElementById('downloadBtn');
const copyBtn = document.getElementById('copyBtn');
const includeScreenshots = document.getElementById('includeScreenshots');
const exportInfo = document.getElementById('exportInfo');

let timerInterval = null;
let startTime = null;

// Initialize
document.addEventListener('DOMContentLoaded', () => {
    updateStatus();
    setInterval(updateStatus, 1000);
});

// Update UI based on recording status
async function updateStatus() {
    try {
        const status = await browser.runtime.sendMessage({ action: 'getStatus' });

        if (status.isRecording) {
            statusIndicator.className = 'status-indicator recording';
            statusIndicator.querySelector('.status-text').textContent = 'Recording';
            recordBtn.classList.add('recording');
            recordBtn.querySelector('.btn-icon').textContent = '⏹';
            recordBtn.querySelector('.btn-text').textContent = 'Stop Recording';
            screenshotBtn.disabled = false;
            timerDisplay.classList.add('recording');
            exportSection.style.display = 'none';
            dynamicSection.style.display = 'none';

            if (!startTime && status.startTime) {
                startTime = new Date(status.startTime);
                startTimer();
            }

            // Update stats
            const session = await browser.runtime.sendMessage({ action: 'getSession' });
            if (session.session) {
                updateStats(session.session);
            }
        } else {
            statusIndicator.className = 'status-indicator ready';
            statusIndicator.querySelector('.status-text').textContent = 'Ready';
            recordBtn.classList.remove('recording');
            recordBtn.querySelector('.btn-icon').textContent = '⏺';
            recordBtn.querySelector('.btn-text').textContent = 'Start Recording';
            screenshotBtn.disabled = true;
            timerDisplay.classList.remove('recording');

            stopTimer();

            // Show export if session exists
            const session = await browser.runtime.sendMessage({ action: 'getSession' });
            if (session.session && session.session.events.length > 0) {
                exportSection.style.display = 'block';
                updateStats(session.session);
                showDynamicValues(session.session);
            }
        }
    } catch (e) {
        console.error('Status update error:', e);
    }
}

function updateStats(session) {
    const http = session.events.filter(e => e.type === 'http_request').length;
    const actions = session.events.filter(e => e.type === 'user_action').length;
    const pages = session.summary.pages_visited.length;

    httpCount.textContent = http;
    actionCount.textContent = actions;
    pageCount.textContent = pages;
}

function showDynamicValues(session) {
    const values = session.summary.dynamic_values_detected || [];
    if (values.length > 0) {
        dynamicSection.style.display = 'block';
        dynamicList.innerHTML = values.map(v =>
            `<span class="dynamic-tag">${v.name} (${v.occurrences})</span>`
        ).join('');
    }
}

function startTimer() {
    if (timerInterval) return;
    timerInterval = setInterval(() => {
        if (!startTime) return;
        const elapsed = Date.now() - startTime.getTime();
        timerValue.textContent = formatTime(elapsed);
        duration.textContent = formatDuration(elapsed);
    }, 100);
}

function stopTimer() {
    if (timerInterval) {
        clearInterval(timerInterval);
        timerInterval = null;
    }
    startTime = null;
}

function formatTime(ms) {
    const s = Math.floor(ms / 1000);
    const m = Math.floor(s / 60);
    const h = Math.floor(m / 60);
    return `${pad(h)}:${pad(m % 60)}:${pad(s % 60)}`;
}

function formatDuration(ms) {
    const s = Math.floor(ms / 1000);
    const m = Math.floor(s / 60);
    return `${pad(m)}:${pad(s % 60)}`;
}

function pad(n) { return n.toString().padStart(2, '0'); }

// Record Button
recordBtn.addEventListener('click', async () => {
    const status = await browser.runtime.sendMessage({ action: 'getStatus' });

    if (status.isRecording) {
        await browser.runtime.sendMessage({ action: 'stopRecording' });
        showExportInfo('Recording stopped. Ready to export.', false);
    } else {
        await browser.runtime.sendMessage({ action: 'startRecording' });
        timerValue.textContent = '00:00:00';
    }

    updateStatus();
});

// Screenshot Button
screenshotBtn.addEventListener('click', async () => {
    await browser.runtime.sendMessage({ action: 'captureScreenshot', label: 'manual' });
    showExportInfo('Screenshot captured!', false);
});

// Download Button
downloadBtn.addEventListener('click', async () => {
    try {
        showExportInfo('Preparing download...', false);

        const exclude = !includeScreenshots.checked;
        const response = await browser.runtime.sendMessage({
            action: 'exportSession',
            excludeScreenshots: exclude
        });

        if (response.success) {
            const jsonString = JSON.stringify(response.data, null, 2);
            const filename = `capture_${response.data.session_id.slice(0, 8)}_${Date.now()}.json`;

            // Create download using anchor element (more reliable than browser.downloads)
            const blob = new Blob([jsonString], { type: 'application/json' });
            const url = URL.createObjectURL(blob);

            const a = document.createElement('a');
            a.href = url;
            a.download = filename;
            document.body.appendChild(a);
            a.click();
            document.body.removeChild(a);

            // Clean up blob URL after a delay
            setTimeout(() => URL.revokeObjectURL(url), 1000);

            const sizeKB = Math.round(jsonString.length / 1024);
            showExportInfo(`Downloaded: ${filename} (${sizeKB} KB)`, false);
        } else {
            showExportInfo('Export failed: ' + response.error, true);
        }
    } catch (error) {
        console.error('Download error:', error);
        showExportInfo('Download error: ' + error.message, true);
    }
});

// Copy Button
copyBtn.addEventListener('click', async () => {
    try {
        showExportInfo('Copying to clipboard...', false);

        const exclude = !includeScreenshots.checked;
        const response = await browser.runtime.sendMessage({
            action: 'exportSession',
            excludeScreenshots: exclude
        });

        if (response.success) {
            const jsonString = JSON.stringify(response.data, null, 2);
            await navigator.clipboard.writeText(jsonString);
            const sizeKB = Math.round(jsonString.length / 1024);
            showExportInfo(`Copied to clipboard! (${sizeKB} KB)`, false);
        } else {
            showExportInfo('Copy failed: ' + response.error, true);
        }
    } catch (error) {
        console.error('Copy error:', error);
        showExportInfo('Copy error: ' + error.message, true);
    }
});

function showExportInfo(message, isError) {
    exportInfo.textContent = message;
    exportInfo.className = 'export-info visible' + (isError ? ' error' : '');
    setTimeout(() => { exportInfo.className = 'export-info'; }, 3000);
}
