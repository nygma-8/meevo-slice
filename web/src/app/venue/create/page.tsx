'use client';
import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { createClient } from '@/utils/supabase';

export default function CreateVenue() {
  const [name, setName] = useState('');
  const [location, setLocation] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const router = useRouter();
  const supabase = createClient();

  async function handleCreate(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    setError('');

    const { data, error } = await supabase.from('venues').insert({
      name: name,
      location: location,
    }).select().single();

    if (error) {
      setError(error.message);
      setLoading(false);
    } else {
      router.push(`/venue/${data.id}`);
    }
  }

  return (
    <div className="flex flex-col items-center justify-center min-h-screen bg-gray-50 p-6">
      <div className="w-full max-w-md bg-white p-8 rounded-2xl shadow-sm border border-gray-100">
        <div className="flex items-center justify-between mb-6">
            <h1 className="text-2xl font-bold text-gray-900">Add a Venue</h1>
            <a href="/" className="text-sm text-gray-500 hover:text-black">Cancel</a>
        </div>
        
        <form onSubmit={handleCreate} className="space-y-4">
          <div>
            <label className="block text-sm font-semibold text-gray-700 mb-1">Venue Name</label>
            <input 
              type="text" required placeholder="e.g., Sarova Taita Hills" 
              value={name} onChange={(e) => setName(e.target.value)}
              className="w-full p-3 border border-gray-200 rounded-lg focus:ring-2 focus:ring-black outline-none text-black" 
            />
          </div>
          <div>
            <label className="block text-sm font-semibold text-gray-700 mb-1">Location</label>
            <input 
              type="text" placeholder="e.g., Taita Taveta, Kenya" 
              value={location} onChange={(e) => setLocation(e.target.value)}
              className="w-full p-3 border border-gray-200 rounded-lg focus:ring-2 focus:ring-black outline-none text-black" 
            />
          </div>
          {error && <p className="text-red-500 text-sm">{error}</p>}
          <button 
            type="submit" disabled={loading}
            className="w-full bg-black text-white font-medium p-3 rounded-lg hover:bg-gray-800 disabled:opacity-50 transition-all mt-4"
          >
            {loading ? 'Creating...' : 'Create Venue'}
          </button>
        </form>
      </div>
    </div>
  );
}