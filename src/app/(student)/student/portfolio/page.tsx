'use client';

import React, { useState, useEffect } from 'react';
import { collection, query, where, getDocs, doc, getDoc } from 'firebase/firestore';
import { db } from '@/lib/firebase';
import { useAuth } from '@/components/auth-provider';
import { Submission, Unit, Badge as BadgeType } from '@/lib/types';
import { Card, CardContent, CardDescription, CardHeader, CardTitle, CardFooter } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { 
  Folder, 
  Award, 
  PenTool, 
  ChevronRight, 
  Star,
  Download,
  Share2
} from 'lucide-react';
import { Button } from '@/components/ui/button';

export default function StudentPortfolioPage() {
  const { user } = useAuth();
  const [submissions, setSubmissions] = useState<Submission[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const fetchSubmissions = async () => {
      if (!user) return;
      try {
        // Fetch all writing submissions as they are the best for portfolio
        const q = query(
          collection(db, 'submissions'), 
          where('studentId', '==', user.uid),
          where('type', '==', 'writingResponse')
        );
        const querySnapshot = await getDocs(q);
        setSubmissions(querySnapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as Submission)));
      } catch (error) {
        console.error("Error fetching portfolio:", error);
      } finally {
        setLoading(false);
      }
    };
    fetchSubmissions();
  }, [user]);

  if (loading) return <div className="flex justify-center py-12"><div className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary"></div></div>;

  return (
    <div className="space-y-8">
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h1 className="text-3xl font-bold tracking-tight">E-Portfolio</h1>
          <p className="text-muted-foreground mt-1">A showcase of your best work and achievements.</p>
        </div>
        <div className="flex space-x-2">
           <Button variant="outline" size="sm">
             <Download className="mr-2 h-4 w-4" /> Export All
           </Button>
           <Button size="sm">
             <Share2 className="mr-2 h-4 w-4" /> Share Portfolio
           </Button>
        </div>
      </div>

      {/* Badges Section */}
      <section className="space-y-4">
        <h2 className="text-xl font-bold flex items-center">
          <Award className="mr-2 h-5 w-5 text-amber-500" />
          Earned Badges
        </h2>
        <div className="grid grid-cols-2 md:grid-cols-4 lg:grid-cols-6 gap-4">
          {['Digital Citizen', 'Vocabulary Master', 'Grammar Pro'].map((badge, i) => (
            <Card key={i} className="flex flex-col items-center justify-center p-6 text-center bg-amber-50/50 border-amber-200 shadow-sm">
              <div className="w-16 h-16 bg-amber-100 rounded-full flex items-center justify-center mb-3 shadow-inner">
                <Star className="h-8 w-8 text-amber-500 fill-amber-500" />
              </div>
              <p className="font-bold text-sm text-amber-900">{badge}</p>
              <p className="text-[10px] text-amber-700/70 mt-1">Earned June {10 + i}, 2024</p>
            </Card>
          ))}
          <Card className="flex flex-col items-center justify-center p-6 text-center border-dashed bg-muted/20 opacity-50">
            <div className="w-16 h-16 bg-muted rounded-full flex items-center justify-center mb-3 border-2 border-dashed">
               <Award className="h-8 w-8 text-muted-foreground" />
            </div>
            <p className="font-bold text-sm text-muted-foreground">Next Badge</p>
            <p className="text-[10px] text-muted-foreground mt-1">Locked</p>
          </Card>
        </div>
      </section>

      {/* Writing Showcases */}
      <section className="space-y-4">
        <h2 className="text-xl font-bold flex items-center">
          <PenTool className="mr-2 h-5 w-5 text-primary" />
          Writing Showcases
        </h2>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          {submissions.length === 0 ? (
            <Card className="col-span-full border-dashed p-12 text-center bg-muted/10">
               <Folder className="h-12 w-12 text-muted-foreground opacity-20 mx-auto mb-4" />
               <p className="text-muted-foreground">No writing pieces in your portfolio yet. Complete writing tasks to see them here.</p>
            </Card>
          ) : (
            submissions.map((sub) => (
              <Card key={sub.id} className="group hover:shadow-lg transition-all border-none shadow-md overflow-hidden">
                <CardHeader className="bg-primary/5 pb-4">
                  <div className="flex justify-between items-start">
                    <Badge variant="secondary" className="bg-white">Writing Task</Badge>
                    <div className="text-right">
                       <p className="text-sm font-bold text-primary">{sub.teacherScore}/{sub.maxScore}</p>
                       <p className="text-[10px] text-muted-foreground">Grade</p>
                    </div>
                  </div>
                  <CardTitle className="text-lg mt-2 group-hover:text-primary transition-colors">Unit Response</CardTitle>
                  <CardDescription className="text-xs">Submitted on {new Date(sub.createdAt).toLocaleDateString()}</CardDescription>
                </CardHeader>
                <CardContent className="pt-6">
                  <p className="text-sm line-clamp-4 italic text-muted-foreground">
                    "{sub.content}"
                  </p>
                </CardContent>
                <CardFooter className="border-t bg-muted/5 p-4 flex justify-between items-center">
                   <div className="flex items-center space-x-1">
                      {[1, 2, 3, 4, 5].map(s => <Star key={s} className="w-3 h-3 text-amber-400 fill-amber-400" />)}
                   </div>
                   <Button variant="ghost" size="sm" className="group-hover:translate-x-1 transition-transform">
                     View Full Piece <ChevronRight className="ml-1 h-3 w-3" />
                   </Button>
                </CardFooter>
              </Card>
            ))
          )}
        </div>
      </section>
    </div>
  );
}
