# Anything but Fish

[Play Anything but Fish](https://game.example.com)

[![Build and Test](https://github.com/agile-students-fall2026/generic-mern-stack-project-anything-but-fish/actions/workflows/ci.yml/badge.svg?branch=master)](https://github.com/agile-students-fall2026/generic-mern-stack-project-anything-but-fish/actions/workflows/ci.yml)

## Product Vision

Anything but Fish is a mobile web game for players who enjoy illustrated
stories, mystery, exploration, and conversations with fictional characters.

Players investigate a mysterious fishing organization through recovered
records, discover unusual objects, unlock characters, and piece together
events across different timelines.

The game combines graphic novel storytelling with interactive investigations
and AI-powered NPC conversations.

## Background

Anything but Fish began as a
[course proposal](https://github.com/liangchuxin/agile-project-proposal).

The application was developed as a collaborative project for Agile Software
Development & DevOps at New York University.

## Team

- [Celia Liang](https://github.com/liangchuxin)
- [Jonas Chen](https://github.com/JonasChenJusFox)
- [Anthony Wang](https://github.com/aw4580)
- [Nigina Rashidova](https://github.com/monbbdzy)

## Features

- Account registration and login
- JWT authentication with HttpOnly cookies
- Interactive illustrated stories
- Chapter progress and character unlocks
- Inventory and collectible items
- Character profiles and investigation records
- AI-powered NPC conversations
- Persistent conversation history
- Guest access to Cislo
- Game settings and save slots
- English and Chinese game content

## Technology Stack

| Component | Technology |
|---|---|
| Frontend | React, Vite, React Router |
| Backend | Node.js, Express |
| Database | MongoDB Atlas, Mongoose |
| Authentication | JWT, HttpOnly cookies |
| NPC Conversations | OpenAI API |
| Testing | Mocha, Chai, Supertest, c8 |
| Hosting | DigitalOcean Droplet |
| Containers | Docker, Docker Compose |
| Reverse Proxy | Caddy |
| Continuous Integration | GitHub Actions |
| Continuous Deployment | Scheduled deployment after successful CI |

## Documentation

- [UX Design](UX-DESIGN.md)
- [Contributing](CONTRIBUTING.md)
- [Story Content](front-end/src/content/story/README.md)
- [Deployment Requirements](instructions-4-deployment.md)
- [GitHub Issues](https://github.com/agile-students-fall2026/generic-mern-stack-project-anything-but-fish/issues)
- [GitHub Actions](https://github.com/agile-students-fall2026/generic-mern-stack-project-anything-but-fish/actions)

## Local Development

### Requirements

- Node.js 22.12 or newer
- npm
- MongoDB Atlas
- OpenAI API access for NPC conversations

### Clone the Repository

```bash
git clone https://github.com/agile-students-fall2026/generic-mern-stack-project-anything-but-fish.git
cd generic-mern-stack-project-anything-but-fish
```

### Environment Configuration

From the repository root, create the local environment files.

```bash
cp back-end/.env.example back-end/.env
cp front-end/.env.example front-end/.env
```

Generate a JWT secret.

```bash
node -e "console.log(require('node:crypto').randomBytes(48).toString('hex'))"
```

Configure the following values in `back-end/.env`.

| Variable | Purpose |
|---|---|
| `MONGODB_URI` | MongoDB Atlas connection |
| `MONGODB_DB_NAME` | Application database name |
| `JWT_SECRET` | Random authentication secret |
| `OPENAI_API_KEY` | OpenAI API access |
| `OPENAI_MODEL` | NPC conversation model |
| `TEST_MONGODB_URI` | Optional isolated Atlas test deployment |

Allow the development machine's IP address in MongoDB Atlas.

The frontend uses `/api` as its API base URL. Vite forwards development
requests to the Express server.

Never commit environment files, database credentials, private keys,
authentication secrets, or API keys.

### Start the Backend

```bash
cd back-end
npm ci
npm run dev
```

The backend listens on port 8000.

### Start the Frontend

In a separate terminal, run the following commands from the repository root.

```bash
cd front-end
npm install
npm run dev
```

Open [http://localhost:5173](http://localhost:5173).

## Testing

### Backend Tests

```bash
cd back-end
npm test
```

### Backend Coverage

```bash
cd back-end
npm run coverage
```

### MongoDB Integration Tests

Set `TEST_MONGODB_URI` in `back-end/.env` to a separate MongoDB Atlas test
deployment.

The integration tests use temporary databases and remove their own test
data after execution.

Never configure the integration tests to use the production deployment.

Without `TEST_MONGODB_URI`, database integration tests are skipped.

### Frontend Production Build

```bash
cd front-end
npm run build
```

### Docker Build Verification

Run these commands from the repository root.

```bash
docker build --target test -t abf-test .
docker run --rm abf-test
docker build --target api -t abf-api .
docker build --target web -t abf-web .
```

## Data Storage

MongoDB Atlas stores registered accounts, authentication sessions,
chapter progress, character unlocks, inventory, account settings,
save slots, and NPC conversation history.

Each conversation belongs to a specific player and character.
The backend retains the most recent twelve messages.

Guests can chat with Cislo through a signed guest cookie.
Guest conversation records expire after seven days of inactivity.
Guest preferences and tutorial state may also be stored in the browser.

NPC replies use character profiles, recent conversation history,
and story facts available to the player.

## Production Deployment

### Live Application

[Play the game](https://game.example.com)

[API Health Check](https://game.example.com/api/health)

[Deployment Revision](https://game.example.com/version.txt)

### Architecture

The frontend and backend run on a DigitalOcean Droplet using Docker Compose.

The web container serves the production React build through Caddy.
Caddy manages HTTPS and forwards `/api` requests to the Express container.

MongoDB Atlas provides persistent database storage.

### Production Requirements

- DigitalOcean Droplet with Docker Engine and Docker Compose
- A public hostname resolving to the Droplet
- Inbound HTTP and HTTPS access
- MongoDB Atlas network access for the Droplet
- Production environment configuration outside the repository

### Production Environment

Store the production environment file at
`/etc/anything-but-fish/.env`.

Required variables include `SITE_DOMAIN`, `MONGODB_URI`, `JWT_SECRET`,
and `OPENAI_API_KEY`.

The Compose configuration enables secure cookies, production mode,
and reverse proxy support.

### Start Production Services

Run the following commands from the deployment checkout.

```bash
export APP_REVISION="$(git rev-parse HEAD)"

docker compose --env-file /etc/anything-but-fish/.env config --quiet

docker compose --env-file /etc/anything-but-fish/.env up \
  --detach \
  --build \
  --wait \
  --wait-timeout 180
```

### Check Service Status

```bash
docker compose --env-file /etc/anything-but-fish/.env ps
```

### Continuous Integration

The [Build and Test workflow](.github/workflows/ci.yml) runs on branch
pushes and pull requests.

It runs backend tests and coverage, builds both production images,
validates the reverse proxy configuration, and checks frontend routes.

Database integration tests require a separate Atlas test deployment.

### Continuous Deployment

The [deployment script](deploy/update.sh) checks the latest master commit
and its GitHub Actions result.

When installed as a scheduled task on the Droplet, it deploys a new
master commit only after the matching CI workflow succeeds.

After deployment, it verifies the public frontend, backend health,
and deployed commit identifier.

## Sprint History

### Sprint 1 — Frontend Prototype

- Build the mobile game interface.
- Implement navigation and illustrated story pages.
- Introduce character selection and NPC chat.
- Prototype inventory, settings, and collection screens.

### Sprint 2 — Backend Integration

- Connect React to Express APIs.
- Implement account authentication and player profiles.
- Connect story progression, inventory, and character unlocks.
- Integrate OpenAI-powered character conversations.

### Sprint 3 — Persistent Game Data

- Store NPC conversations in MongoDB Atlas.
- Support account and guest conversation history.
- Persist account settings and save slots.
- Expand story content and progression.
- Test database persistence and account isolation.

[Detailed Sprint 1–3 plans](https://github.com/agile-students-fall2026/generic-mern-stack-project-anything-but-fish/blob/8f166a2c3dd6bb09e28d416316675d7ffa07e02b/README.md#sprint-1-plans)

### Sprint 4 — Production Deployment

#### Sprint Goal

Deploy the completed application to DigitalOcean and establish a
repeatable process for testing and releasing reviewed changes.

#### Main Tasks

- Containerize the frontend and backend.
- Configure HTTPS and API routing.
- Connect production services to MongoDB Atlas.
- Configure production credentials outside version control.
- Implement automated builds and tests with GitHub Actions.
- Automate deployment of successful master commits.
- Verify authentication, NPC chat, and saved game progress.
- Publish the live application URL and deployment documentation.

#### Acceptance Criteria

- The live application is accessible over HTTPS.
- Both application services run on DigitalOcean.
- Players can register, log in, and resume saved progress.
- NPC conversations work and retain recent history.
- Direct navigation and browser refreshes work on React routes.
- Each branch push and pull request triggers automated checks.
- Successful master changes deploy automatically.
- Production credentials remain outside version control.

## Contributing

See [CONTRIBUTING.md](CONTRIBUTING.md) for team conventions,
issue tracking, branch naming, development setup, testing,
and pull request requirements.
