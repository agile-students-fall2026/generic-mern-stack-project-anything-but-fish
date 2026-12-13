# Contributing

## Team Norms

We use the Anything but Fish team channel for project communication,
with course staff included.

Standups are on Thursday, Friday, and Saturday at 3:00 p.m. New York time
over Zoom, for up to 15 minutes.

Everyone attends synchronously and shares progress, next steps,
and blockers.

The Scrum Master posts one summary of each standup in the team channel,
including each member's updates and attendance.

Ask for help when blocked. Report emergency absences to the team
and course staff.

## Sprint Roles

### Sprint 0

- Product Owner — [Celia Liang](https://github.com/liangchuxin)
- Scrum Master — [Jonas Chen](https://github.com/JonasChenJusFox)

### Sprint 1

- Product Owner — [Anthony Wang](https://github.com/aw4580)
- Scrum Master — [Nigina Rashidova](https://github.com/monbbdzy)

### Sprint 2
- Product Owner — [Celia Liang](https://github.com/liangchuxin)
- Scrum Master — [Jonas Chen](https://github.com/JonasChenJusFox)

### Sprint 3
- Product Owner — [Anthony Wang](https://github.com/aw4580)
- Scrum Master — [Nigina Rashidova](https://github.com/monbbdzy)

### Sprint 4
- Product Owner — [Celia Liang](https://github.com/liangchuxin)
- Scrum Master — [Jonas Chen](https://github.com/JonasChenJusFox)

## Issue Tracking

Create or claim an Issue before beginning a task.

- Use the appropriate task, spike, or user story label.
- Assign the current sprint label.
- Link related tasks and user stories.
- Assign the responsible developer.
- Keep the sprint board status current.

## Development Workflow

### Git Configuration

Use your own GitHub account and the email associated with your
course participation.

Verify your local Git identity.

```bash
git config user.name
git config user.email
```

Configure the repository to use merge-based pulls and activate
the supplied commit message hook.

```bash
git config pull.rebase false
chmod +x .githooks/commit-msg
git config core.hooksPath .githooks
```

### Feature Branches

Start from the latest master branch.

```bash
git switch master
git pull --ff-only origin master
```

Create a branch using the relevant Issue number and a short description.

```bash
git switch -c task/123-example-feature
```

Replace the example number with the actual Issue number.

Use a separate branch for each task or spike.

### Commits

- Make small and meaningful commits.
- Use descriptive single-line commit messages.
- Include the associated Issue number when applicable.
- Review staged files before committing.
- Push progress regularly between standups.
- Keep credentials and generated files out of commits.

### Pull Requests

1. Push the feature branch to the shared repository.
2. Open a pull request targeting `master`.
3. Link the associated Issue.
4. Describe the changes and verification performed.
5. Move the task to Awaiting review.
6. Request a review from another team member.
7. Resolve review comments and merge conflicts.
8. Confirm the relevant automated checks pass.

Another team member reviews and merges the pull request using
Create a merge commit.

Do not push directly to master or merge your own pull request.

## Local Development

### Requirements

- Node.js 22.12 or newer
- npm
- Git
- MongoDB Atlas
- OpenAI API access for NPC replies

### Installation

```bash
git clone https://github.com/agile-students-fall2026/generic-mern-stack-project-anything-but-fish.git
cd generic-mern-stack-project-anything-but-fish
```

Create the local environment files.

```bash
cp back-end/.env.example back-end/.env
cp front-end/.env.example front-end/.env
```

Configure the backend MongoDB connection, JWT secret,
and OpenAI API key.

See the [project setup instructions](README.md#local-development)
for configuration details.

### Backend

```bash
cd back-end
npm ci
npm run dev
```

### Frontend

In a separate terminal, run the following from the repository root.

```bash
cd front-end
npm install
npm run dev
```

Open [http://localhost:5173](http://localhost:5173).

## Testing

### Backend

```bash
cd back-end
npm test
npm run coverage
```

Configure `TEST_MONGODB_URI` with a separate Atlas test deployment
to enable database integration tests.

### Frontend

```bash
cd front-end
npm run build
```

### Docker

Run the following commands from the repository root.

```bash
docker build --target test -t abf-test .
docker run --rm abf-test
docker build --target api -t abf-api .
docker build --target web -t abf-web .
```

## Coding Conventions

- Follow the existing JavaScript conventions.
- Use descriptive variable and function names.
- Keep components and services focused on their responsibilities.
- Validate incoming data on the backend.
- Keep database access and external API credentials on the backend.
- Preserve existing API contracts when possible.
- Add tests for new behavior and resolved defects.
- Use English for code comments and development documentation.

Follow the
[course coding conventions](https://knowledge.kitchen/content/courses/agile-development-and-devops/conventions/).

## Continuous Integration

GitHub Actions runs automated tests and production builds
on branch pushes and pull requests.

Review failed checks before requesting a merge.

The instructor-provided GitHub event logging workflow must
remain intact.

## Deployment

Production services run on DigitalOcean through Docker Compose.

Only reviewed changes merged into master are eligible for
automatic deployment.

Confirm the public application and API health after a release.

See [Production Deployment](README.md#production-deployment).

## Credentials

Never commit the following information.

- MongoDB connection strings
- Database passwords
- JWT secrets
- OpenAI API keys
- SSH private keys
- Private environment files

Share required environment files with authorized course staff
through the team's designated messenger channel.