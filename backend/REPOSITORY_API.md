# Repository CRUD API Documentation

## Overview
This document describes the Repository CRUD API endpoints for managing Git repositories in projects.

## Authentication
All endpoints require authentication using Bearer token in the Authorization header:
```
Authorization: Bearer <access_token>
```

## Endpoints

### 1. Create Repository
**POST** `/api/repositories`

Creates a new repository in a project with encrypted token storage.

#### Request Body
```json
{
  "project_id": "uuid",
  "provider": "github" | "gitcode",
  "url": "https://github.com/owner/repo",
  "display_name": "My Repository",
  "token": "ghp_your_access_token_here",
  "owner_name": "owner",
  "repo_name": "repo",
  "description": "Optional description"
}
```

#### Validation Rules
- `project_id`: Must be a valid UUID
- `provider`: Must be either "github" or "gitcode"
- `url`: Must be a valid URL
- `display_name`: Required, 1-255 characters
- `token`: Required, will be encrypted before storage
- `owner_name`: Required, 1-255 characters
- `repo_name`: Required, 1-255 characters
- `description`: Optional

#### Success Response (201 Created)
```json
{
  "message": "Repository created successfully",
  "repository": {
    "id": "uuid",
    "project_id": "uuid",
    "provider": "github",
    "url": "https://github.com/owner/repo",
    "display_name": "My Repository",
    "owner_name": "owner",
    "repo_name": "repo",
    "description": "Optional description",
    "is_validated": false,
    "created_at": "2026-07-06T12:00:00.000Z",
    "updated_at": "2026-07-06T12:00:00.000Z"
  }
}
```

#### Error Responses

**401 Unauthorized**
```json
{
  "error": "Unauthorized",
  "message": "User authentication required"
}
```

**403 Forbidden**
```json
{
  "error": "Forbidden",
  "message": "You do not have permission to add repositories to this project"
}
```

**404 Not Found**
```json
{
  "error": "Not found",
  "message": "Project not found"
}
```

**409 Conflict**
```json
{
  "error": "Conflict",
  "message": "A repository with this URL already exists in the project"
}
```

**400 Bad Request** (Validation Error)
```json
{
  "error": "Validation failed",
  "details": [
    {
      "field": "token",
      "message": "Access token is required"
    }
  ]
}
```

---

### 2. List Repositories
**GET** `/api/projects/:projectId/repositories`

Retrieves all repositories for a specific project.

#### URL Parameters
- `projectId`: UUID of the project

#### Success Response (200 OK)
```json
{
  "repositories": [
    {
      "id": "uuid",
      "project_id": "uuid",
      "provider": "github",
      "url": "https://github.com/owner/repo",
      "display_name": "My Repository",
      "owner_name": "owner",
      "repo_name": "repo",
      "description": "Optional description",
      "is_validated": true,
      "last_sync_at": "2026-07-06T12:00:00.000Z",
      "created_at": "2026-07-06T11:00:00.000Z",
      "updated_at": "2026-07-06T12:00:00.000Z"
    }
  ],
  "count": 1
}
```

**Note:** The encrypted token is NOT returned in the response for security reasons.

#### Error Responses

**401 Unauthorized**
```json
{
  "error": "Unauthorized",
  "message": "User authentication required"
}
```

**403 Forbidden**
```json
{
  "error": "Forbidden",
  "message": "You do not have permission to view this project"
}
```

**404 Not Found**
```json
{
  "error": "Not found",
  "message": "Project not found"
}
```

---

### 3. Delete Repository
**DELETE** `/api/repositories/:id`

Deletes a repository and all its associated data.

#### URL Parameters
- `id`: UUID of the repository to delete

#### Success Response (200 OK)
```json
{
  "message": "Repository deleted successfully",
  "repository_id": "uuid"
}
```

#### Error Responses

**401 Unauthorized**
```json
{
  "error": "Unauthorized",
  "message": "User authentication required"
}
```

**403 Forbidden**
```json
{
  "error": "Forbidden",
  "message": "You do not have permission to delete this repository"
}
```

**404 Not Found**
```json
{
  "error": "Not found",
  "message": "Repository not found"
}
```

---

## Token Encryption

### Security Features
- All repository access tokens are encrypted using **AES-256-CBC** encryption
- Each encryption uses a unique initialization vector (IV) for enhanced security
- Tokens are stored in format: `iv:encryptedData`
- The encryption key must be exactly 32 characters and set in the `ENCRYPTION_KEY` environment variable

### Encryption Implementation
The encryption utility provides two functions:

```typescript
encryptToken(token: string): string
decryptToken(encryptedToken: string): string
```

### Environment Configuration
Add to your `.env` file:
```env
ENCRYPTION_KEY=your_32_character_encryption_key_here
```

**Important:** The encryption key must be:
- Exactly 32 characters long
- Kept secret and secure
- Never committed to version control
- Backed up securely

---

## Examples

### Example 1: Create a GitHub Repository
```bash
curl -X POST http://localhost:3001/api/repositories \
  -H "Content-Type: application/json" \
  -H "Authorization: Bearer YOUR_ACCESS_TOKEN" \
  -d '{
    "project_id": "123e4567-e89b-12d3-a456-426614174000",
    "provider": "github",
    "url": "https://github.com/myorg/myrepo",
    "display_name": "My GitHub Repo",
    "token": "ghp_1234567890abcdefghijklmnopqrstuvwxyz",
    "owner_name": "myorg",
    "repo_name": "myrepo",
    "description": "Main application repository"
  }'
```

### Example 2: List All Repositories for a Project
```bash
curl -X GET http://localhost:3001/api/projects/123e4567-e89b-12d3-a456-426614174000/repositories \
  -H "Authorization: Bearer YOUR_ACCESS_TOKEN"
```

### Example 3: Delete a Repository
```bash
curl -X DELETE http://localhost:3001/api/repositories/987fcdeb-51a2-43f8-b123-123456789abc \
  -H "Authorization: Bearer YOUR_ACCESS_TOKEN"
```

---

## Database Schema

### repositories table
```sql
CREATE TABLE repositories (
  id UUID PRIMARY KEY,
  project_id UUID REFERENCES projects(id) ON DELETE CASCADE,
  provider VARCHAR(50) NOT NULL,
  url TEXT NOT NULL,
  display_name VARCHAR(255) NOT NULL,
  token_encrypted TEXT NOT NULL,
  owner_name VARCHAR(255) NOT NULL,
  repo_name VARCHAR(255) NOT NULL,
  description TEXT,
  is_validated BOOLEAN DEFAULT FALSE,
  last_sync_at TIMESTAMP,
  created_at TIMESTAMP DEFAULT NOW(),
  updated_at TIMESTAMP DEFAULT NOW(),
  UNIQUE(project_id, url)
);
```

---

## Security Considerations

1. **Token Encryption**: All tokens are encrypted at rest using AES-256-CBC
2. **Token Transmission**: Tokens should only be sent over HTTPS
3. **Token Exposure**: Encrypted tokens are never returned in API responses
4. **Access Control**: Users can only manage repositories in projects they own
5. **Validation**: Input validation prevents injection attacks
6. **Authentication**: All endpoints require valid JWT authentication

---

## Error Handling

All errors follow a consistent format:
```json
{
  "error": "Error Type",
  "message": "Human-readable error message"
}
```

Validation errors include additional detail:
```json
{
  "error": "Validation failed",
  "details": [
    {
      "field": "field_name",
      "message": "Specific validation error"
    }
  ]
}
```

---

## Testing

Run the encryption tests:
```bash
npm test -- encryption.test.ts
```

The test suite covers:
- Token encryption/decryption
- Different token formats (GitHub, GitCode)
- Error handling (missing key, invalid format)
- Security (tampered data detection)
