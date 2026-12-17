// Kept so the older deploy command (npx wrangler deploy -c share.toml) still works: song links now live in worker.js itself.
export { default, Room, Resolver } from './worker.js';
