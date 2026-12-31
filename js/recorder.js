/**
 * Speak Like a CEO — Minimal In-Browser Camera Studio
 * WebRTC MediaRecorder with 60s countdown, Max-3-Takes rule (or unlimited for Daily Drills),
 * floating Script Cue Card, optional Web Speech API Filler & WPM counter, instant playback, and 1-click download.
 */
(function () {
  let mediaStream = null;
  let mediaRecorder = null;
  let recognition = null;
  let chunks = [];
  let timerId = null;
  let elapsedSec = 0;
  let recordedUrl = null;
  let recordedExt = "webm";

  const FILLER_RE = /\b(um+|uh+|ah+|er+|hmm+|actually|basically|literally|matlab)\b/gi;

  function formatTime(sec, maxSec) {
    const s = Math.max(0, sec);
    const mm = String(Math.floor(s / 60)).padStart(2, "0");
    const ss = String(s % 60).padStart(2, "0");
    const mMax = String(Math.floor(maxSec / 60)).padStart(2, "0");
    const sMax = String(maxSec % 60).padStart(2, "0");
    return `${mm}:${ss} / ${mMax}:${sMax}`;
  }

  function analyzeSpeech(transcript, sec) {
    const clean = (transcript || "").trim();
    if (!clean || sec < 2) return null;
    const words = (clean.match(/\S+/g) || []).length;
    const fillers = (clean.match(FILLER_RE) || []).length;
    const mins = Math.max(sec / 60, 0.05);
    return {
      words,
      fillers,
      wpm: Math.round(words / mins),
      fillersPerMin: Number((fillers / mins).toFixed(1)),
      durationSec: sec,
      transcript: clean
    };
  }

  function stopRecognition() {
    if (recognition) {
      try { recognition.onend = null; recognition.stop(); } catch {}
      recognition = null;
    }
  }

  function stopTracks() {
    stopRecognition();
    if (timerId) { clearInterval(timerId); timerId = null; }
    if (mediaRecorder && mediaRecorder.state === "recording") {
      try { mediaRecorder.stop(); } catch {}
    }
    if (mediaStream) {
      mediaStream.getTracks().forEach(t => t.stop());
      mediaStream = null;
    }
  }

  function mount(container, opts) {
    stopTracks();
    if (recordedUrl) { URL.revokeObjectURL(recordedUrl); recordedUrl = null; }

    const {
      chapterId,
      ytTitle,
      scriptText,
      takesUsed,
      unlimited = false,
      maxSeconds = 60,
      minSeconds = 5,
      onTakeComplete,
      onNotify
    } = opts;

    const MAX_TAKES = unlimited ? Infinity : 3;
    const SpeechRec = window.SpeechRecognition || window.webkitSpeechRecognition || null;
    let currentTakes = takesUsed || 0;
    let showCue = !!scriptText;
    let finalTranscript = "";
    let interimTranscript = "";

    container.innerHTML = `
      <div class="studio-video-wrap">
        <video id="studioPreview" playsinline muted></video>
        <div id="studioPlaceholder" class="studio-placeholder">
          <div><strong>${unlimited ? "Private Practice Studio (Unlimited Takes)" : "Camera Studio (Max 3 Takes)"}</strong></div>
          <div style="margin-top:4px; opacity:0.85;">Click "Open Camera" to record${SpeechRec ? " (auto Filler & WPM counter active)" : ""}.</div>
        </div>
        <div id="cueOverlay" class="cue-overlay ${showCue ? "" : "hidden"}"></div>
        <div id="timerBadge" class="timer-badge">${formatTime(0, maxSeconds)}</div>
      </div>

      <div class="row-between">
        <div class="btn-row">
          <button id="btnOpenCam" type="button" class="btn btn-sm">Open Camera</button>
          <button id="btnStartRec" type="button" class="btn btn-primary btn-sm hidden">Start Recording</button>
          <button id="btnStopRec" type="button" class="btn btn-sm hidden">Stop</button>
          <a id="btnDownloadRec" href="#" download="" class="btn btn-sm hidden">&#8595; Download Video</a>
          ${scriptText !== undefined ? `<button id="btnToggleCue" type="button" class="btn btn-ghost btn-sm">${showCue ? "Hide Script Cue" : "Show Script Cue"}</button>` : ""}
        </div>
        <span id="takesCounter" class="progress-text">${unlimited ? `Session takes: ${currentTakes}` : `Takes used: ${currentTakes} / 3`}</span>
      </div>
      <div id="speechStatsBox" class="speech-stats hidden"></div>
    `;

    const videoEl = container.querySelector("#studioPreview");
    const placeholderEl = container.querySelector("#studioPlaceholder");
    const cueEl = container.querySelector("#cueOverlay");
    const timerEl = container.querySelector("#timerBadge");
    const btnOpen = container.querySelector("#btnOpenCam");
    const btnStart = container.querySelector("#btnStartRec");
    const btnStop = container.querySelector("#btnStopRec");
    const btnDownload = container.querySelector("#btnDownloadRec");
    const btnCue = container.querySelector("#btnToggleCue");
    const takesEl = container.querySelector("#takesCounter");
    const statsBox = container.querySelector("#speechStatsBox");

    cueEl.textContent = scriptText
      ? scriptText
      : "No script saved yet — write your script in the Write Script step to see it here as a cue card.";

    if (btnCue) {
      btnCue.addEventListener("click", () => {
        showCue = !showCue;
        cueEl.classList.toggle("hidden", !showCue);
        btnCue.textContent = showCue ? "Hide Script Cue" : "Show Script Cue";
      });
    }

    function updateTakesUI() {
      if (unlimited) {
        takesEl.textContent = `Session takes: ${currentTakes}`;
        return;
      }
      takesEl.textContent = `Takes used: ${currentTakes} / 3`;
      if (currentTakes >= MAX_TAKES) {
        btnStart.disabled = true;
        btnStart.textContent = "3/3 Takes Done";
      }
    }
    updateTakesUI();

    function startSpeechMeter() {
      finalTranscript = "";
      interimTranscript = "";
      if (!SpeechRec) return;
      try {
        recognition = new SpeechRec();
        recognition.continuous = true;
        recognition.interimResults = true;
        recognition.lang = "en-IN";
        recognition.onresult = (e) => {
          interimTranscript = "";
          for (let i = e.resultIndex; i < e.results.length; i++) {
            const txt = e.results[i][0].transcript;
            if (e.results[i].isFinal) finalTranscript += txt + " ";
            else interimTranscript += txt;
          }
        };
        recognition.onerror = () => {};
        recognition.onend = () => {
          if (mediaRecorder && mediaRecorder.state === "recording") {
            try { recognition.start(); } catch {}
          }
        };
        recognition.start();
      } catch {
        recognition = null;
      }
    }

    btnOpen.addEventListener("click", async () => {
      if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
        onNotify("Camera API not available in this browser — record on phone and paste YouTube link below.");
        return;
      }
      try {
        stopTracks();
        mediaStream = await navigator.mediaDevices.getUserMedia({ video: true, audio: true });
        videoEl.srcObject = mediaStream;
        videoEl.muted = true;
        videoEl.controls = false;
        await videoEl.play();
        placeholderEl.classList.add("hidden");
        btnOpen.classList.add("hidden");
        btnStart.classList.remove("hidden");
        updateTakesUI();
      } catch {
        onNotify("Camera permission denied or no camera found. You can still record on phone & paste the YouTube link.");
      }
    });

    btnStart.addEventListener("click", () => {
      if (!mediaStream || currentTakes >= MAX_TAKES) return;
      chunks = [];
      elapsedSec = 0;
      statsBox.classList.add("hidden");

      const mimeCandidates = ["video/mp4", "video/webm;codecs=vp9,opus", "video/webm"];
      const chosenMime = mimeCandidates.find(m => window.MediaRecorder && MediaRecorder.isTypeSupported(m)) || "";
      recordedExt = chosenMime.includes("mp4") ? "mp4" : "webm";

      try {
        mediaRecorder = chosenMime ? new MediaRecorder(mediaStream, { mimeType: chosenMime }) : new MediaRecorder(mediaStream);
      } catch {
        mediaRecorder = new MediaRecorder(mediaStream);
      }

      mediaRecorder.ondataavailable = (e) => {
        if (e.data && e.data.size > 0) chunks.push(e.data);
      };

      mediaRecorder.onstop = () => {
        stopRecognition();
        clearInterval(timerId);
        timerId = null;
        timerEl.classList.remove("recording");

        const blob = new Blob(chunks, { type: chosenMime || "video/webm" });
        if (recordedUrl) URL.revokeObjectURL(recordedUrl);
        recordedUrl = URL.createObjectURL(blob);

        videoEl.srcObject = null;
        videoEl.src = recordedUrl;
        videoEl.muted = false;
        videoEl.controls = true;

        const safeName = (ytTitle || chapterId || "drill").replace(/[^a-zA-Z0-9_-]+/g, "-") + "." + recordedExt;
        btnDownload.href = recordedUrl;
        btnDownload.download = safeName;
        btnDownload.classList.remove("hidden");

        btnStop.classList.add("hidden");

        if (minSeconds > 0 && elapsedSec < minSeconds) {
          btnOpen.textContent = "Record Again";
          btnOpen.classList.remove("hidden");
          btnOpen.disabled = false;
          statsBox.innerHTML = `<span style="font-size:12.5px; color:#b45309;"><strong>Recording bahut chhoti thi (${elapsedSec}s).</strong> Practice count hone ke liye kam se kam <strong>${minSeconds} seconds</strong> tak bolkar record karein.</span>`;
          statsBox.classList.remove("hidden");
          onNotify(`Kam se kam ${minSeconds} seconds bolkar record karein (abhi ${elapsedSec}s tha).`);
          return;
        }

        currentTakes += 1;
        btnOpen.textContent = currentTakes < MAX_TAKES ? "Record Another Take" : "Camera Done (3/3)";
        btnOpen.classList.remove("hidden");
        btnOpen.disabled = currentTakes >= MAX_TAKES;

        updateTakesUI();

        const stats = analyzeSpeech((finalTranscript + " " + interimTranscript).trim(), elapsedSec);
        if (stats) {
          statsBox.innerHTML = `
            <div class="speech-stats-row">
              <span><strong>Auto Speech Check:</strong></span>
              <span>Fillers: <strong>${stats.fillers}</strong> (${stats.fillersPerMin}/min · target &lt;2)</span>
              <span>Pace: <strong>${stats.wpm} WPM</strong> (target 130–160)</span>
              <span>Words: <strong>${stats.words}</strong></span>
            </div>
            <details class="helper" style="margin:8px 0 0;">
              <summary>Transcript (Pass 3 Review — Hinglish approx)</summary>
              <div class="helper-body" style="white-space:pre-wrap;">${stats.transcript.replace(/[&<>]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;" }[c]))}</div>
            </details>
          `;
          statsBox.classList.remove("hidden");
        } else if (!SpeechRec) {
          statsBox.innerHTML = `<span style="font-size:12.5px; color:var(--ink-soft);">Auto filler/WPM counter works in Chrome/Edge. Apne metrics neeche manually enter kar sakte ho.</span>`;
          statsBox.classList.remove("hidden");
        }

        if (onTakeComplete) onTakeComplete(currentTakes, stats, elapsedSec);
        onNotify(unlimited
          ? `Video take #${currentTakes} (${elapsedSec}s) recorded! Playback dekhein aur metrics check karein.`
          : `Take #${currentTakes} recorded! Watch playback, download, and upload as Unlisted/Public YouTube Short.`);
      };

      mediaRecorder.start(250);
      startSpeechMeter();
      btnStart.classList.add("hidden");
      btnStop.classList.remove("hidden");
      btnDownload.classList.add("hidden");
      timerEl.classList.add("recording");
      timerEl.textContent = formatTime(0, maxSeconds);

      timerId = setInterval(() => {
        elapsedSec += 1;
        timerEl.textContent = formatTime(elapsedSec, maxSeconds);
        if (elapsedSec >= maxSeconds && mediaRecorder && mediaRecorder.state === "recording") {
          mediaRecorder.stop();
        }
      }, 1000);
    });

    btnStop.addEventListener("click", () => {
      if (mediaRecorder && mediaRecorder.state === "recording") {
        mediaRecorder.stop();
      }
    });
  }

  window.SLACRecorder = {
    mount,
    cleanup: stopTracks
  };
})();
