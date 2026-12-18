import { createApp } from "./app.js";
import { config } from "./config.js";
import { initDb } from "./db/index.js";

await initDb();
createApp().listen(config.port, () => console.log(`[api] listening on http://localhost:${config.port}`));
