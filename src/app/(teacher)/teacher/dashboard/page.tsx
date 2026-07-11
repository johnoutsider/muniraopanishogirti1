'use client';

import React, { useState, useEffect } from 'react';
import { collection, query, where, getDocs } from 'firebase/firestore';
import { db } from '@/lib/firebase';
import { useAuth } from '@/components/auth-provider';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { 
  Users, 
  BookOpen, 
  ClipboardCheck, 
  BarChart3, 
  TrendingUp,
  Clock,
  ArrowRight
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import Link from 'next/link';

export default function TeacherDashboard() {
  const { user } = useAuth();
  const [stats, setStats] = useState({
    totalStudents: 0,
    totalClasses: 0,
    publishedUnits: 0,
    pendingGrading: 0,
  });
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const fetchStats = async () => {
      if (!user) return;
      try {
        // Classes count
        const classesQ = query(collection(db, 'classes'), where('teacherId', '==', user.uid));
        const classesSnap = await getDocs(classesQ);
        const totalClasses = classesSnap.size;
        
        // Students count (sum of studentIds in classes)
        let totalStudents = 0;
        classesSnap.docs.forEach(doc => {
          totalStudents += (doc.data().studentIds || []).length;
        });

        // Units count
        const unitsQ = query(collection(db, 'units'), where('teacherId', '==', user.uid), where('status', '==', 'published'));
        const unitsSnap = await getDocs(unitsQ);
        const publishedUnits = unitsSnap.size;

        // Pending grading
        const submissionsQ = query(collection(db, 'submissions'), where('status', '==', 'submitted'));
        const submissionsSnap = await getDocs(submissionsQ);
        const pendingGrading = submissionsSnap.size;

        setStats({
          totalStudents,
          totalClasses,
          publishedUnits,
          pendingGrading
        });
      } catch (error) {
        console.error("Error fetching stats:", error);
      } finally {
        setLoading(false);
      }
    };

    fetchStats();
  }, [user]);

  const dashboardCards = [
    { title: 'Total Students', value: stats.totalStudents, label: `Across ${stats.totalClasses} classes`, icon: Users, color: 'text-blue-600', bg: 'bg-blue-50' },
    { title: 'Published Units', value: stats.publishedUnits, label: 'Ready for students', icon: BookOpen, color: 'text-green-600', bg: 'bg-green-50' },
    { title: 'Pending Grading', value: stats.pendingGrading, label: 'Submissions to review', icon: ClipboardCheck, color: 'text-amber-600', bg: 'bg-amber-50' },
    { title: 'Engagement', value: '82%', label: 'Pre-class completion', icon: TrendingUp, color: 'text-purple-600', bg: 'bg-purple-50' },
  ];

  return (
    <div className="space-y-8">
      <div>
        <h1 className="text-3xl font-bold tracking-tight">Teacher Dashboard</h1>
        <p className="text-muted-foreground mt-1 text-lg">
          Monitor class progress and manage your flipped classroom materials.
        </p>
      </div>

      <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-4">
        {dashboardCards.map((card, i) => (
          <Card key={i} className="border-none shadow-md">
            <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
              <CardTitle className="text-sm font-medium text-muted-foreground uppercase tracking-wider">{card.title}</CardTitle>
              <div className={`${card.bg} ${card.color} p-2 rounded-lg`}>
                <card.icon className="h-4 w-4" />
              </div>
            </CardHeader>
            <CardContent>
              <div className="text-3xl font-bold">{loading ? '...' : card.value}</div>
              <p className="text-xs text-muted-foreground mt-1">{card.label}</p>
            </CardContent>
          </Card>
        ))}
      </div>

      <div className="grid gap-6 md:grid-cols-2">
        <Card className="shadow-lg border-none">
          <CardHeader>
            <CardTitle>Recent Activity</CardTitle>
            <CardDescription>Latest events across your classes.</CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
             {[1, 2, 3].map(i => (
               <div key={i} className="flex items-center space-x-4 p-3 rounded-lg hover:bg-muted/50 transition-colors">
                 <div className="bg-primary/10 p-2 rounded-full">
                    <Clock className="w-4 h-4 text-primary" />
                 </div>
                 <div className="flex-1">
                   <p className="text-sm font-medium">New submission in <span className="font-bold">Digital Citizenship</span></p>
                   <p className="text-xs text-muted-foreground">2 hours ago</p>
                 </div>
                 <Link href="/teacher/grading">
                   <Button variant="ghost" size="icon" className="h-8 w-8">
                     <ArrowRight className="w-4 h-4" />
                   </Button>
                 </Link>
               </div>
             ))}
          </CardContent>
        </Card>

        <Card className="shadow-lg border-none bg-primary text-primary-foreground">
          <CardHeader>
            <CardTitle>Quick Actions</CardTitle>
            <CardDescription className="text-primary-foreground/70">Common tasks for your daily routine.</CardDescription>
          </CardHeader>
          <CardContent className="grid grid-cols-2 gap-4">
             <Link href="/teacher/units/new">
               <Button variant="secondary" className="h-auto py-4 flex flex-col items-center justify-center space-y-2 bg-white/10 hover:bg-white/20 border-white/20 text-white w-full">
                 <BookOpen className="h-5 w-5" />
                 <span className="text-xs font-bold">New Unit</span>
               </Button>
             </Link>
             <Link href="/teacher/classes">
               <Button variant="secondary" className="h-auto py-4 flex flex-col items-center justify-center space-y-2 bg-white/10 hover:bg-white/20 border-white/20 text-white w-full">
                 <Users className="h-5 w-5" />
                 <span className="text-xs font-bold">Manage Classes</span>
               </Button>
             </Link>
             <Link href="/teacher/grading">
               <Button variant="secondary" className="h-auto py-4 flex flex-col items-center justify-center space-y-2 bg-white/10 hover:bg-white/20 border-white/20 text-white w-full">
                 <ClipboardCheck className="h-5 w-5" />
                 <span className="text-xs font-bold">Grading Queue</span>
               </Button>
             </Link>
             <Link href="/teacher/reports">
               <Button variant="secondary" className="h-auto py-4 flex flex-col items-center justify-center space-y-2 bg-white/10 hover:bg-white/20 border-white/20 text-white w-full">
                 <BarChart3 className="h-5 w-5" />
                 <span className="text-xs font-bold">Class Reports</span>
               </Button>
             </Link>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
