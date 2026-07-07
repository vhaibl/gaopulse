import { createClient } from '@supabase/supabase-js';
import dotenv from 'dotenv';
import path from 'path';

// Load .env from project root
dotenv.config({ path: path.resolve(__dirname, '../../../.env') });

const supabaseUrl = process.env.SUPABASE_URL;
const supabaseServiceKey = process.env.SUPABASE_SERVICE_KEY;

if (!supabaseUrl || !supabaseServiceKey) {
  throw new Error('Missing Supabase credentials');
}

const supabase = createClient(supabaseUrl, supabaseServiceKey, {
  auth: { autoRefreshToken: false, persistSession: false }
});

async function seedDocuments(): Promise<void> {
  console.log('Starting documents seed...');

  try {
    // 1. Get demo user
    const { data: demoUser } = await supabase
      .from('users')
      .select('id')
      .eq('email', 'demo@gaopulse.com')
      .single();

    if (!demoUser) {
      throw new Error('Demo user not found. Run main seed first: npm run seed');
    }

    const userId = demoUser.id;

    // 2. Get demo projects
    const { data: projects } = await supabase
      .from('projects')
      .select('id, name')
      .eq('owner_id', userId)
      .order('created_at')
      .limit(2);

    if (!projects || projects.length < 2) {
      throw new Error('Demo projects not found. Run main seed first: npm run seed');
    }

    const demoProject = projects[0];
    const firstProject = projects[1];

    // 3. Create documents
    console.log('\\nCreating sample documents...');
    const now = new Date();
    const weekAgo = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000);
    const monthAgo = new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000);

    const documents = [
      {
        project_id: demoProject.id,
        title: 'Project Architecture Overview',
        slug: 'project-architecture-overview',
        created_by: userId
      },
      {
        project_id: demoProject.id,
        title: 'API Design Guidelines',
        slug: 'api-design-guidelines',
        created_by: userId
      },
      {
        project_id: demoProject.id,
        title: 'Team Meeting Notes - Sprint Planning',
        slug: 'team-meeting-notes-sprint-planning',
        created_by: userId
      },
      {
        project_id: firstProject.id,
        title: 'Getting Started Guide',
        slug: 'getting-started-guide',
        created_by: userId
      }
    ];

    const { data: createdDocs, error: docsError } = await supabase
      .from('documents')
      .insert(documents)
      .select();

    if (docsError || !createdDocs) {
      throw new Error(`Failed to create documents: ${docsError?.message}`);
    }

    for (const doc of createdDocs) {
      console.log(`✓ Created document: ${doc.title}`);
    }

    const [architectureDoc, apiDoc, meetingDoc, guideDoc] = createdDocs;

    // 4. Create document versions
    console.log('\\nCreating document versions...');

    const versions = [
      // Architecture doc - v1 (initial)
      {
        document_id: architectureDoc.id,
        version_number: 1,
        content: `# Project Architecture Overview

## Introduction

This document outlines the high-level architecture of the GaoPulse Demo App.

## System Components

### Frontend Layer
- React 19 + Next.js 16
- State Management: React Query + Zustand
- Tailwind CSS with design system

### Backend Layer
- Node.js + Express + TypeScript
- PostgreSQL (Supabase)
- JWT authentication

### Infrastructure
- Cloud-native deployment
- Automated CI/CD
- Comprehensive monitoring`,
        created_by: userId,
        created_at: monthAgo.toISOString()
      },
      // Architecture doc - v2 (added security)
      {
        document_id: architectureDoc.id,
        version_number: 2,
        content: `# Project Architecture Overview

## Introduction

This document outlines the high-level architecture of the GaoPulse Demo App.

## System Components

### Frontend Layer
- React 19 + Next.js 16
- State Management: React Query + Zustand
- Tailwind CSS with design system

### Backend Layer
- Node.js + Express + TypeScript
- PostgreSQL (Supabase)
- JWT authentication

### Infrastructure
- Cloud-native deployment
- Automated CI/CD
- Comprehensive monitoring

## Security

### Authentication & Authorization
- JWT tokens with 15-minute expiry
- Multi-factor authentication support planned

### Data Protection
- AES-256 encryption for sensitive data
- Rate limiting: 100 req/min per IP
- SQL injection prevention

### API Security
- CORS properly configured
- Input validation using Zod schemas`,
        created_by: userId,
        created_at: weekAgo.toISOString()
      },
      // API Guidelines doc
      {
        document_id: apiDoc.id,
        version_number: 1,
        content: `# API Design Guidelines

## RESTful Principles

### Resource Naming
- Use plural nouns: \`/api/users\`, \`/api/projects\`
- Hierarchical: \`/api/projects/:id/repositories\`

### HTTP Methods
- \`GET\` - Retrieve resources
- \`POST\` - Create resources
- \`PUT\` - Update resources
- \`DELETE\` - Remove resources

### Response Codes
- \`200 OK\` - Success
- \`201 Created\` - Resource created
- \`400 Bad Request\` - Invalid input
- \`401 Unauthorized\` - Auth required
- \`403 Forbidden\` - No permission
- \`404 Not Found\` - Resource missing
- \`500 Internal Error\` - Server error

## Request Format

All requests must include:
\`\`\`
Content-Type: application/json
Authorization: Bearer <jwt-token>
\`\`\``,
        created_by: userId,
        created_at: new Date(now.getTime() - 10 * 24 * 60 * 60 * 1000).toISOString()
      },
      // Meeting Notes
      {
        document_id: meetingDoc.id,
        version_number: 1,
        content: `# Team Meeting Notes - Sprint Planning

**Date:** ${weekAgo.toISOString().split('T')[0]}
**Attendees:** @demouser, @contributor1, @contributor2

## Sprint Goals

1. Authentication System - JWT-based auth
2. Memory Leak Fix - Resolve cache issues
3. API Documentation - Complete OpenAPI specs

## Discussion

### Authentication Implementation
- JWT with 15-minute access tokens
- Refresh tokens with 7-day expiry
- @demouser leading implementation

### Memory Leak
- @contributor1 will profile cache service
- Set up memory monitoring
- Target: Fix within first week

## Action Items

- [ ] @demouser: Create auth implementation PR by Wednesday
- [ ] @contributor1: Memory profiling report by Friday
- [ ] @contributor2: Set up Swagger UI`,
        created_by: userId,
        created_at: weekAgo.toISOString()
      },
      // Getting Started Guide
      {
        document_id: guideDoc.id,
        version_number: 1,
        content: `# Getting Started Guide

Welcome to your first project!

## Quick Start

### 1. Create Your First Repository

1. Click "Add Repository"
2. Enter repository URL
3. Provide access token
4. Validate and save

### 2. Understanding Issues

Issues are automatically synced:
- Open Issues - Active work
- Closed Issues - Completed
- Labels - Categories
- Assignees - Team members

### 3. Documents

Create collaborative markdown documents:
- Meeting notes
- Architecture decisions
- Technical specs
- Team guidelines

Happy collaborating! 🚀`,
        created_by: userId,
        created_at: new Date(now.getTime() - 5 * 24 * 60 * 60 * 1000).toISOString()
      }
    ];

    const { data: createdVersions, error: versionsError } = await supabase
      .from('document_versions')
      .insert(versions)
      .select();

    if (versionsError || !createdVersions) {
      throw new Error(`Failed to create versions: ${versionsError?.message}`);
    }

    console.log(`✓ Created ${createdVersions.length} document versions`);

    // 5. Create document comments
    console.log('\\nCreating document comments...');

    const architectureV2 = createdVersions.find(v =>
      v.document_id === architectureDoc.id && v.version_number === 2
    );
    const apiVersion = createdVersions.find(v => v.document_id === apiDoc.id);
    const meetingVersion = createdVersions.find(v => v.document_id === meetingDoc.id);

    const comments = [
      // Comment on security section
      {
        document_id: architectureDoc.id,
        version_id: architectureV2?.id,
        user_id: userId,
        content: 'Great addition! Should we also mention penetration testing schedule?',
        text_selection: {
          start_offset: 450,
          end_offset: 495,
          selected_text: 'Multi-factor authentication support planned',
          version_number: 2
        },
        created_at: new Date(now.getTime() - 3 * 24 * 60 * 60 * 1000).toISOString()
      },
      // General comment
      {
        document_id: architectureDoc.id,
        version_id: architectureV2?.id,
        user_id: userId,
        content: 'This looks comprehensive! Ready to share with the team.',
        created_at: new Date(now.getTime() - 2 * 24 * 60 * 60 * 1000).toISOString()
      },
      // Comment on API guidelines
      {
        document_id: apiDoc.id,
        version_id: apiVersion?.id,
        user_id: userId,
        content: 'Should we add examples for authentication header format?',
        text_selection: {
          start_offset: 550,
          end_offset: 610,
          selected_text: 'All requests must include:\n```\nContent-Type: application/json',
          version_number: 1
        },
        created_at: new Date(now.getTime() - 1 * 24 * 60 * 60 * 1000).toISOString()
      },
      // Comment on meeting notes
      {
        document_id: meetingDoc.id,
        version_id: meetingVersion?.id,
        user_id: userId,
        content: 'Update: Auth PR is ready for review!',
        text_selection: {
          start_offset: 580,
          end_offset: 645,
          selected_text: '@demouser: Create auth implementation PR by Wednesday',
          version_number: 1
        },
        created_at: new Date(now.getTime() - 12 * 60 * 60 * 1000).toISOString()
      }
    ];

    const { data: createdComments, error: commentsError } = await supabase
      .from('document_comments')
      .insert(comments)
      .select();

    if (commentsError || !createdComments) {
      throw new Error(`Failed to create comments: ${commentsError?.message}`);
    }

    console.log(`✓ Created ${createdComments.length} document comments`);

    // Summary
    console.log('\\n' + '='.repeat(60));
    console.log('✓ Documents seed completed successfully!');
    console.log('='.repeat(60));
    console.log('\\nDocuments Summary:');
    console.log(`  - Documents: ${createdDocs.length}`);
    console.log(`  - Versions: ${createdVersions.length}`);
    console.log(`  - Comments: ${createdComments.length}`);
    console.log('\\nFeatures demonstrated:');
    console.log('  ✓ Multiple document versions (architecture doc)');
    console.log('  ✓ Text selection comments with offsets');
    console.log('  ✓ General document comments');
    console.log('  ✓ Rich markdown content');
    console.log('  ✓ Meeting notes, API guidelines, architecture docs');
    console.log('='.repeat(60));

  } catch (error) {
    console.error('\\n❌ Documents seed failed:', error);
    throw error;
  }
}

// Run if executed directly
if (require.main === module) {
  seedDocuments()
    .then(() => {
      console.log('\\nDocuments seed finished.');
      process.exit(0);
    })
    .catch((error) => {
      console.error('\\nDocuments seed failed:', error);
      process.exit(1);
    });
}

export default seedDocuments;
