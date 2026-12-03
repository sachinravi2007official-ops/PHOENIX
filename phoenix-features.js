(() => {
  "use strict";
  const $ = (id) => document.getElementById(id);
  const main = document.querySelector(".main");
  if (!main) { console.error("PHOENIX feature loader: main workspace is missing."); return; }

  const style = document.createElement("style");
  style.textContent = `
    .feature-toolbar{display:flex;gap:8px;overflow-x:auto;padding:8px 20px 12px;scrollbar-width:thin}
    .feature-tool{flex:0 0 auto;display:flex;align-items:center;gap:8px;padding:9px 13px;border:1px solid rgba(123,195,255,.2);border-radius:12px;background:linear-gradient(135deg,rgba(31,64,105,.42),rgba(35,38,82,.3));color:#ccecff;cursor:pointer;font:11px Inter;transition:.2s}
    .feature-tool span{font-size:15px}
    .composer-image{flex:none;height:42px;padding:0 12px;border:1px solid rgba(126,197,255,.28);border-radius:12px;background:rgba(31,64,105,.28);color:#ccecff;cursor:pointer;font-size:10px;letter-spacing:.4px}.composer-image:hover{border-color:rgba(126,232,255,.6);background:rgba(47,129,225,.28)}
    .composer-image{flex:none;padding:0 12px;height:42px;border:1px solid rgba(126,197,255,.28);border-radius:12px;background:rgba(31,64,105,.28);color:#ccecff;cursor:pointer;font-size:10px;letter-spacing:.4px}.composer-image:hover{border-color:rgba(126,232,255,.6);background:rgba(47,129,225,.28)}
    .feature-tool:hover,.feature-tool[aria-pressed="true"]{border-color:rgba(126,232,255,.55);background:linear-gradient(120deg,rgba(47,129,225,.35),rgba(128,93,213,.28));box-shadow:0 0 18px rgba(58,156,255,.13)}
    .feature-panel{flex:none;max-height:38vh;overflow:auto;margin:0 20px 10px;border:1px solid rgba(126,197,255,.16);border-radius:17px;background:rgba(5,14,31,.86);backdrop-filter:blur(18px)}
    .feature-panel[hidden]{display:none}
    .feature-page{width:100%;margin:auto;padding:12px 16px;overflow:visible}
    .feature-card{padding:20px;border:1px solid rgba(138,194,255,.16);border-radius:18px;background:rgba(8,20,42,.55);margin-top:16px}
    .feature-card h3{margin:0 0 10px;color:#bfeaff;font:600 12px Orbitron;letter-spacing:1.5px}
    .feature-card p,.feature-help{color:#8ca4c4;font-size:12px;line-height:1.6}
    .feature-input{width:100%;min-height:110px;resize:vertical;padding:13px;border:1px solid rgba(126,197,255,.2);border-radius:12px;background:rgba(2,10,24,.65);color:#eaf7ff;outline:none;font:13px Inter}
    .feature-actions{display:flex;gap:9px;flex-wrap:wrap;margin-top:12px}
    .feature-output{white-space:pre-wrap;overflow-wrap:anywhere;max-height:48vh;overflow:auto;padding:15px;border:1px solid rgba(126,197,255,.14);border-radius:12px;background:rgba(2,10,24,.65);color:#d9edff;font:12px/1.6 'DM Mono',monospace;margin-top:14px}
    .feature-status{min-height:20px;margin-top:10px;color:#8ce9ff;font-size:11px}
    .feature-image{display:block;max-width:100%;max-height:55vh;object-fit:contain;border-radius:14px;margin-top:16px;border:1px solid rgba(126,197,255,.2)}
    .feature-file{display:block;width:100%;padding:14px;border:1px dashed rgba(126,197,255,.3);border-radius:12px;background:rgba(2,10,24,.4);color:#bcd6f1}
    .feature-disabled{opacity:.7;border-color:rgba(255,190,120,.25)}
    @media(max-width:800px){.feature-toolbar{padding:7px 12px 10px}.feature-panel{margin:0 10px 8px;max-height:42vh}.feature-page{padding:10px 12px}.feature-card{padding:14px}}
  `;
  document.head.appendChild(style);

  const featureDefs = [
    ["voice", "🎙️", "Voice"],
    ["files", "📁", "Files"],
    ["research", "🔎", "Research"],
    ["builder", "🛠️", "Builder"],
    ["studio", "🎨", "Generate Image"]
  ];
  const chatLayout = document.querySelector("#page-chat .chat-layout");
  const chatTop = chatLayout?.querySelector(".chat-top");
  if (!chatLayout || !chatTop) { console.error("PHOENIX feature loader: AI Chat workspace is missing."); return; }

  const toolbar = document.createElement("div");
  toolbar.className = "feature-toolbar";
  toolbar.setAttribute("aria-label", "PHOENIX AI Chat tools");
  toolbar.innerHTML = featureDefs.map(([id, icon, label]) =>
    '<button type="button" class="feature-tool" data-tool="' + id + '" aria-pressed="false"><span>' + icon + '</span><b>' + label + '</b></button>'
  ).join("");
  chatTop.insertAdjacentElement("afterend", toolbar);

  const pageMarkup = {
    voice: '<div class="page-head"><div><div class="kicker">HANDS-FREE ASSISTANCE</div><h2>VOICE ASSISTANT</h2><p>Speak to PHOENIX and listen to its latest response using your browser voice services.</p></div></div><div class="feature-card"><h3>VOICE INPUT</h3><p>Microphone permission is requested by your browser when you start listening. Speak naturally; PHOENIX sends the recognized words to your cloud chat.</p><div class="feature-actions"><button class="btn primary" id="voiceStart">🎙 START LISTENING</button><button class="btn" id="voiceStop">STOP</button></div><div class="feature-status" id="voiceStatus">Ready</div></div><div class="feature-card"><h3>VOICE OUTPUT</h3><p>Read responses aloud manually or enable automatic spoken replies.</p><div class="feature-actions"><button class="btn primary" id="voiceRead">🔊 READ LAST RESPONSE</button><button class="btn" id="voiceAuto">AUTO-SPEAK: OFF</button><button class="btn" id="voiceMute">STOP SPEECH</button></div></div>',
    files: '<div class="page-head"><div><div class="kicker">MULTIMODAL WORKSPACE</div><h2>FILE ANALYSIS</h2><p>Upload documents, PDFs, images or data files and ask PHOENIX to analyze them.</p></div></div><div class="feature-card"><h3>ATTACH FILES</h3><input class="feature-file" id="phoenixFiles" type="file" multiple accept=".pdf,.txt,.csv,.json,image/png,image/jpeg,image/webp"><p class="feature-help">Up to 4 files, 2 MB each, 3 MB combined. Supported: PDF, TXT, CSV, JSON, PNG, JPEG and WEBP. Files are sent securely to the authenticated PHOENIX cloud function for this request; binary files are not retained as permanent file storage.</p><textarea class="feature-input" id="fileQuestion" placeholder="What should PHOENIX find, explain, summarize or extract from these files?"></textarea><div class="feature-actions"><button class="btn primary" id="fileAnalyze">ANALYZE FILES</button></div><div class="feature-status" id="fileStatus"></div><pre class="feature-output" id="fileOutput" hidden></pre></div>',
    research: '<div class="page-head"><div><div class="kicker">GROUNDED WEB RESEARCH</div><h2>RESEARCH & DEVELOPMENT</h2><p>Search the live web using DuckDuckGo&#39;s public search results, then have PHOENIX synthesize findings with source links.</p></div></div><div class="feature-card"><h3>RESEARCH BRIEF</h3><textarea class="feature-input" id="researchPrompt" placeholder="Enter a research question, scope, date range or technical topic..."></textarea><div class="feature-actions"><button class="btn primary" id="researchRun">START WEB RESEARCH</button></div><div class="feature-status" id="researchStatus">Uses the public DuckDuckGo search endpoint and the existing PHOENIX text model. No separate search API key is required; availability depends on the public search service.</div><pre class="feature-output" id="researchOutput" hidden></pre><div class="feature-actions"><button class="btn" id="researchDownload" hidden>DOWNLOAD REPORT</button></div></div>',
    builder: '<div class="page-head"><div><div class="kicker">APPLICATION ENGINEERING</div><h2>WEBSITE & APP BUILDER</h2><p>Describe the product and PHOENIX will generate implementation source, file structure and test steps.</p></div></div><div class="feature-card"><h3>BUILD SPECIFICATION</h3><textarea class="feature-input" id="builderPrompt" placeholder="Describe the website or app, target platform, features, visual design, data model and constraints..."></textarea><div class="feature-actions"><button class="btn primary" id="builderRun">GENERATE PROJECT</button></div><div class="feature-status" id="builderStatus"></div><pre class="feature-output" id="builderOutput" hidden></pre><div class="feature-actions"><button class="btn" id="builderDownload" hidden>DOWNLOAD SOURCE NOTES</button></div></div>',
    studio: '<div class="page-head"><div><div class="kicker">GENERATIVE VISUAL WORKSPACE</div><h2>IMAGE STUDIO</h2><p>Create downloadable vector illustrations (SVG) with PHOENIX&#39;s existing free-tier text model. No separate image API key or paid image service is required. This creates vector artwork, not photorealistic raster images.</p></div></div><div class="feature-card"><h3>IMAGE PROMPT</h3><textarea class="feature-input" id="imagePrompt" placeholder="Describe the subject, composition, lighting, style, aspect ratio and details..."></textarea><div class="feature-actions"><button class="btn primary" id="imageGenerate">GENERATE IMAGE</button></div><div class="feature-status" id="imageStatus">Free vector-image mode uses the already configured PHOENIX text model. It does not call a paid image-generation provider.</div><img class="feature-image" id="imageResult" hidden alt="Generated by PHOENIX AI"><div class="feature-actions"><button class="btn" id="imageDownload" hidden>DOWNLOAD IMAGE</button></div></div>'
  };
  Object.entries(pageMarkup).forEach(([id, markup]) => {
    const panel = document.createElement("div");
    panel.id = "tool-panel-" + id;
    panel.className = "feature-panel";
    panel.hidden = true;
    panel.innerHTML = '<div class="feature-page">' + markup + '</div>';
    toolbar.insertAdjacentElement("afterend", panel);
  });

  function openTool(id) {
    const target = $("tool-panel-" + id);
    const wasOpen = target && !target.hidden;
    document.querySelectorAll(".feature-panel").forEach(panel => { panel.hidden = true; });
    toolbar.querySelectorAll(".feature-tool").forEach(button => button.setAttribute("aria-pressed", "false"));
    if (!wasOpen && target) {
      target.hidden = false;
      const button = toolbar.querySelector('[data-tool="' + id + '"]');
      if (button) button.setAttribute("aria-pressed", "true");
      target.scrollIntoView({ behavior: "smooth", block: "nearest" });
    }
  }
  toolbar.querySelectorAll(".feature-tool").forEach(button => {
    button.addEventListener("click", () => openTool(button.dataset.tool));
  });
  // Image generation is launched from the AI Chat composer, without navigating away.
  const composer = document.querySelector("#page-chat .composer");
  if (composer && !document.getElementById("composerImage")) {
    const imageButton = document.createElement("button");
    imageButton.type = "button";
    imageButton.id = "composerImage";
    imageButton.className = "composer-image";
    imageButton.textContent = "✧ IMAGE";
    imageButton.setAttribute("aria-label", "Open image generation in AI Chat");
    imageButton.title = "Generate an image without leaving AI Chat";
    imageButton.addEventListener("click", () => {
      openTool("studio");
      const promptField = document.getElementById("imagePrompt");
      if (promptField) promptField.focus({ preventScroll: true });
    });
    const sendButton = composer.querySelector("#send");
    if (sendButton) composer.insertBefore(imageButton, sendButton);
  }
  const toast = (message) => {
    const t = document.getElementById("toast");
    if (t) { t.textContent = message; t.classList.add("show"); setTimeout(() => t.classList.remove("show"), 3200); }
  };
  async function invoke(fn, body) {
    if (typeof sb === "undefined" || !sb?.functions) throw new Error("PHOENIX Cloud is not initialized. Refresh the page and sign in again.");
    const { data, error } = await sb.functions.invoke(fn, { body });
    if (error) {
      let message = error.message || "Cloud request failed";
      try { const response = error.context; if (response?.clone) { const payload = await response.clone().json(); message = payload?.provider_message || payload?.message || payload?.error || message; } } catch {}
      throw new Error(message);
    }
    if (data?.error) throw new Error(data.message || data.error);
    return data;
  }
  function setBusy(button, busy, text) {
    button.disabled = busy;
    if (text) button.textContent = text;
  }
  function downloadText(name, content, type) {
    const blob = new Blob([content], { type: type || "text/markdown;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a"); a.href = url; a.download = name; a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1500);
  }

  // Voice: browser-native speech recognition and speech synthesis.
  let recognition = null;
  const voiceStart = $("voiceStart");
  if (voiceStart) voiceStart.onclick = () => {
    const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SpeechRecognition) { $("voiceStatus").textContent = "Speech recognition is not supported in this browser. Use Chrome or Android Chrome."; return; }
    try {
      recognition = new SpeechRecognition();
      recognition.lang = navigator.language || "en-IN";
      recognition.interimResults = false;
      recognition.maxAlternatives = 1;
      recognition.onstart = () => $("voiceStatus").textContent = "Listening…";
      recognition.onerror = (e) => {
        const messages = {
          "not-allowed": "Microphone permission is blocked. In Chrome, select the site icon beside the address bar → Site settings → Microphone → Allow, then reload PHOENIX.",
          "service-not-allowed": "The browser speech service is blocked. Check microphone permission and browser speech-service availability.",
          "audio-capture": "No working microphone was detected. Connect or enable a microphone.",
          "network": "Browser speech recognition could not reach its speech service. Check your internet connection."
        };
        $("voiceStatus").textContent = messages[e.error] || ("Microphone error: " + e.error);
      };
      recognition.onend = () => { if ($("voiceStatus").textContent === "Listening…") $("voiceStatus").textContent = "Stopped listening."; };
      recognition.onresult = (e) => {
        const transcript = e.results?.[0]?.[0]?.transcript || "";
        $("voiceStatus").textContent = transcript ? "Recognized: " + transcript : "No speech detected.";
        if (transcript) {
          const prompt = $("prompt");
          prompt.value = transcript;
          if (typeof window.showPage === "function") window.showPage("chat");
          $("send").click();
        }
      };
      recognition.start();
    } catch (e) { $("voiceStatus").textContent = e.message || "Could not start microphone."; }
  };
  if ($("voiceStop")) $("voiceStop").onclick = () => { try { recognition?.stop(); } catch {} $("voiceStatus").textContent = "Stopped."; };
  if ($("voiceRead")) $("voiceRead").onclick = () => {
    const nodes = [...document.querySelectorAll("#messages .message.assistant .bubble p")];
    const text = nodes.at(-1)?.textContent?.trim();
    if (!text) { $("voiceStatus").textContent = "No PHOENIX response is available to read."; return; }
    if (!("speechSynthesis" in window)) { $("voiceStatus").textContent = "Speech output is not supported in this browser."; return; }
    speechSynthesis.cancel();
    const utterance = new SpeechSynthesisUtterance(text);
    utterance.lang = navigator.language || "en-IN";
    speechSynthesis.speak(utterance);
    $("voiceStatus").textContent = "Reading the latest response.";
  };
  if ($("voiceMute")) $("voiceMute").onclick = () => { speechSynthesis?.cancel(); $("voiceStatus").textContent = "Speech stopped."; };
  let autoSpeak = false;
  if ($("voiceAuto")) $("voiceAuto").onclick = () => {
    autoSpeak = !autoSpeak;
    $("voiceAuto").textContent = "AUTO-SPEAK: " + (autoSpeak ? "ON" : "OFF");
    $("voiceStatus").textContent = autoSpeak ? "Automatic spoken replies enabled." : "Automatic spoken replies disabled.";
  };
  const originalSendMessage = sendMessage;
  sendMessage = async function () {
    await originalSendMessage();
    if (!autoSpeak || !("speechSynthesis" in window)) return;
    const latest = [...messages].reverse().find(item => item.role === "assistant" && !item.error);
    if (!latest?.content) return;
    speechSynthesis.cancel();
    const utterance = new SpeechSynthesisUtterance(latest.content);
    utterance.lang = navigator.language || "en-IN";
    speechSynthesis.speak(utterance);
  };
  // The original click handler was bound before this enhancement script loaded.
  // Rebind it so the wrapped send function (including automatic voice playback) is actually used.
  const chatSendButton = $("send");
  if (chatSendButton) chatSendButton.onclick = sendMessage;

  // Research and builder are authenticated, persisted PHOENIX chat modes.
  async function runTextMode(mode, inputId, statusId, outputId, buttonId, downloadId, filename) {
    const prompt = $(inputId).value.trim();
    if (!prompt) { $(statusId).textContent = "Enter a brief first."; return; }
    const button = $(buttonId); setBusy(button, true, "WORKING…");
    $(statusId).textContent = mode === "research" ? "Searching and synthesizing sources…" : "Designing the project and generating source…";
    $(outputId).hidden = true;
    try {
      const data = await invoke("phoenix-chat", { message: prompt, mode });
      $(outputId).textContent = data.reply || "No response returned.";
      $(outputId).hidden = false;
      $(statusId).textContent = "Completed · saved in PHOENIX cloud conversation history.";
      const dl = $(downloadId); dl.hidden = false; dl.onclick = () => downloadText(filename, data.reply || "");
    } catch (e) { $(statusId).textContent = "Failed: " + e.message; }
    finally { setBusy(button, false, mode === "research" ? "START RESEARCH" : "GENERATE PROJECT"); }
  }
  $("researchRun").onclick = async () => {
    const query = $("researchPrompt").value.trim();
    if (!query) { $("researchStatus").textContent = "Enter a research question first."; return; }
    const button = $("researchRun"); setBusy(button, true, "SEARCHING…");
    $("researchStatus").textContent = "Searching the web and synthesizing source material…";
    $("researchOutput").hidden = true;
    try {
      const data = await invoke("phoenix-research", { query });
      $("researchOutput").textContent = data.reply || "No research report returned.";
      if (Array.isArray(data.sources) && data.sources.length) $("researchOutput").textContent += "\n\nSOURCES\n" + data.sources.map((s, i) => (i + 1) + ". " + (s.title || s.url) + "\n" + s.url).join("\n");
      $("researchOutput").hidden = false;
      $("researchStatus").textContent = "Research completed · " + (data.sources?.length || 0) + " web sources · saved to cloud history.";
      const dl = $("researchDownload"); dl.hidden = false; dl.onclick = () => downloadText("phoenix-research-report.md", $("researchOutput").textContent);
    } catch (e) { $("researchStatus").textContent = "Research unavailable: " + e.message; }
    finally { setBusy(button, false, "START WEB RESEARCH"); }
  };
  $("builderRun").onclick = () => runTextMode("build", "builderPrompt", "builderStatus", "builderOutput", "builderRun", "builderDownload", "phoenix-project-source-notes.md");

  // Multimodal file analysis. Attachments are sent only to the authenticated Edge Function.
  $("fileAnalyze").onclick = async () => {
    const files = [...($("phoenixFiles").files || [])];
    const question = $("fileQuestion").value.trim() || "Analyze the attached file(s). Summarize their contents, extract important details, and explain any issues.";
    if (!files.length) { $("fileStatus").textContent = "Choose at least one file."; return; }
    if (files.length > 4 || files.some(f => f.size > 2 * 1024 * 1024) || files.reduce((n, f) => n + f.size, 0) > 3 * 1024 * 1024) { $("fileStatus").textContent = "Choose up to four files, each no larger than 2 MB, with a combined size under 3 MB."; return; }
    const mimeByExtension = { pdf:"application/pdf", txt:"text/plain", csv:"text/csv", json:"application/json", png:"image/png", jpg:"image/jpeg", jpeg:"image/jpeg", webp:"image/webp" };
    const allowed = ["application/pdf","text/plain","text/csv","application/json","image/png","image/jpeg","image/webp"];
    const normalizedFiles = files.map(file => {
      const ext = file.name.split(".").pop().toLowerCase();
      return { file, mimeType: allowed.includes(file.type) ? file.type : (mimeByExtension[ext] || file.type || "") };
    });
    if (normalizedFiles.some(item => !allowed.includes(item.mimeType))) { $("fileStatus").textContent = "Unsupported type. Use PDF, TXT, CSV, JSON, PNG, JPEG or WEBP."; return; }
    const button = $("fileAnalyze"); setBusy(button, true, "ANALYZING…"); $("fileStatus").textContent = "Securely sending files for analysis…";
    try {
      const attachments = await Promise.all(normalizedFiles.map(({file, mimeType}) => new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onerror = () => reject(new Error("Could not read " + file.name));
        reader.onload = () => resolve({ name: file.name, mimeType, data: String(reader.result).split(",")[1] || "" });
        reader.readAsDataURL(file);
      })));
      const data = await invoke("phoenix-chat", { message: question, mode: "chat", attachments });
      $("fileOutput").textContent = data.reply || "No analysis returned.";
      $("fileOutput").hidden = false;
      $("fileStatus").textContent = "Analysis completed successfully. PHOENIX returned a result.";
    } catch (e) { $("fileStatus").textContent = "Analysis failed: " + e.message; }
    finally { setBusy(button, false, "ANALYZE FILES"); }
  };

  const filePicker = $("phoenixFiles");
  if (filePicker) filePicker.addEventListener("change", () => {
    const picked = [...(filePicker.files || [])];
    $("fileStatus").textContent = picked.length ? "Selected " + picked.length + " file(s): " + picked.map(f => f.name).join(", ") : "No files selected.";
  });

  // Image generation is isolated in its own JWT-protected Edge Function.
  $("imageGenerate").onclick = async () => {
    const prompt = $("imagePrompt").value.trim();
    if (!prompt) { $("imageStatus").textContent = "Describe the image first."; return; }
    const button = $("imageGenerate"); setBusy(button, true, "GENERATING…"); $("imageStatus").textContent = "Connecting to PHOENIX image model…";
    $("imageResult").hidden = true; $("imageDownload").hidden = true;
    try {
      const data = await invoke("phoenix-image", { prompt });
      const url = data.image_url || ("data:" + (data.mime_type || "image/png") + ";base64," + data.image);
      $("imageResult").src = url; $("imageResult").hidden = false;
      $("imageDownload").hidden = false;
      $("imageDownload").onclick = () => {
        const a = document.createElement("a"); a.href = url; a.download = "phoenix-generated-image." + ((data.mime_type || "image/png").split("/")[1] || "png"); a.click();
      };
      $("imageStatus").textContent = "Image generated · model " + (data.model || "FLUX.1 Schnell");
    } catch (e) { $("imageStatus").textContent = "Image generation failed: " + e.message; }
    finally { setBusy(button, false, "GENERATE IMAGE"); }
  };
})();