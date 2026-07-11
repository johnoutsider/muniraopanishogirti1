'use client';

import React, { useState, useEffect } from 'react';
import { collection, query, where, getDocs } from 'firebase/firestore';
import { db } from '@/lib/firebase';
import { useAuth } from '@/components/auth-provider';
import { Submission, Unit } from '@/lib/types';
import { Card, CardContent, CardDescription, CardHeader, CardTitle, CardFooter } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { BookOpen, CheckCircle2, Lock, PlayCircle } from 'lucide-react';
import Link from 'next/link';
import { Badge } from '@/components/ui/badge';
import { Progress } from '@/components/ui/progress';

export default function StudentUnitsPage() {
  const { user, profile, loading: authLoading } = useAuth();
  const [units, setUnits] = useState<Unit[]>([]);
  const [submissions, setSubmissions] = useState<Submission[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (profile?.classId) {
      fetchUnits();
    } else if (!authLoading) {
      setLoading(false);
    }
  }, [profile, authLoading]);

  const fetchUnits = async () => {
    try {
      // Note: In production, you might want to filter by classId too if units are assigned to classes
      // For now, let's fetch all published units for the student's level
      const q = query(
        collection(db, 'units'), 
        where('status', '==', 'published')
      );
      const querySnapshot = await getDocs(q);
      const unitsData = querySnapshot.docs
        .map(doc => ({ id: doc.id, ...doc.data() } as Unit))
        .filter((unit) => unit.level === (profile?.level || 'A2'))
        .sort((a, b) => (a.order || 0) - (b.order || 0));

      if (user?.uid) {
        const submissionsQ = query(collection(db, 'submissions'), where('studentId', '==', user.uid));
        const submissionsSnapshot = await getDocs(submissionsQ);
        setSubmissions(submissionsSnapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as Submission)));
      }

      setUnits(unitsData);
    } catch (error) {
      setUnits([]);
    } finally {
      setLoading(false);
    }
  };

  if (loading) return <div className="flex justify-center py-12"><div className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary"></div></div>;

  const getTaskCount = (unit: Unit) =>
    unit.activities?.reduce((total, activity) => total + (activity.status === 'published' ? activity.tasks?.length || 0 : 0), 0) ||
    (unit.preClass?.length || 0) + (unit.inClass?.length || 0) + (unit.postClass?.length || 0) + (unit.unitTest?.length || 0);

  const getProgress = (unit: Unit) => {
    const total = getTaskCount(unit);
    if (!total) return 0;
    const completed = submissions.filter((submission) => submission.unitId === unit.id).length;
    return Math.min(100, Math.round((completed / total) * 100));
  };

  if (!profile?.classId) {
    return (
      <div className="flex flex-col items-center justify-center py-20 text-center">
        <Lock className="h-12 w-12 text-muted-foreground opacity-20 mb-4" />
        <h2 className="text-2xl font-bold">Course Locked</h2>
        <p className="text-muted-foreground mt-2 max-w-md">
          You need to join a class using a code provided by your teacher before you can access the course materials.
        </p>
        <Link href="/student/dashboard">
          <Button className="mt-6">Join a Class</Button>
        </Link>
      </div>
    );
  }

  return (
    <div className="space-y-8">
      <div>
        <h1 className="text-3xl font-bold tracking-tight text-[#2D332D]">Four Skills Practice</h1>
        <p className="text-muted-foreground mt-1 text-lg">
          Master English skills through our flipped classroom units.
        </p>
      </div>

      {units.length === 0 ? (
        <div className="flex flex-col items-center justify-center py-20 border-2 border-dashed rounded-2xl bg-muted/20">
          <BookOpen className="h-12 w-12 text-muted-foreground opacity-20 mb-4" />
          <p className="text-lg font-medium text-muted-foreground">No units available yet.</p>
          <p className="text-sm text-muted-foreground">Your teacher will publish units soon.</p>
        </div>
      ) : (
        <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-3">
          {units.map((unit) => {
            const progress = getProgress(unit);
            return (
            <Card key={unit.id} className="hover:shadow-xl transition-all border-none shadow-md overflow-hidden flex flex-col">
              <div className="h-32 bg-primary/10 relative flex items-center justify-center overflow-hidden">
                <div className="absolute inset-0 bg-[radial-gradient(circle_at_center,_var(--tw-gradient-stops))] from-primary/20 via-transparent to-transparent"></div>
                <Badge className="absolute top-4 left-4 font-bold">UNIT {unit.order}</Badge>
                <BookOpen className="w-12 h-12 text-primary/40" />
              </div>
              <CardHeader className="flex-1">
                <CardTitle className="text-xl text-[#2D332D]">{unit.title}</CardTitle>
                <CardDescription className="font-medium text-primary">
                  {unit.topic} • Level {unit.level}
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="space-y-2">
                  <div className="flex justify-between text-xs font-bold text-muted-foreground uppercase">
                    <span>Progress</span>
                    <span>{progress}%</span>
                  </div>
                  <Progress value={progress} className="h-2" />
                </div>
              </CardContent>
              <CardFooter className="bg-muted/30 p-4">
                <Link href={`/student/units/${unit.id}`}>
                  <Button className="w-full font-bold h-11 rounded-xl shadow-sm">
                    <PlayCircle className="mr-2 h-5 w-5" /> Start Learning
                  </Button>
                </Link>
              </CardFooter>
            </Card>
            );
          })}
        </div>
      )}
    </div>
  );
}
