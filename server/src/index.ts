import { createServer } from 'node:http';
import { app } from './app.ts';
import { startLiveUpdates } from './live.ts';

const port = process.env.PORT ?? 3000;
const server = createServer(app);
startLiveUpdates(server);
server.listen(port, () => console.log(`ShiftSwap is running on http://localhost:${port}`));
