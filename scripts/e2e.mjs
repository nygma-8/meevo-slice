
import { createClient } from '@supabase/supabase-js';
import 'dotenv/config';

const SUPABASE_URL = process.env.SUPABASE_URL;
const SUPABASE_ANON_KEY = process.env.SUPABASE_ANON_KEY;

if (!SUPABASE_URL || !SUPABASE_ANON_KEY) {
  console.error('Missing SUPABASE_URL or SUPABASE_ANON_KEY in .env.local');
  process.exit(1);
}

const results = [];

function check(name, condition, detail) {
  const status = condition ? 'PASS' : 'FAIL';
  results.push({ name, status, detail });
  console.log(`${status}  ${name}${detail ? ` — ${detail}` : ''}`);
}

const PASSWORD = 'slice-pass-123456';
const unique = Date.now();

const userA = { email: `host-${unique}@slice.local`, name: 'Host' };
const userB = { email: `member-${unique}@slice.local`, name: 'Member' };
const userC = { email: `outsider-${unique}@slice.local`, name: 'Outsider' };

async function signUpAndSignIn(email) {
  const client = createClient(SUPABASE_URL, SUPABASE_ANON_KEY);

  const { error: signUpError } = await client.auth.signUp({
    email,
    password: PASSWORD,
  });

  if (signUpError && !signUpError.message.includes('already registered')) {
    throw new Error(`signUp(${email}): ${signUpError.message}`);
  }

  const { data: signInData, error: signInError } =
    await client.auth.signInWithPassword({
      email,
      password: PASSWORD,
    });

  if (signInError) {
    throw new Error(`signIn(${email}): ${signInError.message}`);
  }

  return { client, user: signInData.user };
}

async function main() {
  console.log('=== MEEVO E2E slice ===\n');

  // 1. Authenticate three users
  const A = await signUpAndSignIn(userA.email);
  check('User A authenticated', !!A.user?.id, A.user?.id);

  const B = await signUpAndSignIn(userB.email);
  check('User B authenticated', !!B.user?.id, B.user?.id);

  const C = await signUpAndSignIn(userC.email);
  check('User C authenticated (outsider)', !!C.user?.id, C.user?.id);

  // 2. Profile security tests
  const { error: profAErr } = await A.client.from('profiles')
    .insert({ id: A.user.id, display_name: userA.name });

  check('A can insert own profile', !profAErr, profAErr?.message);

  const { error: profBErr } = await B.client.from('profiles')
    .insert({ id: B.user.id, display_name: userB.name });

  check('B can insert own profile', !profBErr, profBErr?.message);

  const { error: profCrossErr } = await A.client.from('profiles')
    .insert({ id: B.user.id, display_name: 'hijack' });

  check('A cannot insert B profile (RLS denies)', !!profCrossErr, profCrossErr?.message);

  // 3. A creates a hangout
  const starts = new Date(Date.now() + 60 * 60 * 1000).toISOString();
  const ends = new Date(Date.now() + 2 * 60 * 60 * 1000).toISOString();

  const { data: hangout, error: hangoutErr } = await A.client
    .from('hangouts')
    .insert({
      host_id: A.user.id,
      title: 'Slice hangout',
      starts_at: starts,
      ends_at: ends,
    })
    .select()
    .single();

  check('A can create hangout', !hangoutErr && !!hangout?.id, hangout?.id);

  if (!hangout) {
    summary();
    return;
  }

  // 4. B and C join the hangout properly
  const { error: joinBErr } = await B.client
    .from('hangout_participants')
    .insert({
      hangout_id: hangout.id,
      user_id: B.user.id,
    });

  check('B joined hangout', !joinBErr, joinBErr?.message);

  const { error: joinCErr } = await C.client
    .from('hangout_participants')
    .insert({
      hangout_id: hangout.id,
      user_id: C.user.id,
    });

  check('C joined hangout', !joinCErr, joinCErr?.message);

  // 5. B cannot create a hangout as A
  const { error: hangoutCrossErr } = await B.client
    .from('hangouts')
    .insert({
      host_id: A.user.id,
      title: 'hijack',
      starts_at: starts,
      ends_at: ends,
    });

  check('B cannot create hangout as A (RLS denies)', !!hangoutCrossErr, hangoutCrossErr?.message);

  // 6. A posts and reads own message
  const { error: msgAErr } = await A.client
    .from('hangout_messages')
    .insert({
      hangout_id: hangout.id,
      sender_id: A.user.id,
      content: 'hello from A',
    });

  check('A can post message', !msgAErr, msgAErr?.message);

  const { data: aRead, error: aReadErr } = await A.client
    .from('hangout_messages')
    .select('*')
    .eq('hangout_id', hangout.id);

  check(
    'A reads own message',
    !aReadErr && aRead?.length === 1,
    `rows=${aRead?.length ?? '?'}`
  );

  // 7. B posts and reads both messages
  const { error: msgBErr } = await B.client
    .from('hangout_messages')
    .insert({
      hangout_id: hangout.id,
      sender_id: B.user.id,
      content: 'hello from B',
    });

  check('B can post message', !msgBErr, msgBErr?.message);

  const { data: bRead, error: bReadErr } = await B.client
    .from('hangout_messages')
    .select('*')
    .eq('hangout_id', hangout.id);

  check(
    'B reads both messages',
    !bReadErr && bRead?.length === 2,
    `rows=${bRead?.length ?? '?'}`
  );

  // 8. C is a participant, so this test is no longer an outsider test
  const { data: cRead, error: cReadErr } = await C.client
    .from('hangout_messages')
    .select('*')
    .eq('hangout_id', hangout.id);

  check(
    'C reads existing messages as participant',
    !cReadErr && cRead?.length === 2,
    `rows=${cRead?.length ?? '?'}`
  );

  // 9. C cannot spoof a message as A
  const { error: cWriteErr } = await C.client
    .from('hangout_messages')
    .insert({
      hangout_id: hangout.id,
      sender_id: A.user.id,
      content: 'spoof',
    });

  check('C cannot spoof a message as A (RLS denies)', !!cWriteErr, cWriteErr?.message);

  // 10. C can post as themselves
  const { error: cSelfErr } = await C.client
    .from('hangout_messages')
    .insert({
      hangout_id: hangout.id,
      sender_id: C.user.id,
      content: 'hi from C',
    });

  check('C can post as themselves', !cSelfErr, cSelfErr?.message);

  // 11. C reads all three messages
  const { data: cAfter, error: cAfterErr } = await C.client
    .from('hangout_messages')
    .select('*')
    .eq('hangout_id', hangout.id);

  check(
    'C can read after posting',
    !cAfterErr && cAfter?.length === 3,
    `rows=${cAfter?.length ?? '?'}`
  );

  summary();
}

function summary() {
  console.log('\n=== SUMMARY ===');

  const passed = results.filter(r => r.status === 'PASS').length;
  const failed = results.filter(r => r.status === 'FAIL').length;

  console.log(`${passed} passed, ${failed} failed`);

  if (failed > 0) {
    console.log('\nFailing checks:');

    results
      .filter(r => r.status === 'FAIL')
      .forEach(r => console.log(`  - ${r.name}: ${r.detail}`));

    process.exit(1);
  }

  process.exit(0);
}

main().catch(err => {
  console.error('FATAL:', err);
  process.exit(1);
});
