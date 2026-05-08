# FusionLabs Takeaway — API

NestJS + GraphQL + Prisma backend service.

## Prerequisites

- [Node.js](https://nodejs.org/) v18+
- [npm](https://www.npmjs.com/) v9+
- [PostgreSQL](https://www.postgresql.org/) v14+

## Setup

### 1. Install dependencies

```bash
npm install
```

### 2. Configure environment variables

Copy the example env file and fill in your values:

```bash
cp .env.example .env
```

Open `.env` and set your PostgreSQL connection string:

```env
DATABASE_URL="postgresql://USER:PASSWORD@localhost:5432/fusionlabs?schema=public"
PORT=3000
```

| Variable       | Required | Default | Description                          |
|----------------|----------|---------|--------------------------------------|
| `DATABASE_URL` | Yes      | —       | PostgreSQL connection string         |
| `PORT`         | No       | `3000`  | Port the HTTP server listens on      |

### 3. Set up the database

Run Prisma migrations to create the schema:

```bash
npx prisma migrate deploy
```

Seed the database with test data:

```bash
npx prisma db seed
```

### 4. Generate the Prisma client

```bash
npx prisma generate
```

## Running the app

```bash
# Development (watch mode)
npm run start:dev

# Production build + run
npm run build
npm run start:prod

# Debug mode
npm run start:debug
```

The GraphQL playground is available at `http://localhost:3000/graphql`.

## GraphQL Authentication

Requests that require user context must include the following header:

```
x-user-id: <user-id>
```

## Testing

```bash
# Run all tests
npm test

# Watch mode
npm run test:watch

# Coverage report
npm run test:cov
```

## Project Structure

```
apps/
  api/
    graphql/resolvers/   # GraphQL resolvers
    prisma/              # Prisma module and service
    main.ts              # Application entry point
    app.module.ts        # Root module
prisma/
  schema.prisma          # Database schema (11 models)
  migrations/            # SQL migration history
  seed.ts                # Database seeder
```

## Key Scripts

| Script              | Description                          |
|---------------------|--------------------------------------|
| `npm run build`     | Compile TypeScript to `dist/`        |
| `npm run start:dev` | Start with hot-reload                |
| `npm run start:prod`| Run compiled production build        |
| `npm test`          | Run Jest test suite                  |
