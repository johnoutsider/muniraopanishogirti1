'use client';

import { useAuth } from '@/components/auth-provider';
import { Card, CardContent, CardDescription, CardHeader, CardTitle, CardFooter } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { BookOpen, Trophy, ArrowRight, UserPlus, CheckCircle2, BrainCircuit, Clock } from 'lucide-react';
import Link from 'next/link';
import { Input } from '@/components/ui/input';
import { useState, useEffect } from 'react';
import { collection, query, where, getDocs, doc, updateDoc, arrayUnion } from 'firebase/firestore';
import { db } from '@/lib/firebase';
import { Unit, Submission } from '@/lib/types';
import { Badge } from '@/components/ui/badge';
import { Progress } from '@/components/ui/progress';

export default function StudentDashboard() {
  const { profile, user, loading: authLoading } = useAuth();
  const [joinCode, setJoinCode] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState(false);

  const handleJoinClass = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || !joinCode) return;

    setLoading(true);
    setError('');

    try {
      const q = query(collection(db, 'classes'), where('joinCode', '==', joinCode.trim().toUpperCase()));
      const querySnapshot = await getDocs(q);

      if (querySnapshot.empty) {
        setError('Invalid join code. Please check with your teacher.');
      } else {
        const classDoc = querySnapshot.docs[0];
        const classId = classDoc.id;

        // Update student profile
        await updateDoc(doc(db, 'users', user.uid), {
          classId: classId
        });

        // Update class roster
        await updateDoc(doc(db, 'classes', classId), {
          studentIds: arrayUnion(user.uid)
        });

        setSuccess(true);
      }
    } catch (err) {
      console.error(err);
      setError('An error occurred while joining the class.');
    } finally {
      setLoading(false);
    }
  };

  const [units, setUnits] = useState<Unit[]>([]);
  const [submissions, setSubmissions] = useState<Submission[]>([]);
  const [dashLoading, setDashLoading] = useState(true);

  useEffect(() => {
    const fetchDashData = async () => {
      if (!user || !profile?.classId) {
        setDashLoading(false);
        return;
      }
      try {
        // Fetch published units for the student's level. Units are not always assigned
        // to a specific class in the teacher builder.
        const unitsQ = query(
          collection(db, 'units'), 
          where('status', '==', 'published')
        );
        const unitsSnap = await getDocs(unitsQ);
        setUnits(
          unitsSnap.docs
            .map(doc => ({ id: doc.id, ...doc.data() } as Unit))
            .filter((unit) => unit.level === (profile.level || 'A2'))
            .sort((a, b) => (a.order || 0) - (b.order || 0))
        );

        // Fetch submissions
        const subQ = query(collection(db, 'submissions'), where('studentId', '==', user.uid));
        const subSnap = await getDocs(subQ);
        setSubmissions(subSnap.docs.map(doc => ({ id: doc.id, ...doc.data() } as Submission)));
      } catch {
        setUnits([]);
        setSubmissions([]);
      } finally {
        setDashLoading(false);
      }
    };
    fetchDashData();
  }, [user, profile?.classId]);

  if (authLoading || dashLoading) {
    return <div className="flex justify-center py-12"><div className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary"></div></div>;
  }

  if (!profile?.classId && !success) {
    return (
      <div className="flex flex-col items-center justify-center py-12 px-4">
        <Card className="w-full max-w-md">
          <CardHeader>
            <CardTitle className="flex items-center text-2xl">
              <UserPlus className="mr-3 h-6 w-6 text-primary" /> Join a Class
            </CardTitle>
            <CardDescription className="text-base">
              Enter the join code provided by your teacher to get started.
            </CardDescription>
          </CardHeader>
          <form onSubmit={handleJoinClass}>
            <CardContent className="space-y-4 pt-4">
              {error && (
                <div className="bg-destructive/10 border border-destructive text-destructive px-4 py-2 rounded-md text-sm">
                  {error}
                </div>
              )}
              <div className="space-y-2">
                <Input 
                  placeholder="CODE123" 
                  value={joinCode}
                  onChange={(e) => setJoinCode(e.target.value)}
                  className="text-center text-3xl font-mono font-bold tracking-[0.5em] uppercase h-16 border-2 focus:ring-primary"
                  maxLength={6}
                />
              </div>
            </CardContent>
            <CardFooter>
              <Button className="w-full h-12 text-lg font-bold" type="submit" disabled={loading || !joinCode}>
                {loading ? "Joining..." : "Join Class"}
              </Button>
            </CardFooter>
          </form>
        </Card>
      </div>
    );
  }

  if (!profile?.level && !success) {
    return (
      <div className="flex flex-col items-center justify-center py-20 px-4 text-center max-w-2xl mx-auto">
        <div className="bg-primary/10 p-6 rounded-3xl mb-8">
          <BrainCircuit className="w-16 h-16 text-primary" />
        </div>
        <h2 className="text-3xl font-bold mb-4 text-[#2D332D]">Find Your Level</h2>
        <p className="text-lg text-muted-foreground mb-10">
          Before you begin, let's take a quick diagnostic test to find the right learning units for you.
        </p>
        <Link href="/student/diagnostic">
          <Button size="lg" className="px-12 h-14 text-lg font-bold rounded-2xl shadow-lg">
            Take Diagnostic Test
          </Button>
        </Link>
      </div>
    );
  }

  if (success) {
    return (
      <div className="flex flex-col items-center justify-center py-20 px-4 text-center">
        <div className="bg-primary/10 p-6 rounded-full mb-6 animate-bounce">
          <CheckCircle2 className="w-16 h-16 text-primary" />
        </div>
        <h2 className="text-3xl font-bold mb-2 text-[#2D332D]">Xush kelibsiz!</h2>
        <p className="text-lg text-muted-foreground mb-8">You have successfully joined the class. Your learning journey begins now.</p>
        <Button size="lg" className="px-12 h-14 text-lg font-bold rounded-xl shadow-lg" onClick={() => window.location.reload()}>
          Enter Dashboard
        </Button>
      </div>
    );
  }

  return (
    <div className="space-y-8">
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h1 className="text-3xl font-bold tracking-tight text-[#2D332D]">Assalomu alaykum, {profile?.displayName}!</h1>
          <p className="text-muted-foreground mt-1 text-lg">
            Welcome to your flipped classroom journey.
          </p>
        </div>
        <div className="flex items-center space-x-2 bg-primary/10 px-4 py-2 rounded-full border border-primary/20">
          <Trophy className="w-5 h-5 text-primary" />
          <span className="text-sm font-bold text-primary uppercase tracking-wider">
            Level {profile?.level || 'Pending'}
          </span>
        </div>
      </div>

      <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-3">
        <Card className="col-span-1 lg:col-span-2 border-primary/20 bg-primary/[0.02] shadow-sm">
          <CardHeader>
            <CardTitle className="text-xl">Four Skills Practice</CardTitle>
            <CardDescription className="text-base">Pick up where you left off in your latest unit.</CardDescription>
          </CardHeader>
          <CardContent>
            {units.length === 0 ? (
              <div className="flex items-center justify-center h-48 border-2 border-dashed border-muted rounded-2xl bg-white/50">
                <div className="text-center p-6">
                  <BookOpen className="w-12 h-12 text-muted-foreground mx-auto mb-3 opacity-30" />
                  <p className="text-muted-foreground font-medium">No units published yet for your class.</p>
                  <p className="text-sm text-muted-foreground/60 mt-1">Check back soon for updates from your teacher.</p>
                </div>
              </div>
            ) : (
              <div className="space-y-4">
                {units.map((unit) => {
                  const unitSubmissions = submissions.filter(s => s.unitId === unit.id);
                  const totalActivities = (unit.preClass?.length || 0) + (unit.inClass?.length || 0) + (unit.postClass?.length || 0);
                  const completedActivities = unitSubmissions.length;
                  const progress = totalActivities > 0 ? (completedActivities / totalActivities) * 100 : 0;

                  return (
                    <Link key={unit.id} href={`/student/units/${unit.id}`}>
                      <div className="p-4 rounded-xl border bg-white hover:shadow-md transition-all group">
                         <div className="flex justify-between items-start mb-3">
                           <div>
                             <h3 className="font-bold text-lg group-hover:text-primary transition-colors">{unit.title}</h3>
                             <p className="text-xs text-muted-foreground">{unit.topic}</p>
                           </div>
                           <Badge variant="outline">{Math.round(progress)}%</Badge>
                         </div>
                         <Progress value={progress} className="h-1.5" />
                         <div className="flex justify-between mt-3">
                            <span className="text-[10px] text-muted-foreground uppercase font-bold tracking-wider">
                               {completedActivities} / {totalActivities} tasks
                            </span>
                            <span className="text-[10px] font-bold text-primary flex items-center group-hover:translate-x-1 transition-transform">
                               CONTINUE <ArrowRight className="ml-1 w-3 h-3" />
                            </span>
                         </div>
                      </div>
                    </Link>
                  );
                })}
              </div>
            )}
          </CardContent>
        </Card>

        <Card className="shadow-sm">
          <CardHeader>
            <CardTitle className="text-xl">Recent Activity</CardTitle>
            <CardDescription className="text-base">Your latest submissions and feedback.</CardDescription>
          </CardHeader>
          <CardContent>
            <div className="space-y-6">
              {submissions.length === 0 ? (
                <div className="text-center py-12">
                  <p className="text-sm text-muted-foreground italic">No recent activity to show.</p>
                </div>
              ) : (
                <div className="space-y-4">
                  {submissions.slice(0, 3).map((sub) => (
                    <div key={sub.id} className="flex items-start space-x-3 p-3 rounded-lg bg-muted/30">
                       <div className="bg-primary/10 p-2 rounded-lg mt-0.5">
                          {sub.status === 'graded' ? <CheckCircle2 className="w-4 h-4 text-primary" /> : <Clock className="w-4 h-4 text-muted-foreground" />}
                       </div>
                       <div>
                         <p className="text-sm font-medium capitalize">{sub.type.replace(/([A-Z])/g, ' $1')}</p>
                         <p className="text-[10px] text-muted-foreground">{new Date(sub.createdAt).toLocaleDateString()}</p>
                         {sub.status === 'graded' && (
                           <p className="text-[10px] text-primary font-bold mt-1">Score: {sub.teacherScore}/{sub.maxScore}</p>
                         )}
                       </div>
                    </div>
                  ))}
                </div>
              )}
              <Link href="/student/progress">
                <Button variant="outline" className="w-full h-12 rounded-xl">
                  View Full Progress <ArrowRight className="ml-2 w-4 h-4" />
                </Button>
              </Link>
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
