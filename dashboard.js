// Initialize License Manager
const licenseManager = new LicenseManager('kycbzoj');

// DOM Elements
const totalTimeVal = document.getElementById('total-time-val');
const trackedCountVal = document.getElementById('tracked-count-val');
const chartContainer = document.getElementById('chart-container');
const exportCsvBtn = document.getElementById('export-csv-btn');

// Sidebar / License Elements
const licensePromoCard = document.getElementById('license-promo-card');
const proActiveCard = document.getElementById('pro-active-card');
const proEmail = document.getElementById('pro-email');
const settingsLink = document.getElementById('settings-link');

// Modal Elements
const settingsModal = document.getElementById('settings-modal');
const closeModalBtn = document.getElementById('close-modal-btn');
const licenseKeyInput = document.getElementById('license-key-input');
const verifyBtn = document.getElementById('verify-btn');
const licenseInputGroup = document.getElementById('license-input-group');
const licenseActiveGroup = document.getElementById('license-active-group');
const licenseEmail = document.getElementById('license-email');
const deactivateBtn = document.getElementById('deactivate-btn');

let isProUser = false;
let timeLogs = {};

document.addEventListener('DOMContentLoaded', async () => {
  await checkLicense();
  setupEventListeners();
  loadLogs();
});

function setupEventListeners() {
  settingsLink.addEventListener('click', (e) => {
    e.preventDefault();
    settingsModal.classList.remove('hidden');
  });

  closeModalBtn.addEventListener('click', () => {
    settingsModal.classList.add('hidden');
  });

  verifyBtn.addEventListener('click', handleVerifyLicense);
  deactivateBtn.addEventListener('click', handleDeactivateLicense);
  exportCsvBtn.addEventListener('click', handleExportCSV);
}

async function checkLicense() {
  const isValid = await licenseManager.checkLicenseStatus();
  isProUser = isValid;

  chrome.storage.local.get(['license_info'], (result) => {
    const info = result.license_info;
    updateLicenseUI(isValid, info);
  });
}

function updateLicenseUI(isValid, info) {
  if (isValid && info) {
    licensePromoCard.classList.add('hidden');
    proActiveCard.classList.remove('hidden');
    proEmail.textContent = info.email;
    licenseEmail.textContent = info.email;

    licenseInputGroup.classList.add('hidden');
    licenseActiveGroup.classList.remove('hidden');
    exportCsvBtn.textContent = '📥 Export CSV';
  } else {
    licensePromoCard.classList.remove('hidden');
    proActiveCard.classList.add('hidden');

    licenseInputGroup.classList.remove('hidden');
    licenseActiveGroup.classList.add('hidden');
    exportCsvBtn.textContent = '📥 Export CSV (Pro)';
  }
}

async function handleVerifyLicense() {
  const key = licenseKeyInput.value.trim();
  verifyBtn.disabled = true;
  verifyBtn.textContent = 'Activating...';

  const result = await licenseManager.verifyLicense(key);
  
  verifyBtn.disabled = false;
  verifyBtn.textContent = 'Activate Pro';

  alert(result.message);
  if (result.success) {
    isProUser = true;
    checkLicense();
    loadLogs();
  }
}

async function handleDeactivateLicense() {
  if (confirm('Deactivate license on this device?')) {
    await licenseManager.deactivateLicense();
    isProUser = false;
    checkLicense();
    loadLogs();
  }
}

function loadLogs() {
  chrome.storage.local.get(['time_logs'], (result) => {
    timeLogs = result.time_logs || {};
    // Clean up empty key if it exists in local storage
    if (timeLogs[''] !== undefined) {
      delete timeLogs[''];
      chrome.storage.local.set({ time_logs: timeLogs });
    }
    renderDashboard();
  });
}

function renderDashboard() {
  chartContainer.innerHTML = '';
  
  const domains = Object.keys(timeLogs);
  if (domains.length === 0) {
    chartContainer.innerHTML = '<p class="empty-state">No time tracked yet. Visit websites to populate metrics!</p>';
    totalTimeVal.textContent = '0h 0m';
    trackedCountVal.textContent = '0';
    return;
  }

  // Sort domains by time spent descending, filtering out empty domains
  let sortedDomains = domains
    .filter(d => d && d.trim() !== '')
    .map(d => ({ domain: d, time: timeLogs[d] }))
    .sort((a, b) => b.time - a.time);

  // Enforce Free tier limit (3 domains) in the UI only
  if (!isProUser && sortedDomains.length > 3) {
    sortedDomains = sortedDomains.slice(0, 3);
  }

  trackedCountVal.textContent = sortedDomains.length.toString();

  // Total calculation
  const totalSeconds = sortedDomains.reduce((acc, item) => acc + item.time, 0);
  totalTimeVal.textContent = formatTime(totalSeconds);

  const maxTime = sortedDomains[0].time; // top item for scaling percentages

  sortedDomains.forEach(item => {
    const row = document.createElement('div');
    row.className = 'domain-row';
    
    const percentage = Math.round((item.time / maxTime) * 100);

    row.innerHTML = `
      <div class="domain-info">
        <span class="domain-name">${escapeHTML(item.domain)}</span>
        <span class="domain-time">${formatTime(item.time)}</span>
      </div>
      <div class="progress-bar-container">
        <div class="progress-bar" style="width: ${percentage}%"></div>
      </div>
    `;

    chartContainer.appendChild(row);
  });
}

function handleExportCSV() {
  if (!isProUser) {
    alert('Exporting timesheets is a Pro feature. Please purchase a license or activate your key in settings.');
    settingsModal.classList.remove('hidden');
    return;
  }

  let csvContent = 'data:text/csv;charset=utf-8,Domain,Time Spent (Seconds),Time Spent (Formatted)\n';
  
  Object.keys(timeLogs).forEach(domain => {
    const secs = timeLogs[domain];
    csvContent += `"${domain}",${secs},"${formatTime(secs)}"\n`;
  });

  const encodedUri = encodeURI(csvContent);
  const link = document.createElement('a');
  link.setAttribute('href', encodedUri);
  link.setAttribute('download', `timesheet_export_${Date.now()}.csv`);
  document.body.appendChild(link);
  link.click();
  link.remove();
}

function formatTime(seconds) {
  const h = Math.floor(seconds / 3600);
  const m = Math.floor((seconds % 3600) / 60);
  const s = seconds % 60;

  if (h > 0) {
    return `${h}h ${m}m`;
  }
  if (m > 0) {
    return `${m}m ${s}s`;
  }
  return `${s}s`;
}

function escapeHTML(str) {
  return str.replace(/[&<>'"]/g, 
    tag => ({
      '&': '&amp;',
      '<': '&lt;',
      '>': '&gt;',
      "'": '&#39;',
      '"': '&quot;'
    }[tag] || tag)
  );
}
