const path = require('node:path');
const { once } = require('node:events');
const { performance } = require('node:perf_hooks');
const { createRequire } = require('node:module');

const candidate = path.resolve(process.argv[2] || process.cwd());
const load = createRequire(path.join(candidate, 'package.json'));
const { MongoMemoryServer } = require('mongodb-memory-server');
const mongoose = load('mongoose');
const routes = ['/api/books?limit=20', '/api/search?q=Catalog&limit=20', '/api/categories/fixture-0/books?limit=20'];
const concurrency = 8;
const requestsPerRoute = 120;
const percentile = (values, percent) => {
  if (!values.length) return null;
  const sorted = [...values].sort((a, b) => a - b);
  return Number(sorted[Math.ceil(sorted.length * percent) - 1].toFixed(2));
};

async function run() {
  process.env.NODE_ENV = 'test';
  process.env.RATE_LIMIT_MAX = '100000';
  process.env.LOG_TO_FILE = 'false';
  const app = load('./server');
  load('./src/utils/logger').silent = true;
  const mongo = await MongoMemoryServer.create();
  let server;
  try {
    await mongoose.connect(mongo.getUri(), { monitorCommands: true, autoIndex: false, autoCreate: false });
    const Book = load('./src/models/Book');
    const Category = load('./src/models/Category');
    const User = load('./src/models/User');
    await Promise.all([Book.createIndexes(), Category.createIndexes(), User.createIndexes()]);
    const author = await User.create({ name: 'Fixture Author', email: 'fixture@example.com', role: 'author' });
    const categories = await Category.insertMany(Array.from({ length: 20 }, (_, i) => ({
      slug: `fixture-${i}`, name: `Fixture ${i}`
    })));
    await Book.insertMany(categories.flatMap((category, i) => Array.from({ length: 20 }, (_, j) => ({
      title: `Catalog Fixture ${i} ${j}`, slug: `catalog-${i}-${j}`,
      description: 'A controlled catalogue fixture with commercial and public fields.',
      author: author._id, category: category._id, mrp: 299, price: 299, stock: 25,
      reservedStock: 1, printingCost: 60, platformCharges: 10, deliveryCharges: 20, royaltyPercentage: 15,
      status: 'published'
    }))));
    server = app.listen(0, '127.0.0.1');
    await once(server, 'listening');
    const url = `http://127.0.0.1:${server.address().port}`;
    const client = mongoose.connection.getClient();
    for (const route of routes) {
      const warmups = await Promise.all(Array.from({ length: 16 }, () => fetch(url + route)));
      await Promise.all(warmups.map(response => response.arrayBuffer()));
      const latencies = [];
      const dbDurations = [];
      const commands = {};
      const statuses = {};
      let bytes = 0;
      let next = 0;
      const observe = event => {
        commands[event.commandName] = (commands[event.commandName] || 0) + 1;
        dbDurations.push(event.duration);
      };
      client.on('commandSucceeded', observe);
      const started = performance.now();
      await Promise.all(Array.from({ length: concurrency }, async () => {
        while (next++ < requestsPerRoute) {
          const requestStarted = performance.now();
          const response = await fetch(url + route, { headers: { 'Accept-Encoding': 'identity' } });
          bytes += (await response.arrayBuffer()).byteLength;
          statuses[response.status] = (statuses[response.status] || 0) + 1;
          latencies.push(performance.now() - requestStarted);
        }
      }));
      const seconds = (performance.now() - started) / 1000;
      client.off('commandSucceeded', observe);
      console.log(JSON.stringify({
        route, concurrency, requestsPerRoute, statuses,
        errorRate: 1 - (statuses[200] || 0) / requestsPerRoute,
        requestsPerSecond: Number((requestsPerRoute / seconds).toFixed(1)),
        bytesPerResponse: Math.round(bytes / requestsPerRoute),
        latencyMs: [0.5, 0.95, 0.99].map(percent => percentile(latencies, percent)),
        dbCommandMs: [0.5, 0.95, 0.99].map(percent => percentile(dbDurations, percent)),
        commands
      }));
    }
  } finally {
    if (server) await new Promise(resolve => server.close(resolve));
    await mongoose.disconnect();
    await mongo.stop();
  }
}

run().catch(error => {
  console.error(error);
  process.exitCode = 1;
});
