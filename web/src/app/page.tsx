'use client';

import { useEffect, useState } from 'react';
import { createClient } from '@/utils/supabase';

export default function Home() {
  const supabase = createClient();
  const [venues, setVenues] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    async function fetchVenues() {
      try {
        const { data, error } = await supabase
          .from('venues')
          .select('*')
          .order('created_at', { ascending: false });
        
        if (error) console.error("Supabase Error:", error);
        if (data) setVenues(data);
      } catch (err) {
        console.error("Fetch error:", err);
      } finally {
        setLoading(false);
      }
    }
    fetchVenues();
  }, [supabase]);

  return (
    <main className="min-h-screen bg-gray-50 p-6 md:p-12">
      <div className="max-w-5xl mx-auto">
        <div className="flex flex-col md:flex-row md:items-center justify-between mb-10 gap-4">
          <div>
            <h1 className="text-4xl font-extrabold text-gray-900 tracking-tight">MEEVO Venues</h1>
            <p className="text-gray-500 mt-2 text-lg">Discover and check in to your favorite spots.</p>
          </div>
          <a 
            href="/venue/create"
            className="bg-black hover:bg-gray-800 text-white font-medium px-6 py-3 rounded-xl transition-all shadow-sm flex items-center justify-center gap-2"
          >
            <span>+</span> Add Venue
          </a>
        </div>

        {loading && (
          <div className="flex justify-center items-center py-20">
            <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-gray-900"></div>
          </div>
        )}

        {!loading && venues.length > 0 && (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {venues.map((venue) => (
              <a 
                href={`/venue/${venue.id}`} 
                key={venue.id} 
                className="group flex flex-col bg-white rounded-2xl shadow-sm border border-gray-100 hover:shadow-lg hover:border-gray-200 transition-all duration-200 overflow-hidden"
              >
                <div className="h-40 w-full bg-gray-200 overflow-hidden relative">
                  <img 
                    src={venue.image_url || "https://images.unsplash.com/photo-1514933651103-005eec06c04b?q=80&w=600&auto=format&fit=crop"} 
                    alt={venue.name}
                    className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                  />
                </div>
                <div className="p-6 flex flex-col flex-1">
                  <h2 className="text-xl font-bold text-gray-900 mb-2 group-hover:text-blue-600 transition-colors">
                    {venue.name}
                  </h2>
                  <p className="text-sm text-gray-500 mb-4">
                    {venue.location || 'Location unknown'}
                  </p>
                  <div className="mt-auto pt-4 border-t border-gray-50 flex items-center justify-between text-sm text-gray-400">
                    <span>Tap to view</span>
                    <span className="text-blue-500 font-medium">Enter &rarr;</span>
                  </div>
                </div>
              </a>
            ))}
          </div>
        )}

        {!loading && venues.length === 0 && (
          <div className="text-center py-24 bg-white rounded-3xl border border-dashed border-gray-300">
            <div className="text-5xl mb-4">📍</div>
            <h3 className="text-xl font-semibold text-gray-900 mb-2">No venues yet</h3>
            <p className="text-gray-500 mb-6">Be the first to add a venue to MEEVO.</p>
            <a 
              href="/venue/create"
              className="bg-black text-white px-6 py-2 rounded-lg font-medium hover:bg-gray-800 inline-block"
            >
              Add the first venue
            </a>
          </div>
        )}
      </div>
    </main>
  );
}
