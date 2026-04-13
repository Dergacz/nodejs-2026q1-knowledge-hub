# Knowledge Hub

## Prerequisites

- Git - [Download & Install Git](https://git-scm.com/downloads).
- Node.js - [Download & Install Node.js](https://nodejs.org/en/download/) and the npm package manager.

## Downloading

```
git clone {repository URL}
```

## Installing NPM modules

```
npm install
```

## Running application

```
npm start
```

After starting the app on port (4000 as default) you can open
in your browser OpenAPI documentation by typing http://localhost:4000/doc/.
For more information about OpenAPI/Swagger please visit https://swagger.io/.

## Running with Docker

### Prerequisites

- Docker Engine 24+ and Docker Compose v2
- A copy of `.env`: `cp .env.example .env`

### Start the stack

```
docker compose up --build
```

Also supported (legacy CLI syntax used in assignment text):

```
docker-compose up --build
```

This builds the application image, starts PostgreSQL, waits for it to be healthy,
then launches the API on http://localhost:4000. Swagger UI is available at
http://localhost:4000/doc and the health endpoint at http://localhost:4000/health.

### Verify health

```
docker compose ps
docker inspect --format '{{.State.Health.Status}}' knowledge-hub-app
docker inspect --format '{{.State.Health.Status}}' knowledge-hub-db
```

### Optional: Adminer (debug profile)

```
docker compose --profile debug up -d adminer
```

Then open http://localhost:8080 and connect with:

- System: `PostgreSQL`
- Server: `db`
- Username / Password / Database: from your `.env`

### Tear down

```
docker compose down            # keep volumes
docker compose down -v         # also drop the postgres volume
```

### Docker Hub image

The application image is published at:
https://hub.docker.com/r/dergacz/nodejs2026q1-knowledge-hub

```
docker pull dergacz/nodejs2026q1-knowledge-hub:latest
docker pull dergacz/nodejs2026q1-knowledge-hub:06a
```

Use `latest` for quick local runs and a fixed tag (for example `06a`) for
reproducible checks in CI/review.

### Security scan

The image is scanned with `docker scout cves` (or `trivy image`) before each
release. The latest scan results are documented in the corresponding pull
request description.

## Testing

After application running open new terminal and enter:

To run all tests without authorization

```
npm run test
```

To run only one of all test suites

```
npm run test -- <path to suite>
```

To run all test with authorization

```
npm run test:auth
```

To run only specific test suite with authorization

```
npm run test:auth -- <path to suite>
```

To run refresh token tests

```
npm run test:refresh
```

To run RBAC (role-based access control) tests

```
npm run test:rbac
```

### Auto-fix and format

```
npm run lint
```

```
npm run format
```

### Debugging in VSCode

Press <kbd>F5</kbd> to debug.

For more information, visit: https://code.visualstudio.com/docs/editor/debugging
