/**
 * Popup Script
 *
 * Controls the extension popup that appears when clicking the toolbar icon.
 * Displays configuration status, cache statistics, and provides quick access
 * to settings and cache management.
 */

/**
 * Initialize popup when it opens.
 * Loads current configuration status and cache statistics.
 */
document.addEventListener('DOMContentLoaded', async () => {
  const settings = await chrome.storage.sync.get({
    apiKey: '',
    model: 'gpt-4o',
    language: 'English'
  });

  const statusDiv = document.getElementById('status');

  // Display configuration status
  if (settings.apiKey) {
    statusDiv.className = 'status configured';
    statusDiv.innerHTML = `
      <strong>Configured</strong><br>
      Model: ${settings.model}<br>
      Language: ${settings.language}
    `;
  } else {
    statusDiv.className = 'status not-configured';
    statusDiv.innerHTML = `
      <strong>Not Configured</strong><br>
      Please add your OpenAI API key in settings
    `;
  }

  // Load and display cache statistics
  await updateCacheStats();
});

/**
 * Opens the extension settings page.
 */
document.getElementById('openSettings').addEventListener('click', () => {
  chrome.runtime.openOptionsPage();
});

/**
 * Shows a confirmation message that the extension is ready to use.
 * Only works if the API key has been configured.
 */
document.getElementById('testExtension').addEventListener('click', async () => {
  const settings = await chrome.storage.sync.get({ apiKey: '' });

  if (!settings.apiKey) {
    alert('Please configure your OpenAI API key first!');
    return;
  }

  alert('Extension is ready! Go to any webpage, select text, and press Alt+E to get an AI explanation.');
});

/**
 * Fetches and displays current cache statistics.
 */
async function updateCacheStats() {
  const cache = new ExplanationCache();
  const stats = await cache.getStats();

  const statsDiv = document.getElementById('cacheStats');

  if (stats.totalEntries === 0) {
    statsDiv.textContent = 'No cached explanations yet';
  } else {
    const sizeKB = (stats.totalSize / 1024).toFixed(1);
    statsDiv.innerHTML = `
      <strong>${stats.totalEntries}</strong> explanations cached<br>
      <strong>${sizeKB} KB</strong> storage used<br>
      <strong>${stats.totalAccesses}</strong> total accesses
    `;
  }
}

/**
 * Clears all cached explanations after user confirmation.
 */
document.getElementById('clearCache').addEventListener('click', async () => {
  if (confirm('Are you sure you want to clear all cached explanations?')) {
    const cache = new ExplanationCache();
    await cache.clearCache();
    await updateCacheStats();
    alert('Cache cleared successfully!');
  }
});
