'use client';

import React, { useState, useEffect } from 'react';
import { useParams } from 'next/navigation';
import { doc, getDoc } from 'firebase/firestore';
import { db } from '@/lib/firebase';
import { Unit } from '@/lib/types';
import { UnitPlayer } from '@/components/player/UnitPlayer';

export default function StudentUnitPlayerPage() {
  const { unitId } = useParams();
  const [unit, setUnit] = useState<Unit | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const fetchUnit = async () => {
      if (!unitId) return;
      const docSnap = await getDoc(doc(db, 'units', unitId as string));
      if (docSnap.exists()) {
        setUnit({ id: docSnap.id, ...docSnap.data() } as Unit);
      }
      setLoading(false);
    };
    fetchUnit();
  }, [unitId]);

  if (loading) return <div className="flex justify-center py-12"><div className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary"></div></div>;
  if (!unit) return <div className="p-8 text-center">Unit not found.</div>;

  return (
    <div className="py-4">
      <UnitPlayer unit={unit} />
    </div>
  );
}
