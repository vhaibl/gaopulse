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

// Mock user configuration
const MOCK_USER_CONFIG = [
  { email: 'testuser1@gaopulse.local', username: 'testuser1' },
  { email: 'testuser2@gaopulse.local', username: 'testuser2' },
  { email: 'testuser3@gaopulse.local', username: 'testuser3' },
  { email: 'testuser4@gaopulse.local', username: 'testuser4' },
  { email: 'testuser5@gaopulse.local', username: 'testuser5' }
];

// Will be populated with actual user IDs
const MOCK_USERS: Record<string, string> = {};

interface TextSelection {
  start_offset: number;
  end_offset: number;
  selected_text: string;
  version_number: number;
}

interface TestComment {
  document_id: string;
  version_id: string;
  user_id: string;
  content: string;
  text_selection?: TextSelection;
  created_at: string;
}

async function ensureMockUsers(): Promise<void> {
  console.log('👥 Ensuring mock users exist...\n');

  for (const config of MOCK_USER_CONFIG) {
    // Check if user already exists
    const { data: existingAuthUsers } = await supabase.auth.admin.listUsers();
    const existingUser = existingAuthUsers?.users?.find(u => u.email === config.email);

    if (existingUser) {
      console.log(`  ✓ User exists: ${config.email} (ID: ${existingUser.id})`);
      MOCK_USERS[config.username] = existingUser.id;
    } else {
      // Create new user
      const { data: authUser, error: authError } = await supabase.auth.admin.createUser({
        email: config.email,
        password: 'testpass123',
        email_confirm: true,
        user_metadata: {
          username: config.username,
          is_test_user: true
        }
      });

      if (authError || !authUser.user) {
        throw new Error(`Failed to create user ${config.email}: ${authError?.message}`);
      }

      console.log(`  ✓ Created user: ${config.email} (ID: ${authUser.user.id})`);
      MOCK_USERS[config.username] = authUser.user.id;
    }
  }

  console.log(`\n✓ All ${Object.keys(MOCK_USERS).length} mock users ready\n`);
}

async function cleanTestComments(): Promise<void> {
  console.log('🧹 Cleaning existing test comments...');

  // First ensure we have the user IDs
  await ensureMockUsers();

  // Delete comments from mock users
  const mockUserIds = Object.values(MOCK_USERS);

  const { error } = await supabase
    .from('document_comments')
    .delete()
    .in('user_id', mockUserIds);

  if (error) {
    throw new Error(`Failed to clean test comments: ${error.message}`);
  }

  console.log('✓ Cleaned test comments');
}

async function createTestComments(): Promise<void> {
  console.log('🚀 Starting test comments creation...\n');

  try {
    // 0. Ensure mock users exist
    await ensureMockUsers();

    // 1. Find first available document
    console.log('📄 Finding first available document...');
    const { data: documents, error: docError } = await supabase
      .from('documents')
      .select('id, title, project_id')
      .limit(1)
      .single();

    if (docError || !documents) {
      throw new Error('No documents found. Run seed-documents script first: npm run seed:documents');
    }

    console.log(`✓ Found document: "${documents.title}" (ID: ${documents.id})\n`);

    // 2. Get latest version
    console.log('📝 Fetching latest version...');
    const { data: version, error: versionError } = await supabase
      .from('document_versions')
      .select('id, version_number, content')
      .eq('document_id', documents.id)
      .order('version_number', { ascending: false })
      .limit(1)
      .single();

    if (versionError || !version) {
      throw new Error('No version found for document');
    }

    console.log(`✓ Latest version: v${version.version_number} (ID: ${version.id})`);
    console.log(`  Content length: ${version.content.length} characters\n`);

    // 3. Extract text selections from content
    const content = version.content;
    const selections = [
      {
        start: 0,
        end: Math.min(50, content.length),
        user: 'testuser1',
        comment: 'This opening paragraph needs clarification on the scope.'
      },
      {
        start: 40,
        end: Math.min(90, content.length),
        user: 'testuser2',
        comment: 'I think we should elaborate more here.'
      },
      {
        start: 80,
        end: Math.min(130, content.length),
        user: 'testuser3',
        comment: 'Great point! Can we add an example?'
      },
      {
        start: 200,
        end: Math.min(250, content.length),
        user: 'testuser4',
        comment: 'This section looks good. No changes needed.'
      },
      {
        start: 0,
        end: Math.min(100, content.length),
        user: 'testuser5',
        comment: 'Overall this introduction is solid, but could use more context.'
      }
    ];

    // Validate all selections are within content bounds
    for (const sel of selections) {
      if (sel.end > content.length) {
        throw new Error(`Selection end (${sel.end}) exceeds content length (${content.length})`);
      }
    }

    // 4. Create test comments with staggered timestamps
    console.log('💬 Creating test comments with overlapping selections...\n');
    const now = new Date();
    const comments: TestComment[] = [];

    selections.forEach((sel, index) => {
      const selectedText = content.substring(sel.start, sel.end);
      const createdAt = new Date(now.getTime() - (selections.length - index) * 60000); // Stagger by 1 minute

      comments.push({
        document_id: documents.id,
        version_id: version.id,
        user_id: MOCK_USERS[sel.user as keyof typeof MOCK_USERS],
        content: sel.comment,
        text_selection: {
          start_offset: sel.start,
          end_offset: sel.end,
          selected_text: selectedText,
          version_number: version.version_number
        },
        created_at: createdAt.toISOString()
      });

      console.log(`  ✓ User ${index + 1} (${sel.user}):`);
      console.log(`    Range: [${sel.start}-${sel.end}] (${sel.end - sel.start} chars)`);
      console.log(`    Selected: "${selectedText.substring(0, 40)}${selectedText.length > 40 ? '...' : ''}"`);
      console.log(`    Comment: "${sel.comment}"`);
      console.log(`    Created: ${createdAt.toISOString()}\n`);
    });

    // 5. Insert comments
    console.log('💾 Inserting comments into database...');
    const { data: createdComments, error: commentsError } = await supabase
      .from('document_comments')
      .insert(comments)
      .select();

    if (commentsError || !createdComments) {
      throw new Error(`Failed to create comments: ${commentsError?.message}`);
    }

    console.log(`✓ Successfully created ${createdComments.length} test comments\n`);

    // 6. Display overlap analysis
    console.log('📊 Overlap Analysis:\n');
    console.log('Comment overlaps:');
    console.log('  - User 1 [0-50] overlaps with User 2 [40-90] (overlap: 40-50)');
    console.log('  - User 2 [40-90] overlaps with User 3 [80-130] (overlap: 80-90)');
    console.log('  - User 5 [0-100] overlaps with Users 1, 2, and 3');
    console.log('  - User 4 [200-250] is independent (no overlaps)\n');

    // Summary
    console.log('='.repeat(60));
    console.log('✅ Test comments created successfully!');
    console.log('='.repeat(60));
    console.log('\nSummary:');
    console.log(`  - Document: ${documents.title}`);
    console.log(`  - Version: v${version.version_number}`);
    console.log(`  - Comments: ${createdComments.length}`);
    console.log(`  - Mock Users: ${Object.keys(MOCK_USERS).length}`);
    console.log('\nMock User IDs:');
    Object.entries(MOCK_USERS).forEach(([key, id]) => {
      console.log(`  - ${key}: ${id}`);
    });
    console.log('\nTo clean up test comments:');
    console.log('  npm run create-test-comments -- --clean');
    console.log('='.repeat(60));

  } catch (error) {
    console.error('\n❌ Test comments creation failed:', error);
    throw error;
  }
}

async function main(): Promise<void> {
  const args = process.argv.slice(2);
  const shouldClean = args.includes('--clean');

  if (shouldClean) {
    await cleanTestComments();
    console.log('\n✅ Cleanup completed successfully!');
  } else {
    await createTestComments();
  }
}

// Run if executed directly
if (require.main === module) {
  main()
    .then(() => {
      console.log('\n✨ Script finished.');
      process.exit(0);
    })
    .catch((error) => {
      console.error('\n💥 Script failed:', error);
      process.exit(1);
    });
}

export default createTestComments;
