export const storageService = {
  saveLocal(key: string, data: any): void {
    try {
      localStorage.setItem(`belika_${key}`, JSON.stringify(data));
    } catch (e) {
      console.error('Storage save error:', e);
    }
  },

  loadLocal<T>(key: string, fallback: T): T {
    try {
      const item = localStorage.getItem(`belika_${key}`);
      return item ? JSON.parse(item) : fallback;
    } catch (e) {
      console.error('Storage load error:', e);
      return fallback;
    }
  },

  clearLocal(key: string): void {
    try {
      localStorage.removeItem(`belika_${key}`);
    } catch (e) {
      console.error('Storage clear error:', e);
    }
  }
};
