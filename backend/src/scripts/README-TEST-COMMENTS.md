# Test Comments Script

Script for creating test document comments with overlapping text selections.

## Purpose

This script generates realistic test data for the document commenting system, specifically designed to test:
- Overlapping text selections
- Multiple users commenting on the same region
- Color assignment for overlapping comments
- Comment timestamp ordering

## Usage

### Create Test Comments

```bash
npm run create-test-comments
```

This will:
1. Create 5 mock test users (if they don't exist)
2. Find the first available document
3. Create 5 test comments with overlapping text selections
4. Display overlap analysis

### Clean Up Test Comments

```bash
npm run create-test-comments -- --clean
```

This will delete all test comments from the mock users.

## Test Data Structure

### Mock Users

The script creates 5 test users:
- `testuser1@gaopulse.local`
- `testuser2@gaopulse.local`
- `testuser3@gaopulse.local`
- `testuser4@gaopulse.local`
- `testuser5@gaopulse.local`

Password: `testpass123`

**Note:** These users are marked with `is_test_user: true` in metadata.

### Comment Overlaps

The script creates the following text selection overlaps:

```
Document Text: [0................................................................792]

User 1:        [0----50]
User 2:               [40----90]
User 3:                      [80----130]
User 4:                                                      [200----250]
User 5:        [0--------------100]

Overlaps:
- User 1 [0-50] ∩ User 2 [40-90] = [40-50]
- User 2 [40-90] ∩ User 3 [80-130] = [80-90]
- User 5 [0-100] ∩ User 1 [0-50] = [0-50]
- User 5 [0-100] ∩ User 2 [40-90] = [40-90]
- User 5 [0-100] ∩ User 3 [80-130] = [80-100]
- User 4 [200-250] - no overlaps (independent region)
```

### Timestamp Staggering

Comments are created with 1-minute intervals to ensure proper color assignment:
- User 1: `created_at = now - 5 minutes`
- User 2: `created_at = now - 4 minutes`
- User 3: `created_at = now - 3 minutes`
- User 4: `created_at = now - 2 minutes`
- User 5: `created_at = now - 1 minute`

## Test Scenarios

This data structure tests:

1. **Simple Overlap** (User 1 & 2)
   - Two users with partial overlap
   - Should display with different background colors

2. **Chain Overlap** (User 1 → 2 → 3)
   - Sequential overlaps creating a chain
   - Tests color assignment for multiple overlaps

3. **Multiple Overlaps** (User 5 with 1, 2, 3)
   - One comment overlapping with multiple others
   - Tests complex overlap rendering

4. **Independent Region** (User 4)
   - Comment with no overlaps
   - Control case for single-user highlighting

5. **Full Coverage** (User 5)
   - Longer selection covering multiple other comments
   - Tests nested highlighting

## Database Schema

Comments are inserted into `document_comments` table with structure:

```typescript
{
  document_id: string;        // UUID of document
  version_id: string;         // UUID of document version
  user_id: string;            // UUID of user (mock user)
  content: string;            // Comment text
  text_selection: {           // Selection data
    start_offset: number;     // Character offset from start
    end_offset: number;       // Character offset from start
    selected_text: string;    // Actual text selected
    version_number: number;   // Document version number
  };
  created_at: string;         // ISO timestamp
}
```

## Prerequisites

Before running this script:

1. **Database must be seeded:**
   ```bash
   npm run seed:documents
   ```
   This creates the documents that comments will be attached to.

2. **Supabase must be running:**
   - Local: `supabase start`
   - Or configured with remote instance

3. **Environment variables must be set:**
   - `SUPABASE_URL`
   - `SUPABASE_SERVICE_KEY`

## Implementation Details

### User Creation

- Uses Supabase Auth Admin API to create users
- Checks for existing users before creating
- Marks users with `is_test_user: true` metadata
- Email confirmation is auto-enabled

### Text Selection Extraction

- Validates all selections are within document content bounds
- Uses `content.substring(start, end)` to extract actual text
- Stores both offsets and selected text for robustness

### Error Handling

- Throws error if no documents exist (run `seed:documents` first)
- Validates content length before creating selections
- Checks foreign key constraints (user_id must exist in users table)

## Expected Output

```
🚀 Starting test comments creation...

👥 Ensuring mock users exist...
  ✓ Created user: testuser1@gaopulse.local (ID: xxx)
  ✓ Created user: testuser2@gaopulse.local (ID: xxx)
  ...

📄 Finding first available document...
✓ Found document: "Project Architecture Overview"

📝 Fetching latest version...
✓ Latest version: v2 (792 characters)

💬 Creating test comments with overlapping selections...
  ✓ User 1 (testuser1): [0-50]
  ✓ User 2 (testuser2): [40-90]
  ...

💾 Inserting comments into database...
✓ Successfully created 5 test comments

📊 Overlap Analysis:
  - User 1 [0-50] overlaps with User 2 [40-90]
  - User 2 [40-90] overlaps with User 3 [80-130]
  ...

✅ Test comments created successfully!
```

## Cleanup

The `--clean` flag:
1. Finds all mock test users
2. Deletes all comments where `user_id` matches mock users
3. Does NOT delete the users themselves (they're reused on next run)

## Integration with Frontend

These test comments can be used to verify:
- Comment highlighting in document view
- Overlap color assignment algorithm
- Comment tooltip positioning
- Thread display for overlapping comments
- Comment filtering and sorting

## Troubleshooting

**Error: No documents found**
- Run `npm run seed:documents` first

**Error: Foreign key constraint violation**
- Mock users were not created successfully
- Check Supabase Auth is running and accessible

**Error: Selection exceeds content length**
- Document content is shorter than expected
- Check the seeded document has sufficient content

## Future Enhancements

Possible additions:
- Custom offset ranges via CLI arguments
- More complex overlap patterns
- Thread replies (nested comments)
- Different document versions
- Configurable number of test users
