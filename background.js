/**
 * Background Service Worker
 *
 * This script runs as the extension's service worker and handles all communication
 * with the OpenAI API. It acts as a secure intermediary between the content script
 * and external APIs, ensuring that sensitive data like API keys never touch the
 * page context.
 *
 * Key responsibilities:
 * - Receiving explanation requests from content scripts
 * - Building context-aware prompts for the AI
 * - Making authenticated requests to OpenAI
 * - Managing the context menu integration
 * - Dynamically injecting content scripts when needed
 */

/**
 * Message listener for handling requests from content scripts.
 * Uses async response pattern required by Chrome's messaging API.
 */
chrome.runtime.onMessage.addListener((request, sender, sendResponse) => {
  if (request.action === 'explainText') {
    handleExplainText(request.data)
      .then(response => sendResponse(response))
      .catch(error => sendResponse({ error: error.message }));

    // Return true to indicate we'll send a response asynchronously.
    // This keeps the message channel open until sendResponse is called.
    return true;
  }
});

/**
 * Processes a text explanation request by fetching settings, building
 * the prompt with full context, and calling the OpenAI API.
 *
 * @param {Object} data - The request data from the content script
 * @param {string} data.selectedText - The text the user selected
 * @param {Object} data.pageContext - Page metadata (title, URL, content)
 * @param {Object} data.surroundingContext - Text before/after selection
 * @returns {Object} The explanation response or error
 */
async function handleExplainText(data) {
  const { selectedText, pageContext, surroundingContext } = data;

  try {
    // Retrieve user settings with defaults.
    // Using sync storage allows settings to persist across devices.
    const settings = await chrome.storage.sync.get({
      apiKey: '',
      model: 'gpt-4o',
      language: 'English',
      systemPrompt: 'You are a helpful assistant that explains concepts clearly and concisely. When given a selected text and page context, provide well-formatted explanations using markdown. Use **bold** for key terms, *italics* for emphasis, bullet points for lists, and `code` for technical terms. Structure your responses with clear sections and make them easy to scan.'
    });

    if (!settings.apiKey) {
      throw new Error('Please set your OpenAI API key in the extension settings');
    }

    // Build the prompt with all available context
    const userPrompt = buildPrompt(selectedText, pageContext, surroundingContext, settings.language);

    // Make the API request
    const explanation = await callOpenAI(
      settings.apiKey,
      settings.model,
      settings.systemPrompt,
      userPrompt
    );

    return { explanation };
  } catch (error) {
    console.error('Error explaining text:', error);
    throw error;
  }
}

/**
 * Constructs a detailed prompt that includes the selected text along with
 * relevant page context. This context helps the AI provide more accurate
 * and relevant explanations.
 *
 * @param {string} selectedText - The text to explain
 * @param {Object} pageContext - Metadata about the current page
 * @param {Object} surroundingContext - The paragraph containing the selection
 * @param {string} language - The language for the explanation
 * @returns {string} The formatted prompt for the AI
 */
function buildPrompt(selectedText, pageContext, surroundingContext, language) {
  return `Please explain the following selected text in ${language}:

SELECTED TEXT: "${selectedText}"

PAGE CONTEXT:
- URL: ${pageContext.url}
- Page Title: ${pageContext.title}
- Description: ${pageContext.description}
- Main Headings: ${pageContext.headings}

SURROUNDING CONTEXT:
${surroundingContext.fullParagraph}

PAGE CONTENT EXCERPT:
${pageContext.content.substring(0, 2000)}

Please provide a well-formatted explanation using markdown:

**Structure your response with:**
1. A brief, clear definition (1-2 sentences)
2. Context-specific meaning on this page
3. Key points or relevant details (use bullet points if helpful)
4. Any important related concepts (if applicable)

**Formatting guidelines:**
- Use **bold** for emphasis on key terms
- Use *italics* for subtle emphasis
- Use bullet points (-) or numbered lists for clarity
- Use \`code\` formatting for technical terms, if applicable
- Keep paragraphs concise and readable
- Use proper spacing between sections

Keep the explanation concise but comprehensive. Make it easy to scan and understand.`;
}

/**
 * Makes an authenticated request to the OpenAI Chat Completions API.
 *
 * @param {string} apiKey - The user's OpenAI API key
 * @param {string} model - The model to use (e.g., 'gpt-4o', 'gpt-3.5-turbo')
 * @param {string} systemPrompt - Instructions for the AI's behavior
 * @param {string} userPrompt - The actual query with context
 * @returns {string} The AI-generated explanation
 * @throws {Error} If the API request fails
 */
async function callOpenAI(apiKey, model, systemPrompt, userPrompt) {
  const response = await fetch('https://api.openai.com/v1/chat/completions', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'Authorization': `Bearer ${apiKey}`
    },
    body: JSON.stringify({
      model: model,
      messages: [
        {
          role: 'system',
          content: systemPrompt
        },
        {
          role: 'user',
          content: userPrompt
        }
      ],
      temperature: 0.7,  // Balanced between creativity and consistency
      max_tokens: 1000   // Enough for detailed explanations without excessive cost
    })
  });

  if (!response.ok) {
    const error = await response.json();
    throw new Error(error.error?.message || 'OpenAI API request failed');
  }

  const data = await response.json();
  return data.choices[0].message.content;
}

/**
 * Creates the context menu item when the extension is installed.
 * This allows users to right-click selected text and choose "Explain with AI".
 */
chrome.runtime.onInstalled.addListener(() => {
  chrome.contextMenus.create({
    id: 'explainText',
    title: 'Explain with AI',
    contexts: ['selection']  // Only show when text is selected
  });
});

/**
 * Checks if the content script is already loaded in a tab by sending a ping.
 *
 * @param {number} tabId - The ID of the tab to check
 * @returns {boolean} True if content script responds, false otherwise
 */
async function isContentScriptLoaded(tabId) {
  try {
    const response = await chrome.tabs.sendMessage(tabId, { action: 'ping' });
    return response && response.pong;
  } catch (error) {
    return false;
  }
}

/**
 * Injects the content script and styles into a tab if not already present.
 * This is necessary for context menu usage on pages where the content script
 * wasn't automatically injected (e.g., pages opened before extension install).
 *
 * @param {number} tabId - The ID of the tab to inject into
 * @throws {Error} If injection fails (e.g., on chrome:// pages)
 */
async function ensureContentScript(tabId) {
  const isLoaded = await isContentScriptLoaded(tabId);

  if (!isLoaded) {
    console.log('Content script not loaded, injecting...');
    try {
      // Inject scripts in the correct order due to dependencies.
      // The markdown parser and cache manager must load before content.js
      await chrome.scripting.executeScript({
        target: { tabId: tabId },
        files: ['markdown-parser.js']
      });

      await chrome.scripting.executeScript({
        target: { tabId: tabId },
        files: ['cache-manager.js']
      });

      await chrome.scripting.executeScript({
        target: { tabId: tabId },
        files: ['content.js']
      });

      // Inject the stylesheet for the modal UI
      await chrome.scripting.insertCSS({
        target: { tabId: tabId },
        files: ['styles.css']
      });

      console.log('Content script injected successfully');

      // Brief delay to allow scripts to initialize
      await new Promise(resolve => setTimeout(resolve, 100));
    } catch (error) {
      console.error('Failed to inject content script:', error);
      throw new Error('Cannot run on this page. Extension content scripts are not allowed on chrome:// or browser-specific pages.');
    }
  }
}

/**
 * Handles clicks on the "Explain with AI" context menu item.
 * Ensures the content script is loaded, then sends the explanation request.
 */
chrome.contextMenus.onClicked.addListener(async (info, tab) => {
  console.log('Context menu clicked:', info);

  if (info.menuItemId === 'explainText') {
    try {
      // Make sure content script is available
      await ensureContentScript(tab.id);

      // Send message to content script to show modal and fetch explanation
      await chrome.tabs.sendMessage(tab.id, {
        action: 'explainFromContextMenu',
        selectionText: info.selectionText
      });
      console.log('Message sent to content script');
    } catch (error) {
      console.error('Error sending message to content script:', error);

      if (error.message.includes('Cannot run on this page')) {
        console.warn('Cannot use extension on this page type');
      }
    }
  }
});
