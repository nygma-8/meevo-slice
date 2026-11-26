
import { createClient } from '@supabase/supabase-js';
import 'dotenv/config';

const SUPABASE_URL = process.env.SUPABASE_URL;
const SUPABASE_ANON_KEY = process.env.SUPABASE_ANON_KEY;
const SERVICE_ROLE_KEY = process.env.SERVICE_ROLE_KEY;

if (!SUPABASE_URL || !SUPABASE_ANON_KEY || !SERVICE_ROLE_KEY) {
  console.error(
    'Missing SUPABASE_URL, SUPABASE_ANON_KEY, or SERVICE_ROLE_KEY in .env.local'
  );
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

async function signUpAndSignIn(role) {
  const email = `${role}-${unique}@slice.local`;

  const client = createClient(SUPABASE_URL, SUPABASE_ANON_KEY);

  const { error: signUpError } = await client.auth.signUp({
    email,
    password: PASSWORD,
  });

  if (signUpError) {
    throw new Error(`Signup failed for ${role}: ${signUpError.message}`);
  }

  const { data, error: signInError } =
    await client.auth.signInWithPassword({
      email,
      password: PASSWORD,
    });

  if (signInError) {
    throw new Error(`Signin failed for ${role}: ${signInError.message}`);
  }

  return { client, user: data.user };
}

async function main() {
  console.log('=== MEEVO E2E: Lifecycle & API Retrieval ===\n');

  // 1. Authenticate host and participant
  const host = await signUpAndSignIn('host');
  const user = await signUpAndSignIn('user');

  check('Host authenticated', !!host.user?.id, host.user?.id);
  check('User authenticated', !!user.user?.id, user.user?.id);

  // 2. Create hangout
  const starts = new Date(Date.now() + 60000).toISOString();
  const ends = new Date(Date.now() + 120000).toISOString();

  const { data: hangout, error: hangoutErr } = await host.client
    .from('hangouts')
    .insert({
      host_id: host.user.id,
      title: 'Test',
      starts_at: starts,
      ends_at: ends,
    })
    .select()
    .single();

  check('Host can create hangout', !!hangout && !hangoutErr, hangoutErr?.message);

  if (!hangout) {
    throw new Error('Cannot continue: hangout creation failed.');
  }

  // 3. Join hangout
  const { error: joinErr } = await user.client
    .from('hangout_participants')
    .insert({
      hangout_id: hangout.id,
      user_id: user.user.id,
    });

  check('User joins hangout', !joinErr, joinErr?.message);

  if (joinErr) {
    throw new Error('Cannot continue: user failed to join hangout.');
  }

  // 4. Post message
  const { error: messageErr } = await user.client
    .from('hangout_messages')
    .insert({
      hangout_id: hangout.id,
      sender_id: user.user.id,
      content: 'hello',
    });

  check('User posts message', !messageErr, messageErr?.message);

  if (messageErr) {
    throw new Error('Cannot continue: message creation failed.');
  }

  // 5. Read while scheduled
  const { data: read1, error: read1Err } = await user.client
    .from('hangout_messages')
    .select('*')
    .eq('hangout_id', hangout.id);

  check(
    'User can read while scheduled',
    !read1Err && read1?.length === 1,
    read1Err ? read1Err.message : `rows=${read1?.length ?? '?'}`
  );

  if (read1Err || !read1?.[0]?.id) {
    throw new Error('Cannot continue: initial message retrieval failed.');
  }

  // 6. API Retrieval while scheduled
  // Service role simulates the trusted backend API.

  const adminClient = createClient(SUPABASE_URL, SERVICE_ROLE_KEY);

  const { data: api1, error: err1 } = await adminClient.rpc(
    'fetch_message_for_actor',
    {
      p_hangout_id: hangout.id,
      p_message_id: read1[0].id,
      p_actor_id: user.user.id,
    }
  );

  check(
    'API retrieves message for actor',
    !err1 && api1?.length === 1,
    err1 ? err1.message : `rows=${api1?.length ?? '?'}`
  );

  // 7. Cancel the hangout
  const { error: cancelErr } = await host.client
    .from('hangouts')
    .update({
      cancelled_at: new Date().toISOString(),
    })
    .eq('id', hangout.id);

  check('Host can cancel hangout', !cancelErr, cancelErr?.message);

  if (cancelErr) {
    throw new Error('Cannot continue: hangout cancellation failed.');
  }

  // 8. Read after cancellation
  const { data: read2, error: read2Err } = await user.client
    .from('hangout_messages')
    .select('*')
    .eq('hangout_id', hangout.id);

  check(
    'User cannot read after cancellation',
    !read2Err && read2?.length === 0,
    read2Err ? read2Err.message : `rows=${read2?.length ?? '?'}`
  );

  // 9. API Retrieval after cancellation

  const { data: api2, error: err2 } = await adminClient.rpc(
    'fetch_message_for_actor',
    {
      p_hangout_id: hangout.id,
      p_message_id: read1[0].id,
      p_actor_id: user.user.id,
    }
  );

  check(
    'API blocks retrieval after cancellation',
    !err2 && api2?.length === 0,
    err2 ? err2.message : `rows=${api2?.length ?? '?'}`
  );

  // 10. Summary
  console.log('\n=== SUMMARY ===');

  const passed = results.filter(r => r.status === 'PASS').length;
  const failed = results.filter(r => r.status === 'FAIL').length;

  console.log(`${passed} passed, ${failed} failed`);

  if (failed > 0) {
    console.log('\nFailing checks:');

    results
      .filter(r => r.status === 'FAIL')
      .forEach(r => console.log(`- ${r.name}: ${r.detail}`));

    process.exit(1);
  }

  process.exit(0);
}

main().catch(err => {
  console.error('FATAL:', err);
  process.exit(1);
});