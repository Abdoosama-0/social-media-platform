# Trendy feed performance and release checks

## Request flow

The client requests /posts and passes nextCursor as cursor for older posts. The API orders by createdAt and _id descending and reads one extra row to detect another page. Numbered requests remain supported for old clients. A shared Redis entry holds the first page for 30 seconds. Successful writes rotate its generation. Database reads supply viewer follow and like flags separately. The HTTP response is private and not cacheable by intermediaries. During a Redis outage the feed reads MongoDB directly. If invalidation fails, a stale page can survive until expiry.

Likes and their counter change in a single document update. Follow edges commit together and require a replica set or sharded MongoDB. Comments and likes remain embedded, so high-cardinality posts still face MongoDB document size limits.

## Reproduction

Use Node 24. Run npm ci separately in client and server. In server run npm run build and npm run coverage. Use disposable local Redis on port 6379 and a single-node MongoDB replica set named rs0 on port 27017. SOC_REDIS_PORT and SOC_MONGO_PORT override those ports. The workflow includes the exact service setup. The runner uses a unique test database, random cache namespace, temporary signing secret and a child process isolated from the app .env. Raw metrics go to server/results.json. Open server/coverage/index.html for c8 results on server.js, Middleware, controllers and utility files.

The API suite sends real HTTP requests to Express. It does not upload to Cloudinary, contact Gmail or automate the browser. The baseline is the original numbered page handler running against the same indexed dataset. Each variant has 10 warmups and 100 timed requests in rotating order. Latency includes authentication, loopback transfer and parsing. Byte counts refer to uncompressed JSON. The benchmark compares IDs, flags and engagement counts. The compact response deliberately omits detailed arrays and the global count on cursor requests.

| Local first page | Median ms | p95 ms | JSON bytes |
|---|---:|---:|---:|
| Original | 54.922 | 84.569 | 8817 |
| Indexed compact feed | 7.993 | 12.877 | 3680 |
| Warm Redis | 5.231 | 8.307 | 3680 |

Seed: 10,000 users, 100,000 posts, 500,000 likes, 200,000 comments. Warm hits: 100/100, without intervening writes. The 1,000-reader batches at 10, 50 and 100 parallel requests completed at 400, 453 and 457 requests/s with no HTTP errors. This does not establish saturation or production capacity. Writes tested 1,000 distinct likes, 20 same-user toggles, 100 comments and 40 follow/unfollow operations.

## Media

Run npm run benchmark:media from client for six synthetic images. Pass local image paths after -- to use other samples. The benchmark runs the installed Next.js optimizer at WebP quality 75. Three local project screenshots totaled 485,570 bytes originally, 44,374 at 1080px and 27,780 at 750px. This estimates one cold image download each, excluding cache hits, headers, video and original-resolution previews. Production sizes depend on the image, viewport and device pixel ratio.

## Release

GitHub Actions runs API and client checks, collects artifacts and on main checks Vercel Git deployment statuses for that SHA and the public endpoints. Vercel Git integration deploys separately. These checks observe deployment and do not block promotion. Run npm run check:production from server to verify the updated contract. For a pre-release smoke check only, append -- --existing.
