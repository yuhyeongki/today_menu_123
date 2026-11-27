import 'dotenv/config';
import express, {type Request, type Response} from 'express';
import fs from 'fs';
import path from 'path';
import {fileURLToPath} from 'url';
import {createServer as createViteServer} from 'vite';
import {getNeisApiKey, handleGetMeals, handleSearchSchools} from './lib/neis';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const PORT = Number(process.env.PORT) || 3000;

async function startServer() {
  const app = express();
  app.disable('x-powered-by');
  app.use(express.json());

  app.get('/api/health', (_req: Request, res: Response) => {
    res.json({
      ok: true,
      hasApiKey: Boolean(getNeisApiKey()),
    });
  });

  app.get('/api/schools', async (req: Request, res: Response) => {
    const query = typeof req.query.query === 'string' ? req.query.query : '';
    const result = await handleSearchSchools(query);
    res.status(result.status).json(result.body);
  });

  app.get('/api/meals', async (req: Request, res: Response) => {
    const result = await handleGetMeals({
      officeCode: typeof req.query.officeCode === 'string' ? req.query.officeCode : '',
      schoolCode: typeof req.query.schoolCode === 'string' ? req.query.schoolCode : '',
      fromDate: typeof req.query.fromDate === 'string' ? req.query.fromDate : '',
      toDate: typeof req.query.toDate === 'string' ? req.query.toDate : '',
    });
    res.status(result.status).json(result.body);
  });

  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: {middlewareMode: true},
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req: Request, res: Response) => {
      const indexFile = path.join(distDir, 'index.html');
      if (fs.existsSync(indexFile)) {
        res.sendFile(indexFile);
      } else {
        res.status(404).send('Build output not found.');
      }
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
