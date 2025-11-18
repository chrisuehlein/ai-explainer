/**
 * Options Page Script
 *
 * Manages the extension's settings page where users configure their
 * OpenAI API key, preferred model, language, and custom system prompt.
 * Settings are stored in Chrome's sync storage for cross-device persistence.
 */

/**
 * Load saved settings when the page opens.
 * Populates form fields with current values from storage.
 */
document.addEventListener('DOMContentLoaded', async () => {
  const settings = await chrome.storage.sync.get({
    apiKey: '',
    model: 'gpt-4o',
    language: 'English',
    systemPrompt: 'You are a helpful assistant that explains concepts clearly and concisely. When given a selected text and page context, provide well-formatted explanations using markdown. Use **bold** for key terms, *italics* for emphasis, bullet points for lists, and `code` for technical terms. Structure your responses with clear sections and make them easy to scan.'
  });

  document.getElementById('apiKey').value = settings.apiKey;
  document.getElementById('model').value = settings.model;
  document.getElementById('language').value = settings.language;
  document.getElementById('systemPrompt').value = settings.systemPrompt;
});

/**
 * Handle form submission to save settings.
 * Validates input and stores to Chrome sync storage.
 */
document.getElementById('settingsForm').addEventListener('submit', async (e) => {
  e.preventDefault();

  const apiKey = document.getElementById('apiKey').value.trim();
  const model = document.getElementById('model').value;
  const language = document.getElementById('language').value.trim();
  const systemPrompt = document.getElementById('systemPrompt').value.trim();

  // Validate required fields
  if (!apiKey) {
    showStatus('Please enter an API key', 'error');
    return;
  }

  try {
    await chrome.storage.sync.set({
      apiKey,
      model,
      language,
      systemPrompt
    });

    showStatus('Settings saved successfully!', 'success');
  } catch (error) {
    showStatus('Error saving settings: ' + error.message, 'error');
  }
});

/**
 * Displays a status message to the user.
 * Success messages auto-hide after 3 seconds.
 *
 * @param {string} message - The message to display
 * @param {string} type - The message type ('success' or 'error')
 */
function showStatus(message, type) {
  const statusDiv = document.getElementById('status');
  statusDiv.textContent = message;
  statusDiv.className = `status ${type}`;
  statusDiv.style.display = 'block';

  if (type === 'success') {
    setTimeout(() => {
      statusDiv.style.display = 'none';
    }, 3000);
  }
}
