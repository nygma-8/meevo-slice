#!/bin/bash
set -e

echo "=== 1. Generating index.html with dynamic Codespace URLs ==="
CODESPACE_NAME=$(echo $CODESPACE_NAME)
STATUS="$(supabase status -o env 2>/dev/null || true)"
if [ -n "$STATUS" ]; then
  ANON="$(printf '%s\n' "$STATUS" | awk -F= '$1=="ANON_KEY"{sub(/^[^=]*=/,""); print; exit}' | sed 's/^"//; s/"$//')"
else
  echo "Warning: Supabase not running locally. Using placeholder key."
  ANON="sb_publishable_placeholder"
fi

cat > index.html <<EOF
<!DOCTYPE html>
<html>
<head>
  <title>MEEVO Slice</title>
  <script src="https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2"></script>
  <style>
    body { font-family: sans-serif; padding: 20px; max-width: 600px; margin: auto; }
    #messages { border: 1px solid #ccc; height: 300px; overflow-y: scroll; padding: 10px; margin-bottom: 10px; background: #f9f9f9; }
    .msg { margin-bottom: 8px; }
    .sender { font-weight: bold; color: #333; }
    .content { color: #555; }
    #status { color: #666; font-size: 0.9em; margin-bottom: 10px; }
    .hidden { display: none !important; }
  </style>
</head>
<body>
  <h2>MEEVO Slice</h2>
  <div id="status">Disconnected</div>
  
  <div id="login-view">
    <input type="email" id="email" placeholder="Email" value="host@meevo.local">
    <input type="password" id="password" placeholder="Password" value="password123">
    <button onclick="signIn()">Sign In</button>
    <button onclick="signUp()">Sign Up</button>
  </div>

  <div id="app-view" class="hidden">
    <button onclick="createHangout()">Create Hangout</button>
    <button onclick="joinHangout()">Join Hangout</button>
    <button onclick="cancelHangout()">Cancel Hangout</button>
    <div id="hangout-info"></div>
    <div id="messages"></div>
    <input type="text" id="msgInput" placeholder="Type a message..." style="width: 80%;">
    <button onclick="sendMessage()">Send</button>
  </div>

  <script>
    const CODESPACE_NAME = '$CODESPACE_NAME';
    const SUPABASE_URL = \`https://\${CODESPACE_NAME}-54321.app.github.dev\`;
    const SUPABASE_ANON_KEY = '$ANON';
    const supabase = window.supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY);
    
    let currentHangoutId = null;
    let currentUser = null;
    let realtimeChannel = null;

    async function signUp() {
      const email = document.getElementById('email').value;
      const password = document.getElementById('password').value;
      const { data, error } = await supabase.auth.signUp({ email, password });
      if (error) { alert("Sign up error: " + error.message); return; }
      alert("Sign up successful! You can now sign in.");
    }

    async function signIn() {
      const email = document.getElementById('email').value;
      const password = document.getElementById('password').value;
      const { data, error } = await supabase.auth.signInWithPassword({ email, password });
      if (error) { alert("Sign in error: " + error.message); return; }
      currentUser = data.user;
      document.getElementById('login-view').classList.add('hidden');
      document.getElementById('app-view').classList.remove('hidden');
      document.getElementById('status').innerText = \`Logged in as \${currentUser.id}\`;
    }

    async function createHangout() {
      const { data, error } = await supabase.from('hangouts').insert({
        host_id: currentUser.id, title: 'Realtime Test',
        starts_at: new Date(Date.now() + 60000).toISOString(),
        ends_at: new Date(Date.now() + 120000).toISOString()
      }).select().single();
      if (error) return alert(error.message);
      currentHangoutId = data.id;
      setupHangout();
    }

    async function joinHangout() {
      const { data, error } = await supabase.from('hangouts').select('id').limit(1).single();
      if (error) return alert("No hangouts found to join.");
      currentHangoutId = data.id;
      const { error: joinErr } = await supabase.from('hangout_participants').insert({
        hangout_id: currentHangoutId, user_id: currentUser.id
      });
      if (joinErr && joinErr.code !== '23505') return alert(joinErr.message);
      setupHangout();
    }

    async function cancelHangout() {
      if (!currentHangoutId) return;
      const { error } = await supabase.from('hangouts').update({ cancelled_at: new Date().toISOString() }).eq('id', currentHangoutId);
      if (error) alert(error.message);
    }

    async function setupHangout() {
      document.getElementById('hangout-info').innerText = \`Hangout ID: \${currentHangoutId}\`;
      await loadMessages();
      subscribeToMessages();
    }

    async function loadMessages() {
      const { data, error } = await supabase.from('hangout_messages').select('*').eq('hangout_id', currentHangoutId).order('created_at');
      if (error) { console.error(error); return; }
      const container = document.getElementById('messages');
      container.innerHTML = '';
      data.forEach(m => {
        container.innerHTML += \`<div class="msg"><span class="sender">\${m.sender_id.substring(0,6)}:</span> <span class="content">\${m.content}</span></div>\`;
      });
      container.scrollTop = container.scrollHeight;
    }

    function subscribeToMessages() {
      if (realtimeChannel) supabase.removeChannel(realtimeChannel);
      realtimeChannel = supabase.channel('custom-all-channel')
        .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'hangout_messages', filter: \`hangout_id=eq.\${currentHangoutId}\` }, payload => {
          const m = payload.new;
          const container = document.getElementById('messages');
          container.innerHTML += \`<div class="msg"><span class="sender">\${m.sender_id.substring(0,6)}:</span> <span class="content">\${m.content}</span></div>\`;
          container.scrollTop = container.scrollHeight;
        })
        .subscribe((status) => {
          document.getElementById('status').innerText = \`Realtime: \${status}\`;
        });
    }

    async function sendMessage() {
      const content = document.getElementById('msgInput').value;
      if (!content || !currentHangoutId) return;
      const { error } = await supabase.from('hangout_messages').insert({
        hangout_id: currentHangoutId, sender_id: currentUser.id, content: content
      });
      if (error) alert(error.message);
      document.getElementById('msgInput').value = '';
    }
  </script>
</body>
</html>
EOF

echo "=== 2. Creating .gitignore ==="
if [ ! -f .gitignore ]; then
  echo -e "node_modules/\n.env\n" > .gitignore
fi

echo "=== 3. Pushing to GitHub ==="
git add .
git commit -m "feat: Automated MVP slice (Auth, RLS, Realtime UI)"
git push origin main 2>/dev/null || git push origin master

echo "🚀 DONE! The code is on GitHub. You can now deploy to production."