# Pet Store Demo

The demo lives in `demo/pet-store`.

It contains:

- an Express app in `demo/pet-store/app.js`
- browser assets under `demo/pet-store/public`
- a demo-owned Express pets mock in `demo/pet-store/mocks/pets.js`
- a devserver config in `demo/pet-store/pw-devserver.config.js`
- an E2E script in `demo/pet-store/tests/pet-crud.spec.js`

## Demo App

The demo app serves static files from `demo/pet-store/public`.

It exposes:

- `POST /api/login`
- `GET /health`

The login endpoint uses `sql.js`. If `demo/pet-store/pet-store.sqlite` does not exist, it creates a `users` table and inserts one user:

- username: `manager`
- password: `secret`
- display name: `Store Manager`

Successful login returns a token shaped as `demo-token-<id>` and a user object.

Source: `demo/pet-store/app.js`.

## Pets Mock

The browser app calls `http://pet.store/api/pets`.

The demo devserver config maps matching `pet.store` requests to the demo-owned Express mock server:

```js
match: '/^http:\\/\\/pet\\.store\\/(api\\/pets.*)$/'
operations: ['http://127.0.0.1:33101/$1']
```

The pets mock starts with three pets:

- Nori, cat, available
- Biscuit, dog, pending
- Mango, bird, available

Supported pet mock behavior:

- `OPTIONS`: returns `204`
- `GET /api/pets`: returns all pets
- `POST /api/pets`: creates a pet and returns `201`
- `GET /api/pets/:id`: returns one pet
- `PUT /api/pets/:id`: updates one pet
- `DELETE /api/pets/:id`: deletes one pet and returns `204`

Source: `demo/pet-store/mocks/pets.js`.

## E2E Flow

`npm run demo:e2e` runs `demo/pet-store/tests/pet-crud.spec.js`.

The script:

1. Starts the demo app on `127.0.0.1:3200`.
2. Starts the demo-owned pet mock server on `127.0.0.1:33101`.
3. Starts `pw-devserver` with `demo/pet-store/pw-devserver.config.js`.
4. Launches Chromium through the generated Playwright proxy options.
5. Logs in as `manager` / `secret`.
6. Asserts the initial pet count.
7. Creates, updates, and deletes a pet through `http://pet.store/api/pets`.
8. Writes a Playwright trace to `demo/pet-store/test-results/trace.zip`.
