'use client';

import React, { useState, useEffect } from 'react';
import { collection, query, where, getDocs, deleteDoc, doc } from 'firebase/firestore';
import { db } from '@/lib/firebase';
import { useAuth } from '@/components/auth-provider';
import { Unit } from '@/lib/types';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle, CardFooter } from '@/components/ui/card';
import { Plus, BookOpen, Edit, Trash2, Globe, Lock } from 'lucide-react';
import Link from 'next/link';
import { Badge } from '@/components/ui/badge';
import { cn } from '@/lib/utils';

export default function TeacherUnitsPage() {
  const { user } = useAuth();
  const [units, setUnits] = useState<Unit[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (user) {
      fetchUnits();
    }
  }, [user]);

  const fetchUnits = async () => {
    try {
      const q = query(collection(db, 'units'), where('teacherId', '==', user?.uid));
      const querySnapshot = await getDocs(q);
      const unitsData = querySnapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as Unit));
      setUnits(unitsData.sort((a, b) => a.order - b.order));
    } catch (error) {
      console.error("Error fetching units:", error);
    } finally {
      setLoading(false);
    }
  };

  const handleDeleteUnit = async (id: string) => {
    if (!confirm('Are you sure you want to delete this unit?')) return;
    try {
      await deleteDoc(doc(db, 'units', id));
      setUnits(units.filter(u => u.id !== id));
    } catch (error) {
      console.error("Error deleting unit:", error);
    }
  };

  const getActivityCount = (unit: Unit) =>
    unit.activities?.length || (unit.preClass?.length || 0) + (unit.inClass?.length || 0) + (unit.postClass?.length || 0) + (unit.unitTest?.length || 0);

  const getTaskCount = (unit: Unit) =>
    unit.activities?.reduce((total, activity) => total + (activity.tasks?.length || 0), 0) ||
    (unit.preClass?.length || 0) + (unit.inClass?.length || 0) + (unit.postClass?.length || 0) + (unit.unitTest?.length || 0);

  const getInputCount = (unit: Unit) =>
    unit.activities?.reduce((total, activity) => total + (activity.inputBlocks?.length || 0), 0) || 0;

  if (loading) return <div className="flex justify-center py-12"><div className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary"></div></div>;

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-3xl font-bold tracking-tight">Learning Units</h1>
          <p className="text-muted-foreground mt-1">Author and manage your flipped classroom content.</p>
        </div>
        <Link href="/teacher/units/new">
          <Button className="shadow-md">
            <Plus className="mr-2 h-4 w-4" /> Create Unit
          </Button>
        </Link>
      </div>

      {units.length === 0 ? (
        <div className="flex flex-col items-center justify-center py-20 border-2 border-dashed rounded-2xl bg-muted/20">
          <BookOpen className="h-12 w-12 text-muted-foreground opacity-20 mb-4" />
          <p className="text-lg font-medium text-muted-foreground">No units yet.</p>
          <p className="text-sm text-muted-foreground mb-6">Start building your first learning module.</p>
          <Link href="/teacher/units/new">
            <Button variant="outline">
              <Plus className="mr-2 h-4 w-4" /> Create Unit
            </Button>
          </Link>
        </div>
      ) : (
        <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-3">
          {units.map((unit) => (
            <Card key={unit.id} className="hover:shadow-lg transition-all group overflow-hidden">
              <div className={cn(
                "h-2 w-full",
                unit.status === 'published' ? "bg-green-500" : "bg-amber-500"
              )}></div>
              <CardHeader className="pb-4">
                <div className="flex justify-between items-start">
                  <div className="space-y-1">
                    <div className="flex items-center space-x-2">
                      <Badge variant="outline" className="text-[10px] font-bold">UNIT {unit.order || '0'}</Badge>
                      <Badge variant={unit.status === 'published' ? "secondary" : "outline"} className="text-[10px] font-bold">
                        {unit.status === 'published' ? <Globe className="w-3 h-3 mr-1" /> : <Lock className="w-3 h-3 mr-1" />}
                        {unit.status.toUpperCase()}
                      </Badge>
                    </div>
                    <CardTitle className="text-xl pt-2">{unit.title}</CardTitle>
                    <CardDescription className="font-medium text-primary">
                      Level {unit.level} • {unit.topic}
                    </CardDescription>
                  </div>
                </div>
              </CardHeader>
              <CardContent>
                <div className="grid grid-cols-3 gap-2 text-center text-[10px] font-bold uppercase text-muted-foreground">
                  <div className="bg-secondary p-2 rounded">
                    <p>{getActivityCount(unit)}</p>
                    <p>Activities</p>
                  </div>
                  <div className="bg-secondary p-2 rounded">
                    <p>{getInputCount(unit)}</p>
                    <p>Inputs</p>
                  </div>
                  <div className="bg-secondary p-2 rounded">
                    <p>{getTaskCount(unit)}</p>
                    <p>Tasks</p>
                  </div>
                </div>
              </CardContent>
              <CardFooter className="flex space-x-2 border-t pt-4 bg-muted/10">
                <Link href={`/teacher/units/${unit.id}/edit`}>
                  <Button variant="outline" size="sm" className="flex-1">
                    <Edit className="mr-2 h-3 w-3" /> Edit
                  </Button>
                </Link>
                <Button variant="ghost" size="sm" className="text-destructive hover:text-destructive hover:bg-destructive/10" onClick={() => handleDeleteUnit(unit.id)}>
                  <Trash2 className="h-3 w-3" />
                </Button>
              </CardFooter>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}
