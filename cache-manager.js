/**
 * Cache Manager
 *
 * Manages local storage of AI explanations to reduce API calls and improve
 * response times. Uses Chrome's local storage API with URL-aware caching
 * (the same term may have different meanings on different sites).
 *
 * Features:
 * - LRU (Least Recently Used) eviction when cache limit is reached
 * - Automatic expiration of old entries (30 days)
 * - Access counting for analytics
 * - Domain-scoped keys to prevent context confusion
 */

class ExplanationCache {
  constructor() {
    this.storageKey = 'ai-explainer-cache';
    this.maxCacheSize = 1000;
    this.maxAge = 30 * 24 * 60 * 60 * 1000; // 30 days in milliseconds
  }

  /**
   * Generates a unique cache key from text and URL.
   * Uses domain + normalized text to scope explanations to their context.
   *
   * @param {string} text - The selected text
   * @param {string} url - The page URL
   * @returns {string} The cache key
   */
  generateKey(text, url) {
    const normalizedText = text.toLowerCase().trim();
    const domain = new URL(url).hostname;
    return `${domain}::${normalizedText}`;
  }

  /**
   * Saves an explanation to the cache.
   *
   * @param {string} selectedText - The original selected text
   * @param {string} url - The page URL where the text was selected
   * @param {string} explanation - The AI-generated explanation
   * @param {Object} pageContext - The page context used for the explanation
   * @returns {boolean} True if saved successfully
   */
  async saveExplanation(selectedText, url, explanation, pageContext) {
    try {
      const cache = await this.getCache();
      const key = this.generateKey(selectedText, url);

      cache[key] = {
        selectedText,
        url,
        explanation,
        pageTitle: pageContext.title,
        timestamp: Date.now(),
        accessed: Date.now(),
        accessCount: 1
      };

      // Remove old entries if cache exceeds size limit
      await this.cleanupCache(cache);

      await chrome.storage.local.set({ [this.storageKey]: cache });

      console.log('Explanation cached:', key);
      return true;
    } catch (error) {
      console.error('Error saving to cache:', error);
      return false;
    }
  }

  /**
   * Retrieves an explanation from the cache if available and not expired.
   * Updates access statistics on successful retrieval.
   *
   * @param {string} selectedText - The text to look up
   * @param {string} url - The page URL
   * @returns {Object|null} The cached entry or null if not found/expired
   */
  async getExplanation(selectedText, url) {
    try {
      const cache = await this.getCache();
      const key = this.generateKey(selectedText, url);

      if (cache[key]) {
        const entry = cache[key];

        // Check if entry has not expired
        if (Date.now() - entry.timestamp < this.maxAge) {
          // Update access statistics
          entry.accessed = Date.now();
          entry.accessCount = (entry.accessCount || 1) + 1;
          await chrome.storage.local.set({ [this.storageKey]: cache });

          console.log('Explanation retrieved from cache:', key);
          return entry;
        } else {
          // Entry has expired, remove it
          delete cache[key];
          await chrome.storage.local.set({ [this.storageKey]: cache });
        }
      }

      return null;
    } catch (error) {
      console.error('Error retrieving from cache:', error);
      return null;
    }
  }

  /**
   * Retrieves the entire cache object from storage.
   *
   * @returns {Object} The cache object (empty object if none exists)
   */
  async getCache() {
    try {
      const result = await chrome.storage.local.get(this.storageKey);
      return result[this.storageKey] || {};
    } catch (error) {
      console.error('Error getting cache:', error);
      return {};
    }
  }

  /**
   * Removes the oldest entries when cache exceeds the size limit.
   * Uses LRU strategy based on last access time.
   *
   * @param {Object} cache - The cache object to clean up
   */
  async cleanupCache(cache) {
    const entries = Object.entries(cache);

    if (entries.length <= this.maxCacheSize) {
      return;
    }

    // Sort by last accessed time (oldest first)
    entries.sort((a, b) => a[1].accessed - b[1].accessed);

    // Remove oldest entries until under the limit
    const toRemove = entries.length - this.maxCacheSize;
    for (let i = 0; i < toRemove; i++) {
      delete cache[entries[i][0]];
    }

    console.log(`Cleaned up ${toRemove} old cache entries`);
  }

  /**
   * Returns statistics about the current cache state.
   *
   * @returns {Object} Cache statistics including entry count, size, and access totals
   */
  async getStats() {
    const cache = await this.getCache();
    const entries = Object.values(cache);

    return {
      totalEntries: entries.length,
      totalSize: JSON.stringify(cache).length,
      oldestEntry: entries.length > 0 ? Math.min(...entries.map(e => e.timestamp)) : null,
      newestEntry: entries.length > 0 ? Math.max(...entries.map(e => e.timestamp)) : null,
      totalAccesses: entries.reduce((sum, e) => sum + (e.accessCount || 0), 0)
    };
  }

  /**
   * Clears all cached explanations.
   *
   * @returns {boolean} True if cleared successfully
   */
  async clearCache() {
    try {
      await chrome.storage.local.remove(this.storageKey);
      console.log('Cache cleared');
      return true;
    } catch (error) {
      console.error('Error clearing cache:', error);
      return false;
    }
  }

  /**
   * Gets all cached texts for a specific URL's domain.
   * Used for highlighting previously explained terms on a page.
   *
   * @param {string} url - The page URL to get cached texts for
   * @returns {Array} Array of cached text entries for this domain
   */
  async getCachedTextsForUrl(url) {
    const cache = await this.getCache();
    const domain = new URL(url).hostname;

    const cachedTexts = [];
    for (const [key, entry] of Object.entries(cache)) {
      if (key.startsWith(domain + '::')) {
        cachedTexts.push({
          text: entry.selectedText,
          key: key,
          timestamp: entry.timestamp,
          accessCount: entry.accessCount
        });
      }
    }

    return cachedTexts;
  }
}

// Create singleton instance for use throughout the extension
const explanationCache = new ExplanationCache();
