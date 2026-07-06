# GaoPulse

Collaborative project management service for GitHub/GitCode repositories.

## Project Structure

```
gaopulse/
├── backend/          # Express API server
│   ├── src/
│   │   ├── api/      # API routes and controllers
│   │   ├── services/ # Business logic
│   │   ├── models/   # Data models
│   │   ├── middleware/ # Express middleware
│   │   ├── utils/    # Utility functions
│   │   ├── config/   # Configuration
│   │   └── index.ts  # Server entry point
│   ├── package.json
│   └── tsconfig.json
├── frontend/         # Next.js web application
│   ├── src/
│   │   ├── app/      # Next.js app router
│   │   ├── components/ # React components
│   │   ├── lib/      # Client libraries
│   │   ├── hooks/    # Custom React hooks
│   │   ├── types/    # TypeScript types
│   │   └── styles/   # CSS styles
│   ├── package.json
│   └── tsconfig.json
├── shared/           # Shared types and utilities
│   ├── src/
│   │   ├── types/    # Shared TypeScript types
│   │   ├── schemas/  # Validation schemas
│   │   └── utils/    # Shared utilities
│   ├── package.json
│   └── tsconfig.json
├── package.json      # Root package.json (workspace)
└── README.md
```

## Tech Stack

### Backend
- **Runtime:** Node.js with TypeScript
- **Framework:** Express
- **Database:** Supabase (PostgreSQL) + SQLite for caching
- **Auth:** Supabase Auth
- **API:** RESTful with on-demand sync

### Frontend
- **Framework:** Next.js 14 (App Router)
- **UI:** React + Tailwind CSS
- **State:** React Query + Zustand
- **Markdown:** react-markdown + remark-gfm
- **Real-time:** Supabase Realtime

## Getting Started

### Prerequisites
- Node.js >= 18.0.0
- npm >= 9.0.0
- Supabase account

### Installation

1. Clone the repository:
```bash
git clone <repository-url>
cd gaopulse
```

2. Install dependencies:
```bash
npm install
```

3. Set up environment variables:
```bash
cp .env.example .env
# Edit .env with your Supabase credentials
```

4. Start development servers:
```bash
npm run dev
```

This will start:
- Backend API server on http://localhost:3001
- Frontend application on http://localhost:3000

### Individual Commands

```bash
# Backend only
npm run dev:backend

# Frontend only
npm run dev:frontend

# Build all workspaces
npm run build

# Run tests
npm run test

# Clean all build artifacts
npm run clean
```

## Development Plan

See [GAOPULSE_DEVELOPMENT_PLAN.md](./GAOPULSE_DEVELOPMENT_PLAN.md) for detailed development phases and architecture.

## Design Guide

See [CODEX_DESIGN_GUIDE.md](./CODEX_DESIGN_GUIDE.md) for UI/UX design specifications.

## Features

- **Authentication:** DemoUser + email/password (Supabase Auth)
- **Repository Integration:** GitHub and GitCode with token validation
- **Cache-First Loading:** Instant display with background sync
- **Issue & PR Management:** Aggregated views with filtering and search
- **Internal Comments:** Collaborate on issues and PRs
- **Project Sharing:** Multi-user projects with role-based access
- **Markdown Documentation:** Versioned collaborative docs
- **Future:** LLM-based code review capabilities

## License

Private project. All rights reserved.
