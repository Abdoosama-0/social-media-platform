# Trendy | Social Media Platform

[Live app](https://social-media-platform-hvuh.vercel.app/) · [Swagger](https://social-media-platform-3f5i.vercel.app/api-docs/) · [Performance report](docs/performance.md)

Trendy supports photo and video posts, likes, comments, follows and content moderation. The Next.js client talks to an Express API with JWT sessions and Google OAuth. MongoDB stores posts and relationships, Redis caches feed data and Cloudinary hosts media.

## How the feed works

1. The [feed handler](server/utility/feed.js) sorts by creation time and document ID. A cursor lets the next page continue from the last post, including when timestamps match.
2. The response includes counts and viewer flags. Detailed interaction lists load separately.
3. Redis caches the shared first page for 30 seconds. The API computes personal like and follow flags separately. Successful writes change the cache version. If Redis is unavailable, feed reads fall back to MongoDB. Failed invalidation can leave stale data until expiry.

## What changed in the local benchmark

With 10,000 synthetic users, 100,000 posts, 500,000 likes and 200,000 comments, the test alternated 100 timed reads per variant after warmup.

| First page | Median latency | p95 | JSON bytes |
| --- | ---: | ---: | ---: |
| Original response | 54.922 ms | 84.569 ms | 8,817 |
| Compact response with cursor | 7.993 ms | 12.877 ms | 3,680 |
| Compact response with warm Redis | 5.231 ms | 8.307 ms | 3,680 |

Median latency fell **90.5% overall**. Warm caching contributed a further 34.6% reduction relative to the compact response. JSON size fell 58.3%. The warm run had no intervening writes. Three batches of 1,000 reads produced zero HTTP errors and reached 457 requests/s at 100 parallel requests.

## Concurrent writes and media

- Atomic updates keep likes and counts together. MongoDB transactions commit both sides of a follow relationship. The [test suite](server/scripts/suite.cjs) exercises 1,000 distinct likes, 20 repeat toggles, 100 comments and 40 follow/unfollow operations.
- Next.js serves responsive WebP images. Three sample screenshots shrank from 485,570 bytes combined to 44,374 bytes at 1080px (90.9%). This measures sample file sizes. Actual bandwidth depends on the viewport and browser cache.

## Reproduce the checks

Use Node.js 24, a disposable MongoDB 7 replica set named `rs0` on localhost:27017 and a dedicated Redis instance on localhost:6379. The suite uses Redis database 14. Set `SOC_MONGO_PORT` and `SOC_REDIS_PORT` for other local ports. The [workflow](.github/workflows/trendy.yml) includes replica set initialization.

```sh
cd server
npm ci
npm run build
npm run coverage
cd ../client
npm ci
npm run benchmark:media
```

The [test runner](server/scripts/test.cjs) isolates test credentials. Checks cover cursor validation, API contracts, concurrent writes, Redis failure and an HTTP login-to-logout flow. Inspect `server/results.json`, `server/coverage/index.html` and `client/media-results.json`. The default media test uses synthetic images. See [the report](docs/performance.md) for sample selection and measurement limits.

## Release checks

GitHub Actions validates the API and frontend build. On main it checks both Vercel deployments for the same commit and runs [production checks](server/scripts/production.cjs). The local readiness check reads MongoDB and pings Redis. Deployment checks run after publication and do not gate Vercel promotion.
