'use client';

import React, { useState, useEffect } from 'react';
import { collection, query, where, getDocs, doc, getDoc } from 'firebase/firestore';
import { db } from '@/lib/firebase';
import { useAuth } from '@/components/auth-provider';
import { Submission, Unit, Skill } from '@/lib/types';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Progress } from "@/components/ui/progress";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { 
  TrendingUp, 
  Award, 
  CheckCircle2, 
  MessageSquare,
  BarChart3,
  BookOpen
} from 'lucide-react';
import { 
  Radar, 
  RadarChart, 
  PolarGrid, 
  PolarAngleAxis, 
  PolarRadiusAxis, 
  ResponsiveContainer 
} from 'recharts';

export default function StudentProgressPage() {
  const { user, profile } = useAuth();
  const [submissions, setSubmissions] = useState<Submission[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const fetchSubmissions = async () => {
      if (!user) return;
      try {
        const q = query(collection(db, 'submissions'), where('studentId', '==', user.uid));
        const querySnapshot = await getDocs(q);
        setSubmissions(querySnapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as Submission)));
      } catch (error) {
        console.error("Error fetching progress:", error);
      } finally {
        setLoading(false);
      }
    };
    fetchSubmissions();
  }, [user]);

  // Calculate skill scores
  const skills: Skill[] = ['listening', 'reading', 'speaking', 'writing'];
  const skillData = skills.map(skill => {
    const skillSubs = submissions.filter(s => s.skill === skill);
    const totalPossible = skillSubs.reduce((acc, s) => acc + s.maxScore, 0);
    const totalEarned = skillSubs.reduce((acc, s) => acc + (s.teacherScore ?? s.autoScore ?? 0), 0);
    const score = totalPossible > 0 ? (totalEarned / totalPossible) * 100 : 0;
    
    return {
      skill: skill.charAt(0).toUpperCase() + skill.slice(1),
      score: Math.round(score),
      fullMark: 100
    };
  });

  const gradedSubmissions = submissions.filter(s => s.status === 'graded').sort((a, b) => (b.gradedAt || 0) - (a.gradedAt || 0));

  if (loading) return <div className="flex justify-center py-12"><div className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary"></div></div>;

  return (
    <div className="space-y-6">
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h1 className="text-3xl font-bold tracking-tight">My Progress</h1>
          <p className="text-muted-foreground mt-1">Track your learning journey and skill development.</p>
        </div>
        <div className="flex items-center space-x-2 bg-primary/10 text-primary px-4 py-2 rounded-xl border border-primary/20">
          <Award className="h-5 w-5" />
          <span className="font-bold">Level: {profile?.level || 'A2'}</span>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Skill Radar Chart */}
        <Card className="lg:col-span-2">
          <CardHeader>
            <CardTitle className="flex items-center">
              <TrendingUp className="mr-2 h-5 w-5 text-primary" />
              Skill Breakdown
            </CardTitle>
            <CardDescription>Your performance across the four language skills.</CardDescription>
          </CardHeader>
          <CardContent className="h-[300px]">
            <ResponsiveContainer width="100%" height="100%">
              <RadarChart cx="50%" cy="50%" outerRadius="80%" data={skillData}>
                <PolarGrid strokeOpacity={0.1} />
                <PolarAngleAxis dataKey="skill" tick={{ fontSize: 12, fontWeight: 600 }} />
                <PolarRadiusAxis angle={30} domain={[0, 100]} tick={false} axisLine={false} />
                <Radar
                  name="Skills"
                  dataKey="score"
                  stroke="hsl(var(--primary))"
                  fill="hsl(var(--primary))"
                  fillOpacity={0.6}
                />
              </RadarChart>
            </ResponsiveContainer>
          </CardContent>
        </Card>

        {/* Quick Stats */}
        <div className="space-y-6">
          <Card>
            <CardHeader className="pb-2">
              <CardTitle className="text-sm font-medium text-muted-foreground uppercase tracking-wider">Activities Completed</CardTitle>
            </CardHeader>
            <CardContent>
              <div className="text-3xl font-bold">{submissions.length}</div>
              <p className="text-xs text-muted-foreground mt-1">Across all units</p>
            </CardContent>
          </Card>
          <Card>
            <CardHeader className="pb-2">
              <CardTitle className="text-sm font-medium text-muted-foreground uppercase tracking-wider">Average Score</CardTitle>
            </CardHeader>
            <CardContent>
              <div className="text-3xl font-bold">
                {submissions.length > 0 
                  ? Math.round(submissions.reduce((acc, s) => acc + ((s.teacherScore ?? s.autoScore ?? 0) / s.maxScore), 0) / submissions.length * 100) 
                  : 0}%
              </div>
              <p className="text-xs text-muted-foreground mt-1">Weighted average</p>
            </CardContent>
          </Card>
          <Card className="bg-primary text-primary-foreground shadow-lg shadow-primary/20">
             <CardHeader className="pb-2">
               <CardTitle className="text-sm font-medium opacity-80 uppercase tracking-wider">Next Unit</CardTitle>
             </CardHeader>
             <CardContent>
               <p className="text-xl font-bold">Digital Citizenship</p>
               <Button variant="secondary" size="sm" className="w-full mt-4 bg-white text-primary hover:bg-white/90">
                 Continue Learning
               </Button>
             </CardContent>
          </Card>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Recent Feedback */}
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center">
              <MessageSquare className="mr-2 h-5 w-5 text-primary" />
              Recent Feedback
            </CardTitle>
            <CardDescription>Constructive comments from your teacher.</CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            {gradedSubmissions.length === 0 ? (
              <p className="text-center py-8 text-muted-foreground italic">No feedback yet. Keep completing tasks!</p>
            ) : (
              gradedSubmissions.slice(0, 3).map((sub) => (
                <div key={sub.id} className="p-4 rounded-xl border bg-muted/10 space-y-2">
                  <div className="flex justify-between items-center">
                    <Badge variant="outline" className="capitalize">{sub.skill || 'Integrated'}</Badge>
                    <span className="text-[10px] text-muted-foreground">{new Date(sub.gradedAt || 0).toLocaleDateString()}</span>
                  </div>
                  <p className="text-sm font-medium italic">"{sub.feedbackText || 'Good job on this task!'}"</p>
                  <div className="flex items-center justify-between pt-2 border-t text-[10px]">
                     <span className="text-muted-foreground capitalize">{sub.type.replace(/([A-Z])/g, ' $1')} Task</span>
                     <span className="font-bold text-primary">Score: {sub.teacherScore}/{sub.maxScore}</span>
                  </div>
                </div>
              ))
            )}
          </CardContent>
        </Card>

        {/* Progress List */}
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center">
              <CheckCircle2 className="mr-2 h-5 w-5 text-primary" />
              Completed Tasks
            </CardTitle>
            <CardDescription>Your recently submitted work.</CardDescription>
          </CardHeader>
          <CardContent>
             <div className="space-y-3">
               {submissions.slice(0, 5).map((sub) => (
                 <div key={sub.id} className="flex items-center justify-between p-3 rounded-lg border group hover:bg-muted/50 transition-colors">
                   <div className="flex items-center space-x-3">
                      <div className="w-8 h-8 rounded-full bg-primary/5 flex items-center justify-center">
                         <BarChart3 className="w-4 h-4 text-primary opacity-40" />
                      </div>
                      <div>
                        <p className="text-sm font-medium capitalize">{sub.type.replace(/([A-Z])/g, ' $1')}</p>
                        <p className="text-[10px] text-muted-foreground">{new Date(sub.createdAt).toLocaleDateString()}</p>
                      </div>
                   </div>
                   <div className="text-right">
                      <p className="text-sm font-bold">{sub.teacherScore ?? sub.autoScore ?? '-'}/{sub.maxScore}</p>
                      <p className="text-[10px] text-muted-foreground">{sub.status}</p>
                   </div>
                 </div>
               ))}
               {submissions.length === 0 && (
                 <p className="text-center py-8 text-muted-foreground italic">No submissions yet.</p>
               )}
             </div>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
