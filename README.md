# Anything but Fish

[![Build and Test](https://github.com/agile-students-fall2026/generic-mern-stack-project-anything-but-fish/actions/workflows/ci.yml/badge.svg?branch=master&event=push)](https://github.com/agile-students-fall2026/generic-mern-stack-project-anything-but-fish/actions/workflows/ci.yml)
[![Deployment](https://img.shields.io/badge/Deployment-DigitalOcean-0080FF?logo=digitalocean&logoColor=white)](https://anythingbutfish.com)
[![Docker](https://img.shields.io/badge/Docker-Containerized-2496ED?logo=docker&logoColor=white)](Dockerfile)
[![MongoDB](https://img.shields.io/badge/MongoDB-Atlas-47A248?logo=mongodb&logoColor=white)](https://www.mongodb.com/atlas)

**[Play Anything but Fish](https://anythingbutfish.com)**

A mobile narrative game about a mysterious fishing organization,
recovered investigation records, and the stories hidden behind
objects caught from other worlds.

[Live Website](https://anythingbutfish.com) ·
[API Health](https://anythingbutfish.com/api/health) ·
[Deployed Version](https://anythingbutfish.com/version.txt) ·
[GitHub Actions](https://github.com/agile-students-fall2026/generic-mern-stack-project-anything-but-fish/actions)

## Product Vision

For players who enjoy graphic novels, mysteries, and character-driven
stories, Anything but Fish is a mobile web game that lets players
investigate the disappearance of a mysterious research organization.

Players explore illustrated investigation records, discover unusual
objects, collect evidence, and speak with characters whose knowledge
depends on their role in the story and the player's progress.

Our goal is to give players the experience of reconstructing a mystery
through their own discoveries and conversations.

## Background

Anything but Fish began as a
[course project proposal](https://github.com/liangchuxin/agile-project-proposal)
and was developed collaboratively for Agile Software Development &
DevOps at New York University.

The project evolved from an interactive frontend prototype into a
full-stack application with persistent game progress, account
authentication, AI-powered character conversations, and automated
deployment.

## Team

| Team Member | GitHub |
|---|---|
| Celia Liang | [@liangchuxin](https://github.com/liangchuxin) |
| Jonas Chen | [@JonasChenJusFox](https://github.com/JonasChenJusFox) |
| Anthony Wang | [@aw4580](https://github.com/aw4580) |
| Nigina Rashidova | [@monbbdzy](https://github.com/monbbdzy) |

## Features

### Interactive Storytelling

- Illustrated narrative chapters
- Interactive dialogue and investigation records
- Chapter selection and progress tracking
- Story-based character unlocks
- English and Chinese story content
- Collectible items and investigation photographs

### Character Conversations

Players can have natural conversations with characters through
the OpenAI API.

Each character has a distinct personality, background, and perspective
on the investigation.

| Character | Role |
|---|---|
| Cislobog Raskolnikova | Investigator researching the disappearance of the organization |
| Ona Laimaitė | Experienced investigator and mentor |
| Ivan Likhov | Newly recruited investigator on his first assignment |

The conversation system combines everyday dialogue with story-related
questions in a single conversation.

The backend selects relevant information based on the player's
unlocked story facts, the character's timeline, and recent conversation
history.

Character knowledge is restricted to the information available to
that character and the player's current progress.

### Authentication and Player Accounts

- Account registration and login
- Password hashing
- JSON Web Token authentication
- HttpOnly session cookies
- Revocable authentication sessions
- Account-specific game progress
- Guest access without registration

Password recovery is currently unavailable.

### Game Progress and Persistence

- Chapter progress and completion records
- Character unlocks
- Inventory and item quantities
- Collection photographs
- Save slots
- Player settings
- Onboarding progress
- NPC conversation history

## How to Play

Visit [anythingbutfish.com](https://anythingbutfish.com).

### Guest Access

1. Select **Continue without logging in**.
2. Select **Start Game** to begin reading.
3. Select **Chat with NPCs** to speak with Cislo.

### Registered Players

1. Create an account or log in.
2. Select **Start Game**.
3. Continue an existing investigation or select an available chapter.
4. Progress through the story to unlock characters and discoveries.
5. Explore the inventory, collections, and investigation records.
6. Return to character conversations as new information becomes available.

### Story Chapters

| Chapter | Availability |
|---|---|
| An Ancient Gold Coin | Starting chapter |
| The White Bench | Available after completing An Ancient Gold Coin |

## Technology Stack

| Component | Technology |
|---|---|
| Frontend | React, React Router, Vite |
| Backend | Node.js, Express.js |
| Database | MongoDB Atlas, Mongoose |
| Authentication | JWT, HttpOnly Cookies |
| Request Validation | Express Validator and server-side validation |
| NPC Conversations | OpenAI Responses API |
| Testing | Mocha, Chai, Supertest, c8 |
| Development Mocks | Mock Service Worker |
| Containerization | Docker, Docker Compose |
| Hosting | DigitalOcean Droplet |
| Reverse Proxy | Caddy |
| DNS | Cloudflare |
| HTTPS | Caddy Automatic HTTPS |
| Continuous Integration | GitHub Actions |
| Continuous Deployment | Scheduled deployment with Cron |

## System Architecture

```mermaid
flowchart TD
    A[Player Browser] --> B[anythingbutfish.com]
    B --> C[Caddy HTTPS Reverse Proxy]

    subgraph DigitalOcean Droplet
        C --> D[React Production Build]
        C -->|/api| E[Express Backend]
    end

    E --> F[(MongoDB Atlas)]
    E --> G[OpenAI API]
```

The frontend and backend run in separate Docker containers on a
DigitalOcean Droplet.

Caddy serves the production frontend, manages HTTPS certificates,
and forwards API requests to the Express backend.

The backend manages authentication, validates incoming requests,
retrieves player data, and communicates with external services.

Database credentials and API keys remain on the server.

## Project Structure

```text
.
├── .github/
│   └── workflows/
│       ├── ci.yml
│       └── event-logger.yml
├── back-end/
│   ├── characters/
│   ├── scripts/
│   ├── src/
│   │   ├── data/
│   │   ├── routes/
│   │   ├── services/
│   │   ├── app.js
│   │   ├── config.js
│   │   ├── database.js
│   │   ├── security.js
│   │   └── server.js
│   ├── test/
│   ├── .env.example
│   ├── package.json
│   └── package-lock.json
├── front-end/
│   ├── public/
│   ├── src/
│   │   ├── assets/
│   │   ├── auth/
│   │   ├── components/
│   │   ├── content/
│   │   ├── lib/
│   │   ├── mocks/
│   │   ├── settings/
│   │   ├── App.jsx
│   │   └── main.jsx
│   ├── .env.example
│   ├── package.json
│   └── vite.config.js
├── deploy/
│   └── update.sh
├── ux-design/
├── .dockerignore
├── .gitignore
├── Caddyfile
├── compose.yaml
├── Dockerfile
├── CONTRIBUTING.md
├── UX-DESIGN.md
└── README.md
```

## Local Development

### Requirements

- Node.js 22.12 or newer
- npm
- Git
- MongoDB Atlas
- OpenAI API access for NPC conversations

Docker is optional for local development.

### 1. Clone the Repository

```bash
git clone https://github.com/agile-students-fall2026/generic-mern-stack-project-anything-but-fish.git

cd generic-mern-stack-project-anything-but-fish
```

### 2. Configure Environment Variables

Create the local environment files from the provided templates.

```bash
cp -n back-end/.env.example back-end/.env

cp -n front-end/.env.example front-end/.env
```

If environment files have already been provided, place them in their
respective directories and preserve their existing values.

### Backend Configuration

Configure `back-end/.env`.

```dotenv
NODE_ENV=development
PORT=8000

MONGODB_URI=
MONGODB_DB_NAME=anything_but_fish

TEST_MONGODB_URI=

JWT_SECRET=
AUTH_SESSION_COOKIE=abf_session
AUTH_SESSION_TTL_SECONDS=604800
AUTH_COOKIE_SECURE=false
AUTH_COOKIE_SAME_SITE=lax

FRONTEND_ORIGIN=http://localhost:5173
TRUST_PROXY=0

OPENAI_API_KEY=
OPENAI_MODEL=gpt-5.4-mini
```

| Variable | Description |
|---|---|
| `MONGODB_URI` | MongoDB Atlas connection string |
| `MONGODB_DB_NAME` | Application database name |
| `TEST_MONGODB_URI` | Optional isolated Atlas test connection |
| `JWT_SECRET` | Random signing secret of at least 32 characters |
| `AUTH_SESSION_COOKIE` | Authentication cookie name |
| `AUTH_SESSION_TTL_SECONDS` | Session lifetime in seconds |
| `AUTH_COOKIE_SECURE` | Restricts authentication cookies to HTTPS when enabled |
| `AUTH_COOKIE_SAME_SITE` | Cookie cross-site policy |
| `FRONTEND_ORIGIN` | Allowed frontend origin |
| `TRUST_PROXY` | Number of trusted reverse proxy hops |
| `OPENAI_API_KEY` | Server-side OpenAI API key |
| `OPENAI_MODEL` | Model used for character conversations |

Generate a local JWT secret.

```bash
node -e "console.log(require('node:crypto').randomBytes(48).toString('hex'))"
```

Copy the generated value into `JWT_SECRET`.

Configure MongoDB Atlas before starting the backend.

1. Create or use an existing MongoDB Atlas cluster.
2. Configure a database user with appropriate database permissions.
3. Add the development machine's public IP address to the Atlas IP Access List.
4. Copy the connection string into `MONGODB_URI`.
5. Set `MONGODB_DB_NAME` to the intended database.

MongoDB Atlas is required for account features, persistent game
progress, and character conversation storage.

### Frontend Configuration

Configure `front-end/.env` to use the Express backend.

```dotenv
VITE_API_BASE_URL=/api
API_PROXY_TARGET=http://127.0.0.1:8000

VITE_ENABLE_MOCKS=false
VITE_MOCK_SCENARIO=demo
VITE_MOCK_DELAY_MS=250
```

Vite forwards requests beginning with `/api` to the backend during
local development.

Keep private credentials out of frontend environment variables.

### 3. Start the Backend

From the repository root, open the first terminal.

```bash
cd back-end

npm ci

npm run dev
```

The backend listens on port `8000`.

Verify the backend by opening
[http://localhost:8000/api/health](http://localhost:8000/api/health).

A healthy response with MongoDB connected is:

```json
{
  "status": "ok"
}
```

### 4. Start the Frontend

Open a second terminal at the repository root.

```bash
cd front-end

npm install

npm run dev
```

Open [http://localhost:5173](http://localhost:5173).

Use HTTP for local development and HTTPS for the deployed application.

## Testing

### Backend Tests

After installing the backend dependencies, run the following
commands from the repository root.

```bash
cd back-end

npm test
```

### Code Coverage

From the backend directory:

```bash
npm run coverage
```

The test suite covers application behavior including:

- Chapter progression and completion
- Story rewards and character unlocks
- Guest and authenticated character conversations
- Conversation ownership and isolation
- Inventory and collection access
- Player settings
- Save slots
- Onboarding progress
- Request validation
- Database availability

### MongoDB Integration Tests

Configure `TEST_MONGODB_URI` in `back-end/.env` with a separate
MongoDB Atlas test deployment.

The integration tests create temporary databases and remove their
test data after execution.

The test database user must have permission to create and remove
the temporary test databases.

```bash
npm test

npm run coverage
```

Without `TEST_MONGODB_URI`, database integration tests are skipped.
The remaining tests can still run.

Never use the production database for integration testing.

### Frontend Production Build

From the repository root:

```bash
cd front-end

npm run build
```

The compiled application is generated in `front-end/dist/`.

## Database and Data Persistence

MongoDB Atlas is integrated through Mongoose.

| Data | Storage |
|---|---|
| User accounts and password hashes | MongoDB Atlas |
| Authentication sessions | MongoDB Atlas |
| Chapter progress | MongoDB Atlas |
| Character unlocks | MongoDB Atlas |
| Inventory and rewards | MongoDB Atlas |
| Collection unlocks | MongoDB Atlas |
| Account settings | MongoDB Atlas |
| Save slots | MongoDB Atlas |
| NPC conversation history | MongoDB Atlas |
| Story and character definitions | Version-controlled application data |
| Guest identification | Signed HttpOnly cookie |
| Guest preferences and tutorial state | Browser storage |

Character conversations are stored separately for each player
and character.

The backend retains the most recent twelve messages per conversation.
Guest conversation records expire after seven days of inactivity.

The server validates chapter progress and character access before
providing unlocked story information to the conversation system.

## Docker

The project uses a multi-stage Dockerfile to build testing and
production images.

| Image Target | Purpose |
|---|---|
| `test` | Backend tests and code coverage |
| `api` | Production Express application |
| `frontend-build` | React production compilation |
| `web` | Caddy and compiled frontend assets |

### Build and Test Docker Images

Run the following commands from the repository root.

```bash
docker build --target test -t abf-test .

docker run --rm abf-test
```

### Build Production Images

```bash
docker build --target api -t abf-api .

docker build \
  --target web \
  --build-arg APP_REVISION="$(git rev-parse HEAD)" \
  -t abf-web .
```

### Verify Images

```bash
docker image ls
```

### Preview the Frontend Container

```bash
docker run --rm -d \
  --name abf-preview \
  -e SITE_DOMAIN=:80 \
  -p 127.0.0.1:8088:80 \
  abf-web
```

Open [http://localhost:8088](http://localhost:8088).

This preview runs the frontend container independently. Authentication,
game persistence, and NPC conversations require the backend.

Stop the preview container when finished.

```bash
docker stop abf-preview
```

## Production Deployment

### Live Application

| Service | URL |
|---|---|
| Game | [https://anythingbutfish.com](https://anythingbutfish.com) |
| API Health | [https://anythingbutfish.com/api/health](https://anythingbutfish.com/api/health) |
| Deployed Revision | [https://anythingbutfish.com/version.txt](https://anythingbutfish.com/version.txt) |

### Hosting Environment

| Component | Configuration |
|---|---|
| Cloud Provider | DigitalOcean |
| Region | New York |
| Operating System | Ubuntu 22.04 |
| Container Runtime | Docker Engine |
| Service Management | Docker Compose |
| Web Server | Caddy |
| DNS Provider | Cloudflare |
| Database | MongoDB Atlas |
| Deployment Scheduler | Cron |

### Production Configuration

Production credentials are stored outside the Git repository in:

```text
/etc/anything-but-fish/.env
```

The production environment requires the following variables.

```dotenv
SITE_DOMAIN=anythingbutfish.com

MONGODB_URI=
MONGODB_DB_NAME=anything_but_fish

JWT_SECRET=

OPENAI_API_KEY=
OPENAI_MODEL=gpt-5.4-mini
```

Docker Compose configures production mode, HTTPS authentication
cookies, the frontend origin, and reverse proxy support.

The deployment requires:

- Docker Engine and Docker Compose
- Git, Bash, curl, jq, and flock
- A public domain resolving to the Droplet
- Inbound HTTP and HTTPS access
- MongoDB Atlas network access for the Droplet

### Start Production Services

From the deployment checkout:

```bash
cd /opt/anything-but-fish

bash deploy/update.sh
```

The deployment script checks the latest master revision and its
corresponding CI result before building and starting the services.

### Check Container Status

```bash
docker compose \
  --env-file /etc/anything-but-fish/.env \
  ps
```

### Check Backend Logs

```bash
docker compose \
  --env-file /etc/anything-but-fish/.env \
  logs --tail 50 api
```

### Check Frontend Logs

```bash
docker compose \
  --env-file /etc/anything-but-fish/.env \
  logs --tail 50 web
```

## Continuous Integration

[![Build and Test](https://github.com/agile-students-fall2026/generic-mern-stack-project-anything-but-fish/actions/workflows/ci.yml/badge.svg?branch=master&event=push)](https://github.com/agile-students-fall2026/generic-mern-stack-project-anything-but-fish/actions/workflows/ci.yml)

The [Build and Test workflow](.github/workflows/ci.yml) uses GitHub
Actions to validate code changes.

### Workflow Triggers

- Pushes to any branch
- Pull requests
- Manual workflow dispatches

### Backend Tests

The backend job:

1. Checks out the repository.
2. Builds the Docker test image.
3. Installs dependencies from the backend lockfile.
4. Runs the Mocha test suite.
5. Generates a code coverage report using c8.

### Production Build

The production build job:

1. Validates the Docker Compose configuration.
2. Builds the frontend and backend production images.
3. Validates the Caddy configuration.
4. Starts an isolated frontend preview container.
5. Waits for the frontend to become available.
6. Verifies the homepage and character chat route.
7. Confirms the application revision matches the workflow commit.
8. Removes the preview container.

The workflow uses placeholder configuration values for build
validation. Production credentials remain on the deployment server.

MongoDB integration tests require an isolated Atlas test configuration
and are skipped by the current GitHub Actions workflow.

### CI Budget

The workflow uses standard GitHub-hosted Ubuntu runners.

| CI Job | Runner | Timeout | Example Runtime |
|---|---|---:|---:|
| Backend Tests | ubuntu-latest | 15 minutes | 26 seconds |
| Production Build | ubuntu-latest | 20 minutes | 30 seconds |
| Combined | Two parallel jobs | 35 runner-minutes | 56 runner-seconds |

The configured job timeouts allow a combined maximum of 35
runner-minutes per workflow attempt. The two jobs can run in parallel.

Actual execution times depend on runner availability, dependency
installation, and Docker build performance.

The example runtimes come from
[GitHub Actions run #49147364693](https://github.com/agile-students-fall2026/generic-mern-stack-project-anything-but-fish/actions/runs/49147364693).

| Cost Category | Estimated Cost |
|---|---:|
| Standard GitHub Actions runners for this public repository | $0 |
| MongoDB Atlas integration tests in CI | Not enabled |
| OpenAI API requests in CI | No live API calls |

The CI budget covers automated build and test execution.
DigitalOcean hosting and production OpenAI API usage are managed
separately.

See [GitHub Actions billing documentation](https://docs.github.com/en/billing/concepts/product-billing/github-actions)
for current pricing and usage policies.

## Continuous Deployment

The production server uses a scheduled deployment process to check
for new commits on the master branch every five minutes.

A new revision is eligible for deployment when the matching GitHub
Actions push workflow completes successfully.

```mermaid
flowchart TD
    A[Feature Branch] --> B[Pull Request]
    B --> C[Code Review]
    C --> D[Merge into master]
    D --> E[GitHub Actions]
    E --> F{Build and Tests Passed?}
    F -->|No| G[Keep Current Deployment]
    F -->|Yes| H[Scheduled Deployment Check]
    H --> I[Build Docker Images]
    I --> J[Update Production Containers]
    J --> K[Verify HTTPS and API Health]
    K --> L[Verify Deployed Revision]
```

### Deployment Workflow

The [deployment script](deploy/update.sh):

- Fetches the latest master commit.
- Checks whether the commit has already been deployed.
- Verifies the corresponding GitHub Actions workflow result.
- Prevents concurrent deployments using a file lock.
- Builds the production Docker images.
- Checks for newer commits before updating services.
- Starts the containers and waits for service readiness.
- Verifies the public API and frontend.
- Confirms that the deployed revision matches the target commit.
- Records the successfully deployed revision.

### Deployment Schedule

The Droplet runs the installed deployment script every five minutes.

```cron
*/5 * * * * root /usr/local/sbin/abf-deploy
```

### Deployment Monitoring

View the deployment log.

```bash
tail -n 50 /var/log/anything-but-fish-deploy.log
```

View the last successfully deployed revision.

```bash
cat /var/lib/anything-but-fish/deployed-sha
```

Compare it with the public application revision.

```bash
curl -fsS https://anythingbutfish.com/version.txt
```

Check the production API.

```bash
curl -fsS https://anythingbutfish.com/api/health
```

If the deployment script itself changes, refresh the installed copy
on the Droplet after reviewing the changes.

## Security and Configuration

- Passwords are stored as salted hashes.
- Authentication uses JWTs and HttpOnly cookies.
- Authentication sessions can be revoked during logout.
- Production cookies require HTTPS.
- Incoming application data is validated on the server.
- Story progression and character access are checked by the backend.
- Database credentials and API keys remain outside Git.
- Private environment files are excluded from Docker build contexts.
- Production credentials are separate from CI configuration.
- MongoDB integration tests use isolated test databases.

Never commit `.env` files, database connection strings, API keys,
authentication secrets, or private SSH keys.

Share required environment files with authorized course staff through
the designated private team messaging channel.

## Sprint History

### Sprint 1 — Frontend Prototype

- Establish the visual identity and mobile interface.
- Implement navigation and illustrated storytelling.
- Introduce character selection and conversation screens.
- Prototype inventory, collections, and settings.

### Sprint 2 — Backend Integration

- Establish the Express application structure.
- Implement REST API routes.
- Connect React components to backend services.
- Integrate OpenAI-powered NPC conversations.
- Introduce automated backend testing.

### Sprint 3 — Database Integration

- Integrate MongoDB Atlas through Mongoose.
- Implement account registration and JWT authentication.
- Persist chapter progress and character unlocks.
- Store conversation history and save slots.
- Implement inventory rewards and persistent settings.
- Expand automated database integration testing.

### Sprint 4 — Deployment and DevOps

- Containerize the frontend and backend.
- Deploy the application to a DigitalOcean Droplet.
- Configure Cloudflare DNS and HTTPS.
- Implement continuous integration with GitHub Actions.
- Automate deployment checks for successful master commits.
- Verify production services and application revisions.
- Publish the live application URL.
- Document deployment, testing, and maintenance procedures.

[Detailed Sprint 1–3 plans](https://github.com/agile-students-fall2026/generic-mern-stack-project-anything-but-fish/blob/8f166a2c3dd6bb09e28d416316675d7ffa07e02b/README.md#sprint-1-plans)

## Documentation

- [UX Design](UX-DESIGN.md)
- [Contribution Guidelines](CONTRIBUTING.md)
- [Story Content](front-end/src/content/story/README.md)
- [Project Setup Requirements](instructions-0c-project-setup.md)
- [Frontend Requirements](instructions-1-front-end.md)
- [Backend Requirements](instructions-2-back-end.md)
- [Database Requirements](instructions-3-database.md)
- [Deployment Requirements](instructions-4-deployment.md)
- [Dockerfile](Dockerfile)
- [Docker Compose Configuration](compose.yaml)
- [Caddy Configuration](Caddyfile)
- [Continuous Integration Workflow](.github/workflows/ci.yml)
- [Deployment Script](deploy/update.sh)
- [GitHub Issues](https://github.com/agile-students-fall2026/generic-mern-stack-project-anything-but-fish/issues)
- [GitHub Actions](https://github.com/agile-students-fall2026/generic-mern-stack-project-anything-but-fish/actions)

## Contributing

We welcome contributions through the feature branch workflow.

1. Select or create a GitHub Issue.
2. Create a feature branch from the latest master branch.
3. Implement and test the changes.
4. Commit the changes with the associated Issue number.
5. Open a pull request.
6. Request review from another team member.
7. Merge after approval and successful automated checks.

See [CONTRIBUTING.md](CONTRIBUTING.md) for the complete development
workflow and team conventions.

## License

See [LICENSE.md](LICENSE.md).