# Running the Cloudlet Worker tests

Requires Node.js 22. From this directory run:

```sh
node --test worker.test.mjs
```

Tests use mocked Supabase quota and Tavily endpoints and a mocked Cloudflare AI binding. They do not call production services or deploy the Worker.
