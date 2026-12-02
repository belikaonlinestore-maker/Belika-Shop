export const aiService = {
  async analyzeVisualSearch(imageBase64: string): Promise<any> {
    try {
      const res = await fetch('/api/ai/visual-search', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ image: imageBase64 })
      });
      if (!res.ok) throw new Error('Visual search failed');
      return await res.json();
    } catch (e) {
      console.error('Visual search error:', e);
      return { matches: [], suggestion: 'Browse our curated collection' };
    }
  },

  async prepStudioPhoto(imageBase64: string): Promise<string> {
    try {
      const res = await fetch('/api/ai/studio-prep', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ image: imageBase64 })
      });
      if (!res.ok) throw new Error('Studio photo prep failed');
      const data = await res.json();
      return data.processedImage || imageBase64;
    } catch (e) {
      console.error('Studio prep error:', e);
      return imageBase64;
    }
  }
};
