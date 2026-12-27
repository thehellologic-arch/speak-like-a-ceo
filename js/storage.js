/**
 * Speak Like a CEO — Storage Adapter (V1: localStorage)
 * Clean abstraction layer so V2 can swap in Firebase Auth + Firestore
 * without changing Course, Book, or Community UI code.
 */
(function () {
  const STORAGE_KEY = "slac_app_v1";

  const SAMPLE_POSTS = [
    {
      id: "sample-1",
      author: "Aarav Mehta (Sample Peer)",
      chapterId: "chapter-1",
      chapterBadge: "Chapter 1",
      visibility: "Unlisted",
      note: "P.A.C.E. try kiya — 20% slow bolne aur 2-second pauses se pehli baar apni aawaz calm lagi. Take #2 mein upload kiya!",
      youtubeUrl: "",
      createdAt: "Sample Post",
      isSample: true,
      feedback: [
        { author: "Riya (Sample)", scores: "Clarity 4/5 · Confidence 4/5 · Hook 4/5", text: "Pauses bahut natural lage — bas last line mein thoda aur firm full-stop rakhna." }
      ]
    },
    {
      id: "sample-2",
      author: "Neha Kulkarni (Sample Peer)",
      chapterId: "chapter-3",
      chapterBadge: "Chapter 3",
      visibility: "Public",
      note: "Aaj Monday sprint call mein C.A.O. Opening use ki — 45 min ki meeting 22 min mein clear decision ke saath khatam hui!",
      youtubeUrl: "",
      createdAt: "Sample Post",
      isSample: true,
      feedback: []
    }
  ];

  function defaultData() {
    return {
      userName: "You",
      view: "course",
      activeChapterId: "chapter-0",
      activeStep: "read", // read | script | video
      bookTheme: "sepia",
      bookFontSize: 18,
      chapters: {}, // { [chId]: { reflections: {}, script: "", youtubeUrl: "", visibility: "Unlisted", scorecard: {}, microMissionDone: false, completed: false, skipped: false, takesUsed: 0 } }
      communityPosts: SAMPLE_POSTS.slice()
    };
  }

  function load() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return defaultData();
      const parsed = JSON.parse(raw);
      return {
        ...defaultData(),
        ...parsed,
        chapters: parsed.chapters || {},
        communityPosts: Array.isArray(parsed.communityPosts) && parsed.communityPosts.length
          ? parsed.communityPosts
          : SAMPLE_POSTS.slice()
      };
    } catch {
      return defaultData();
    }
  }

  let state = load();

  function persist() {
    try { localStorage.setItem(STORAGE_KEY, JSON.stringify(state)); } catch {}
  }

  function ensureChapter(chId) {
    if (!state.chapters[chId]) {
      state.chapters[chId] = {
        reflections: {},
        script: "",
        youtubeUrl: "",
        visibility: "Unlisted",
        scorecard: {},
        microMissionDone: false,
        completed: false,
        skipped: false,
        takesUsed: 0,
        recordedLocally: false
      };
    }
    return state.chapters[chId];
  }

  function extractYouTubeId(url) {
    if (!url) return null;
    const trimmed = url.trim();
    const patterns = [
      /youtube\.com\/shorts\/([a-zA-Z0-9_-]{11})/,
      /youtube\.com\/watch\?v=([a-zA-Z0-9_-]{11})/,
      /youtu\.be\/([a-zA-Z0-9_-]{11})/,
      /youtube\.com\/embed\/([a-zA-Z0-9_-]{11})/
    ];
    for (const p of patterns) {
      const m = trimmed.match(p);
      if (m) return { id: m[1], isShort: trimmed.includes("/shorts/") };
    }
    return null;
  }

  window.SLACStorage = {
    getState: () => state,
    setPref(key, val) {
      state[key] = val;
      persist();
    },
    getChapter(chId) {
      return ensureChapter(chId);
    },
    updateChapter(chId, patch) {
      const ch = ensureChapter(chId);
      Object.assign(ch, patch);
      persist();
      return ch;
    },
    setReflection(chId, idx, val) {
      const ch = ensureChapter(chId);
      ch.reflections[idx] = val;
      persist();
    },
    setScorecard(chId, idx, val) {
      const ch = ensureChapter(chId);
      ch.scorecard[idx] = val;
      persist();
    },
    isUnlocked(chapterIndex, allChapters) {
      if (chapterIndex <= 0) return true;
      const ch = allChapters[chapterIndex];
      if (!ch || !ch.hasExercise) return true; // Cheat sheet always accessible
      const prev = allChapters[chapterIndex - 1];
      const prevState = ensureChapter(prev.id);
      return !!(prevState.completed || prevState.skipped);
    },
    completedCount(allChapters) {
      return allChapters.filter(c => c.hasExercise && ensureChapter(c.id).completed).length;
    },
    extractYouTubeId,
    publishToCommunity(post) {
      // Avoid duplicate auto-post for the same chapter + youtubeUrl
      const existingIdx = state.communityPosts.findIndex(
        p => !p.isSample && p.chapterId === post.chapterId && post.youtubeUrl && p.youtubeUrl === post.youtubeUrl
      );
      const entry = {
        id: "post-" + Date.now(),
        author: (post.author || state.userName || "You").trim(),
        chapterId: post.chapterId,
        chapterBadge: post.chapterBadge,
        visibility: post.visibility || "Unlisted",
        note: (post.note || "").trim(),
        youtubeUrl: (post.youtubeUrl || "").trim(),
        createdAt: new Date().toLocaleDateString("en-IN", { day: "numeric", month: "short" }),
        isSample: false,
        feedback: []
      };
      if (existingIdx !== -1) {
        state.communityPosts[existingIdx] = { ...state.communityPosts[existingIdx], ...entry, id: state.communityPosts[existingIdx].id };
      } else {
        state.communityPosts.unshift(entry);
      }
      persist();
      return entry;
    },
    addFeedback(postId, fb) {
      const target = state.communityPosts.find(p => p.id === postId);
      if (!target) return;
      target.feedback = target.feedback || [];
      target.feedback.push({
        author: (fb.author || state.userName || "You").trim(),
        scores: `Clarity ${fb.clarity}/5 · Confidence ${fb.confidence}/5 · Hook ${fb.hook}/5`,
        text: fb.text.trim()
      });
      persist();
    }
  };
})();
