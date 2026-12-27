/**
 * Speak Like a CEO — Minimal In-Browser Camera Studio
 * WebRTC MediaRecorder with 60s countdown, Max-3-Takes rule,
 * floating Script Cue Card, instant playback, and 1-click download.
 */
(function () {
  let mediaStream = null;
  let mediaRecorder = null;
  let chunks = [];
  let timerId = null;
  let elapsedSec = 0;
  let recordedUrl = null;
  let recordedExt = "webm";

  const MAX_SECONDS = 60;
  const MAX_TAKES = 3;

  function formatTime(sec) {
    const s = Math.max(0, sec);
    return `00:${String(s).padStart(2, "0")} / 01:00`;
  }

  function stopTracks() {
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

    const { chapterId, ytTitle, scriptText, takesUsed, onTakeComplete, onNotify } = opts;
    let currentTakes = takesUsed || 0;
    let showCue = !!scriptText;

    container.innerHTML = `
      <div class="studio-video-wrap">
        <video id="studioPreview" playsinline muted></video>
        <div id="studioPlaceholder" class="studio-placeholder">
          <div><strong>Camera Studio (Max ${MAX_TAKES} Takes)</strong></div>
          <div style="margin-top:4px; opacity:0.85;">Click "Open Camera" to record your 45–60 sec video right here.</div>
        </div>
        <div id="cueOverlay" class="cue-overlay ${showCue ? "" : "hidden"}"></div>
        <div id="timerBadge" class="timer-badge">00:00 / 01:00</div>
      </div>

      <div class="row-between">
        <div class="btn-row">
          <button id="btnOpenCam" type="button" class="btn btn-sm">Open Camera</button>
          <button id="btnStartRec" type="button" class="btn btn-primary btn-sm hidden">Start Recording</button>
          <button id="btnStopRec" type="button" class="btn btn-sm hidden">Stop</button>
          <a id="btnDownloadRec" href="#" download="" class="btn btn-sm hidden">&#8595; Download Video</a>
          <button id="btnToggleCue" type="button" class="btn btn-ghost btn-sm">${showCue ? "Hide Script Cue" : "Show Script Cue"}</button>
        </div>
        <span id="takesCounter" class="progress-text">Takes used: ${currentTakes} / ${MAX_TAKES}</span>
      </div>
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

    cueEl.textContent = scriptText
      ? scriptText
      : "No script saved yet — write your script in Step 2 to see it here as a cue card.";

    btnCue.addEventListener("click", () => {
      showCue = !showCue;
      cueEl.classList.toggle("hidden", !showCue);
      btnCue.textContent = showCue ? "Hide Script Cue" : "Show Script Cue";
    });

    function updateTakesUI() {
      takesEl.textContent = `Takes used: ${currentTakes} / ${MAX_TAKES}`;
      if (currentTakes >= MAX_TAKES) {
        btnStart.disabled = true;
        btnStart.textContent = "3/3 Takes Done";
      }
    }
    updateTakesUI();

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
      } catch (err) {
        onNotify("Camera permission denied or no camera found. You can still record on phone & paste the YouTube link.");
      }
    });

    btnStart.addEventListener("click", () => {
      if (!mediaStream || currentTakes >= MAX_TAKES) return;
      chunks = [];
      elapsedSec = 0;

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
        clearInterval(timerId);
        timerId = null;
        timerEl.classList.remove("recording");

        const blob = new Blob(chunks, { type: chosenMime || "video/webm" });
        if (recordedUrl) URL.revokeObjectURL(recordedUrl);
        recordedUrl = URL.createObjectURL(blob);

        // Switch video to playback mode
        videoEl.srcObject = null;
        videoEl.src = recordedUrl;
        videoEl.muted = false;
        videoEl.controls = true;

        const safeName = (ytTitle || chapterId).replace(/[^a-zA-Z0-9_-]+/g, "-") + "." + recordedExt;
        btnDownload.href = recordedUrl;
        btnDownload.download = safeName;
        btnDownload.classList.remove("hidden");

        btnStop.classList.add("hidden");
        btnOpen.textContent = currentTakes < MAX_TAKES ? "Record Another Take" : "Camera Done (3/3)";
        btnOpen.classList.remove("hidden");
        btnOpen.disabled = currentTakes >= MAX_TAKES;

        currentTakes += 1;
        updateTakesUI();
        onTakeComplete(currentTakes);
        onNotify(`Take #${currentTakes} recorded! Watch playback, download, and upload as Unlisted/Public YouTube Short.`);
      };

      mediaRecorder.start(250);
      btnStart.classList.add("hidden");
      btnStop.classList.remove("hidden");
      btnDownload.classList.add("hidden");
      timerEl.classList.add("recording");
      timerEl.textContent = formatTime(0);

      timerId = setInterval(() => {
        elapsedSec += 1;
        timerEl.textContent = formatTime(elapsedSec);
        if (elapsedSec >= MAX_SECONDS && mediaRecorder && mediaRecorder.state === "recording") {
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
