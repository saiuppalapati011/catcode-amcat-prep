// Shared CatCode Progress & Theme Store (localStorage-backed)
window.CatStore = (() => {
  const KEY = 'catcode_progress_v1';

  function load() {
    try {
      const raw = localStorage.getItem(KEY);
      if (raw) return JSON.parse(raw);
    } catch (e) {}
    return {
      solvedIds: [],
      solvedMcqs: [],
      submissions: {},
      streakDays: 1,
      lastActiveDate: new Date().toISOString().slice(0, 10),
      mode: 'beginner',
    };
  }

  function save(state) {
    try {
      localStorage.setItem(KEY, JSON.stringify(state));
    } catch (e) {}
  }

  function touchStreak(state) {
    const today = new Date().toISOString().slice(0, 10);
    if (state.lastActiveDate !== today) {
      const prev = new Date(state.lastActiveDate);
      const curr = new Date(today);
      const diffDays = Math.round((curr - prev) / (1000 * 60 * 60 * 24));
      state.streakDays = diffDays === 1 ? (state.streakDays || 0) + 1 : 1;
      state.lastActiveDate = today;
    }
    return state;
  }

  function markSolved(id) {
    const s = touchStreak(load());
    if (!s.solvedIds.includes(id)) s.solvedIds.push(id);
    save(s);
    return s;
  }

  function markMcqSolved(id) {
    const s = touchStreak(load());
    if (!s.solvedMcqs.includes(id)) s.solvedMcqs.push(id);
    save(s);
    return s;
  }

  function addSubmission(id, entry) {
    const s = touchStreak(load());
    if (!s.submissions[id]) s.submissions[id] = [];
    s.submissions[id].unshift(entry);
    s.submissions[id] = s.submissions[id].slice(0, 10);
    save(s);
    return s;
  }

  function setMode(mode) {
    const s = load();
    s.mode = mode;
    save(s);
  }

  function getRank(totalSolved) {
    if (totalSolved >= 80) return 'Boss Cat';
    if (totalSolved >= 40) return 'Automata Tiger';
    if (totalSolved >= 15) return 'Code Tabby';
    if (totalSolved >= 3) return 'Curious Kitty';
    return 'Sleepy Kitten';
  }

  function updateHeaderBadges(totalProblems = 175) {
    const s = load();
    const streakEl = document.getElementById('hdr-streak');
    const solvedEl = document.getElementById('hdr-solved');
    const rankEl = document.getElementById('hdr-rank');
    const total = s.solvedIds.length;
    if (streakEl) streakEl.textContent = (s.streakDays || 1) + 'D';
    if (solvedEl) solvedEl.textContent = `${total} / ${totalProblems}`;
    if (rankEl) rankEl.textContent = getRank(total);
  }

  return {
    load,
    save,
    markSolved,
    markMcqSolved,
    addSubmission,
    setMode,
    getRank,
    updateHeaderBadges,
  };
})();
