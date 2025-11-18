# AI Context Explainer

A Chrome extension that uses OpenAI to explain selected text with full page context. Select any text on a webpage and get an intelligent explanation that considers the surrounding content.

## Features

- **Context-Aware Explanations**: Extracts page title, headings, and surrounding paragraphs to provide accurate, contextual definitions
- **Nested Explanations**: Select text within an explanation to drill down further, up to three levels deep
- **Intelligent Caching**: Previously explained terms are cached locally and highlighted on revisited pages
- **Multiple Input Methods**: Trigger explanations via keyboard shortcut, mouse gesture, or right-click context menu
- **Markdown Rendering**: Responses are formatted with headings, lists, code blocks, and emphasis
- **Multi-Language Support**: Configure the extension to return explanations in any language
- **Model Selection**: Choose between GPT-4o, GPT-4o Mini, GPT-4 Turbo, or GPT-3.5 Turbo based on your needs

## Installation

### Step 1: Clone the Repository

```bash
git clone https://github.com/chrisuehlein/ai-explainer.git
```

### Step 2: Load the Extension in Chrome

1. Open Chrome and navigate to `chrome://extensions/`
2. Enable **Developer mode** using the toggle in the top-right corner
3. Click **Load unpacked**
4. Select the cloned `ai-explainer` directory
5. The extension icon will appear in your toolbar

### Step 3: Configure Your OpenAI API Key

1. Click the extension icon in your Chrome toolbar
2. Click **Open Settings**
3. Enter your OpenAI API key
4. Click **Save Settings**

#### Obtaining an OpenAI API Key

1. Visit [platform.openai.com](https://platform.openai.com)
2. Sign up or log in to your account
3. Navigate to **API Keys** in the left sidebar
4. Click **Create new secret key**
5. Copy the key and paste it into the extension settings

Note: OpenAI API usage is billed separately from ChatGPT subscriptions. Refer to [OpenAI's pricing page](https://openai.com/pricing) for current rates.

## Usage

### Basic Usage

1. Navigate to any webpage
2. Select the text you want explained
3. Trigger the explanation using one of these methods:
   - **Keyboard**: Press `Alt + E`
   - **Mouse**: Hold `Ctrl + Shift` (or `Cmd + Shift` on Mac) and click the selection
   - **Context Menu**: Right-click the selection and choose "Explain with AI"

### Nested Explanations

To explore a concept mentioned in an explanation:

1. Select text within the explanation modal
2. Click the "Dive Deeper" button that appears, or hold `Ctrl/Cmd` and click
3. A collapsible nested explanation will appear below
4. This can be repeated up to three levels deep

### Cached Explanations

- Previously explained terms are automatically highlighted when you revisit a page
- Click any highlighted term to instantly view the cached explanation
- View cache statistics in the extension popup
- Clear the cache at any time from the popup menu

## Configuration

| Setting | Description |
|---------|-------------|
| API Key | Your OpenAI API key (required) |
| Model | GPT-4o (recommended), GPT-4o Mini, GPT-4 Turbo, or GPT-3.5 Turbo |
| Language | Language for explanations (default: English) |
| System Prompt | Customize how the AI formats and structures responses |

## Keyboard Shortcuts

| Shortcut | Action |
|----------|--------|
| `Alt + E` | Explain selected text |
| `Ctrl/Cmd + Shift + Click` | Explain selected text (mouse) |
| `Ctrl/Cmd + Click` | Dive deeper into nested explanation |
| `Esc` | Close explanation modal |

## Privacy and Security

- Your API key is stored locally in Chrome's encrypted sync storage
- All API communication uses HTTPS
- No data is sent to third-party servers
- Page content is only transmitted when you explicitly request an explanation

## Troubleshooting

**"Please set your OpenAI API key"**
- Open the extension settings and enter a valid API key

**Explanation modal does not appear**
- Verify that text is selected before triggering
- Ensure the current page is not a Chrome internal page (e.g., `chrome://extensions`)
- Open DevTools (F12) and check the Console tab for error messages

**Rate limit or quota errors**
- Review your OpenAI account billing and usage limits
- Consider switching to GPT-3.5 Turbo for reduced API costs

## License

MIT License
