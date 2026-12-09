// Last loaded lists kept on this PC so pages open instantly, then refresh in the background
export const cache = {
  read(key) { try { return JSON.parse(localStorage.getItem(`cache:${key}`)); } catch { return null; } },
  write(key, value) { try { localStorage.setItem(`cache:${key}`, JSON.stringify(value)); } catch { /* storage full: skip */ } },
  clear() { try { Object.keys(localStorage).filter((k) => k.startsWith('cache:')).forEach((k) => localStorage.removeItem(k)); } catch { /* ignore */ } },
};
