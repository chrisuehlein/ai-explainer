/**
 * Content Script
 *
 * This script runs in the context of web pages and handles all user interactions
 * for the AI Explainer extension. It manages text selection detection, modal UI
 * rendering, nested explanations, and communication with the background service worker.
 *
 * Key responsibilities:
 * - Detecting text selection via keyboard shortcuts, mouse gestures, and context menu
 * - Creating and managing the explanation modal
 * - Supporting nested (drill-down) explanations up to 3 levels deep
 * - Caching explanations and highlighting previously explained terms
 * - Formatting AI responses using the markdown parser
 */

// Store reference to the modal element once created
let explanationModal = null;

// Reference to the "Dive Deeper" button for nested explanations
let diveButton = null;

// Track the last selection for context menu support
let lastSelection = null;
let lastSelectionText = '';

// =============================================================================
// Modal Creation and Management
// =============================================================================

/**
 * Creates the modal element if it doesn't exist, then returns it.
 * The modal is only created once and reused for all explanations.
 *
 * @returns {HTMLElement} The modal container element
 */
function createModal() {
  if (explanationModal) return explanationModal;

  const modal = document.createElement('div');
  modal.id = 'ai-explainer-modal';
  modal.innerHTML = `
    <div class="ai-explainer-modal-overlay">
      <div class="ai-explainer-modal-content">
        <div class="ai-explainer-modal-header">
          <h3>AI Explanation</h3>
          <button class="ai-explainer-close">&times;</button>
        </div>
        <div class="ai-explainer-modal-body">
          <div class="ai-explainer-loading">
            <div class="ai-explainer-spinner"></div>
            <p>Analyzing context and generating explanation...</p>
          </div>
          <div class="ai-explainer-result" style="display: none;"></div>
        </div>
      </div>
    </div>
  `;

  document.body.appendChild(modal);

  // Close button click handler
  modal.querySelector('.ai-explainer-close').addEventListener('click', () => {
    hideModal();
  });

  // Click outside modal to close (on the overlay)
  modal.querySelector('.ai-explainer-modal-overlay').addEventListener('click', (e) => {
    if (e.target.classList.contains('ai-explainer-modal-overlay')) {
      hideModal();
    }
  });

  explanationModal = modal;
  return modal;
}

/**
 * Shows the modal with the loading state visible.
 */
function showModal() {
  const modal = createModal();
  modal.style.display = 'block';
  modal.querySelector('.ai-explainer-loading').style.display = 'block';
  modal.querySelector('.ai-explainer-result').style.display = 'none';
}

/**
 * Hides the modal and removes any floating UI elements like the dive button.
 */
function hideModal() {
  if (explanationModal) {
    explanationModal.style.display = 'none';
  }

  // Clean up the dive deeper button if present
  if (diveButton) {
    diveButton.remove();
    diveButton = null;
  }
}

/**
 * Displays the explanation content in the modal. Can append to existing
 * content for nested explanations or replace it entirely.
 *
 * @param {string} html - The formatted HTML to display
 * @param {boolean} append - Whether to append or replace content
 */
function showResult(html, append = false) {
  const modal = createModal();
  const resultDiv = modal.querySelector('.ai-explainer-result');

  if (append) {
    resultDiv.insertAdjacentHTML('beforeend', html);
  } else {
    resultDiv.innerHTML = html;
  }

  modal.querySelector('.ai-explainer-loading').style.display = 'none';
  resultDiv.style.display = 'block';

  // Set up event listeners for nested explanations in the new content
  setupNestedExplanationListeners();
}

/**
 * Displays an error message in the modal.
 *
 * @param {string} message - The error message to display
 */
function showError(message) {
  showResult(`<div class="ai-explainer-error">${message}</div>`);
}

// =============================================================================
// Nested Explanation System
// =============================================================================

/**
 * Sets up event listeners for enabling nested explanations within the modal.
 * This allows users to select text within an explanation and drill deeper.
 */
function setupNestedExplanationListeners() {
  const modal = explanationModal;
  if (!modal) return;

  // Find all explanation divs that support selection
  const explanationDivs = modal.querySelectorAll('.ai-explainer-explanation[data-selectable="true"]');

  explanationDivs.forEach(div => {
    // Remove existing listeners to prevent duplicates when content updates
    div.removeEventListener('click', handleNestedExplanationClick);
    div.removeEventListener('mouseup', handleExplanationSelection);

    // Add fresh listeners
    div.addEventListener('click', handleNestedExplanationClick);
    div.addEventListener('mouseup', handleExplanationSelection);
  });

  // Also listen on the modal body for selections
  const modalBody = modal.querySelector('.ai-explainer-modal-body');
  if (modalBody) {
    modalBody.removeEventListener('mouseup', handleExplanationSelection);
    modalBody.addEventListener('mouseup', handleExplanationSelection);
  }
}

/**
 * Handles text selection within an explanation to show the "Dive Deeper" button.
 * The button appears near the selection and allows drilling into the concept.
 *
 * @param {MouseEvent} e - The mouseup event
 */
function handleExplanationSelection(e) {
  const selection = window.getSelection();
  const selectedText = selection.toString().trim();

  // Remove any existing button first
  if (diveButton) {
    diveButton.remove();
    diveButton = null;
  }

  // Only show button if text is selected within a selectable explanation
  if (!selectedText || !e.target.closest('.ai-explainer-explanation[data-selectable="true"]')) {
    return;
  }

  // Position the button below the selection
  const range = selection.getRangeAt(0);
  const rect = range.getBoundingClientRect();

  diveButton = document.createElement('button');
  diveButton.className = 'ai-explainer-dive-button';
  diveButton.textContent = 'Dive Deeper';
  diveButton.style.position = 'absolute';
  diveButton.style.left = `${rect.left + window.scrollX}px`;
  diveButton.style.top = `${rect.bottom + window.scrollY + 5}px`;
  diveButton.style.zIndex = '10000000';

  document.body.appendChild(diveButton);

  // Handle the button click to create nested explanation
  diveButton.addEventListener('click', async (btnEvent) => {
    btnEvent.preventDefault();
    btnEvent.stopPropagation();

    // Find the parent wrapper to determine current depth
    const wrapper = e.target.closest('.ai-explainer-explanation-wrapper');
    await createNestedExplanation(selectedText, wrapper);

    // Clean up button
    if (diveButton) {
      diveButton.remove();
      diveButton = null;
    }
  });
}

/**
 * Handles Ctrl/Cmd+Click on selected text within an explanation.
 * This provides an alternative way to trigger nested explanations.
 *
 * @param {MouseEvent} e - The click event
 */
async function handleNestedExplanationClick(e) {
  // Only trigger if Ctrl (Windows/Linux) or Cmd (Mac) is held
  if (!e.ctrlKey && !e.metaKey) return;

  const selection = window.getSelection();
  const selectedText = selection.toString().trim();

  if (!selectedText) return;

  e.preventDefault();
  e.stopPropagation();

  const wrapper = e.currentTarget.closest('.ai-explainer-explanation-wrapper');
  await createNestedExplanation(selectedText, wrapper);
}

/**
 * Creates a nested explanation for selected text within an existing explanation.
 * Nested explanations appear as collapsible sections below the parent.
 *
 * @param {string} selectedText - The text to explain
 * @param {HTMLElement} wrapper - The parent explanation wrapper element
 */
async function createNestedExplanation(selectedText, wrapper) {
  // Determine current nesting depth
  const currentDepth = parseInt(wrapper?.dataset.depth || '0');
  const nextDepth = currentDepth + 1;

  // Enforce maximum depth to prevent confusion
  if (nextDepth > 3) {
    alert('Maximum explanation depth reached (3 levels)');
    return;
  }

  // Create the collapsible container for the nested explanation
  const nestedId = `nested-${Date.now()}`;
  const placeholder = document.createElement('div');
  placeholder.className = 'ai-explainer-nested-container';
  placeholder.innerHTML = `
    <div class="ai-explainer-nested-toggle" data-nested-id="${nestedId}">
      <span class="toggle-icon">▼</span>
      <span class="toggle-text">Explain: "${escapeHtml(selectedText.substring(0, 50))}${selectedText.length > 50 ? '...' : ''}"</span>
      <span class="toggle-loading" style="display: none;">Loading...</span>
    </div>
    <div class="ai-explainer-nested-content" id="${nestedId}" style="display: block;">
      <div class="ai-explainer-loading" style="padding: 20px;">
        <div class="ai-explainer-spinner" style="width: 30px; height: 30px; margin: 0 auto 10px;"></div>
        <p style="margin: 0; font-size: 12px;">Generating explanation...</p>
      </div>
    </div>
  `;

  // Insert after the current explanation
  wrapper.insertAdjacentElement('afterend', placeholder);

  // Set up toggle to expand/collapse the nested section
  const toggle = placeholder.querySelector('.ai-explainer-nested-toggle');
  toggle.addEventListener('click', () => {
    const content = document.getElementById(nestedId);
    const icon = toggle.querySelector('.toggle-icon');

    if (content.style.display === 'none') {
      content.style.display = 'block';
      icon.textContent = '▼';
    } else {
      content.style.display = 'none';
      icon.textContent = '▶';
    }
  });

  // Fetch and display the explanation
  try {
    const pageContext = getPageContext();
    const contentDiv = document.getElementById(nestedId);

    // Check cache first to avoid unnecessary API calls
    const cached = await explanationCache.getExplanation(selectedText, window.location.href);

    if (cached) {
      console.log('Using cached nested explanation');
      contentDiv.innerHTML = formatExplanation(cached.explanation, selectedText, nextDepth, true);
      setupNestedExplanationListeners();
      return;
    }

    // Use the parent explanation text as context for the nested request
    const surroundingContext = {
      before: '',
      after: '',
      fullParagraph: wrapper.querySelector('.ai-explainer-explanation').innerText
    };

    // Request explanation from background script
    const response = await chrome.runtime.sendMessage({
      action: 'explainText',
      data: {
        selectedText,
        pageContext,
        surroundingContext
      }
    });

    if (response.error) {
      contentDiv.innerHTML = `<div class="ai-explainer-error" style="margin: 10px;">${response.error}</div>`;
    } else {
      // Cache the successful response
      await explanationCache.saveExplanation(
        selectedText,
        window.location.href,
        response.explanation,
        pageContext
      );

      contentDiv.innerHTML = formatExplanation(response.explanation, selectedText, nextDepth);
      setupNestedExplanationListeners();
    }
  } catch (error) {
    const contentDiv = document.getElementById(nestedId);
    contentDiv.innerHTML = `<div class="ai-explainer-error" style="margin: 10px;">Error: ${error.message}</div>`;
  }
}

// =============================================================================
// Page Context Extraction
// =============================================================================

/**
 * Extracts relevant context from the current page to help the AI provide
 * more accurate explanations. This includes metadata, headings, and content.
 *
 * @returns {Object} The extracted page context
 */
function getPageContext() {
  const title = document.title;

  // Get meta description if available
  const metaDescription = document.querySelector('meta[name="description"]')?.content || '';

  // Try to find the main content area, falling back to body
  let mainContent = '';
  const mainElement = document.querySelector('article, main, [role="main"]');

  if (mainElement) {
    mainContent = mainElement.innerText.substring(0, 3000);
  } else {
    mainContent = document.body.innerText.substring(0, 3000);
  }

  // Extract page structure from headings
  const headings = Array.from(document.querySelectorAll('h1, h2, h3'))
    .slice(0, 10)
    .map(h => h.innerText)
    .join(' | ');

  return {
    url: window.location.href,
    title,
    description: metaDescription,
    headings,
    content: mainContent
  };
}

/**
 * Gets the text surrounding the user's selection to provide local context.
 * This helps the AI understand how the term is used in context.
 *
 * @param {Selection} selection - The browser selection object
 * @returns {Object} Context including text before, after, and full paragraph
 */
function getSurroundingContext(selection) {
  try {
    if (!selection || !selection.rangeCount || selection.rangeCount === 0) {
      return {
        before: '',
        after: '',
        fullParagraph: ''
      };
    }

    const range = selection.getRangeAt(0);
    const container = range.commonAncestorContainer;
    const element = container.nodeType === 3 ? container.parentElement : container;

    // Find the containing paragraph or block element
    const paragraph = element.closest('p, div, article, section') || element;
    const paragraphText = paragraph.innerText || paragraph.textContent || '';
    const selectedText = selection.toString();

    return {
      before: paragraphText.substring(0, paragraphText.indexOf(selectedText)),
      after: paragraphText.substring(paragraphText.indexOf(selectedText) + selectedText.length),
      fullParagraph: paragraphText
    };
  } catch (error) {
    console.warn('Error getting surrounding context:', error);
    return {
      before: '',
      after: '',
      fullParagraph: ''
    };
  }
}

// =============================================================================
// User Input Handlers
// =============================================================================

/**
 * Handles text selection with Ctrl/Cmd+Shift+Click to trigger explanation.
 */
document.addEventListener('mouseup', async (e) => {
  const selection = window.getSelection();
  const selectedText = selection.toString().trim();

  // Ignore if no text selected or if clicking within the modal
  if (!selectedText || e.target.closest('#ai-explainer-modal')) {
    return;
  }

  // Check for Ctrl/Cmd + Shift modifier keys
  if ((e.ctrlKey || e.metaKey) && e.shiftKey) {
    await explainSelection(selectedText, selection);
  }
});

/**
 * Handles the Alt+E keyboard shortcut to trigger explanation.
 */
document.addEventListener('keydown', async (e) => {
  if (e.altKey && e.key === 'e') {
    const selection = window.getSelection();
    const selectedText = selection.toString().trim();

    if (selectedText) {
      e.preventDefault();
      await explainSelection(selectedText, selection);
    }
  }
});

/**
 * Main function to request and display an explanation for selected text.
 * Checks cache first, then requests from the API if needed.
 *
 * @param {string} selectedText - The text to explain
 * @param {Selection} selection - The browser selection object
 */
async function explainSelection(selectedText, selection) {
  showModal();

  try {
    const pageContext = getPageContext();

    // Check cache before making API request
    const cached = await explanationCache.getExplanation(selectedText, window.location.href);

    if (cached) {
      console.log('Using cached explanation');
      showResult(formatExplanation(cached.explanation, selectedText, 0, true));
      return;
    }

    const surroundingContext = getSurroundingContext(selection);

    // Send request to background script for API call
    const response = await chrome.runtime.sendMessage({
      action: 'explainText',
      data: {
        selectedText,
        pageContext,
        surroundingContext
      }
    });

    if (response.error) {
      showError(response.error);
    } else {
      // Cache successful response for future use
      await explanationCache.saveExplanation(
        selectedText,
        window.location.href,
        response.explanation,
        pageContext
      );

      showResult(formatExplanation(response.explanation, selectedText));
    }
  } catch (error) {
    showError('Error: ' + error.message);
  }
}

// =============================================================================
// Explanation Formatting
// =============================================================================

/**
 * Formats the AI response into HTML for display in the modal.
 * Handles markdown parsing, depth styling, and cache indicators.
 *
 * @param {string} explanation - The raw explanation text from the API
 * @param {string} selectedText - The original selected text
 * @param {number} depth - The nesting depth (0 for top-level)
 * @param {boolean} fromCache - Whether this came from cache
 * @returns {string} Formatted HTML
 */
function formatExplanation(explanation, selectedText, depth = 0, fromCache = false) {
  // Parse markdown to HTML using the markdown parser
  const formattedExplanation = typeof parseMarkdown === 'function'
    ? parseMarkdown(explanation)
    : explanation.replace(/\n/g, '<br>');

  const depthClass = depth > 0 ? `nested-explanation depth-${depth}` : '';
  const indentStyle = depth > 0 ? `style="margin-left: ${depth * 16}px;"` : '';
  const cacheIndicator = fromCache ? '<span class="cache-indicator" title="Loaded from cache">Cached</span>' : '';

  return `
    <div class="ai-explainer-explanation-wrapper ${depthClass}" ${indentStyle} data-depth="${depth}">
      <div class="ai-explainer-selected-text">
        <strong>Selected:</strong> <span style="color: #1a1a1a; font-weight: 500;">"${escapeHtml(selectedText)}"</span>
        ${cacheIndicator}
      </div>
      <div class="ai-explainer-explanation" data-selectable="true">
        ${formattedExplanation}
      </div>
      ${depth === 0 ? `
      <div class="ai-explainer-tip">
        <strong>Tip:</strong> Select any text in the explanation to see the "Dive Deeper" button, or press <code>Ctrl/Cmd+Click</code>
      </div>` : ''}
    </div>
  `;
}

/**
 * Escapes HTML special characters to prevent XSS vulnerabilities.
 *
 * @param {string} text - The text to escape
 * @returns {string} The escaped text
 */
function escapeHtml(text) {
  const div = document.createElement('div');
  div.textContent = text;
  return div.innerHTML;
}

// =============================================================================
// Cache Highlighting System
// =============================================================================

/**
 * Highlights previously explained terms on the page when it loads.
 * Cached terms get a subtle highlight so users can click to see explanations.
 */
async function highlightCachedText() {
  try {
    const cachedTexts = await explanationCache.getCachedTextsForUrl(window.location.href);

    if (cachedTexts.length === 0) return;

    // Sort by length (longest first) to avoid highlighting partial matches
    cachedTexts.sort((a, b) => b.text.length - a.text.length);

    // Find all text nodes in the document
    const textNodes = getAllTextNodes(document.body);

    cachedTexts.forEach(({ text }) => {
      const regex = new RegExp(`\\b${escapeRegExp(text)}\\b`, 'gi');

      textNodes.forEach(node => {
        // Skip nodes that are already highlighted or in the modal
        if (node.parentElement?.closest('.ai-explainer-highlighted, #ai-explainer-modal')) {
          return;
        }

        const matches = node.textContent.match(regex);
        if (matches) {
          const span = document.createElement('span');
          span.innerHTML = node.textContent.replace(regex, match => {
            return `<span class="ai-explainer-highlighted" data-cached-text="${escapeHtml(match)}">${match}</span>`;
          });

          // Replace the text node with highlighted version
          const parent = node.parentNode;
          while (span.firstChild) {
            parent.insertBefore(span.firstChild, node);
          }
          parent.removeChild(node);
        }
      });
    });

    // Add click handlers to highlighted terms
    document.querySelectorAll('.ai-explainer-highlighted').forEach(el => {
      el.addEventListener('click', handleCachedTextClick);
    });

    console.log(`Highlighted ${cachedTexts.length} cached phrases`);
  } catch (error) {
    console.error('Error highlighting cached text:', error);
  }
}

/**
 * Gets all text nodes within an element, filtering out scripts and styles.
 *
 * @param {HTMLElement} element - The root element to search
 * @returns {Array} Array of text nodes
 */
function getAllTextNodes(element) {
  const textNodes = [];
  const walker = document.createTreeWalker(
    element,
    NodeFilter.SHOW_TEXT,
    {
      acceptNode: (node) => {
        // Skip script, style, and modal content
        if (node.parentElement?.closest('script, style, #ai-explainer-modal')) {
          return NodeFilter.FILTER_REJECT;
        }
        // Only accept nodes with actual content
        if (node.textContent.trim().length > 0) {
          return NodeFilter.FILTER_ACCEPT;
        }
        return NodeFilter.FILTER_REJECT;
      }
    }
  );

  let node;
  while (node = walker.nextNode()) {
    textNodes.push(node);
  }

  return textNodes;
}

/**
 * Handles clicks on highlighted cached text to show the cached explanation.
 *
 * @param {MouseEvent} e - The click event
 */
async function handleCachedTextClick(e) {
  e.preventDefault();
  e.stopPropagation();

  const text = e.target.dataset.cachedText || e.target.textContent;
  const cached = await explanationCache.getExplanation(text, window.location.href);

  if (cached) {
    showModal();
    showResult(formatExplanation(cached.explanation, text, 0, true));
  }
}

/**
 * Escapes special regex characters in a string.
 *
 * @param {string} string - The string to escape
 * @returns {string} The escaped string
 */
function escapeRegExp(string) {
  return string.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

// Run highlighting after page loads, with a delay to let content settle
if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', () => {
    setTimeout(highlightCachedText, 1000);
  });
} else {
  setTimeout(highlightCachedText, 1000);
}

// =============================================================================
// Context Menu Support
// =============================================================================

// Track selection on every mouseup for context menu fallback
document.addEventListener('mouseup', () => {
  const selection = window.getSelection();
  const selectedText = selection.toString().trim();
  if (selectedText) {
    lastSelection = selection;
    lastSelectionText = selectedText;
  }
}, true);

/**
 * Message listener for handling requests from the background script,
 * such as context menu clicks and ping checks.
 */
chrome.runtime.onMessage.addListener((request, sender, sendResponse) => {
  console.log('Content script received message:', request);

  // Respond to ping to confirm content script is loaded
  if (request.action === 'ping') {
    sendResponse({ pong: true });
    return true;
  }

  if (request.action === 'explainFromContextMenu') {
    // Try to get current selection
    let selection = window.getSelection();
    let selectedText = selection.toString().trim();

    // Use selection text from context menu if available
    if (!selectedText && request.selectionText) {
      selectedText = request.selectionText;
    }

    // Fall back to last known selection
    if (!selectedText && lastSelectionText) {
      selectedText = lastSelectionText;
      selection = lastSelection;
    }

    // Ensure we have a valid selection object
    if (!selection || !selection.rangeCount) {
      selection = lastSelection || window.getSelection();
    }

    if (selectedText) {
      console.log('Explaining text:', selectedText);
      explainSelection(selectedText, selection).catch(err => {
        console.error('Error explaining:', err);
        showModal();
        showError('Error: ' + err.message);
      });
    } else {
      console.warn('No text selected');
      showModal();
      showError('Please select some text first');
    }
  }

  return true;
});
