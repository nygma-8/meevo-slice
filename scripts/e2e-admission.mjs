import { createClient } from '@supabase/supabase-js';
import 'dotenv/config';

const SUPABASE_URL = process.env.SUPABASE_URL;
const SUPABASE_ANON_KEY = process.env.SUPABASE_ANON_KEY;

const results = [];
function check(name, condition, detail) {
  const status = condition ? 'PASS' : 'FAIL';
  results.push({ name, status, detail });
  console.log(`${status}  ${name}${detail ? `  — ${detail}` : ''}`);
}

const PASSWORD = 'slice-pass-123456';
const unique = Date.now();

async function signUpAndSignIn(role) {
  const email = `${role}-${unique}@slice.local`;
  const client = createClient(SUPABASE_URL, SUPABASE_ANON_KEY);
  await client.auth.signUp({ email, password: PASSWORD });
  const { data } = await client.auth.signInWithPassword({ email, password: PASSWORD });
  return { client, user: data.user };
}

async function main() {
  console.log('=== MEEVO E2E: Admission & Capacity ===\n');

  const host = await signUpAndSignIn('host');
  const user1 = await signUpAndSignIn('user1');
  const user2 = await signUpAndSignIn('user2');

  // Host creates a hangout with capacity = 1
  const starts = new Date(Date.now() + 60000).toISOString();
  const ends = new Date(Date.now() + 120000).toISOString();
  const { data: hangout } = await host.client.from('hangouts')
    .insert({ host_id: host.user.id, title: 'Tiny Hangout', starts_at: starts, ends_at: ends, guest_capacity: 1 })
    .select().single();
  check('Host created hangout with capacity 1', !!hangout?.id, hangout?.id);

  // User 1 joins
  const { data: res1 } = await user1.client.rpc('join_hangout', { p_hangout_id: hangout.id });
  check('User 1 joins successfully', res1 === 'success', res1);

  // User 1 tries to join again
  const { data: res2 } = await user1.client.rpc('join_hangout', { p_hangout_id: hangout.id });
  check('User 1 cannot join twice', res2 === 'error: already joined', res2);

  // User 2 tries to join (should fail due to capacity)
  const { data: res3 } = await user2.client.rpc('join_hangout', { p_hangout_id: hangout.id });
  check('User 2 is blocked by capacity limit', res3 === 'error: hangout is full', res3);

  console.log('\n=== SUMMARY ===');
  const passed = results.filter(r => r.status === 'PASS').length;
  const failed = results.filter(r => r.status === 'FAIL').length;
  console.log(`${passed} passed, ${failed} failed`);
  if (failed > 0) process.exit(1);
}

main().catch(err => { console.error('FATAL:', err); process.exit(1); });