import './index.css';

import { StrictMode, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { navigateTo } from '@devvit/web/client';
import Sentiment from 'sentiment';

const sentiment = new Sentiment();

type PostItem = {
  id: string;
  title: string;
  permalink: string;
  subredditName: string;
  createdAt: string | number;
  score: number;
};

function classify(score: number) {
  if (score > 0) return 'positive';
  if (score < 0) return 'negative';
  return 'neutral';
}

export const App = () => {
  const [subreddit, setSubreddit] = useState('technology');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [posts, setPosts] = useState<PostItem[]>([]);
  const [results, setResults] = useState<{ positive: number; neutral: number; negative: number } | null>(null);

  const analyze = async (e?: React.FormEvent) => {
    e?.preventDefault();
    setError(null);
    setResults(null);
    setPosts([]);
    setLoading(true);

    try {
      const res = await fetch(`/api/hot?subreddit=${encodeURIComponent(subreddit)}&limit=50`);
      if (!res.ok) {
        const body = await res.json().catch(() => ({}));
        throw new Error(body?.message || `API error ${res.status}`);
      }
      const data = await res.json();
      const fetchedPosts: PostItem[] = (data.posts || []).map((p: any) => ({
        id: p.id,
        title: p.title,
        permalink: p.permalink,
        subredditName: p.subredditName,
        createdAt: p.createdAt,
        score: p.score,
      }));

      if (!fetchedPosts.length) {
        setError('No posts returned for that subreddit. It may be private or not exist.');
        setLoading(false);
        return;
      }

      // Run client-side sentiment on titles
      let positive = 0;
      let neutral = 0;
      let negative = 0;

      const postsWithSentiment = fetchedPosts.map((p) => {
        const analysis = sentiment.analyze(p.title || '');
        const cls = classify(analysis.score);
        if (cls === 'positive') positive++;
        if (cls === 'neutral') neutral++;
        if (cls === 'negative') negative++;
        return { ...p, sentiment: cls, sentimentScore: analysis.score } as any;
      });

      setPosts(postsWithSentiment as any);
      setResults({ positive, neutral, negative });
    } catch (err) {
      setError((err as Error)?.message || String(err));
    } finally {
      setLoading(false);
    }
  };

  const total = results ? results.positive + results.neutral + results.negative : 0;
  const vibe = results
    ? results.positive > results.negative
      ? 'Positive'
      : results.negative > results.positive
      ? 'Negative'
      : 'Neutral'
    : '—';

  return (
    <div className="min-h-screen p-4 bg-white dark:bg-gray-900 text-gray-900 dark:text-gray-100">
      <header className="max-w-4xl mx-auto">
        <h1 className="text-3xl font-bold mb-2">Subreddit Vibe Check</h1>
        <p className="text-sm text-gray-600 dark:text-gray-300 mb-4">Enter a public subreddit name and analyze the vibe of its Hot posts (client-side sentiment).</p>

        <form onSubmit={analyze} className="flex gap-2">
          <input
            className="flex-1 px-3 py-2 rounded border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-800"
            value={subreddit}
            onChange={(e) => setSubreddit(e.target.value.replace(/^r\//i, '').trim())}
            placeholder="e.g., technology"
            aria-label="subreddit"
          />
          <button
            type="submit"
            className="px-4 py-2 bg-[#0079d3] hover:bg-[#0066b3] text-white rounded"
            disabled={loading}
          >
            {loading ? 'Loading…' : 'Analyze Hot (up to 50)'}
          </button>
          <button
            type="button"
            className="px-4 py-2 bg-gray-200 dark:bg-gray-800 rounded"
            onClick={() => { setSubreddit('technology'); setPosts([]); setResults(null); setError(null); }}
          >
            Reset
          </button>
        </form>
      </header>

      <main className="max-w-4xl mx-auto mt-6">
        {error && (
          <div className="mb-4 p-3 bg-red-50 dark:bg-red-900/30 text-red-800 rounded">{error}</div>
        )}

        {!error && results && (
          <section className="mb-6 p-4 rounded border border-gray-100 dark:border-gray-800 bg-gray-50 dark:bg-gray-800">
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
              <div>
                <h2 className="text-xl font-semibold">r/{subreddit}</h2>
                <div className="text-sm text-gray-600 dark:text-gray-300">Posts analyzed: {total}</div>
              </div>
              <div className="flex gap-4">
                <div className="text-sm">
                  <div className="font-medium">Positive: {results.positive} ({((results.positive / total) * 100).toFixed(0)}%)</div>
                </div>
                <div className="text-sm">
                  <div className="font-medium">Neutral: {results.neutral} ({((results.neutral / total) * 100).toFixed(0)}%)</div>
                </div>
                <div className="text-sm">
                  <div className="font-medium">Negative: {results.negative} ({((results.negative / total) * 100).toFixed(0)}%)</div>
                </div>
                <div className="text-sm">
                  <div className="font-semibold">Overall vibe: {vibe}</div>
                </div>
              </div>
            </div>
          </section>
        )}

        <section>
          {loading && <div className="text-center py-8">Loading posts…</div>}

          {!loading && posts.length === 0 && !error && (
            <div className="text-center py-8 text-gray-500">No posts analyzed yet. Enter a subreddit and click Analyze.</div>
          )}

          {!loading && posts.length > 0 && (
            <div className="grid gap-3">
              {posts.map((p: any) => (
                <article key={p.id} className="p-3 rounded border border-gray-100 dark:border-gray-800 bg-white dark:bg-gray-900">
                  <div className="flex items-start justify-between gap-4">
                    <div className="flex-1">
                      <a href={`https://reddit.com${p.permalink}`} target="_blank" rel="noreferrer" className="font-medium hover:underline">
                        {p.title}
                      </a>
                      <div className="text-sm text-gray-500 dark:text-gray-400">r/{p.subredditName} • score: {p.score}</div>
                    </div>
                    <div className="ml-4 text-sm text-right">
                      <div className={p.sentiment === 'positive' ? 'text-green-600' : p.sentiment === 'negative' ? 'text-red-500' : 'text-gray-500'}>
                        {p.sentiment?.toUpperCase()}
                      </div>
                      <div className="text-xs text-gray-400">{p.sentimentScore}</div>
                    </div>
                  </div>
                </article>
              ))}
            </div>
          )}
        </section>
      </main>

      <footer className="max-w-4xl mx-auto mt-8 text-sm text-gray-600 dark:text-gray-400 flex gap-3">
        <button
          className="cursor-pointer hover:text-gray-900 dark:hover:text-white transition-colors"
          onClick={() => navigateTo('https://developers.reddit.com/docs')}
        >
          Docs
        </button>
        <span>|</span>
        <button
          className="cursor-pointer hover:text-gray-900 dark:hover:text-white transition-colors"
          onClick={() => navigateTo('https://www.reddit.com/r/Devvit')}
        >
          r/Devvit
        </button>
      </footer>
    </div>
  );
};

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>
);
