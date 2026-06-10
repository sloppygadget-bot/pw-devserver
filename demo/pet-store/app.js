const express = require('express');
const fs = require('fs');
const path = require('path');
const initSqlJs = require('sql.js');

const DB_PATH = path.join(__dirname, 'pet-store.sqlite');

async function openDatabase() {
  const SQL = await initSqlJs();
  let db;

  if (fs.existsSync(DB_PATH)) {
    db = new SQL.Database(fs.readFileSync(DB_PATH));
  } else {
    db = new SQL.Database();
    db.run('CREATE TABLE users (id INTEGER PRIMARY KEY, username TEXT UNIQUE, password TEXT, display_name TEXT)');
    db.run('INSERT INTO users (username, password, display_name) VALUES (?, ?, ?)', [
      'manager',
      'secret',
      'Store Manager'
    ]);
    persistDatabase(db);
  }

  return db;
}

function persistDatabase(db) {
  fs.writeFileSync(DB_PATH, Buffer.from(db.export()));
}

async function createApp() {
  const db = await openDatabase();
  const app = express();

  app.use(express.json());
  app.use(express.static(path.join(__dirname, 'public')));

  app.post('/api/login', (req, res) => {
    const username = String(req.body.username || '');
    const password = String(req.body.password || '');
    const result = db.exec(
      'SELECT id, username, display_name FROM users WHERE username = ? AND password = ? LIMIT 1',
      [username, password]
    );

    if (!result.length || !result[0].values.length) {
      res.status(401).json({ error: 'Invalid username or password' });
      return;
    }

    const [id, user, displayName] = result[0].values[0];
    res.json({
      token: `demo-token-${id}`,
      user: {
        id,
        username: user,
        displayName
      }
    });
  });

  app.get('/health', (req, res) => {
    res.json({ ok: true });
  });

  return app;
}

async function startDemoApp(options = {}) {
  const app = await createApp();
  const host = options.host || '127.0.0.1';
  const port = options.port || 3200;

  return new Promise((resolve, reject) => {
    const server = app.listen(port, host, () => {
      resolve({
        app,
        server,
        url: `http://${host}:${server.address().port}`,
        stop: () => new Promise((done, fail) => server.close((error) => (error ? fail(error) : done())))
      });
    });
    server.on('error', reject);
  });
}

module.exports = {
  createApp,
  startDemoApp
};

if (require.main === module) {
  startDemoApp({
    host: process.env.HOST || '127.0.0.1',
    port: Number(process.env.PORT || 3200)
  })
    .then((server) => {
      console.log(`Pet Store demo listening at ${server.url}`);
    })
    .catch((error) => {
      console.error(error.stack || error.message);
      process.exitCode = 1;
    });
}
