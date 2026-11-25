import 'dotenv/config';
import { createApp } from './app';
import { getProvider } from './ai';
import { loadConfig } from './config';
import { PushService } from './push/service';

const config = loadConfig();
const provider = getProvider(); // throws a clear error for an unknown AI_PROVIDER
const push = new PushService();
const app = createApp({ provider, push, config, logRequests: true });

push.start();

const onListen = () => {
  console.log(`Kcal Buddy API on http://localhost:${config.port}`);
  console.log(`  AI: ${provider.name} (${provider.model}) ${provider.isConfigured() ? 'configured' : 'NOT configured (set GEMINI_API_KEY)'}`);
  console.log(`  Push: ${push.configured ? 'configured' : 'not configured (run "npm run vapid")'}`);
  console.log(`  Access token: ${config.accessToken ? 'required' : 'not set (open API)'}`);
};
const server = config.host ? app.listen(config.port, config.host, onListen) : app.listen(config.port, onListen);

function shutdown() {
  push.stop();
  server.close(() => process.exit(0));
  setTimeout(() => process.exit(0), 3000).unref();
}
process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);
