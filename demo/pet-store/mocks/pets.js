const express = require('express');

let nextId = 4;
let pets = [
  { id: 1, name: 'Nori', species: 'cat', status: 'available' },
  { id: 2, name: 'Biscuit', species: 'dog', status: 'pending' },
  { id: 3, name: 'Mango', species: 'bird', status: 'available' }
];

function setCors(res) {
  res.setHeader('access-control-allow-origin', '*');
  res.setHeader('access-control-allow-methods', 'GET,POST,PUT,DELETE,OPTIONS');
  res.setHeader('access-control-allow-headers', 'content-type,authorization');
}

function getId(pathname) {
  const match = pathname.match(/^\/api\/pets\/(\d+)$/);
  return match ? Number(match[1]) : null;
}

function petCrudMock(req, res) {
  setCors(res);

  if (req.method === 'OPTIONS') {
    res.status(204).end();
    return;
  }

  if (req.path === '/api/pets' && req.method === 'GET') {
    res.json(pets);
    return;
  }

  if (req.path === '/api/pets' && req.method === 'POST') {
    const pet = {
      id: nextId,
      name: req.body.name,
      species: req.body.species,
      status: req.body.status || 'available'
    };
    nextId += 1;
    pets.push(pet);
    res.status(201).json(pet);
    return;
  }

  const id = getId(req.path);
  if (!id) {
    res.status(404).json({ error: 'Pet route not found' });
    return;
  }

  const index = pets.findIndex((pet) => pet.id === id);
  if (index === -1) {
    res.status(404).json({ error: 'Pet not found' });
    return;
  }

  if (req.method === 'GET') {
    res.json(pets[index]);
    return;
  }

  if (req.method === 'PUT') {
    pets[index] = {
      ...pets[index],
      name: req.body.name,
      species: req.body.species,
      status: req.body.status
    };
    res.json(pets[index]);
    return;
  }

  if (req.method === 'DELETE') {
    pets = pets.filter((pet) => pet.id !== id);
    res.status(204).end();
    return;
  }

  res.status(405).json({ error: 'Method not allowed' });
}

function createPetsMockApp() {
  const app = express();
  app.use(express.json());
  app.all('/api/pets*', petCrudMock);
  return app;
}

function startPetsMockServer(options = {}) {
  const app = createPetsMockApp();
  const host = options.host || '127.0.0.1';
  const port = options.port || 33101;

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

module.exports = petCrudMock;
module.exports.createPetsMockApp = createPetsMockApp;
module.exports.startPetsMockServer = startPetsMockServer;
