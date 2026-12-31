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

    // Show sidebar in Course & Book views; hide in Community for full focus
    const hideSidebar = st.view === "community";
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
    const hasPractice = Array.isArray(ch.scenarios) && ch.scenarios.length > 0;
    const practiceState = chState.practice || {};
    const practiceCount = hasPractice ? ch.scenarios.filter((_, i) => practiceState[i] && practiceState[i].done).length : 0;
    const practiceDone = hasPractice && practiceCount === ch.scenarios.length;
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
      // Daily drill pool: scenarios from this chapter and all earlier chapters (spaced revision)
      const pool = [];
      CHAPTERS.forEach(c => {
        if (c.num <= ch.num && Array.isArray(c.scenarios)) {
          c.scenarios.forEach(s => pool.push({ ...s, badge: c.badge }));
        }
      });

      const cardHtml = (s, i) => {
        const ps = practiceState[i] || {};
        return `
          <div class="panel scenario" data-idx="${i}">
            <p class="kicker">Scenario ${i + 1}${ps.done ? " · Practiced ✓" : ""}</p>
            <h2 class="panel-title">${escapeHtml(s.title)}</h2>
            <p><strong>Situation:</strong> ${escapeHtml(s.situation)}</p>
            <p class="normal-line"><strong>❌ Normal banda:</strong> ${escapeHtml(s.normal)}</p>
            <div class="field">
              <label for="pr_${i}">Tumhari baari: framework use karke Pro version pehle <strong>zor se bolo</strong>, phir yahan likho</label>
              <textarea id="pr_${i}" class="textarea pr-input" rows="3" data-idx="${i}" placeholder="Mera Pro version...">${escapeHtml(ps.text || "")}</textarea>
            </div>
            <details class="helper pro-reveal" ${ps.revealed ? "open" : ""} data-idx="${i}">
              <summary>✅ ${escapeHtml(s.proLabel || "Pro aise bolta hai")} — compare karo</summary>
              <div class="helper-body">
                <p class="pro-line">${escapeHtml(s.pro)}</p>
                ${s.why ? `<p class="panel-desc" style="margin:8px 0 0;"><strong>Kyun kaam karta hai:</strong> ${escapeHtml(s.why)}</p>` : ""}
              </div>
            </details>
            <label class="check-row" style="margin-top:10px;">
              <input type="checkbox" class="pr-done" data-idx="${i}" ${ps.done ? "checked" : ""} />
              Maine ye scenario bolkar practice kar liya
            </label>
          </div>`;
      };

      stepBody.innerHTML = `
        <div class="panel">
          <h2 class="panel-title">Practice Arena — Normal vs Pro</h2>
          <p class="panel-desc">Har scenario: Normal line padho → Pro version dekhne se <strong>pehle</strong> khud bolo → phir compare karo. Yahan unlimited takes hain.</p>
          <div class="row-between">
            <span class="panel-desc" style="margin:0;">${practiceCount}/${ch.scenarios.length} practiced</span>
            <button type="button" id="drillBtn" class="btn btn-sm">🎲 Daily Drill: Random Scenario</button>
          </div>
          <div id="drillBox"></div>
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
      };
      stepBody.querySelectorAll(".pr-input").forEach(t => {
        t.addEventListener("input", () => savePractice(t.dataset.idx, { text: t.value }));
      });
      stepBody.querySelectorAll(".pro-reveal").forEach(d => {
        d.addEventListener("toggle", () => { if (d.open) savePractice(d.dataset.idx, { revealed: true }); });
      });
      stepBody.querySelectorAll(".pr-done").forEach(c => {
        c.addEventListener("change", () => {
          savePractice(c.dataset.idx, { done: c.checked });
          renderCourse();
        });
      });

      document.getElementById("drillBtn").addEventListener("click", () => {
        const s = pool[Math.floor(Math.random() * pool.length)];
        document.getElementById("drillBox").innerHTML = `
          <div class="drill-card">
            <p class="kicker">${escapeHtml(s.badge)} · 60-second drill</p>
            <p><strong>${escapeHtml(s.title)}:</strong> ${escapeHtml(s.situation)}</p>
            <p class="normal-line"><strong>❌ Normal:</strong> ${escapeHtml(s.normal)}</p>
            <p class="panel-desc">Phone par record karke 60 second mein Pro version bolo. Phir dekho:</p>
            <details class="helper"><summary>✅ Pro version</summary><div class="helper-body"><p class="pro-line">${escapeHtml(s.pro)}</p></div></details>
          </div>`;
      });

      document.getElementById("backToRead").addEventListener("click", () => {
        Store.setPref("activeStep", "read");
        renderCourse();
      });
      document.getElementById("nextToScriptP").addEventListener("click", () => {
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
      stepBody.innerHTML = `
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
          <h2 id="scorecardHeading" class="panel-title">3. Objective Self-Scorecard (${checkedCount}/${ch.scorecard.length})</h2>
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
        onTakeComplete: (takes) => {
          Store.updateChapter(ch.id, { takesUsed: takes, recordedLocally: true });
        },
        onNotify: showToast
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
            scorecardHeading.textContent = `3. Objective Self-Scorecard (${doneNow}/${ch.scorecard.length})`;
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

  /* ---------- Global Render & Wiring ---------- */
  function render() {
    const st = Store.getState();
    updateHeader();
    if (st.view !== "community") renderSidebar();

    if (st.view === "course") renderCourse();
    else if (st.view === "book") renderBook();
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
