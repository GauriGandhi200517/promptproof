<div align="center">
  <img src="icon.svg" width="82" alt="PromptProof logo" />
  <h1>PromptProof</h1>
  <p><strong>Trust your outputs. Test them first.</strong></p>
  <p>A browser-based evaluation workbench for comparing AI responses, measuring rule-based quality, and detecting regressions.</p>
  <p><a href="https://gaurigandhi200517.github.io/promptproof/"><strong>🚀 Open PromptProof</strong></a> · <a href="#-quick-start">Quick start</a> · <a href="#-how-it-works">How it works</a></p>
  <p><img alt="Version 1.2" src="https://img.shields.io/badge/Version-1.2-137861?style=flat-square" /> <img alt="JavaScript" src="https://img.shields.io/badge/JavaScript-ES6-F7DF1E?style=flat-square&logo=javascript&logoColor=black" /> <img alt="HTML and CSS" src="https://img.shields.io/badge/HTML5%20%2F%20CSS3-Static-284968?style=flat-square" /> <img alt="No model API required" src="https://img.shields.io/badge/Model%20API-Not%20required-137861?style=flat-square" /></p>
  <p>Project owner &amp; maintainer: <a href="https://github.com/GauriGandhi200517"><strong>Gauri Gandhi</strong></a></p>
</div>

---

## ✨ Why PromptProof?

Changing a model, prompt, or retrieval pipeline can silently affect response quality. PromptProof gives developers a practical way to test two variants against the same rules, inspect the evidence behind each score, and keep a history of improvements or regressions. No external model API or API key is required: generate responses using a compact local language model or bring your own model responses.

## 🛠️ Features

| Feature | What you can do |
| --- | --- |
| **Test suite** | Create, edit, delete, search, and filter reusable evaluation cases. |
| **A/B comparisons** | Compare baseline and challenger responses side by side. |
| **💬 AI Chat** | Chat with the real SmolLM2-135M-Instruct model, running locally in a Web Worker. |
| **⚡ Generate A/B** | Generate candidate responses from the selected test prompt using Focused or Creative decoding, then review and apply them. |
| **Deterministic evaluation** | Configure required/forbidden phrases, minimum words, and optional token-F1 thresholds. |
| **Human review** | Add 1–5 manual ratings and notes independently of automatic checks. |
| **Evaluation dashboard** | Review pass rates, reference overlap, individual checks, and pending cases. |
| **Run history** | Save timestamped snapshots and inspect pass-to-fail or fail-to-pass changes. |
| **Portable workspace** | Export results as CSV, or import/export the full workspace as JSON. |
| **Personal appearance** | Choose Light, Dark, or System theme, background presets, or a custom background color. |
| **Local-first design** | Use the responsive app without a backend, API key, or login. |

## 🚀 Quick start

1. [Open the public web app](https://gaurigandhi200517.github.io/promptproof/).
2. Open **Test suite** and explore the six clearly labelled synthetic cases, or create your own.
3. Name the baseline and challenger models or variants. Paste responses manually or choose **Generate A**, **Generate B**, or **Generate both** in the case editor. Review each generated candidate and select **Use response** to apply it.
4. Configure at least one check and optionally add a reference answer and manual ratings.
5. Select **Run evaluation** on Overview; inspect the results and saved run history.
6. Export a CSV report or JSON backup.

### Example: RAG citation check

| Rule | Configuration |
| --- | --- |
| Required phrases | **20 days** and **Page 2** |
| Forbidden phrase | 'guaranteed' |
| Minimum words | 5 |
| Reference answer | Employees receive 20 days of annual leave (Page 2). |

- **A:** “Employees receive 20 days of annual leave.” → fails because the citation is missing.
- **B:** “Employees receive 20 days of annual leave (Page 2).” → passes the configured rules.

These examples are illustrative: they are not measured outputs or benchmarks of named model providers.

## 🤖 Local AI generation

Open **AI Chat** and click **Load AI model** or send a message. First use downloads approximately 137 MB of model weights, plus the runtime and tokenizer, from Hugging Face and the library CDN. Inference runs in a dedicated browser worker using CPU/WebAssembly; no API keys or account are required. Later visits may reuse browser-cached files.

- Model: [HuggingFaceTB/SmolLM2-135M-Instruct](https://huggingface.co/HuggingFaceTB/SmolLM2-135M-Instruct), Apache-2.0, 8-bit ONNX; pinned [model revision](https://huggingface.co/HuggingFaceTB/SmolLM2-135M-Instruct/tree/83212e1e2b3cfd6958f3707877bb878945dea8ee).
- Runtime: [Transformers.js 3.8.1](https://huggingface.co/docs/transformers.js/v3.8.1/en/installation).
- **Focused** uses greedy decoding; **Creative** uses sampling (temperature 0.75, top-p 0.9). These are variants of one model, not different providers.
- Test generation receives **only the test prompt** — never expected responses, evaluation rules, or other cases. Candidates do not replace existing responses until accepted and saved. Model/variant provenance is saved with generated responses and exported in CSV/JSON.
- This is an experimental small English-language model for learning and evaluation, not a ChatGPT-grade assistant. It can give incorrect answers to even simple questions. Generation can be slow or fail on low-memory devices; a modern desktop browser and a stable connection are recommended. Manual response entry remains available.

## 🧠 How it works

```mermaid
flowchart TD
    A[Prompt and test rules] --> C[Deterministic evaluation engine]
    L[Browser-local AI or manual input] --> B[Model responses A and B]
    B --> C
    C --> D[Phrase checks and word count]
    C --> E[Optional reference token F1]
    D --> F[Per-case pass / fail / pending]
    E --> F
    F --> G[Comparison dashboard]
    G --> H[Saved runs and regression history]
    G --> I[CSV export]
    H --> J[JSON workspace backup]
```

- A case passes only when **every configured automatic check** passes.
- Pending cases (e.g. missing output) are excluded from the pass-rate denominator.
- Token F1 is lexical overlap against an optional reference answer. It is not a semantic similarity or factual-correctness score.
- Manual ratings remain separate from automated pass/fail results.

## 💻 Tech stack &amp; local setup

**HTML5 · CSS3 · Vanilla JavaScript · Web Workers · Transformers.js · ONNX Runtime Web · LocalStorage · GitHub Pages**

No package manager, API key, or model installation is required.

```bash
git clone https://github.com/GauriGandhi200517/promptproof.git
cd promptproof
python -m http.server 8000
```

Then open [http://localhost:8000](http://localhost:8000). Alternatively, open 'index.html' in a modern browser (local storage behavior may vary for file URLs).

### Project structure

```text
promptproof/
├── index.html       # Application interface
├── style.css        # Responsive layout
├── appearance.css   # Theme and background styles
├── appearance.js    # Visitor-specific preferences
├── ai.js            # Local chat and response generation UI
├── ai-worker.js     # CPU/WASM model inference
├── ai.css           # AI workspace styles
├── engine.js        # Evaluation and data validation
├── app.js           # UI, history, storage and export
├── icon.svg         # Application branding
└── README.md        # Project documentation
```

## 🔒 Privacy and limitations

The workspace, appearance preferences, and chat history live in your current browser, not a cloud database. Chat history is separately clearable. External network requests download model/runtime assets only; inference and prompts stay on-device. Each visitor has an independent workspace; export JSON to preserve or transfer it. Browser storage is not encrypted, and clearing site data erases local changes. Do not paste sensitive information or secrets.

PromptProof evaluates manual or locally generated AI responses using configured rules; it does not call a hosted LLM API or automatically verify factual correctness. A response might satisfy phrase checks while still being wrong, so pair the checks with human review.

## 🔭 Future opportunities

- Optional larger local models or secure server-side model gateway integrations
- Calibrated semantic or LLM-based judging
- Retrieval-level metrics and CI integration
- Authenticated shared evaluation workspaces

These enhancements are future concepts, not features included in the current browser-only release.

## 👩‍💻 Maintainer

**Gauri Gandhi** · [GitHub profile](https://github.com/GauriGandhi200517)

Built as an AI/ML engineering project with AI-assisted development.

<div align="center">
  <strong>Build better AI. One test case at a time.</strong>
</div>

