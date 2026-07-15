# GaoPulse User Guide

Welcome to GaoPulse! This guide will help you get started with collaborative project management for your GitHub and GitCode repositories.

## Table of Contents

1. [Getting Started](#getting-started)
2. [Repository Setup](#repository-setup)
3. [Sync Workflow](#sync-workflow)
4. [Document Collaboration](#document-collaboration)
5. [Project Sharing](#project-sharing)
6. [Control Panel Overview](#control-panel-overview)
7. [Tips & Best Practices](#tips--best-practices)
8. [Troubleshooting](#troubleshooting)

---

## Getting Started

### Creating Your Account

GaoPulse uses Supabase authentication to keep your data secure. You can sign up in seconds with your email and password.

1. Navigate to the registration page
2. Enter your email and create a password
3. Click "Sign Up" to create your account
4. You'll be automatically logged in and redirected to your projects page

![Registration page](docs/screenshots/registration.png)

### Try the Demo Account

Want to explore GaoPulse without creating an account? Use our demo credentials:

- **Email:** `demo@gaopulse.com`
- **Password:** `demo123`

The demo account comes pre-loaded with sample projects and repositories so you can see GaoPulse in action right away.

![Demo login](docs/screenshots/demo-login.png)

### Creating Your First Project

Projects are the top-level containers in GaoPulse. They group related repositories and documents together.

1. Click **"New Project"** on the projects page
2. Give your project a name (e.g., "My Web App")
3. Add an optional description
4. Click **"Create Project"**

You're now ready to add repositories!

![Create project form](docs/screenshots/create-project.png)

---

## Repository Setup

GaoPulse supports both GitHub and GitCode repositories. You can manage issues, pull requests, and documentation all in one place.

### Adding a Repository

1. Open your project and navigate to the **Repositories** tab
2. Click **"Add Repository"**
3. Paste the full repository URL (e.g., `https://github.com/owner/repo`)
4. GaoPulse will automatically detect the platform and parse the owner/repo name
5. Enter your personal access token (see below)
6. Give the repository a display name (auto-generated, but you can customize it)

![Add repository form](docs/screenshots/add-repository.png)

### Getting Your Access Token

**For GitHub:**
1. Go to [GitHub Settings → Developer Settings → Personal Access Tokens](https://github.com/settings/tokens)
2. Click **"Generate new token (classic)"**
3. Select scopes: `repo` (full control of private repositories)
4. Copy the token — you won't see it again!

**For GitCode:**
1. Go to GitCode Settings → Access Tokens
2. Create a new token with `api` scope
3. Copy the token immediately

> **Important:** Keep your tokens secure! GaoPulse encrypts them with AES-256 before storing them in the database.

### Validating Your Token

Before adding a repository, you must validate that your token has access to it:

1. After entering your repository URL and token, click **"Validate Token"**
2. GaoPulse will verify the token by calling the provider API
3. You'll see confirmation with:
   - Your username
   - Repository access status
   - Current rate limit status
4. If validation succeeds, the **"Add to Project"** button becomes enabled
5. Click **"Add to Project"** to save the repository

![Token validation success](docs/screenshots/token-validation.png)

### Understanding Repository Status

Each repository has a status indicator:

- **Validated** ✅ — Token is working, ready to sync
- **Pending** ⏳ — Added but not validated yet
- **Invalid** ❌ — Token validation failed (check token permissions)

---

## Sync Workflow

GaoPulse uses a smart **cache-first, on-demand** sync strategy. This means you see data instantly from the cache, and fresh data loads in the background when you need it.

### How Sync Works

**Cache-First Loading:**
1. You open the Issues or Pull Requests page
2. GaoPulse instantly displays cached data (even if it's a few minutes old)
3. A background sync starts automatically
4. New data appears as it loads — no page refresh needed!

![Sync in progress indicator](docs/screenshots/sync-progress.png)

**Why Cache-First?**
- **Instant loading** — No waiting for API responses
- **Works offline** — View cached data even without internet
- **Saves API quota** — Only syncs when you view the page

### Understanding Sync Indicators

You'll see sync status indicators throughout the app:

- **🟢 Synced** — Data is fresh (synced within the last minute)
- **🟡 Syncing** — Background sync in progress
- **🔴 Failed** — Sync failed (check rate limits or token)
- **⚪ Cached** — Showing cached data (no recent sync)

### Rate Limits Explained

Both GitHub and GitCode have API rate limits to prevent abuse:

| Provider | Authenticated Limit | Notes |
|----------|---------------------|-------|
| **GitHub** | 5,000 - 15,000 requests/hour | 304 responses don't count! |
| **GitCode** | 400 requests/minute, 4,000/hour | Stricter limits |

**How GaoPulse Protects You:**
- Checks rate limits before syncing
- Uses ETag headers to get 304 "Not Modified" responses (GitHub only)
- Throttles syncs to maximum once per minute per repository
- Shows rate limit status in the UI

![Rate limit warning](docs/screenshots/rate-limit-warning.png)

### Manual Sync

Want to force a sync? You can manually trigger it:

1. Navigate to the **Repositories** tab in your project
2. Click the **"Sync Now"** button next to a repository
3. Or use **"Sync All"** to sync all repositories at once

> **Tip:** You can bypass the 60-second throttle by holding **Shift** while clicking "Sync Now" (force sync).

### What Gets Synced

For each repository, GaoPulse syncs:

- ✅ **Issues** — Title, body, state, labels, assignees, comments count
- ✅ **Pull Requests** — Title, body, state, linked issues, review status
- ✅ **Issue-PR Relationships** — Automatically extracted from PR bodies (e.g., "Fixes #123")

> **Note:** Comments are internal to GaoPulse — provider comments are not synced (yet).

---

## Document Collaboration

GaoPulse includes a built-in collaborative markdown editor. Create living documentation alongside your code!

### Creating a Document

1. Navigate to the **Documents** tab in your project
2. Click **"New Document"**
3. Give it a title (e.g., "API Design Spec")
4. Start writing in markdown

![Document editor](docs/screenshots/document-editor.png)

### Markdown Support

GaoPulse supports full markdown syntax:

```markdown
# Headings
## Subheadings

**Bold** and _italic_ text

- Bullet lists
- [ ] Task lists

`code inline` and code blocks:

\`\`\`javascript
function hello() {
  console.log("Hello, GaoPulse!");
}
\`\`\`

[Links](https://example.com)
```

### Preview Mode

Toggle between edit and preview modes to see your rendered markdown. Use the **"Preview"** button in the editor toolbar.

![Document preview mode](docs/screenshots/document-preview.png)

### Version History

Every save creates a new version automatically. You can:

1. View all versions in the **"Versions"** tab
2. See who made changes and when
3. View a diff between any two versions
4. Restore an old version if needed

![Version history with diff](docs/screenshots/version-history.png)

### Commenting on Documents

Collaborate by adding comments to documents:

1. Select text in the document
2. Click **"Add Comment"** in the selection popup
3. Write your comment
4. Team members with access will see your comment highlighted

> **Note:** Text-selection comments are stored by character offset, so formatting changes may shift comment positions.

![Document comments](docs/screenshots/document-comments.png)

### Auto-Save

Documents auto-save every 30 seconds while you're editing. You'll see a **"Saved"** indicator in the bottom-right corner.

---

## Project Sharing

Work with your team by sharing projects. GaoPulse supports role-based access control.

### Inviting Team Members

1. Open your project settings
2. Navigate to the **"Members"** tab
3. Click **"Invite Member"**
4. Enter their email address
5. Choose a role (see below)
6. Click **"Send Invite"**

![Invite member form](docs/screenshots/invite-member.png)

> **Note:** Email invitations are not yet implemented in the UI. For now, members must be added manually in the database.

### Understanding Roles

GaoPulse has three permission levels:

| Role | Permissions |
|------|-------------|
| **Owner** 👑 | Full control: delete project, manage members, all editor permissions |
| **Editor** ✏️ | Add repositories, sync data, create/edit documents, comment on everything |
| **Viewer** 👀 | Read-only: view issues, PRs, documents, and comments |

### Managing Members

Project owners can:
- View all project members
- Change member roles
- Remove members from the project

Navigate to **Project Settings → Members** to manage your team.

![Members list](docs/screenshots/members-list.png)

### Access Control

All data is protected by Row-Level Security (RLS) policies:

- You can only see projects you own or are a member of
- Repository tokens are encrypted and never exposed in responses
- Comments are only visible to users with repository access

---

## Control Panel Overview

The Control Panel (Orchestration Dashboard) gives you a bird's-eye view of AI agent activity in your projects.

### Accessing the Control Panel

Click **"Orchestration"** in the main navigation menu. You'll see:

- **Dashboard** — Overview of all agent activity
- **Tasks** — Active and completed tasks
- **Metrics** — Performance metrics and statistics
- **Cost** — Token usage and cost tracking
- **Events** — Real-time event stream
- **Settings** — Configuration and preferences

![Control panel dashboard](docs/screenshots/control-panel-dashboard.png)

### Dashboard Overview

The dashboard provides at-a-glance insights:

- **Active Agents** — How many agents are currently running
- **Task Queue** — Pending tasks waiting to be processed
- **Recent Activity** — Latest agent actions and events
- **System Health** — Status indicators for all services

### Task Management

View and manage tasks in the **Tasks** tab:

- See task status (pending, running, completed, failed)
- Filter by project or repository
- View task details and logs
- Retry failed tasks

![Task list view](docs/screenshots/task-list.png)

### Metrics & Analytics

Track performance over time:

- **Sync Performance** — Average sync duration, success rate
- **API Usage** — Requests per hour, rate limit consumption
- **Cache Hit Rate** — How often cached data is used vs fresh API calls

![Metrics dashboard](docs/screenshots/metrics-dashboard.png)

### Cost Tracking

Monitor your API token usage and estimated costs:

- **GitHub API Costs** — Track requests against your quota
- **GitCode API Costs** — Monitor rate limit consumption
- **Trends** — Daily and monthly usage charts

![Cost dashboard](docs/screenshots/cost-dashboard.png)

---

## Tips & Best Practices

### Sync Optimization

✅ **Do:**
- Let cache-first loading work — cached data is usually good enough
- Sync manually only when you need the latest data
- Use rate limit indicators to avoid hitting quotas

❌ **Don't:**
- Spam the "Sync All" button — throttling will block you anyway
- Sync when rate limits are low — wait for the reset time

### Token Management

✅ **Do:**
- Use tokens with minimum required permissions (`repo` scope)
- Rotate tokens periodically for security
- Validate tokens before adding repositories

❌ **Don't:**
- Share tokens between users — each person should use their own
- Commit tokens to your repository (GaoPulse encrypts them, but still)

### Document Best Practices

✅ **Do:**
- Write clear, descriptive titles for searchability
- Use markdown formatting for readability
- Check version history before making major edits
- Comment on specific sections for clarity

❌ **Don't:**
- Paste huge code blocks (link to repository files instead)
- Edit documents simultaneously with teammates (conflict detection is basic)

### Project Organization

✅ **Do:**
- Create separate projects for unrelated efforts
- Use descriptive project names
- Invite only team members who need access

❌ **Don't:**
- Put all repositories in one giant project
- Give editor access to everyone (use viewer for read-only users)

---

## Troubleshooting

### "Token Validation Failed"

**Possible causes:**
- Token doesn't have access to the repository
- Token has expired or been revoked
- Wrong token type (GitHub classic vs fine-grained)

**Solutions:**
1. Verify the token has `repo` scope (GitHub) or `api` scope (GitCode)
2. Check that the repository URL is correct
3. Generate a new token if the old one expired

---

### "Rate Limit Exceeded"

**Possible causes:**
- Too many sync requests in a short time
- Other apps using the same token are consuming quota

**Solutions:**
1. Wait for the rate limit to reset (shown in the UI)
2. Use cache-first loading instead of forcing syncs
3. Consider using a different token with higher limits (GitHub Pro)

---

### "Sync Failed"

**Possible causes:**
- Network connectivity issues
- Provider API is down
- Token permissions changed

**Solutions:**
1. Check the error message in the sync job details
2. Retry the sync after a few minutes
3. Re-validate the repository token

---

### "Document Changes Not Saving"

**Possible causes:**
- Network connectivity issues
- Your role is Viewer (read-only)
- Auto-save failed silently

**Solutions:**
1. Check your internet connection
2. Verify you have Editor or Owner role
3. Manually click "Save" to force a save
4. Copy your text to a safe place and refresh the page

---

### "Can't See Project or Repository"

**Possible causes:**
- You're not a member of the project
- Project owner hasn't granted you access
- RLS policies are filtering you out

**Solutions:**
1. Ask the project owner to invite you
2. Verify your role has the required permissions
3. Log out and log back in to refresh your session

---

## Getting Help

If you're still stuck:

1. Check the [GitHub repository](https://github.com/vhaibl/gaopulse) for known issues
2. Open a new issue with:
   - Description of the problem
   - Steps to reproduce
   - Browser and OS version
   - Screenshots if applicable

---

## What's Next?

Now that you're familiar with GaoPulse, explore these advanced features:

- **Full-Text Search** — Search issues and PRs by title or body text
- **Linked Issues** — See which PRs fix which issues automatically
- **Real-Time Updates** — UI updates as sync completes (no refresh needed)
- **Dark Mode** — Toggle between light and dark themes (coming soon!)

Happy collaborating! 🚀
