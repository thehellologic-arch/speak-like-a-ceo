/**
 * Speak Like a CEO — Minimal Course, Book & Community App
 */
(function () {
  const CHAPTERS = window.SLAC_CHAPTERS || [];
  const Store = window.SLACStorage;
  const Recorder = window.SLACRecorder;

  const mainEl = document.getElementById("mainContent");
  const sidebarEl = document.getElementById("chapterSidebar");
  const backdropEl = document.getElementById("sidebarBackdrop");
  const chapterListEl = document.getElementById("chapterList");
  const progressPillEl = document.getElementById("progressPill");
  const toastEl = document.getElementById("toast");

  let toastTimer = null;
  function showToast(msg) {
    toastEl.textContent = msg;
    toastEl.classList.remove("hidden");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => toastEl.classList.add("hidden"), 3200);
  }

  function escapeHtml(str) {
    return String(str || "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  function getChapterById(id) {
    const idx = CHAPTERS.findIndex(c => c.id === id);
    return idx === -1 ? { ch: CHAPTERS[0], idx: 0 } : { ch: CHAPTERS[idx], idx };
  }

  function renderYouTubeEmbed(url, visibility) {
    const info = Store.extractYouTubeId(url);
    if (!info) return "";
    return `
      <div class="yt-embed-shell">
        <iframe
          class="yt-embed-frame ${info.isShort ? "is-short" : ""}"
          src="https://www.youtube.com/embed/${info.id}"
          title="Attached YouTube Video"
          allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
          allowfullscreen
        ></iframe>
        <div class="yt-meta-bar">
          <span>Attached YouTube ${info.isShort ? "Short" : "Video"} (${escapeHtml(visibility || "Unlisted")})</span>
          <a href="${escapeHtml(url)}" target="_blank" rel="noopener noreferrer" style="color:var(--accent); font-weight:600; text-decoration:none;">Open on YouTube &#8599;</a>
        </div>
      </div>
    `;
  }

  /* ---------- Navigation & Sidebar ---------- */
  function openSidebar() {
    sidebarEl.classList.add("open");
    backdropEl.classList.remove("hidden");
  }
  function closeSidebar() {
    sidebarEl.classList.remove("open");
    backdropEl.classList.add("hidden");
  }

  function updateHeader() {
    const st = Store.getState();
    const totalAction = CHAPTERS.filter(c => c.hasExercise).length;
    const done = Store.completedCount(CHAPTERS);
    progressPillEl.textContent = `${done}/${totalAction} done`;

    document.querySelectorAll(".nav-tab").forEach(btn => {
      btn.classList.toggle("active", btn.dataset.view === st.view);
    });

    // Show sidebar in Course & Book views; hide in Drill & Community for full focus
    const hideSidebar = st.view === "community" || st.view === "drill";
    sidebarEl.classList.toggle("hidden", hideSidebar);
    document.getElementById("menuBtn").classList.toggle("hidden", hideSidebar);
  }

  function renderSidebar() {
    const st = Store.getState();
    chapterListEl.innerHTML = CHAPTERS.map((ch, idx) => {
      const chState = Store.getChapter(ch.id);
      const unlocked = st.view === "book" ? true : Store.isUnlocked(idx, CHAPTERS);
      const isActive = ch.id === st.activeChapterId;
      const isDone = ch.hasExercise && chState.completed;

      let statusGlyph = ch.hasExercise ? String(ch.num) : "★";
      if (isDone) statusGlyph = "✓";
      else if (!unlocked) statusGlyph = "🔒";

      return `
        <button type="button" class="ch-item ${isActive ? "active" : ""} ${isDone ? "done" : ""} ${!unlocked ? "locked" : ""}" data-ch="${ch.id}">
          <span class="ch-status">${statusGlyph}</span>
          <span class="ch-meta">
            <span class="ch-badge">${escapeHtml(ch.badge)}${chState.skipped && !isDone ? " · Skipped" : ""}</span>
            <span class="ch-name">${escapeHtml(ch.title)}</span>
          </span>
        </button>
      `;
    }).join("");

    chapterListEl.querySelectorAll(".ch-item").forEach(btn => {
      btn.addEventListener("click", () => {
        Recorder.cleanup();
        Store.setPref("activeChapterId", btn.dataset.ch);
        Store.setPref("activeStep", "read");
        closeSidebar();
        render();
        window.scrollTo({ top: 0, behavior: "smooth" });
      });
    });
  }

  /* ---------- VIEW 1: INTERACTIVE COURSE ---------- */
  function renderCourse() {
    const st = Store.getState();
    const { ch, idx } = getChapterById(st.activeChapterId);
    const chState = Store.getChapter(ch.id);
    const unlocked = Store.isUnlocked(idx, CHAPTERS);
    const prevCh = idx > 0 ? CHAPTERS[idx - 1] : null;
    const nextCh = idx < CHAPTERS.length - 1 ? CHAPTERS[idx + 1] : null;

    // Accountability Lock Wall
    if (!unlocked && prevCh) {
      mainEl.innerHTML = `
        <div class="container-narrow">
          <div class="lesson-header">
            <p class="kicker">${escapeHtml(ch.badge)} · Locked</p>
            <h1 class="page-title">${escapeHtml(ch.title)}</h1>
            ${ch.subtitle ? `<p class="page-sub">${escapeHtml(ch.subtitle)}</p>` : ""}
          </div>

          ${ch.gateHtml || ""}

          <div class="lock-wall">
            <h2>Pehle ${escapeHtml(prevCh.badge)} complete karo.</h2>
            <p>Is course ka ek hi rule hai: script likho + video record/attach karo + scorecard tick karo. Uske bina agla chapter lock rehta hai.</p>
            <div class="lock-actions">
              <button type="button" id="goPrevChapter" class="btn btn-primary">&larr; Go back to ${escapeHtml(prevCh.badge)}</button>
              <button type="button" id="emergencyUnlock" class="btn btn-ghost">Emergency Skip (mark previous as pending)</button>
            </div>
          </div>
        </div>
      `;

      document.getElementById("goPrevChapter").addEventListener("click", () => {
        Store.setPref("activeChapterId", prevCh.id);
        Store.setPref("activeStep", "video");
        render();
      });

      document.getElementById("emergencyUnlock").addEventListener("click", () => {
        Store.updateChapter(prevCh.id, { skipped: true });
        showToast(`${prevCh.badge} marked as Skipped — remember to come back and record your video!`);
        render();
      });
      return;
    }

    // Cheat Sheet / Appendix (no exercise steps)
    if (!ch.hasExercise) {
      mainEl.innerHTML = `
        <div class="container-narrow">
          <div class="lesson-header">
            <p class="kicker">${escapeHtml(ch.badge)}</p>
            <h1 class="page-title">${escapeHtml(ch.title)}</h1>
            ${ch.subtitle ? `<p class="page-sub">${escapeHtml(ch.subtitle)}</p>` : ""}
          </div>
          <div class="prose">${ch.lessonHtml}</div>
        </div>
      `;
      return;
    }

    const rawStep = st.activeStep || "read";
    const scriptDone = (chState.script || "").trim().length >= 20;
    const videoDone = !!Store.extractYouTubeId(chState.youtubeUrl) || !!chState.recordedLocally;
    const checkedCount = ch.scorecard.filter((_, i) => chState.scorecard[i]).length;
    const MIN_PRACTICE_VIDEOS = 2;
    const isScenarioVideoDone = (ps) => !!(ps && (ps.videoRecorded || Store.extractYouTubeId(ps.youtubeUrl)));
    const hasPractice = Array.isArray(ch.scenarios) && ch.scenarios.length > 0;
    const practiceState = chState.practice || {};
    const practiceCount = hasPractice ? ch.scenarios.filter((_, i) => isScenarioVideoDone(practiceState[i])).length : 0;
    const practiceDone = hasPractice && practiceCount >= MIN_PRACTICE_VIDEOS;
    const step = (rawStep === "practice" && !hasPractice) ? "read" : rawStep;

    mainEl.innerHTML = `
      <div class="container-narrow">
        <div class="lesson-header">
          <p class="kicker">${escapeHtml(ch.badge)} · ${ch.readMin} min read${chState.completed ? " · Completed ✓" : ""}</p>
          <h1 class="page-title">${escapeHtml(ch.title)}</h1>
          ${ch.subtitle ? `<p class="page-sub">${escapeHtml(ch.subtitle)}</p>` : ""}
        </div>

        <div class="stepper" role="tablist">
          <button type="button" class="step-btn ${step === "read" ? "active" : ""}" data-step="read">
            <span class="step-num">Step 1</span>
            <span class="step-label">Read Lesson</span>
          </button>
          ${hasPractice ? `
          <button type="button" class="step-btn ${step === "practice" ? "active" : ""}" data-step="practice">
            <span class="step-num">Step 2 ${practiceDone ? "· ✓" : `· ${practiceCount}/${ch.scenarios.length}`}</span>
            <span class="step-label">Practice</span>
          </button>` : ""}
          <button type="button" class="step-btn ${step === "script" ? "active" : ""}" data-step="script">
            <span class="step-num">Step ${hasPractice ? 3 : 2} ${scriptDone ? "· ✓" : ""}</span>
            <span class="step-label">Write Script</span>
          </button>
          <button type="button" class="step-btn ${step === "video" ? "active" : ""}" data-step="video">
            <span class="step-num">Step ${hasPractice ? 4 : 3} ${videoDone ? "· ✓" : ""}</span>
            <span class="step-label">Record &amp; Unlock</span>
          </button>
        </div>

        <div id="stepBody"></div>
      </div>
    `;

    mainEl.querySelectorAll(".step-btn").forEach(btn => {
      btn.addEventListener("click", () => {
        Recorder.cleanup();
        Store.setPref("activeStep", btn.dataset.step);
        renderCourse();
        window.scrollTo({ top: 0, behavior: "smooth" });
      });
    });

    const stepBody = document.getElementById("stepBody");

    if (step === "read") {
      const prevState = prevCh ? Store.getChapter(prevCh.id) : null;
      const prevNotDone = !!(prevCh && prevCh.hasExercise && !prevState.completed);
      const gateBlock = prevNotDone
        ? (ch.gateHtml || "")
        : (prevCh && prevCh.hasExercise
            ? `<div class="gate-passed">&#10003; ${escapeHtml(prevCh.badge)} completed — welcome to ${escapeHtml(ch.badge)}.</div>`
            : "");

      stepBody.innerHTML = `
        ${gateBlock}
        <div class="prose">${ch.lessonHtml}</div>
        <div class="step-footer">
          ${prevCh ? `<button type="button" id="prevChBtn" class="btn">&larr; ${escapeHtml(prevCh.badge)}</button>` : `<span></span>`}
          <button type="button" id="nextToScript" class="btn btn-primary">${hasPractice ? "Next: Practice Scenarios" : "Next: Write Your Script"} &rarr;</button>
        </div>
      `;
      if (prevCh) {
        document.getElementById("prevChBtn").addEventListener("click", () => {
          Store.setPref("activeChapterId", prevCh.id);
          Store.setPref("activeStep", "read");
          render();
          window.scrollTo({ top: 0, behavior: "smooth" });
        });
      }
      document.getElementById("nextToScript").addEventListener("click", () => {
        Store.setPref("activeStep", hasPractice ? "practice" : "script");
        renderCourse();
        window.scrollTo({ top: 0, behavior: "smooth" });
      });
    } else if (step === "practice") {
      let activeStudioIdx = null;

      const cardHtml = (s, i) => {
        const ps = practiceState[i] || {};
        const vidDone = isScenarioVideoDone(ps);
        const recallDone = !!(ps.recallDone && (ps.recallText || "").trim().length >= 20);
        const takesLabel = ps.takes ? ` (${ps.takes} ${ps.takes === 1 ? "take" : "takes"})` : "";

        return `
          <div class="panel scenario" data-idx="${i}">
            <div class="row-between" style="margin-bottom:6px;">
              <p class="kicker" style="margin:0;">Scenario ${i + 1}</p>
              <div class="pill-row">
                <span class="status-pill ${vidDone ? "pill-ok" : "pill-req"}" data-vid-pill="${i}">
                  ${vidDone ? `🎥 Video Recorded${takesLabel} ✓` : "🎥 Video Required"}
                </span>
                ${recallDone ? `<span class="status-pill pill-ok" data-rec-pill="${i}">✍️ Bina-Dekhe Likha ✓</span>` : `<span class="status-pill pill-muted hidden" data-rec-pill="${i}"></span>`}
              </div>
            </div>
            <h2 class="panel-title">${escapeHtml(s.title)}</h2>
            <p><strong>Situation:</strong> ${escapeHtml(s.situation)}</p>
            <p class="normal-line"><strong>❌ Normal banda:</strong> ${escapeHtml(s.normal)}</p>

            <div class="draft-wrap" data-draft-wrap="${i}">
              <div class="field" style="margin-bottom:10px;">
                <label for="pr_${i}">1. Pehli Try (Optional notes — bolne se pehle rough points likh sakte ho)</label>
                <textarea id="pr_${i}" class="textarea pr-input" rows="2" data-idx="${i}" placeholder="Rough points ya pehli try...">${escapeHtml(ps.text || "")}</textarea>
              </div>
            </div>

            <div class="practice-video-bar">
              <button type="button" class="btn ${vidDone ? "" : "btn-primary"} btn-sm open-sc-cam" data-idx="${i}">
                ${vidDone ? "🎥 Re-record Video" : "🎥 Record Video to Practice (Mandatory)"}
              </button>
              <span class="panel-desc" style="margin:0; font-size:12.5px;">Min 5 sec recording required — bina video record kiye practice count nahi hogi.</span>
            </div>
            <div class="sc-studio-mount hidden" data-studio-mount="${i}"></div>

            <details class="helper phone-fallback" style="margin-top:10px;">
              <summary>Camera nahi hai? Phone par record karke YouTube link attach karo</summary>
              <div class="helper-body">
                <div class="yt-input-row">
                  <input type="url" class="input sc-yt-inp" data-idx="${i}" placeholder="https://youtube.com/shorts/..." value="${escapeHtml(ps.youtubeUrl || "")}" />
                  <button type="button" class="btn btn-sm sc-yt-save" data-idx="${i}">Attach Link</button>
                </div>
              </div>
            </details>

            <details class="helper pro-reveal" ${ps.revealed ? "open" : ""} data-idx="${i}" data-pro-box="${i}">
              <summary>✅ ${escapeHtml(s.proLabel || "Pro aise bolta hai")} — dekhkar compare karo</summary>
              <div class="helper-body">
                <p class="pro-line">${escapeHtml(s.pro)}</p>
                ${s.why ? `<p class="panel-desc" style="margin:8px 0 0;"><strong>Kyun kaam karta hai:</strong> ${escapeHtml(s.why)}</p>` : ""}
              </div>
            </details>

            <div class="recall-zone" data-recall-zone="${i}">
              <div class="recall-locked ${ps.revealed ? "hidden" : ""}" data-recall-locked="${i}">
                <p class="panel-desc" style="margin:0;">✍️ <strong>Firse Bina Dekhe Likho:</strong> Pehle upar <em>"✅ Pro aise bolta hai"</em> kholkar padho — uske baad bina dekhe likhne ka option unlock hoga.</p>
              </div>

              <div class="recall-unlocked ${ps.revealed ? "" : "hidden"}" data-recall-unlocked="${i}">
                <div class="row-between" style="margin-bottom:8px;">
                  <span style="font-size:13px; font-weight:600;">✍️ Firse Bina Dekhe Likho (Pro Version From Memory)</span>
                  <button type="button" class="btn btn-sm start-recall-btn" data-idx="${i}">
                    ${recallDone ? "✍️ Firse Try Karo (Blind Mode)" : "✍️ Start Bina-Dekhe Likho"}
                  </button>
                </div>

                <div class="recall-editor hidden" data-recall-editor="${i}">
                  <p class="recall-banner">🔒 Blind Mode ON — Pro version chhupa diya gaya hai. Ab bina dekhe apne words mein poora Pro response likho:</p>
                  <textarea class="textarea recall-input" rows="3" data-idx="${i}" placeholder="Bina dekhe apna Pro version yahan likho (min 20 characters)...">${escapeHtml(ps.recallText || "")}</textarea>
                  <div class="btn-row" style="margin-top:8px;">
                    <button type="button" class="btn btn-primary btn-sm save-recall-btn" data-idx="${i}">✓ Save &amp; Compare with Pro</button>
                    <button type="button" class="btn btn-ghost btn-sm cancel-recall-btn" data-idx="${i}">Cancel</button>
                  </div>
                </div>

                <div class="recall-compare ${recallDone ? "" : "hidden"}" data-recall-compare="${i}">
                  <div class="compare-two">
                    <div class="compare-box">
                      <div class="compare-label">✍️ Tumne Bina Dekhe Likha</div>
                      <p class="recall-saved-text" data-recall-saved="${i}">${escapeHtml(ps.recallText || "")}</p>
                    </div>
                    <div class="compare-box">
                      <div class="compare-label">✅ Pro Version</div>
                      <p style="margin:0; font-size:13.5px;">${escapeHtml(s.pro)}</p>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>`;
      };

      stepBody.innerHTML = `
        <div class="panel">
          <div class="row-between" style="margin-bottom:6px;">
            <h2 class="panel-title" style="margin:0;">Practice Arena — Normal vs Pro (Video Enforced)</h2>
            <span id="practiceProgressBadge" class="progress-text">${practiceCount}/${ch.scenarios.length} videos recorded (min ${MIN_PRACTICE_VIDEOS} required)</span>
          </div>
          <p class="panel-desc" style="margin-bottom:10px;">
            <strong>4-Step Loop:</strong> (1) Normal line padho → (2) <strong>Camera par apna video record karo</strong> (mandatory, unlimited takes) → (3) Pro version dekho → (4) <strong>Firse bina dekhe likho</strong> aur Pro version se compare karo!
          </p>
          <div class="btn-row">
            <button type="button" id="goDailyDrillBtn" class="btn btn-sm">🎲 Open Daily Drill Gym &rarr;</button>
          </div>
        </div>
        ${ch.scenarios.map(cardHtml).join("")}
        <div class="step-footer">
          <button type="button" id="backToRead" class="btn">&larr; Back to Lesson</button>
          <button type="button" id="nextToScriptP" class="btn btn-primary">Next: Write Your Script &rarr;</button>
        </div>
      `;

      const savePractice = (i, patch) => {
        const cur = { ...(Store.getChapter(ch.id).practice || {}) };
        cur[i] = { ...(cur[i] || {}), ...patch };
        Store.updateChapter(ch.id, { practice: cur });
        return cur[i];
      };

      const refreshPracticeProgress = () => {
        const curP = Store.getChapter(ch.id).practice || {};
        const cnt = ch.scenarios.filter((_, idx) => isScenarioVideoDone(curP[idx])).length;
        const badge = document.getElementById("practiceProgressBadge");
        if (badge) badge.textContent = `${cnt}/${ch.scenarios.length} videos recorded (min ${MIN_PRACTICE_VIDEOS} required)`;
        const stepBtnNum = mainEl.querySelector('.step-btn[data-step="practice"] .step-num');
        if (stepBtnNum) stepBtnNum.textContent = `Step 2 ${cnt >= MIN_PRACTICE_VIDEOS ? "· ✓" : `· ${cnt}/${ch.scenarios.length}`}`;
      };

      const markVideoDoneUI = (idx, ps) => {
        const pill = stepBody.querySelector(`[data-vid-pill="${idx}"]`);
        const takesTxt = ps.takes ? ` (${ps.takes} ${ps.takes === 1 ? "take" : "takes"})` : "";
        if (pill) {
          pill.className = "status-pill pill-ok";
          pill.textContent = `🎥 Video Recorded${takesTxt} ✓`;
        }
        const camBtn = stepBody.querySelector(`.open-sc-cam[data-idx="${idx}"]`);
        if (camBtn) {
          camBtn.classList.remove("btn-primary");
          camBtn.textContent = "🎥 Re-record Video";
        }
        refreshPracticeProgress();
      };

      // Rough draft auto-save
      stepBody.querySelectorAll(".pr-input").forEach(t => {
        t.addEventListener("input", () => savePractice(t.dataset.idx, { text: t.value }));
      });

      // Open in-card Camera Studio (only 1 camera active at a time)
      stepBody.querySelectorAll(".open-sc-cam").forEach(btn => {
        btn.addEventListener("click", () => {
          const idx = Number(btn.dataset.idx);
          const mountEl = stepBody.querySelector(`[data-studio-mount="${idx}"]`);
          if (activeStudioIdx === idx && !mountEl.classList.contains("hidden")) {
            Recorder.cleanup();
            mountEl.innerHTML = "";
            mountEl.classList.add("hidden");
            activeStudioIdx = null;
            return;
          }
          if (activeStudioIdx !== null) {
            Recorder.cleanup();
            const prevMount = stepBody.querySelector(`[data-studio-mount="${activeStudioIdx}"]`);
            if (prevMount) { prevMount.innerHTML = ""; prevMount.classList.add("hidden"); }
          }
          activeStudioIdx = idx;
          mountEl.classList.remove("hidden");
          const psNow = (Store.getChapter(ch.id).practice || {})[idx] || {};
          const s = ch.scenarios[idx];
          Recorder.mount(mountEl, {
            chapterId: `${ch.id}-sc${idx + 1}`,
            ytTitle: `SLAC-${ch.badge.replace(/\s+/g, "")}-Scenario-${idx + 1}`,
            scriptText: psNow.recallText || psNow.text || "",
            takesUsed: psNow.takes || 0,
            unlimited: true,
            maxSeconds: 60,
            minSeconds: 5,
            onTakeComplete: (takes, stats, sec) => {
              const updated = savePractice(idx, {
                videoRecorded: true,
                done: true,
                takes,
                lastDuration: sec,
                lastWpm: stats ? stats.wpm : ""
              });
              markVideoDoneUI(idx, updated);
              showToast(`Scenario ${idx + 1} video recorded (${sec}s) — Practiced ✓!`);
            },
            onNotify: showToast
          });
          mountEl.scrollIntoView({ behavior: "smooth", block: "nearest" });
        });
      });

      // Phone fallback: attach YouTube link for a scenario
      stepBody.querySelectorAll(".sc-yt-save").forEach(btn => {
        btn.addEventListener("click", () => {
          const idx = Number(btn.dataset.idx);
          const inp = stepBody.querySelector(`.sc-yt-inp[data-idx="${idx}"]`);
          const url = (inp.value || "").trim();
          if (!Store.extractYouTubeId(url)) {
            showToast("Valid YouTube / Shorts URL paste karein (e.g. youtube.com/shorts/...).");
            return;
          }
          const updated = savePractice(idx, { youtubeUrl: url, videoRecorded: true, done: true });
          markVideoDoneUI(idx, updated);
          showToast(`Scenario ${idx + 1} video link attached — Practiced ✓!`);
        });
      });

      // Reveal Pro version -> unlock Blind Recall ("Firse Bina Dekhe Likho")
      stepBody.querySelectorAll(".pro-reveal").forEach(d => {
        d.addEventListener("toggle", () => {
          if (d.open) {
            const idx = d.dataset.idx;
            savePractice(idx, { revealed: true });
            const lockedEl = stepBody.querySelector(`[data-recall-locked="${idx}"]`);
            const unlockedEl = stepBody.querySelector(`[data-recall-unlocked="${idx}"]`);
            if (lockedEl) lockedEl.classList.add("hidden");
            if (unlockedEl) unlockedEl.classList.remove("hidden");
          }
        });
      });

      // Start Blind Recall mode: hide Pro version + initial draft so user genuinely writes without looking
      stepBody.querySelectorAll(".start-recall-btn").forEach(btn => {
        btn.addEventListener("click", () => {
          const idx = btn.dataset.idx;
          const proBox = stepBody.querySelector(`[data-pro-box="${idx}"]`);
          const draftWrap = stepBody.querySelector(`[data-draft-wrap="${idx}"]`);
          const ed = stepBody.querySelector(`[data-recall-editor="${idx}"]`);
          const cmp = stepBody.querySelector(`[data-recall-compare="${idx}"]`);
          if (proBox) { proBox.open = false; proBox.classList.add("hidden"); }
          if (draftWrap) draftWrap.classList.add("hidden");
          if (cmp) cmp.classList.add("hidden");
          if (ed) {
            ed.classList.remove("hidden");
            const ta = ed.querySelector(".recall-input");
            if (ta) ta.focus();
          }
          btn.classList.add("hidden");
        });
      });

      stepBody.querySelectorAll(".cancel-recall-btn").forEach(btn => {
        btn.addEventListener("click", () => {
          const idx = btn.dataset.idx;
          const proBox = stepBody.querySelector(`[data-pro-box="${idx}"]`);
          const draftWrap = stepBody.querySelector(`[data-draft-wrap="${idx}"]`);
          const ed = stepBody.querySelector(`[data-recall-editor="${idx}"]`);
          const startBtn = stepBody.querySelector(`.start-recall-btn[data-idx="${idx}"]`);
          const cmp = stepBody.querySelector(`[data-recall-compare="${idx}"]`);
          const psNow = (Store.getChapter(ch.id).practice || {})[idx] || {};
          if (proBox) proBox.classList.remove("hidden");
          if (draftWrap) draftWrap.classList.remove("hidden");
          if (ed) ed.classList.add("hidden");
          if (startBtn) startBtn.classList.remove("hidden");
          if (cmp && psNow.recallDone) cmp.classList.remove("hidden");
        });
      });

      stepBody.querySelectorAll(".save-recall-btn").forEach(btn => {
        btn.addEventListener("click", () => {
          const idx = btn.dataset.idx;
          const ed = stepBody.querySelector(`[data-recall-editor="${idx}"]`);
          const ta = ed.querySelector(".recall-input");
          const val = (ta.value || "").trim();
          if (val.length < 20) {
            showToast("Kam se kam 1-2 poori lines bina dekhe likho (min 20 characters).");
            ta.focus();
            return;
          }
          savePractice(idx, { recallText: val, recallDone: true });
          const proBox = stepBody.querySelector(`[data-pro-box="${idx}"]`);
          const draftWrap = stepBody.querySelector(`[data-draft-wrap="${idx}"]`);
          const startBtn = stepBody.querySelector(`.start-recall-btn[data-idx="${idx}"]`);
          const cmp = stepBody.querySelector(`[data-recall-compare="${idx}"]`);
          const savedEl = stepBody.querySelector(`[data-recall-saved="${idx}"]`);
          const recPill = stepBody.querySelector(`[data-rec-pill="${idx}"]`);

          if (proBox) proBox.classList.remove("hidden");
          if (draftWrap) draftWrap.classList.remove("hidden");
          if (ed) ed.classList.add("hidden");
          if (startBtn) { startBtn.textContent = "✍️ Firse Try Karo (Blind Mode)"; startBtn.classList.remove("hidden"); }
          if (savedEl) savedEl.textContent = val;
          if (cmp) cmp.classList.remove("hidden");
          if (recPill) {
            recPill.className = "status-pill pill-ok";
            recPill.textContent = "✍️ Bina-Dekhe Likha ✓";
          }
          showToast("Saved! Apna blind version Pro version se compare karo — ab video re-record bhi kar sakte ho!");
        });
      });

      document.getElementById("goDailyDrillBtn").addEventListener("click", () => {
        Recorder.cleanup();
        Store.setPref("view", "drill");
        render();
        window.scrollTo({ top: 0, behavior: "smooth" });
      });

      document.getElementById("backToRead").addEventListener("click", () => {
        Recorder.cleanup();
        Store.setPref("activeStep", "read");
        renderCourse();
      });
      document.getElementById("nextToScriptP").addEventListener("click", () => {
        const curP = Store.getChapter(ch.id).practice || {};
        const cnt = ch.scenarios.filter((_, idx) => isScenarioVideoDone(curP[idx])).length;
        if (cnt < MIN_PRACTICE_VIDEOS) {
          showToast(`Pehle kam se kam ${MIN_PRACTICE_VIDEOS} scenarios video par record karo (${cnt}/${MIN_PRACTICE_VIDEOS} done)!`);
          return;
        }
        Recorder.cleanup();
        Store.setPref("activeStep", "script");
        renderCourse();
        window.scrollTo({ top: 0, behavior: "smooth" });
      });
    } else if (step === "script") {
      const refHtml = ch.reflections.length
        ? `<div class="panel">
            <h2 class="panel-title">Quick Reflection</h2>
            <p class="panel-desc">Script likhne se pehle 30 seconds mein apna honest answer likho (auto-saved).</p>
            ${ch.reflections.map((q, i) => `
              <div class="field">
                <label for="ref_${i}">${i + 1}. ${escapeHtml(q)}</label>
                <input id="ref_${i}" type="text" class="input ref-input" data-idx="${i}" value="${escapeHtml(chState.reflections[i] || "")}" placeholder="Apna answer yahan likho..." />
              </div>
            `).join("")}
          </div>`
        : "";

      stepBody.innerHTML = `
        ${refHtml}

        <div class="panel">
          <div class="row-between" style="margin-bottom:8px;">
            <div>
              <h2 class="panel-title">Your 45–60 Second Video Script</h2>
              <p class="panel-desc" style="margin-bottom:0;">Ye script auto-save hoti hai aur Step 3 mein Camera Studio ke paas cue card ban kar dikhegi.</p>
            </div>
            ${ch.starterTemplate ? `<button type="button" id="useTemplateBtn" class="btn btn-sm">Use Starter Template</button>` : ""}
          </div>

          ${ch.demoScriptHtml ? `
            <details class="helper" style="margin-top:12px;">
              <summary>See Worked Demo Script (Example)</summary>
              <div class="helper-body">${ch.demoScriptHtml}</div>
            </details>
          ` : ""}

          <div class="field" style="margin-top:12px; margin-bottom:6px;">
            <textarea id="scriptEditor" class="textarea" rows="8" placeholder="Apni 45-60 second script yahan likho...">${escapeHtml(chState.script || "")}</textarea>
          </div>
          <div class="row-between" style="font-size:12px; color:var(--ink-soft);">
            <span id="scriptStats">0 words · ~0 sec speaking time</span>
            <span id="scriptSavedLabel">Auto-saved locally</span>
          </div>
        </div>

        <div class="step-footer">
          <button type="button" id="backToRead" class="btn">&larr; Back to Lesson</button>
          <button type="button" id="nextToVideo" class="btn btn-primary">Next: Record &amp; Attach Video &rarr;</button>
        </div>
      `;

      stepBody.querySelectorAll(".ref-input").forEach(inp => {
        inp.addEventListener("input", () => {
          Store.setReflection(ch.id, inp.dataset.idx, inp.value);
        });
      });

      const editor = document.getElementById("scriptEditor");
      const statsEl = document.getElementById("scriptStats");
      function updateStats() {
        const words = (editor.value.trim().match(/\S+/g) || []).length;
        const estSec = Math.round(words / 2.2);
        statsEl.textContent = `${words} words · ~${estSec} sec speaking time (target: 45–60 sec)`;
      }
      updateStats();

      editor.addEventListener("input", () => {
        Store.updateChapter(ch.id, { script: editor.value });
        updateStats();
      });

      const tplBtn = document.getElementById("useTemplateBtn");
      if (tplBtn) {
        tplBtn.addEventListener("click", () => {
          if (editor.value.trim() && !confirm("Replace current text with the fill-in-the-blanks starter template?")) return;
          editor.value = ch.starterTemplate;
          Store.updateChapter(ch.id, { script: editor.value });
          updateStats();
          editor.focus();
          showToast("Starter template loaded — fill the [blanks] with your own words!");
        });
      }

      document.getElementById("backToRead").addEventListener("click", () => {
        Store.setPref("activeStep", "read");
        renderCourse();
      });
      document.getElementById("nextToVideo").addEventListener("click", () => {
        Store.setPref("activeStep", "video");
        renderCourse();
        window.scrollTo({ top: 0, behavior: "smooth" });
      });
    } else if (step === "video") {
      const m = chState.metrics || {};
      const bf = chState.buddyFeedback || {};
      const isCapstone = ch.id === "chapter-14";
      stepBody.innerHTML = `
        <details class="helper" style="margin-bottom:16px;">
          <summary>Pre-Speaking 60-Second Routine (Camera / Meeting Se Pehle — Click to Open)</summary>
          <div class="helper-body">
            <p style="margin:0 0 6px;">1. <strong>20s Box Breathing:</strong> 4s andar → 4s roko → 4s bahar → 4s roko.</p>
            <p style="margin:0 0 6px;">2. <strong>10s Reappraisal:</strong> Bolo — <em>"Main nervous nahi, main excited hoon."</em></p>
            <p style="margin:0 0 6px;">3. <strong>20s First Line:</strong> Sirf apna pehla sentence zubaani yaad karo.</p>
            <p style="margin:0;">4. <strong>10s Focus Shift:</strong> <em>"Ye mere baare mein nahi, sunne wale ki madad ke baare mein hai."</em></p>
          </div>
        </details>

        <div class="panel">
          <h2 class="panel-title">1. Record Your Video (Built-In Camera Studio)</h2>
          <p class="panel-desc">${escapeHtml(ch.videoTask)}<br />Suggested YouTube Title: <code>${escapeHtml(ch.ytTitle)}</code></p>
          <div id="cameraStudioMount"></div>
        </div>

        <div class="panel">
          <div class="row-between" style="margin-bottom:6px;">
            <h2 class="panel-title" style="margin:0;">2. Attach YouTube Short Link (Unlisted = Mandatory · Public = Optional)</h2>
            <a href="https://studio.youtube.com/channel/UC/videos/upload" target="_blank" rel="noopener noreferrer" class="btn btn-sm">Open YouTube Upload &#8599;</a>
          </div>
          <p class="panel-desc">Apna YouTube Short / Video link yahan paste karo — woh seedha course ke andar native player ki tarah embed ho jayega.</p>

          <div class="yt-input-row">
            <input id="ytUrlInput" type="url" class="input" placeholder="https://youtube.com/shorts/..." value="${escapeHtml(chState.youtubeUrl || "")}" />
            <select id="ytVisSelect" class="select">
              <option value="Unlisted" ${chState.visibility === "Unlisted" ? "selected" : ""}>Unlisted</option>
              <option value="Public" ${chState.visibility === "Public" ? "selected" : ""}>Public</option>
            </select>
            <button id="attachYtBtn" type="button" class="btn btn-primary">Attach</button>
          </div>
          <div id="ytEmbedPreview">${renderYouTubeEmbed(chState.youtubeUrl, chState.visibility)}</div>
        </div>

        <div class="panel">
          <h2 class="panel-title">3. Speaking Metrics &amp; 3-Pass Review</h2>
          <p class="panel-desc"><strong>3-Pass Review:</strong> (1) Mute dekhkar body language · (2) Sirf audio suno · (3) Transcript mein fillers &amp; structure dekho. Ye 4 numbers <em>Drill</em> tab ke Progress Chart mein dikhte hain:</p>
          <div class="metrics-grid">
            <div class="field" style="margin:0;">
              <label for="mFillers">Fillers / min <span class="hint">(&lt;2)</span></label>
              <input id="mFillers" type="number" step="0.1" min="0" class="input metric-inp" data-key="fillersPerMin" value="${escapeHtml(m.fillersPerMin)}" placeholder="e.g. 1.5" />
            </div>
            <div class="field" style="margin:0;">
              <label for="mWpm">Pace (WPM) <span class="hint">(130–160)</span></label>
              <input id="mWpm" type="number" min="0" class="input metric-inp" data-key="wpm" value="${escapeHtml(m.wpm)}" placeholder="e.g. 142" />
            </div>
            <div class="field" style="margin:0;">
              <label for="mSec">Sec to Main Point <span class="hint">(&lt;10s)</span></label>
              <input id="mSec" type="number" min="0" class="input metric-inp" data-key="secToPoint" value="${escapeHtml(m.secToPoint)}" placeholder="e.g. 7" />
            </div>
            <div class="field" style="margin:0;">
              <label for="mPauses">Deliberate Pauses <span class="hint">(3+)</span></label>
              <input id="mPauses" type="number" min="0" class="input metric-inp" data-key="pauses" value="${escapeHtml(m.pauses)}" placeholder="e.g. 4" />
            </div>
          </div>

          <details class="helper" style="margin:14px 0 0;">
            <summary>Feedback Buddy Notes${st.buddyName ? ` (${escapeHtml(st.buddyName)})` : ""} — Optional</summary>
            <div class="helper-body">
              <p class="panel-desc" style="margin-bottom:10px;">Har 2 chapter baad apna video buddy ko bhejo aur unke 3 one-liners yahan save karo:</p>
              <div class="field"><label for="bfClarity">Clarity (Main point samajh aaya?)</label><input id="bfClarity" class="input bf-inp" data-key="clarity" value="${escapeHtml(bf.clarity || "")}" placeholder="e.g. First line super clear thi" /></div>
              <div class="field"><label for="bfConf">Confidence (Aawaz, pauses, eye contact)</label><input id="bfConf" class="input bf-inp" data-key="confidence" value="${escapeHtml(bf.confidence || "")}" placeholder="e.g. Slow pace natural laga" /></div>
              <div class="field" style="margin-bottom:0;"><label for="bfStruct">Structure (Framework dikha?)</label><input id="bfStruct" class="input bf-inp" data-key="structure" value="${escapeHtml(bf.structure || "")}" placeholder="e.g. End mein clear ask add kar sakte ho" /></div>
            </div>
          </details>
        </div>

        <div class="panel">
          <h2 id="scorecardHeading" class="panel-title">4. Objective Self-Scorecard (${checkedCount}/${ch.scorecard.length})</h2>
          <p class="panel-desc">Apna video pura dekho aur honestly tick karo:</p>
          <div class="check-list">
            ${ch.scorecard.map((item, i) => `
              <label class="check-row">
                <input type="checkbox" class="sc-check" data-idx="${i}" ${chState.scorecard[i] ? "checked" : ""} />
                <span>${escapeHtml(item)}</span>
              </label>
            `).join("")}
          </div>
          ${ch.microMission ? `
            <div style="margin-top:16px; padding-top:14px; border-top:1px solid var(--border);">
              <label class="check-row">
                <input type="checkbox" id="microMissionCheck" ${chState.microMissionDone ? "checked" : ""} />
                <span><strong>48-Hour Real-World Mission:</strong> ${escapeHtml(ch.microMission)}</span>
              </label>
            </div>
          ` : ""}
        </div>

        <div class="step-footer">
          <button type="button" id="backToScript" class="btn">&larr; Edit Script</button>
          <div class="btn-row">
            <button type="button" id="shareCommunityBtn" class="btn">Share to Community</button>
            <button type="button" id="completeChapterBtn" class="btn btn-primary">
              ${chState.completed ? (nextCh ? `Continue to ${escapeHtml(nextCh.badge)} →` : "Completed ✓") : (nextCh ? `Complete & Unlock ${escapeHtml(nextCh.badge)} →` : "Complete Course ✓")}
            </button>
          </div>
        </div>
      `;

      // Mount Camera Studio
      Recorder.mount(document.getElementById("cameraStudioMount"), {
        chapterId: ch.id,
        ytTitle: ch.ytTitle,
        scriptText: chState.script,
        takesUsed: chState.takesUsed,
        maxSeconds: isCapstone ? 300 : 60,
        onTakeComplete: (takes, stats) => {
          Store.updateChapter(ch.id, { takesUsed: takes, recordedLocally: true });
          if (stats) {
            Store.setMetrics(ch.id, { fillersPerMin: String(stats.fillersPerMin), wpm: String(stats.wpm) });
            const fEl = document.getElementById("mFillers");
            const wEl = document.getElementById("mWpm");
            if (fEl) fEl.value = stats.fillersPerMin;
            if (wEl) wEl.value = stats.wpm;
          }
        },
        onNotify: showToast
      });

      stepBody.querySelectorAll(".metric-inp").forEach(inp => {
        inp.addEventListener("input", () => {
          Store.setMetrics(ch.id, { [inp.dataset.key]: inp.value });
        });
      });

      stepBody.querySelectorAll(".bf-inp").forEach(inp => {
        inp.addEventListener("input", () => {
          Store.setBuddyFeedback(ch.id, { [inp.dataset.key]: inp.value });
        });
      });

      const ytInput = document.getElementById("ytUrlInput");
      const ytVis = document.getElementById("ytVisSelect");
      const ytPreview = document.getElementById("ytEmbedPreview");

      document.getElementById("attachYtBtn").addEventListener("click", () => {
        const val = ytInput.value.trim();
        if (!val) {
          Store.updateChapter(ch.id, { youtubeUrl: "" });
          ytPreview.innerHTML = "";
          showToast("Video link removed.");
          return;
        }
        const parsed = Store.extractYouTubeId(val);
        if (!parsed) {
          showToast("Valid YouTube ya YouTube Shorts URL paste karein (e.g. youtube.com/shorts/...).");
          return;
        }
        Store.updateChapter(ch.id, { youtubeUrl: val, visibility: ytVis.value });
        ytPreview.innerHTML = renderYouTubeEmbed(val, ytVis.value);
        showToast("YouTube video attached inside your lesson!");
      });

      ytVis.addEventListener("change", () => {
        Store.updateChapter(ch.id, { visibility: ytVis.value });
      });

      const scorecardHeading = document.getElementById("scorecardHeading");
      stepBody.querySelectorAll(".sc-check").forEach(chk => {
        chk.addEventListener("change", () => {
          Store.setScorecard(ch.id, chk.dataset.idx, chk.checked);
          const cur = Store.getChapter(ch.id);
          const doneNow = ch.scorecard.filter((_, i) => cur.scorecard[i]).length;
          if (scorecardHeading) {
            scorecardHeading.textContent = `4. Objective Self-Scorecard (${doneNow}/${ch.scorecard.length})`;
          }
        });
      });

      const mmChk = document.getElementById("microMissionCheck");
      if (mmChk) {
        mmChk.addEventListener("change", () => {
          Store.updateChapter(ch.id, { microMissionDone: mmChk.checked });
        });
      }

      document.getElementById("backToScript").addEventListener("click", () => {
        Recorder.cleanup();
        Store.setPref("activeStep", "script");
        renderCourse();
      });

      document.getElementById("shareCommunityBtn").addEventListener("click", () => {
        const latest = Store.getChapter(ch.id);
        const noteText = latest.script
          ? `Completed ${ch.badge}: ${ch.title}.`
          : `Working on ${ch.badge}: ${ch.title}.`;
        Store.publishToCommunity({
          chapterId: ch.id,
          chapterBadge: ch.badge,
          visibility: latest.visibility,
          youtubeUrl: latest.youtubeUrl,
          note: noteText
        });
        showToast("Posted to Community tab!");
      });

      document.getElementById("completeChapterBtn").addEventListener("click", () => {
        const latest = Store.getChapter(ch.id);
        const hasVideo = !!Store.extractYouTubeId(latest.youtubeUrl) || !!latest.recordedLocally;
        const hasScript = (latest.script || "").trim().length >= 10;
        const scDone = ch.scorecard.filter((_, i) => latest.scorecard[i]).length;
        const practiceDoneCount = hasPractice
          ? ch.scenarios.filter((_, i) => isScenarioVideoDone((latest.practice || {})[i])).length
          : MIN_PRACTICE_VIDEOS;

        if (hasPractice && practiceDoneCount < MIN_PRACTICE_VIDEOS) {
          showToast(`Step 2 (Practice) mein kam se kam ${MIN_PRACTICE_VIDEOS} scenarios video par record karo (${practiceDoneCount}/${MIN_PRACTICE_VIDEOS} done)!`);
          return;
        }
        if (!hasScript && !hasVideo) {
          showToast("Accountability Check: Kam se kam apni script likho aur video record/attach karo!");
          return;
        }
        if (!hasVideo) {
          showToast("Video missing! Camera Studio mein record karo ya YouTube Short link attach karo.");
          return;
        }
        if (ch.scorecard.length > 0 && scDone < ch.scorecard.length) {
          showToast(`Self-Scorecard checklist poori tick karo (${scDone}/${ch.scorecard.length} done).`);
          return;
        }

        Recorder.cleanup();
        Store.updateChapter(ch.id, { completed: true, skipped: false });

        // Auto-add attached YouTube video to Community feed
        if (Store.extractYouTubeId(latest.youtubeUrl)) {
          Store.publishToCommunity({
            chapterId: ch.id,
            chapterBadge: ch.badge,
            visibility: latest.visibility,
            youtubeUrl: latest.youtubeUrl,
            note: `Completed ${ch.badge}: ${ch.title}`
          });
        }

        if (nextCh) {
          Store.setPref("activeChapterId", nextCh.id);
          Store.setPref("activeStep", "read");
          showToast(`${ch.badge} completed! ${nextCh.badge} unlocked.`);
        } else {
          showToast("Congratulations! You completed Speak Like a CEO!");
        }
        render();
        window.scrollTo({ top: 0, behavior: "smooth" });
      });
    }
  }

  /* ---------- VIEW 2: PAPER-FEEL BOOK MODE ---------- */
  function renderBook() {
    const st = Store.getState();
    const { ch, idx } = getChapterById(st.activeChapterId);
    const prevCh = idx > 0 ? CHAPTERS[idx - 1] : null;
    const nextCh = idx < CHAPTERS.length - 1 ? CHAPTERS[idx + 1] : null;

    document.documentElement.setAttribute("data-book-theme", st.bookTheme || "sepia");

    mainEl.innerHTML = `
      <div class="container-narrow">
        <div class="book-toolbar">
          <div class="btn-row">
            <button type="button" class="btn btn-sm book-theme-btn" data-t="light">Light</button>
            <button type="button" class="btn btn-sm book-theme-btn" data-t="sepia">Paper</button>
            <button type="button" class="btn btn-sm book-theme-btn" data-t="dark">Dark</button>
            <button type="button" id="fontDown" class="btn btn-sm">A-</button>
            <button type="button" id="fontUp" class="btn btn-sm">A+</button>
          </div>
          <div class="btn-row">
            <button type="button" id="switchToCourseBtn" class="btn btn-primary btn-sm">Do Exercise in Course &rarr;</button>
          </div>
        </div>

        <article class="book-sheet">
          <p class="kicker">${escapeHtml(ch.badge)}</p>
          <h1 class="page-title">${escapeHtml(ch.title)}</h1>
          ${ch.subtitle ? `<p class="page-sub" style="margin-bottom:24px;">${escapeHtml(ch.subtitle)}</p>` : `<div style="height:18px;"></div>`}
          <div class="prose" id="bookProse" style="font-size:${st.bookFontSize || 18}px;">
            ${ch.fullBookHtml}
          </div>
        </article>

        <div class="step-footer">
          ${prevCh ? `<button type="button" id="bookPrev" class="btn">&larr; ${escapeHtml(prevCh.badge)}</button>` : `<span></span>`}
          ${nextCh ? `<button type="button" id="bookNext" class="btn btn-primary">${escapeHtml(nextCh.badge)} &rarr;</button>` : `<span></span>`}
        </div>
      </div>
    `;

    mainEl.querySelectorAll(".book-theme-btn").forEach(btn => {
      if (btn.dataset.t === st.bookTheme) btn.classList.add("btn-primary");
      btn.addEventListener("click", () => {
        Store.setPref("bookTheme", btn.dataset.t);
        renderBook();
      });
    });

    document.getElementById("fontDown").addEventListener("click", () => {
      const next = Math.max(15, (Store.getState().bookFontSize || 18) - 1);
      Store.setPref("bookFontSize", next);
      document.getElementById("bookProse").style.fontSize = next + "px";
    });
    document.getElementById("fontUp").addEventListener("click", () => {
      const next = Math.min(23, (Store.getState().bookFontSize || 18) + 1);
      Store.setPref("bookFontSize", next);
      document.getElementById("bookProse").style.fontSize = next + "px";
    });

    document.getElementById("switchToCourseBtn").addEventListener("click", () => {
      Store.setPref("view", "course");
      Store.setPref("activeStep", "script");
      render();
      window.scrollTo({ top: 0, behavior: "smooth" });
    });

    if (prevCh) {
      document.getElementById("bookPrev").addEventListener("click", () => {
        Store.setPref("activeChapterId", prevCh.id);
        render();
        window.scrollTo({ top: 0, behavior: "smooth" });
      });
    }
    if (nextCh) {
      document.getElementById("bookNext").addEventListener("click", () => {
        Store.setPref("activeChapterId", nextCh.id);
        render();
        window.scrollTo({ top: 0, behavior: "smooth" });
      });
    }
  }

  /* ---------- VIEW 3: MINIMAL COMMUNITY ---------- */
  let communityFilter = "all";

  function renderCommunity() {
    const st = Store.getState();
    const posts = st.communityPosts || [];
    const filtered = communityFilter === "all" ? posts : posts.filter(p => p.chapterId === communityFilter);

    mainEl.innerHTML = `
      <div class="container-wide">
        <div class="lesson-header">
          <p class="kicker">Speak Like a CEO · Community (V1 Local Preview)</p>
          <h1 class="page-title">Practice Feed &amp; Peer Feedback</h1>
          <p class="page-sub">Share your Unlisted/Public YouTube Short and get structured feedback on Clarity, Confidence, and Hook.</p>
        </div>

        <!-- Simple Composer -->
        <div class="panel">
          <h2 class="panel-title">Share a Practice Video or Takeaway</h2>
          <div style="display:grid; grid-template-columns: 1fr 1fr; gap:10px; margin-bottom:10px;">
            <input id="commAuthor" type="text" class="input" placeholder="Your name" value="${escapeHtml(st.userName || "")}" />
            <select id="commChapter" class="select">
              ${CHAPTERS.filter(c => c.hasExercise).map(c => `<option value="${c.id}">${escapeHtml(c.badge)}: ${escapeHtml(c.title)}</option>`).join("")}
            </select>
          </div>
          <div class="field">
            <input id="commYtUrl" type="url" class="input" placeholder="YouTube Short link (optional — Unlisted or Public)" />
          </div>
          <div class="field">
            <textarea id="commNote" class="textarea" style="min-height:80px;" placeholder="What did you learn or want feedback on?"></textarea>
          </div>
          <div class="row-between">
            <span style="font-size:12px; color:var(--ink-soft);">V1 stores posts locally in your browser. V2 will sync globally via Firestore.</span>
            <button id="commSubmitBtn" type="button" class="btn btn-primary">Post to Feed</button>
          </div>
        </div>

        <!-- Chapter Filter -->
        <div class="row-between" style="margin-bottom:14px;">
          <strong style="font-size:14px;">Submissions (${filtered.length})</strong>
          <select id="commFilterSelect" class="select" style="width:auto;">
            <option value="all" ${communityFilter === "all" ? "selected" : ""}>All Chapters</option>
            ${CHAPTERS.filter(c => c.hasExercise).map(c => `<option value="${c.id}" ${communityFilter === c.id ? "selected" : ""}>${escapeHtml(c.badge)}</option>`).join("")}
          </select>
        </div>

        <!-- Feed -->
        <div id="communityFeed">
          ${filtered.length === 0 ? `<div class="panel"><p class="panel-desc" style="margin:0;">No posts for this chapter yet — be the first to share your video!</p></div>` : filtered.map(post => `
            <article class="feed-card" data-post="${post.id}">
              <div class="feed-head">
                <div>
                  <span class="feed-author">${escapeHtml(post.author)}</span>
                  <span style="font-size:12px; color:var(--ink-soft); margin-left:6px;">${escapeHtml(post.createdAt)}</span>
                </div>
                <div class="btn-row">
                  <span class="feed-tag">${escapeHtml(post.chapterBadge)}</span>
                  <span class="feed-tag">${escapeHtml(post.visibility)}</span>
                </div>
              </div>
              ${post.note ? `<p style="margin:6px 0 10px; font-size:14.5px;">${escapeHtml(post.note)}</p>` : ""}
              ${post.youtubeUrl ? renderYouTubeEmbed(post.youtubeUrl, post.visibility) : ""}

              <div class="feedback-list">
                ${(post.feedback || []).map(f => `
                  <div class="feedback-item">
                    <div style="display:flex; justify-content:space-between; margin-bottom:3px;">
                      <strong>${escapeHtml(f.author)}</strong>
                      <span style="color:var(--accent); font-weight:600; font-size:12px;">${escapeHtml(f.scores)}</span>
                    </div>
                    <div>${escapeHtml(f.text)}</div>
                  </div>
                `).join("")}

                <details class="helper" style="margin:6px 0 0;">
                  <summary>Give Structured Feedback (Clarity / Confidence / Hook)</summary>
                  <div class="helper-body">
                    <div style="display:grid; grid-template-columns: repeat(3, 1fr); gap:8px; margin-bottom:8px;">
                      <label style="font-size:12px;">Clarity
                        <select class="select fb-clarity" style="margin-top:3px; padding:6px;">
                          <option>5</option><option selected>4</option><option>3</option><option>2</option><option>1</option>
                        </select>
                      </label>
                      <label style="font-size:12px;">Confidence
                        <select class="select fb-conf" style="margin-top:3px; padding:6px;">
                          <option>5</option><option selected>4</option><option>3</option><option>2</option><option>1</option>
                        </select>
                      </label>
                      <label style="font-size:12px;">Hook
                        <select class="select fb-hook" style="margin-top:3px; padding:6px;">
                          <option>5</option><option selected>4</option><option>3</option><option>2</option><option>1</option>
                        </select>
                      </label>
                    </div>
                    <div style="display:flex; gap:8px;">
                      <input type="text" class="input fb-text" placeholder="1 thing strong + 1 thing to sharpen..." />
                      <button type="button" class="btn btn-primary btn-sm fb-send" data-id="${post.id}">Send</button>
                    </div>
                  </div>
                </details>
              </div>
            </article>
          `).join("")}
        </div>
      </div>
    `;

    document.getElementById("commFilterSelect").addEventListener("change", (e) => {
      communityFilter = e.target.value;
      renderCommunity();
    });

    document.getElementById("commSubmitBtn").addEventListener("click", () => {
      const author = document.getElementById("commAuthor").value.trim() || "You";
      const chId = document.getElementById("commChapter").value;
      const ytUrl = document.getElementById("commYtUrl").value.trim();
      const note = document.getElementById("commNote").value.trim();

      if (!note && !ytUrl) {
        showToast("Add a takeaway note or a YouTube Short link first.");
        return;
      }
      if (ytUrl && !Store.extractYouTubeId(ytUrl)) {
        showToast("Please paste a valid YouTube or YouTube Shorts link.");
        return;
      }
      const ch = CHAPTERS.find(c => c.id === chId) || CHAPTERS[0];
      Store.setPref("userName", author);
      Store.publishToCommunity({
        author,
        chapterId: ch.id,
        chapterBadge: ch.badge,
        visibility: "Unlisted",
        youtubeUrl: ytUrl,
        note
      });
      showToast("Posted to Community feed!");
      renderCommunity();
    });

    mainEl.querySelectorAll(".fb-send").forEach(btn => {
      btn.addEventListener("click", () => {
        const card = btn.closest(".feed-card");
        const text = card.querySelector(".fb-text").value.trim();
        if (!text) { showToast("Write a short feedback line first."); return; }
        Store.addFeedback(btn.dataset.id, {
          author: Store.getState().userName || "You",
          clarity: card.querySelector(".fb-clarity").value,
          confidence: card.querySelector(".fb-conf").value,
          hook: card.querySelector(".fb-hook").value,
          text
        });
        showToast("Feedback added!");
        renderCommunity();
      });
    });
  }

  /* ---------- Daily Drill & Progress View ---------- */
  let thinkTimerId = null;
  let currentDrillPrompt = null;
  let drillPoolMode = "unlocked";

  const EIGHT_WEEK_PLAN = [
    { week: 1, ch: "Ch 0, 1, 2", drill: "Baseline metrics + filler-free 30s answers", target: "3 standups bina 'umm/actually'" },
    { week: 2, ch: "Ch 3, 4", drill: "Random prompt → PREP (60s)", target: "1 C.A.O. opening + 1 A.C.P. disagreement" },
    { week: 3, ch: "Ch 5 + Integration #1", drill: "Mixed scenarios (Ch 1–5)", target: "2 D.O.D.R. briefs + Buddy session" },
    { week: 4, ch: "Ch 6, 7", drill: "S.B.I.N. / D.W.E.N. roleplays", target: "1 real feedback conversation" },
    { week: 5, ch: "Ch 8, 9", drill: "Hooks + 60s KT intros", target: "1 KT ya demo B.F.T.W. se" },
    { week: 6, ch: "Ch 10, 11 + Integration #2", drill: "Q&A drills (known/doubt/unknown)", target: "2 mental-model questions in meetings" },
    { week: 7, ch: "Ch 12, 13", drill: "1 S.C.R.L. story + 1 S.C.Q.A. update roz", target: "1 real SCQA update to manager/skip-level" },
    { week: 8, ch: "Ch 14 — CEO Simulation", drill: "Full 5-min simulation rehearsals", target: "Capstone + Video #0 vs Capstone metrics" }
  ];

  const FRAMEWORKS_LIST = [
    "P.A.C.E. (Voice)", "BLUF / PREP", "C.A.O. (Meeting Open)", "A.C.P. (Disagree)",
    "D.O.D.R. (Brief)", "S.B.I.N. (Feedback)", "D.W.E.N. (Hard Decision)",
    "H.M.P. (Pres. Open)", "B.F.T.W. (KT / Walkthrough)", "P.V.A.C. (Presenter Q&A)",
    "C.Q.F. (Audience Qs)", "S.C.R.L. (Storytelling)", "S.C.Q.A. (Exec Update)"
  ];

  function renderMetricSvg(items, key, maxRef, unit, targetLine) {
    const valid = items.filter(x => x[key] !== "" && !isNaN(Number(x[key])));
    if (!valid.length) {
      return `<p class="panel-desc" style="margin:6px 0 0;">Abhi koi data nahi — kisi chapter ke <em>Record &amp; Unlock</em> step mein metrics record/enter karo, chart khud ban jayega.</p>`;
    }
    const maxVal = Math.max(maxRef, ...valid.map(x => Number(x[key]))) * 1.15;
    const w = 460;
    const h = 115;
    const padL = 26;
    const padB = 22;
    const chartH = h - padB - 10;
    const barW = Math.min(34, Math.floor((w - padL - 10) / valid.length) - 6);
    const step = (w - padL - 10) / valid.length;
    const targetY = targetLine ? (10 + chartH - (Math.min(targetLine, maxVal) / maxVal) * chartH) : null;

    const bars = valid.map((d, i) => {
      const val = Number(d[key]);
      const bh = Math.max(4, (val / maxVal) * chartH);
      const x = padL + i * step + (step - barW) / 2;
      const y = 10 + chartH - bh;
      return `
        <rect x="${x.toFixed(1)}" y="${y.toFixed(1)}" width="${barW}" height="${bh.toFixed(1)}" rx="3" fill="var(--accent)" opacity="0.85"></rect>
        <text x="${(x + barW / 2).toFixed(1)}" y="${(y - 3).toFixed(1)}" text-anchor="middle" font-size="9.5" fill="var(--ink)">${val}</text>
        <text x="${(x + barW / 2).toFixed(1)}" y="${h - 6}" text-anchor="middle" font-size="9.5" fill="var(--ink-soft)">${escapeHtml(d.label)}</text>
      `;
    }).join("");

    return `
      <svg viewBox="0 0 ${w} ${h}" class="metric-svg" role="img" aria-label="${escapeHtml(unit)} progress chart">
        ${targetY !== null ? `<line x1="${padL}" y1="${targetY.toFixed(1)}" x2="${w - 6}" y2="${targetY.toFixed(1)}" stroke="var(--ink-soft)" stroke-dasharray="3 3" stroke-width="1"></line>` : ""}
        ${bars}
      </svg>
    `;
  }

  function renderDrill() {
    if (thinkTimerId) { clearInterval(thinkTimerId); thinkTimerId = null; }
    const st = Store.getState();
    const today = Store.todayISO();
    const todayReps = st.drillLog.filter(d => d.date === today).length;
    const totalReps = st.drillLog.length;

    // Build scenario pool
    const allScenarios = [];
    const unlockedScenarios = [];
    CHAPTERS.forEach((c, idx) => {
      if (Array.isArray(c.scenarios) && c.scenarios.length) {
        const isUnl = Store.isUnlocked(idx, CHAPTERS);
        c.scenarios.forEach(s => {
          const item = { ...s, badge: c.badge, chId: c.id };
          allScenarios.push(item);
          if (isUnl) unlockedScenarios.push(item);
        });
      }
    });
    const activePool = (drillPoolMode === "unlocked" && unlockedScenarios.length) ? unlockedScenarios : allScenarios;
    if (!currentDrillPrompt && activePool.length) {
      currentDrillPrompt = activePool[Math.floor(Math.random() * activePool.length)];
    }

    // Metrics across chapters for Progress Chart
    const metricRows = CHAPTERS.filter(c => c.hasExercise).map(c => {
      const m = Store.getChapter(c.id).metrics || {};
      return {
        label: `Ch${c.num}`,
        fillersPerMin: m.fillersPerMin,
        wpm: m.wpm,
        secToPoint: m.secToPoint,
        pauses: m.pauses
      };
    });
    const baseline = metricRows[0] || {};
    const withData = metricRows.filter((r, i) => i > 0 && (r.fillersPerMin !== "" || r.wpm !== "" || r.secToPoint !== "" || r.pauses !== ""));
    const latest = withData.length ? withData[withData.length - 1] : null;

    // Current week in 8-week plan
    const startMs = Date.parse(st.startDate || today) || Date.now();
    const daysSince = Math.max(0, Math.floor((Date.now() - startMs) / 86400000));
    const currentWeek = Math.min(8, Math.floor(daysSince / 7) + 1);

    // Weekly real-world logs (last 7 days)
    const weekAgo = new Date(Date.now() - 6 * 86400000);
    const weekAgoISO = `${weekAgo.getFullYear()}-${String(weekAgo.getMonth() + 1).padStart(2, "0")}-${String(weekAgo.getDate()).padStart(2, "0")}`;
    const thisWeekReal = st.realWorldLog.filter(r => r.date >= weekAgoISO).length;

    const p = currentDrillPrompt;
    let lastDrillStats = null;
    let drillVideoRecorded = false;

    mainEl.innerHTML = `
      <div class="container-narrow">
        <div class="lesson-header">
          <p class="kicker">Daily 5-Minute Gym · ${todayReps} reps today · ${totalReps} total reps</p>
          <h1 class="page-title">Daily Drill &amp; Progress</h1>
          <p class="page-sub">Roz 5 minute impromptu practice (video recording mandatory — unlimited private takes), objective metrics chart, 8-week plan, aur real-world log.</p>
        </div>

        <div class="panel">
          <div class="row-between" style="margin-bottom:10px;">
            <h2 class="panel-title" style="margin:0;">1. Impromptu Random Prompt (10s Think → Video Record)</h2>
            <div class="btn-row">
              <select id="drillPoolSel" class="select" style="width:auto; padding:5px 10px; font-size:12.5px;">
                <option value="unlocked" ${drillPoolMode === "unlocked" ? "selected" : ""}>Unlocked (${unlockedScenarios.length})</option>
                <option value="all" ${drillPoolMode === "all" ? "selected" : ""}>All 65 Scenarios</option>
              </select>
              <button type="button" id="newPromptBtn" class="btn btn-sm">🎲 New Prompt</button>
            </div>
          </div>

          ${p ? `
            <div class="drill-prompt-box">
              <div class="row-between" style="margin-bottom:6px;">
                <p class="kicker" style="margin:0;">${escapeHtml(p.badge)} · ${escapeHtml(p.title)}</p>
                <span id="drillVidPill" class="status-pill pill-req">🎥 Video Required (min 5s)</span>
              </div>
              <p style="margin:0 0 8px;"><strong>Situation:</strong> ${escapeHtml(p.situation)}</p>
              <p class="normal-line" style="margin:0 0 12px;"><strong>❌ Normal banda:</strong> ${escapeHtml(p.normal)}</p>
              <div class="row-between" style="margin-bottom:12px;">
                <div class="btn-row">
                  <button type="button" id="thinkTimerBtn" class="btn btn-sm">⏱ Start 10s Think Timer</button>
                  <button type="button" id="markDrillBtn" class="btn btn-sm">🎥 Record Video First to Log Rep</button>
                </div>
                <span id="thinkTimerStatus" class="progress-text"></span>
              </div>
              <details id="drillProDetails" class="helper" style="margin-bottom:12px;">
                <summary>✅ ${escapeHtml(p.proLabel || "Pro aise bolta hai")} — video bolne ke BAAD compare karo</summary>
                <div class="helper-body">
                  <p class="pro-line">${escapeHtml(p.pro)}</p>
                  ${p.why ? `<p class="panel-desc" style="margin:8px 0 0;"><strong>Kyun kaam karta hai:</strong> ${escapeHtml(p.why)}</p>` : ""}
                </div>
              </details>

              <div id="drillRecallZone" class="recall-zone" style="margin-bottom:14px;">
                <div id="drillRecallLocked">
                  <p class="panel-desc" style="margin:0;">✍️ <strong>Firse Bina Dekhe Likho:</strong> Pehle <em>"✅ Pro aise bolta hai"</em> kholkar padho — uske baad bina dekhe likhne ka option unlock hoga.</p>
                </div>
                <div id="drillRecallUnlocked" class="hidden">
                  <div class="row-between" style="margin-bottom:6px;">
                    <span style="font-size:13px; font-weight:600;">✍️ Firse Bina Dekhe Likho (Pro Version From Memory)</span>
                    <button type="button" id="drillStartRecallBtn" class="btn btn-sm">✍️ Start Bina-Dekhe Likho</button>
                  </div>
                  <div id="drillRecallEditor" class="hidden">
                    <p class="recall-banner">🔒 Blind Mode ON — Pro version chhupa diya gaya hai. Ab bina dekhe apna Pro response likho:</p>
                    <textarea id="drillRecallInput" class="textarea" rows="3" style="min-height:80px;" placeholder="Bina dekhe apna Pro version likho (min 20 characters)..."></textarea>
                    <div class="btn-row" style="margin-top:8px;">
                      <button type="button" id="drillSaveRecallBtn" class="btn btn-primary btn-sm">✓ Save &amp; Compare with Pro</button>
                      <button type="button" id="drillCancelRecallBtn" class="btn btn-ghost btn-sm">Cancel</button>
                    </div>
                  </div>
                  <div id="drillRecallCompare" class="hidden">
                    <div class="compare-two">
                      <div class="compare-box">
                        <div class="compare-label">✍️ Tumne Bina Dekhe Likha</div>
                        <p id="drillRecallSaved" class="recall-saved-text"></p>
                      </div>
                      <div class="compare-box">
                        <div class="compare-label">✅ Pro Version</div>
                        <p style="margin:0; font-size:13.5px;">${escapeHtml(p.pro)}</p>
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          ` : ""}

          <div id="drillStudioMount"></div>
        </div>

        <div class="panel">
          <h2 class="panel-title">2. Measurable Progress — Video #0 vs Latest</h2>
          <p class="panel-desc">Apne chapter videos ke metrics yahan track hote hain — yahi 8 hafte ka asli proof hai.</p>

          <div class="compare-grid">
            <div class="compare-card">
              <div class="compare-label">Fillers / min <span class="hint">(&lt;2)</span></div>
              <div class="compare-vals">${escapeHtml(baseline.fillersPerMin || "—")} &rarr; <strong>${escapeHtml(latest && latest.fillersPerMin !== "" ? latest.fillersPerMin : "—")}</strong></div>
            </div>
            <div class="compare-card">
              <div class="compare-label">Pace (WPM) <span class="hint">(130–160)</span></div>
              <div class="compare-vals">${escapeHtml(baseline.wpm || "—")} &rarr; <strong>${escapeHtml(latest && latest.wpm !== "" ? latest.wpm : "—")}</strong></div>
            </div>
            <div class="compare-card">
              <div class="compare-label">Sec to Point <span class="hint">(&lt;10s)</span></div>
              <div class="compare-vals">${escapeHtml(baseline.secToPoint || "—")} &rarr; <strong>${escapeHtml(latest && latest.secToPoint !== "" ? latest.secToPoint : "—")}</strong></div>
            </div>
            <div class="compare-card">
              <div class="compare-label">Pauses <span class="hint">(3+)</span></div>
              <div class="compare-vals">${escapeHtml(baseline.pauses || "—")} &rarr; <strong>${escapeHtml(latest && latest.pauses !== "" ? latest.pauses : "—")}</strong></div>
            </div>
          </div>

          <div class="charts-stack">
            <div>
              <p class="kicker" style="margin:12px 0 4px;">Fillers / minute (dashed line = target 2)</p>
              ${renderMetricSvg(metricRows, "fillersPerMin", 6, "Fillers/min", 2)}
            </div>
            <div>
              <p class="kicker" style="margin:12px 0 4px;">Speaking Pace — WPM (dashed line = target 145)</p>
              ${renderMetricSvg(metricRows, "wpm", 180, "WPM", 145)}
            </div>
          </div>
        </div>

        <div class="panel">
          <div class="row-between" style="margin-bottom:8px;">
            <h2 class="panel-title" style="margin:0;">3. Weekly Real-World Log (Difficulty Ladder)</h2>
            <span class="progress-text">This week: ${thisWeekReal} / 3 target</span>
          </div>
          <p class="panel-desc">Real meetings mein framework use karte hi 1 line log karo — target: har hafte kam se kam 3 real uses.</p>
          <div class="rw-form">
            <select id="rwFramework" class="select">
              ${FRAMEWORKS_LIST.map(f => `<option value="${escapeHtml(f)}">${escapeHtml(f)}</option>`).join("")}
            </select>
            <select id="rwLevel" class="select">
              <option value="L1 Buddy">L1 · Buddy / Friend</option>
              <option value="L2 Standup" selected>L2 · Team Standup</option>
              <option value="L3 Big Meeting">L3 · Big Meeting / Client</option>
              <option value="L4 Senior Leaders">L4 · Senior Leaders / VP</option>
            </select>
            <input id="rwNote" type="text" class="input" placeholder="1-line note: kahan use kiya aur kaisa gaya?" />
            <button id="rwAddBtn" type="button" class="btn btn-primary btn-sm">Log Use</button>
          </div>
          <div class="rw-list">
            ${st.realWorldLog.length ? st.realWorldLog.slice(0, 12).map(r => `
              <div class="rw-item">
                <div>
                  <span class="rw-meta">${escapeHtml(r.date)} · <strong>${escapeHtml(r.framework)}</strong> · ${escapeHtml(r.level)}</span>
                  <div class="rw-note">${escapeHtml(r.note)}</div>
                </div>
                <button type="button" class="btn btn-ghost btn-sm rw-del" data-id="${escapeHtml(r.id)}" aria-label="Delete">&times;</button>
              </div>
            `).join("") : `<p class="panel-desc" style="margin:10px 0 0;">Abhi koi real-world use log nahi hua. Aaj ki next meeting mein 1 framework try karke log karo!</p>`}
          </div>
        </div>

        <div class="panel">
          <div class="row-between" style="margin-bottom:10px;">
            <h2 class="panel-title" style="margin:0;">4. 8-Week Plan &amp; Feedback Buddy (Week ${currentWeek} of 8)</h2>
            <label style="font-size:12px; color:var(--ink-soft); display:inline-flex; align-items:center; gap:6px;">
              Start:
              <input id="planStartDate" type="date" class="input" style="width:auto; padding:4px 8px; font-size:12px;" value="${escapeHtml(st.startDate || today)}" />
            </label>
          </div>
          <div class="field" style="margin-bottom:14px;">
            <label for="buddyNameInput">Your Feedback Buddy (Har 2 chapter baad video swap karne ke liye)</label>
            <input id="buddyNameInput" type="text" class="input" value="${escapeHtml(st.buddyName || "")}" placeholder="Apne colleague ya dost ka naam likho..." />
          </div>
          <div class="table-wrap">
            <table>
              <thead><tr><th>Wk</th><th>Chapters</th><th>Daily Drill</th><th>Real-World Target</th></tr></thead>
              <tbody>
                ${EIGHT_WEEK_PLAN.map(w => `
                  <tr class="${w.week === currentWeek ? "week-current" : ""}">
                    <td><strong>W${w.week}</strong>${w.week === currentWeek ? " ←" : ""}</td>
                    <td>${escapeHtml(w.ch)}</td>
                    <td>${escapeHtml(w.drill)}</td>
                    <td>${escapeHtml(w.target)}</td>
                  </tr>
                `).join("")}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    `;

    // Mount unlimited private recorder (enforces min 5s before drill rep counts)
    Recorder.mount(document.getElementById("drillStudioMount"), {
      chapterId: p ? p.chId : "drill",
      ytTitle: p ? `SLAC-Drill-${p.title}` : "SLAC-Daily-Drill",
      scriptText: undefined,
      takesUsed: 0,
      unlimited: true,
      maxSeconds: 60,
      minSeconds: 5,
      onTakeComplete: (_takes, stats, sec) => {
        lastDrillStats = stats;
        drillVideoRecorded = true;
        const pill = document.getElementById("drillVidPill");
        if (pill) {
          pill.className = "status-pill pill-ok";
          pill.textContent = `🎥 Video Recorded (${sec}s) ✓`;
        }
        const mBtn = document.getElementById("markDrillBtn");
        if (mBtn) {
          mBtn.classList.add("btn-primary");
          mBtn.textContent = "✓ Mark Drill Done (+1 Rep)";
        }
      },
      onNotify: showToast
    });

    // Post-Pro Blind Recall inside Drill tab
    const drillPro = document.getElementById("drillProDetails");
    const drillRecLocked = document.getElementById("drillRecallLocked");
    const drillRecUnlocked = document.getElementById("drillRecallUnlocked");
    const drillStartRec = document.getElementById("drillStartRecallBtn");
    const drillRecEditor = document.getElementById("drillRecallEditor");
    const drillRecInput = document.getElementById("drillRecallInput");
    const drillRecCompare = document.getElementById("drillRecallCompare");
    const drillRecSaved = document.getElementById("drillRecallSaved");

    if (drillPro) {
      drillPro.addEventListener("toggle", () => {
        if (drillPro.open) {
          if (drillRecLocked) drillRecLocked.classList.add("hidden");
          if (drillRecUnlocked) drillRecUnlocked.classList.remove("hidden");
        }
      });
    }
    if (drillStartRec) {
      drillStartRec.addEventListener("click", () => {
        if (drillPro) { drillPro.open = false; drillPro.classList.add("hidden"); }
        if (drillRecCompare) drillRecCompare.classList.add("hidden");
        drillRecEditor.classList.remove("hidden");
        drillStartRec.classList.add("hidden");
        drillRecInput.focus();
      });
    }
    const drillCancelRec = document.getElementById("drillCancelRecallBtn");
    if (drillCancelRec) {
      drillCancelRec.addEventListener("click", () => {
        if (drillPro) drillPro.classList.remove("hidden");
        drillRecEditor.classList.add("hidden");
        drillStartRec.classList.remove("hidden");
      });
    }
    const drillSaveRec = document.getElementById("drillSaveRecallBtn");
    if (drillSaveRec) {
      drillSaveRec.addEventListener("click", () => {
        const val = (drillRecInput.value || "").trim();
        if (val.length < 20) {
          showToast("Kam se kam 1-2 poori lines bina dekhe likho (min 20 characters).");
          drillRecInput.focus();
          return;
        }
        if (drillPro) drillPro.classList.remove("hidden");
        drillRecEditor.classList.add("hidden");
        drillStartRec.textContent = "✍️ Firse Try Karo (Blind Mode)";
        drillStartRec.classList.remove("hidden");
        drillRecSaved.textContent = val;
        drillRecCompare.classList.remove("hidden");
        showToast("Blind recall saved! Pro version se compare karo aur ek final video take record karo.");
      });
    }

    document.getElementById("drillPoolSel").addEventListener("change", (e) => {
      drillPoolMode = e.target.value;
      currentDrillPrompt = null;
      Recorder.cleanup();
      renderDrill();
    });

    document.getElementById("newPromptBtn").addEventListener("click", () => {
      if (activePool.length > 1) {
        let next = activePool[Math.floor(Math.random() * activePool.length)];
        if (currentDrillPrompt && next.title === currentDrillPrompt.title) {
          next = activePool[(activePool.indexOf(next) + 1) % activePool.length];
        }
        currentDrillPrompt = next;
      }
      Recorder.cleanup();
      renderDrill();
    });

    const thinkBtn = document.getElementById("thinkTimerBtn");
    const thinkStatus = document.getElementById("thinkTimerStatus");
    if (thinkBtn) {
      thinkBtn.addEventListener("click", () => {
        if (thinkTimerId) { clearInterval(thinkTimerId); thinkTimerId = null; }
        let rem = 10;
        thinkStatus.textContent = `Think: ${rem}s...`;
        thinkTimerId = setInterval(() => {
          rem -= 1;
          if (rem > 0) {
            thinkStatus.textContent = `Think: ${rem}s...`;
          } else {
            clearInterval(thinkTimerId);
            thinkTimerId = null;
            thinkStatus.textContent = "GO! Camera par 60 seconds bolo!";
            showToast("Time's up — ab camera par record karke bolo!");
          }
        }, 1000);
      });
    }

    const markBtn = document.getElementById("markDrillBtn");
    if (markBtn) {
      markBtn.addEventListener("click", () => {
        if (!drillVideoRecorded) {
          showToast("Enforced: Pehle neeche Camera Studio mein kam se kam 5 second ka video record karo!");
          const mount = document.getElementById("drillStudioMount");
          if (mount) mount.scrollIntoView({ behavior: "smooth", block: "center" });
          return;
        }
        Store.logDrill({
          badge: p ? p.badge : "",
          title: p ? p.title : "",
          wpm: lastDrillStats ? lastDrillStats.wpm : "",
          fillersPerMin: lastDrillStats ? lastDrillStats.fillersPerMin : ""
        });
        showToast("Video drill rep logged! Consistency wins.");
        currentDrillPrompt = null;
        Recorder.cleanup();
        renderDrill();
      });
    }

    document.getElementById("rwAddBtn").addEventListener("click", () => {
      const note = document.getElementById("rwNote").value.trim();
      if (!note) { showToast("1 line note likho ki kahan use kiya."); return; }
      Store.addRealWorldLog({
        framework: document.getElementById("rwFramework").value,
        level: document.getElementById("rwLevel").value,
        note
      });
      showToast("Real-world use logged!");
      renderDrill();
    });

    mainEl.querySelectorAll(".rw-del").forEach(btn => {
      btn.addEventListener("click", () => {
        Store.deleteRealWorldLog(btn.dataset.id);
        renderDrill();
      });
    });

    document.getElementById("planStartDate").addEventListener("change", (e) => {
      if (e.target.value) {
        Store.setPref("startDate", e.target.value);
        renderDrill();
      }
    });

    document.getElementById("buddyNameInput").addEventListener("input", (e) => {
      Store.setPref("buddyName", e.target.value);
    });
  }

  /* ---------- Global Render & Wiring ---------- */
  function render() {
    if (thinkTimerId) { clearInterval(thinkTimerId); thinkTimerId = null; }
    const st = Store.getState();
    updateHeader();
    if (st.view !== "community" && st.view !== "drill") renderSidebar();

    if (st.view === "course") renderCourse();
    else if (st.view === "book") renderBook();
    else if (st.view === "drill") renderDrill();
    else renderCommunity();
  }

  document.querySelectorAll(".nav-tab").forEach(tab => {
    tab.addEventListener("click", () => {
      Recorder.cleanup();
      Store.setPref("view", tab.dataset.view);
      closeSidebar();
      render();
      window.scrollTo({ top: 0, behavior: "smooth" });
    });
  });

  document.getElementById("brandLink").addEventListener("click", (e) => {
    e.preventDefault();
    Recorder.cleanup();
    Store.setPref("view", "course");
    render();
  });

  document.getElementById("menuBtn").addEventListener("click", () => {
    sidebarEl.classList.contains("open") ? closeSidebar() : openSidebar();
  });
  document.getElementById("closeSidebarBtn").addEventListener("click", closeSidebar);
  backdropEl.addEventListener("click", closeSidebar);

  render();
})();
