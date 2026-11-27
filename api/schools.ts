import type {IncomingMessage, ServerResponse} from 'node:http';
import {handleSearchSchools} from '../lib/neis';

export default async function handler(req: IncomingMessage, res: ServerResponse) {
  const url = new URL(req.url || '/', 'http://localhost');
  const query = url.searchParams.get('query') || '';
  const result = await handleSearchSchools(query);

  res.statusCode = result.status;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.end(JSON.stringify(result.body));
}
