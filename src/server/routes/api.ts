import { Hono } from 'hono';
import { context, redis, reddit } from '@devvit/web/server';
import type {
  DecrementResponse,
  IncrementResponse,
  InitResponse,
} from '../../shared/api';

type ErrorResponse = {
  status: 'error';
  message: string;
};

export const api = new Hono();

api.get('/init', async (c) => {
  const { postId } = context;

  if (!postId) {
    console.error('API Init Error: postId not found in devvit context');
    return c.json<ErrorResponse>(
      {
        status: 'error',
        message: 'postId is required but missing from context',
      },
      400
    );
  }

  try {
    const [count, username] = await Promise.all([
      redis.get('count'),
      reddit.getCurrentUsername(),
    ]);

    return c.json<InitResponse>({
      type: 'init',
      postId: postId,
      count: count ? parseInt(count) : 0,
      username: username ?? 'anonymous',
    });
  } catch (error) {
    console.error(`API Init Error for post ${postId}:`, error);
    let errorMessage = 'Unknown error during initialization';
    if (error instanceof Error) {
      errorMessage = `Initialization failed: ${error.message}`;
    }
    return c.json<ErrorResponse>(
      { status: 'error', message: errorMessage },
      400
    );
  }
});

// Minimal test endpoint: fetch live Hot posts for a subreddit (defaults to r/technology)
// Query params:
//   ?subreddit=technology
//   ?limit=50   (maximum 50 enforced)
api.get('/hot', async (c) => {
  const subreddit = c.req.query('subreddit') || 'technology';
  const limitRaw = c.req.query('limit') || '50';
  const limit = Math.min(Math.max(parseInt(limitRaw as string) || 50, 1), 50);

  try {
    // Use Devvit reddit client to fetch hot posts. Returns a Listing-like object with .all()
    const postsResult = await reddit.getHotPosts({
      subredditName: String(subreddit),
      limit,
      pageSize: Math.min(limit, 100),
    }).all();

    // postsResult may be an array or an object with `children` depending on Listing API.
    let postsArray: any[] = [];
    if (Array.isArray(postsResult)) {
      postsArray = postsResult;
    } else if (postsResult && Array.isArray((postsResult as any).children)) {
      postsArray = (postsResult as any).children;
    } else {
      // Fallback: try to coerce
      postsArray = [];
    }

    const posts = postsArray.slice(0, limit).map((p: any) => ({
      id: p.id,
      title: p.title,
      permalink: p.permalink,
      subredditName: p.subredditName,
      createdAt: p.createdAt,
      score: p.score,
    }));

    return c.json({ subreddit: String(subreddit), count: posts.length, posts });
  } catch (err) {
    console.error('Error fetching hot posts:', err);
    const message = err instanceof Error ? err.message : String(err);
    return c.json<ErrorResponse>({ status: 'error', message }, 400);
  }
});

api.post('/increment', async (c) => {
  const { postId } = context;
  if (!postId) {
    return c.json<ErrorResponse>(
      {
        status: 'error',
        message: 'postId is required',
      },
      400
    );
  }

  const count = await redis.incrBy('count', 1);
  return c.json<IncrementResponse>({
    count,
    postId,
    type: 'increment',
  });
});

api.post('/decrement', async (c) => {
  const { postId } = context;
  if (!postId) {
    return c.json<ErrorResponse>(
      {
        status: 'error',
        message: 'postId is required',
      },
      400
    );
  }

  const count = await redis.incrBy('count', -1);
  return c.json<DecrementResponse>({
    count,
    postId,
    type: 'decrement',
  });
});
