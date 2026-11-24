// Docker HEALTHCHECK for the SoundHaze API: exits 0 when GET /api/health
// answers 200, otherwise 1. Plain Node (the slim image has no curl or wget).
const port = process.env.PORT || 8000;

fetch(`http://127.0.0.1:${port}/api/health`, { signal: AbortSignal.timeout(4000) })
  .then((res) => process.exit(res.status === 200 ? 0 : 1))
  .catch((err) => {
    console.error(`healthcheck failed: ${err.message}`);
    process.exit(1);
  });
