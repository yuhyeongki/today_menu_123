import type {IncomingMessage, ServerResponse} from 'node:http';
import {handleGetMeals} from '../lib/neis';

export default async function handler(req: IncomingMessage, res: ServerResponse) {
  const url = new URL(req.url || '/', 'http://localhost');
  const result = await handleGetMeals({
    officeCode: url.searchParams.get('officeCode') || '',
    schoolCode: url.searchParams.get('schoolCode') || '',
    fromDate: url.searchParams.get('fromDate') || '',
    toDate: url.searchParams.get('toDate') || '',
  });

  res.statusCode = result.status;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.end(JSON.stringify(result.body));
}
