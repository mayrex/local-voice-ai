'use client';

import { useEffect, useState } from 'react';
import dynamic from 'next/dynamic';
import MemoryOverlay from '@/components/scrapbook/MemoryOverlay';

const BlackHoleCanvas = dynamic(() => import('@/components/scrapbook/BlackHoleCanvas'), {
  ssr: false,
});

interface MemoryEntry {
  id: string;
  title: string;
  weight: number;
}

interface MemoryDetail {
  id: string;
  title: string;
  body: string;
  date: string | null;
  has_photo: boolean;
}

export default function MemoriesPage() {
  const [entries, setEntries] = useState<MemoryEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [selectedMemory, setSelectedMemory] = useState<MemoryDetail | null>(null);

  useEffect(() => {
    fetch('/api/scrapbook')
      .then((r) => r.json())
      .then((data) => setEntries(data.items ?? data ?? []))
      .catch(console.error)
      .finally(() => setLoading(false));
  }, []);

  const handleSelect = async (id: string) => {
    try {
      const r = await fetch(`/api/scrapbook/${id}`);
      const data = await r.json();
      setSelectedMemory(data);
    } catch (e) {
      console.error(e);
    }
  };

  if (loading) {
    return (
      <div className="flex h-full items-center justify-center">
        <p className="text-sm" style={{ color: 'var(--color-muted-foreground)' }}>
          Caricamento ricordi...
        </p>
      </div>
    );
  }

  return (
    <div style={{ width: '100%', height: '100%', position: 'relative' }}>
      <BlackHoleCanvas entries={entries} onSelect={handleSelect} />
      <MemoryOverlay memory={selectedMemory} onClose={() => setSelectedMemory(null)} />
    </div>
  );
}
