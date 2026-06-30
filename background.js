// State
let activeDomain = '';
let startTime = Date.now();
let isIdle = false;

// Open dashboard on extension icon click
chrome.action.onClicked.addListener(() => {
  chrome.tabs.create({ url: 'dashboard.html' });
});

// Watch active tab activation
chrome.tabs.onActivated.addListener(activeInfo => {
  chrome.tabs.get(activeInfo.tabId, (tab) => {
    if (chrome.runtime.lastError || !tab) return;
    handleTabSwitch(tab.url);
  });
});

// Watch tab updates (e.g. navigation)
chrome.tabs.onUpdated.addListener((tabId, changeInfo, tab) => {
  if (changeInfo.url && tab.active) {
    handleTabSwitch(changeInfo.url);
  }
});

// Idle monitoring
chrome.idle.setDetectionInterval(60); // 1 minute threshold
chrome.idle.onStateChanged.addListener((state) => {
  if (state === 'idle' || state === 'locked') {
    isIdle = true;
    logTime();
  } else {
    isIdle = false;
    startTime = Date.now();
  }
});

function handleTabSwitch(url) {
  if (isIdle) return;

  // Log previous domain time before switching
  logTime();

  if (url) {
    try {
      const urlObj = new URL(url);
      if (urlObj.protocol.startsWith('http')) {
        const host = urlObj.hostname;
        if (host && host.trim() !== '') {
          activeDomain = host;
          startTime = Date.now();
          return;
        }
      }
    } catch (e) {
      // Ignored non-standard URLs (chrome:// etc.)
    }
  }

  activeDomain = '';
}

function logTime() {
  if (!activeDomain || activeDomain.trim() === '') return;

  const duration = Math.round((Date.now() - startTime) / 1000); // in seconds
  if (duration <= 0) return;

  chrome.storage.local.get(['time_logs'], (result) => {
    const logs = result.time_logs || {};
    
    // Structure: logs[domain] = total seconds
    if (!logs[activeDomain]) {
      logs[activeDomain] = 0;
    }
    
    logs[activeDomain] += duration;
    startTime = Date.now();

    chrome.storage.local.set({ time_logs: logs });
  });
}
