'use client';

import { useEffect, useState, use } from 'react';
import { createClient } from '@/utils/supabase';

// This tells Next.js not to try and pre-render the page at build time
export const dynamic = 'force-dynamic';

export default function VenuePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const supabase = createClient();
  
  const [venue, setVenue] = useState<any>(null);
  const [checkIns, setCheckIns] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [user, setUser] = useState<any>(null);
  
  // Check-in form state
  const [rating, setRating] = useState(5);
  const [note, setNote] = useState('');
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    // 1. Get current user
    supabase.auth.getUser().then(({ data }) => setUser(data.user));

    // 2. Fetch initial data
    async function loadData() {
      const { data: venueData } = await supabase
        .from('venues')
        .select('*')
        .eq('id', id)
        .single();
      
      if (venueData) setVenue(venueData);

      // Fetch check-ins WITH the profile name
      const { data: checkInData } = await supabase
        .from('check_ins')
        .select('*, profiles(display_name)')
        .eq('venue_id', id)
        .order('created_at', { ascending: false });

      if (checkInData) setCheckIns(checkInData);
      setLoading(false);
    }
    loadData();

    // 3. Subscribe to Realtime Check-ins
    const channel = supabase.channel(`venue:${id}`)
      .on(
        'postgres_changes',
        { event: 'INSERT', schema: 'public', table: 'check_ins', filter: `venue_id=eq.${id}` },
        async (payload) => {
          // When a new check-in happens, fetch the profile name for it
          const { data: profile } = await supabase
            .from('profiles')
            .select('display_name')
            .eq('id', payload.new.user_id)
            .single();
            
          const newCheckIn = { ...payload.new, profiles: profile };
          setCheckIns((prev) => [newCheckIn, ...prev]);
        }
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [id, supabase]);

  async function handleCheckIn(e: React.FormEvent) {
    e.preventDefault();
    if (!user) {
      alert("You must be logged in to check in!");
      window.location.href = '/login';
      return;
    }

    setSubmitting(true);
    const { error } = await supabase.from('check_ins').insert({
      venue_id: id,
      rating: rating,
      note: note,
      user_id: user.id 
    });

    if (error) {
      alert("Error: " + error.message);
    } else {
      setNote('');
      // No alert needed, Realtime updates the UI instantly!
    }
    setSubmitting(false);
  }

  if (loading) return <div className="p-8 text-center">Loading...</div>;
  if (!venue) return <div className="p-8 text-center text-red-500">Venue not found.</div>;

  return (
    <div className="min-h-screen bg-gray-50">
      <header className="bg-white border-b border-gray-200 p-8">
        <div className="max-w-4xl mx-auto">
          <a href="/" className="text-sm text-gray-500 mb-4 hover:text-black inline-block">&larr; Back to Venues</a>
          <h1 className="text-4xl font-extrabold text-gray-900">{venue.name}</h1>
          <p className="text-lg text-gray-500 mt-2">{venue.location}</p>
        </div>
      </header>

      <main className="max-w-4xl mx-auto p-6 grid grid-cols-1 md:grid-cols-3 gap-8">
        {/* Left Column: Check-in Form */}
        <div className="md:col-span-1">
          <div className="bg-white p-6 rounded-2xl shadow-sm border border-gray-100 sticky top-6">
            <h2 className="text-xl font-bold mb-4">Check In</h2>
            <form onSubmit={handleCheckIn} className="space-y-4">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Rating (1-5)</label>
                <input 
                  type="number" min="1" max="5" step="0.5"
                  value={rating} onChange={(e) => setRating(Number(e.target.value))}
                  className="w-full p-2 border border-gray-200 rounded-lg text-black" 
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Note</label>
                <textarea 
                  placeholder="How was your visit?"
                  value={note} onChange={(e) => setNote(e.target.value)}
                  className="w-full p-2 border border-gray-200 rounded-lg text-black h-24 resize-none" 
                />
              </div>
              <button 
                type="submit" disabled={submitting}
                className="w-full bg-black text-white font-medium p-3 rounded-lg hover:bg-gray-800 transition-all disabled:opacity-50"
              >
                {submitting ? 'Posting...' : 'Post Check-In'}
              </button>
            </form>
          </div>
        </div>

        {/* Right Column: Live Check-in Feed */}
        <div className="md:col-span-2 space-y-4">
          <h2 className="text-xl font-bold mb-2">Live Activity</h2>
          {checkIns.length === 0 ? (
            <p className="text-gray-500">No check-ins yet. Be the first!</p>
          ) : (
            checkIns.map((ci) => (
              <div key={ci.id} className="bg-white p-5 rounded-2xl shadow-sm border border-gray-100 transition-all duration-300">
                <div className="flex justify-between items-start mb-2">
                  <div className="font-semibold text-gray-900">
                    {ci.profiles?.display_name || 'Anonymous User'}
                  </div>
                  <div className="text-sm font-bold text-yellow-500">
                    {ci.rating} ★
                  </div>
                </div>
                {ci.note && <p className="text-gray-700">{ci.note}</p>}
                <p className="text-xs text-gray-400 mt-3">
                  {new Date(ci.created_at).toLocaleString()}
                </p>
              </div>
            ))
          )}
        </div>
      </main>
    </div>
  );
}