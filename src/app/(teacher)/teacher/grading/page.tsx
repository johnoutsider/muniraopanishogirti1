'use client';

import React, { useState, useEffect } from 'react';
import { collection, query, where, getDocs, orderBy, doc, getDoc } from 'firebase/firestore';
import { db } from '@/lib/firebase';
import { useAuth } from '@/components/auth-provider';
import { Submission, AppUser, Unit } from '@/lib/types';
import { 
  Table, 
  TableBody, 
  TableCell, 
  TableHead, 
  TableHeader, 
  TableRow 
} from "@/components/ui/table";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { ClipboardCheck, Search, Filter, ArrowRight, User, BookOpen } from 'lucide-react';
import Link from 'next/link';
import { Input } from '@/components/ui/input';

interface SubmissionWithDetails extends Submission {
  studentName?: string;
  unitTitle?: string;
}

export default function TeacherGradingPage() {
  const { user } = useAuth();
  const [submissions, setSubmissions] = useState<SubmissionWithDetails[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchTerm, setSearchTerm] = useState('');

  useEffect(() => {
    const fetchSubmissions = async () => {
      if (!user) return;
      try {
        // In a real app, we'd filter by classes taught by this teacher
        // For now, get all submissions and potentially filter in memory or via more complex query
        const q = query(
          collection(db, 'submissions'),
          orderBy('createdAt', 'desc')
        );
        const querySnapshot = await getDocs(q);
        const subsData = querySnapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as Submission));
        
        // Enrich with student and unit info (in real app, use a more efficient way)
        const enriched = await Promise.all(subsData.map(async (sub) => {
          const studentDoc = await getDoc(doc(db, 'users', sub.studentId));
          const unitDoc = await getDoc(doc(db, 'units', sub.unitId));
          
          return {
            ...sub,
            studentName: studentDoc.exists() ? (studentDoc.data() as AppUser).displayName : 'Unknown Student',
            unitTitle: unitDoc.exists() ? (unitDoc.data() as Unit).title : 'Unknown Unit'
          };
        }));
        
        setSubmissions(enriched);
      } catch (error) {
        console.error("Error fetching submissions:", error);
      } finally {
        setLoading(false);
      }
    };

    fetchSubmissions();
  }, [user]);

  const filteredSubmissions = submissions.filter(sub => 
    sub.studentName?.toLowerCase().includes(searchTerm.toLowerCase()) ||
    sub.unitTitle?.toLowerCase().includes(searchTerm.toLowerCase())
  );

  return (
    <div className="space-y-6">
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h1 className="text-3xl font-bold tracking-tight">Grading & Feedback</h1>
          <p className="text-muted-foreground mt-1">Review student submissions and provide constructive feedback.</p>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
        <Card className="bg-primary/5 border-primary/20">
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-medium text-muted-foreground uppercase tracking-wider">Pending Review</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="text-3xl font-bold">{submissions.filter(s => s.status === 'submitted' || s.status === 'needs_review').length}</div>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-medium text-muted-foreground uppercase tracking-wider">Graded Today</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="text-3xl font-bold">
              {submissions.filter(s => s.status === 'graded' && new Date(s.gradedAt || 0).toDateString() === new Date().toDateString()).length}
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-medium text-muted-foreground uppercase tracking-wider">Completion Rate</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="text-3xl font-bold">84%</div>
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader>
          <div className="flex items-center justify-between">
            <CardTitle>Recent Submissions</CardTitle>
            <div className="relative w-64">
              <Search className="absolute left-2 top-2.5 h-4 w-4 text-muted-foreground" />
              <Input 
                placeholder="Search students or units..." 
                className="pl-8" 
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
              />
            </div>
          </div>
        </CardHeader>
        <CardContent>
          {loading ? (
            <div className="flex justify-center py-12">
              <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary"></div>
            </div>
          ) : filteredSubmissions.length === 0 ? (
            <div className="text-center py-12 bg-muted/20 rounded-xl border-2 border-dashed">
              <ClipboardCheck className="h-12 w-12 text-muted-foreground opacity-20 mx-auto mb-4" />
              <p className="text-lg font-medium text-muted-foreground">No submissions found.</p>
            </div>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Student</TableHead>
                  <TableHead>Unit & Task</TableHead>
                  <TableHead>Skill</TableHead>
                  <TableHead>Score</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead>Date</TableHead>
                  <TableHead className="text-right">Action</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {filteredSubmissions.map((sub) => (
                  <TableRow key={sub.id}>
                    <TableCell>
                      <div className="flex items-center space-x-2">
                        <div className="w-8 h-8 rounded-full bg-primary/10 flex items-center justify-center text-primary font-bold text-xs">
                          {sub.studentName?.charAt(0)}
                        </div>
                        <span className="font-medium">{sub.studentName}</span>
                      </div>
                    </TableCell>
                    <TableCell>
                      <div className="flex flex-col">
                        <span className="text-sm font-medium">{sub.unitTitle}</span>
                        <span className="text-xs text-muted-foreground capitalize">{sub.type.replace(/([A-Z])/g, ' $1')}</span>
                      </div>
                    </TableCell>
                    <TableCell>
                      <Badge variant="outline" className="capitalize">{sub.skill || 'Integrated'}</Badge>
                    </TableCell>
                    <TableCell>
                      <div className="text-sm">
                        {sub.status === 'graded' ? (
                          <span className="font-bold text-green-600">{sub.teacherScore ?? sub.autoScore}</span>
                        ) : sub.autoScore !== null ? (
                          <span className="text-muted-foreground italic">Auto: {sub.autoScore}</span>
                        ) : (
                          <span className="text-muted-foreground italic">Pending</span>
                        )}
                        <span className="text-muted-foreground"> / {sub.maxScore}</span>
                      </div>
                    </TableCell>
                    <TableCell>
                      <Badge variant={sub.status === 'graded' ? 'default' : 'secondary'}>
                        {sub.status === 'graded' ? 'Graded' : sub.status === 'needs_review' ? 'Needs Review' : 'Submitted'}
                      </Badge>
                    </TableCell>
                    <TableCell className="text-sm text-muted-foreground">
                      {new Date(sub.createdAt).toLocaleDateString()}
                    </TableCell>
                    <TableCell className="text-right">
                      <Link href={`/teacher/grading/${sub.id}`}>
                        <Button variant="ghost" size="sm">
                          Review <ArrowRight className="ml-2 h-3 w-3" />
                        </Button>
                      </Link>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
