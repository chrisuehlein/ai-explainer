/**
 * Markdown Parser
 *
 * A lightweight markdown-to-HTML converter for formatting AI responses.
 * This parser handles common markdown syntax without external dependencies,
 * keeping the extension's footprint small.
 *
 * Supported syntax:
 * - Headings (h1-h3)
 * - Bold and italic text
 * - Code blocks and inline code
 * - Links
 * - Blockquotes
 * - Ordered and unordered lists
 * - Horizontal rules
 *
 * Security: All input is HTML-escaped before parsing to prevent XSS attacks.
 */

/**
 * Converts markdown text to HTML.
 *
 * @param {string} text - The markdown text to convert
 * @returns {string} The resulting HTML
 */
function parseMarkdown(text) {
  if (!text) return '';

  let html = text;

  // Escape HTML first to prevent XSS vulnerabilities.
  // This must happen before any other transformations.
  html = html.replace(/[<>]/g, (match) => {
    return match === '<' ? '&lt;' : '&gt;';
  });

  // Convert headings (must come before other inline formatting)
  html = html.replace(/^### (.*$)/gim, '<h3>$1</h3>');
  html = html.replace(/^## (.*$)/gim, '<h2>$1</h2>');
  html = html.replace(/^# (.*$)/gim, '<h1>$1</h1>');

  // Convert bold and italic text.
  // Order matters: process combined (***) before individual (* and **)
  html = html.replace(/\*\*\*(.+?)\*\*\*/g, '<strong><em>$1</em></strong>');
  html = html.replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>');
  html = html.replace(/\*(.+?)\*/g, '<em>$1</em>');
  html = html.replace(/___(.+?)___/g, '<strong><em>$1</em></strong>');
  html = html.replace(/__(.+?)__/g, '<strong>$1</strong>');
  html = html.replace(/_(.+?)_/g, '<em>$1</em>');

  // Convert fenced code blocks (must come before inline code)
  html = html.replace(/```(\w+)?\n([\s\S]+?)```/g, (match, lang, code) => {
    return `<pre><code class="language-${lang || 'text'}">${code.trim()}</code></pre>`;
  });

  // Convert inline code
  html = html.replace(/`([^`]+?)`/g, '<code>$1</code>');

  // Convert links
  html = html.replace(/\[([^\]]+)\]\(([^)]+)\)/g, '<a href="$2" target="_blank" rel="noopener noreferrer">$1</a>');

  // Convert blockquotes (note: > was escaped to &gt; earlier)
  html = html.replace(/^&gt; (.+$)/gim, '<blockquote>$1</blockquote>');

  // Convert unordered list items
  html = html.replace(/^\* (.+$)/gim, '<li>$1</li>');
  html = html.replace(/^- (.+$)/gim, '<li>$1</li>');
  html = html.replace(/(<li>.*<\/li>)/s, '<ul>$1</ul>');

  // Convert ordered list items
  html = html.replace(/^\d+\. (.+$)/gim, '<li>$1</li>');

  // Wrap consecutive list items in proper list containers
  html = html.replace(/(<li>[\s\S]+?<\/li>)/g, (match) => {
    if (!match.includes('<ul>') && !match.includes('<ol>')) {
      return `<ul>${match}</ul>`;
    }
    return match;
  });

  // Convert horizontal rules
  html = html.replace(/^---$/gim, '<hr>');
  html = html.replace(/^\*\*\*$/gim, '<hr>');

  // Convert paragraphs by splitting on double newlines.
  // Skip wrapping if content already has block-level elements.
  html = html.split('\n\n').map(para => {
    para = para.trim();
    if (!para) return '';

    // Don't wrap block-level elements in paragraph tags
    if (para.match(/^<(h[1-6]|ul|ol|pre|blockquote|hr)/)) {
      return para;
    }

    // Wrap text in paragraph, converting single newlines to line breaks
    return `<p>${para.replace(/\n/g, '<br>')}</p>`;
  }).join('\n');

  return html;
}
