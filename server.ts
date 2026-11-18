import { createServer } from 'node:http';

const port = Number(process.env.PORT ?? 3000);

const page = `<!doctype html>
<html lang="en">
  <head>
    <meta charset="utf-8">
    <meta name="viewport" content="width=device-width, initial-scale=1">
    <title>Virtual Caseworker</title>
    <style>
      body { font-family: system-ui, sans-serif; max-width: 42rem; margin: 12vh auto; padding: 0 1.5rem; color: #17212b; }
      h1 { font-size: 2rem; }
      p { line-height: 1.5; }
    </style>
  </head>
  <body>
    <h1>Virtual Caseworker</h1>
    <p>Capstone starter is running.</p>
  </body>
</html>`;

createServer((request, response) => {
  if (request.method !== 'GET' || (request.url !== '/' && request.url !== '/health')) {
    response.writeHead(404, { 'content-type': 'text/plain; charset=utf-8' });
    response.end('Not found');
    return;
  }

  if (request.url === '/health') {
    response.writeHead(200, { 'content-type': 'text/plain; charset=utf-8' });
    response.end('ok');
    return;
  }

  response.writeHead(200, { 'content-type': 'text/html; charset=utf-8' });
  response.end(page);
}).listen(port, '0.0.0.0', () => {
  process.stdout.write(`Virtual Caseworker starter listening on ${port}\n`);
});
