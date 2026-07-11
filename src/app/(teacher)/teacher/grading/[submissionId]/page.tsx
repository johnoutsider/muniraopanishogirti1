'use client';

import React, { useState, useEffect } from 'react';
import { useParams, useRouter } from 'next/navigation';
import { doc, getDoc, updateDoc } from 'firebase/firestore';
import { db } from '@/lib/firebase';
import { Submission, AppUser, Unit, Activity, LessonActivity, LessonTask } from '@/lib/types';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle, CardFooter } from '@/components/ui/card';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import { 
  ChevronLeft, 
  Save, 
  User, 
  Calendar, 
  BookOpen, 
  Type,
  CheckCircle2,
  AlertCircle
} from 'lucide-react';
import { useAuth } from '@/components/auth-provider';

export default function TeacherGradingDetailPage() {
  const { submissionId } = useParams();
  const { user } = useAuth();
  const router = useRouter();
  const [submission, setSubmission] = useState<Submission | null>(null);
  const [student, setStudent] = useState<AppUser | null>(null);
  const [unit, setUnit] = useState<Unit | null>(null);
  const [activity, setActivity] = useState<Activity | null>(null);
  const [lessonActivity, setLessonActivity] = useState<LessonActivity | null>(null);
  const [lessonTask, setLessonTask] = useState<LessonTask | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  const [score, setScore] = useState<number>(0);
  const [feedback, setFeedback] = useState<string>('');

  useEffect(() => {
    const fetchData = async () => {
      if (!submissionId) return;
      try {
        const subSnap = await getDoc(doc(db, 'submissions', submissionId as string));
        if (subSnap.exists()) {
          const subData = { id: subSnap.id, ...subSnap.data() } as Submission;
          setSubmission(subData);
          setScore(subData.teacherScore ?? subData.autoScore ?? 0);
          setFeedback(subData.feedbackText || '');

          // Fetch student
          const studentSnap = await getDoc(doc(db, 'users', subData.studentId));
          if (studentSnap.exists()) setStudent(studentSnap.data() as AppUser);

          // Fetch unit
          const unitSnap = await getDoc(doc(db, 'units', subData.unitId));
          if (unitSnap.exists()) {
            const unitData = unitSnap.data() as Unit;
            setUnit(unitData);
            
            if (unitData.activities?.length) {
              const foundLessonActivity = unitData.activities.find(a => a.id === subData.activityId) || null;
              const foundLessonTask = foundLessonActivity?.tasks?.find(task => task.id === subData.taskId) || null;
              setLessonActivity(foundLessonActivity);
              setLessonTask(foundLessonTask || null);
            }

            // Find legacy activity in unit stages
            const allActivities = [
              ...(unitData.preClass || []),
              ...(unitData.inClass || []),
              ...(unitData.postClass || []),
              ...(unitData.unitTest || [])
            ];
            const act = allActivities.find(a => a.id === subData.activityId);
            if (act) setActivity(act);
          }
        }
      } catch (error) {
        console.error("Error fetching submission details:", error);
      } finally {
        setLoading(false);
      }
    };

    fetchData();
  }, [submissionId]);

  const handleSaveGrade = async () => {
    if (!submissionId || !user) return;
    setSaving(true);
    try {
      await updateDoc(doc(db, 'submissions', submissionId as string), {
        teacherScore: score,
        feedbackText: feedback,
        status: 'graded',
        gradedAt: Date.now(),
        gradedBy: user.uid
      });
      router.push('/teacher/grading');
    } catch (error) {
      console.error("Error saving grade:", error);
    } finally {
      setSaving(false);
    }
  };

  if (loading) return <div className="flex justify-center py-12"><div className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary"></div></div>;
  if (!submission) return <div className="p-8 text-center">Submission not found.</div>;

  return (
    <div className="space-y-6 max-w-4xl mx-auto">
      <div className="flex items-center space-x-4">
        <Button variant="ghost" size="icon" onClick={() => router.push('/teacher/grading')}>
          <ChevronLeft className="h-4 w-4" />
        </Button>
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Review Submission</h1>
          <p className="text-sm text-muted-foreground">Evaluating student work for {unit?.title}</p>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
        <div className="md:col-span-2 space-y-6">
          {/* Activity Info */}
          <Card>
            <CardHeader className="bg-muted/30">
              <div className="flex justify-between items-start">
                <div>
                  <CardTitle className="text-xl">{lessonTask?.title || activity?.title || submission.type.toUpperCase()}</CardTitle>
                  <CardDescription className="mt-2">{lessonTask?.question || activity?.instructions || lessonActivity?.title}</CardDescription>
                </div>
                <Badge variant="outline" className="capitalize">{submission.skill || 'Integrated'}</Badge>
              </div>
            </CardHeader>
            <CardContent className="pt-6">
              {submission.audioUrl && (
                <div className="space-y-3 mb-6">
                  <p className="text-sm font-bold text-muted-foreground uppercase tracking-wider">Speaking Recording</p>
                  <audio controls className="w-full" src={submission.audioUrl}>
                    Your browser does not support the audio element.
                  </audio>
                </div>
              )}

              {activity?.type === 'mcq' && (
                <div className="space-y-4">
                  <p className="text-sm font-bold text-muted-foreground uppercase tracking-wider">Multiple Choice Answers</p>
                  {(activity as any).questions?.map((q: any, i: number) => {
                    const studentAns = submission.selectedAnswers?.[q.id];
                    const isCorrect = Number(studentAns) === q.correctIndex;
                    return (
                      <div key={q.id} className="p-3 rounded-lg border bg-muted/10">
                        <p className="text-sm font-medium">{i + 1}. {q.prompt}</p>
                        <div className="mt-2 flex items-center justify-between">
                          <p className="text-sm">
                            Student choice: <span className={isCorrect ? "text-green-600 font-bold" : "text-red-600 font-bold"}>
                              {q.options[Number(studentAns)] || 'No answer'}
                            </span>
                          </p>
                          {isCorrect ? <CheckCircle2 className="w-4 h-4 text-green-600" /> : <AlertCircle className="w-4 h-4 text-red-600" />}
                        </div>
                        {!isCorrect && (
                          <p className="text-xs text-muted-foreground mt-1">Correct: {q.options[q.correctIndex]}</p>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}

              {activity?.type === 'matching' && (
                <div className="space-y-4">
                  <p className="text-sm font-bold text-muted-foreground uppercase tracking-wider">Matching Answers</p>
                  {(activity as any).pairs?.map((pair: any, i: number) => {
                    const answer = submission.selectedAnswers?.[pair.id];
                    const isCorrect = String(answer).trim().toLowerCase() === String(pair.right).trim().toLowerCase();
                    return (
                      <div key={pair.id} className="p-3 rounded-lg border bg-muted/10">
                        <p className="text-sm font-medium">{i + 1}. {pair.left}</p>
                        <p className={isCorrect ? "text-green-600 font-bold" : "text-red-600 font-bold"}>
                          Student: {answer || 'No answer'}
                        </p>
                        {!isCorrect && <p className="text-xs text-muted-foreground">Correct: {pair.right}</p>}
                      </div>
                    );
                  })}
                </div>
              )}

              {activity?.type === 'trueFalse' && (
                <div className="space-y-4">
                  <p className="text-sm font-bold text-muted-foreground uppercase tracking-wider">True/False Answers</p>
                  {(activity as any).statements?.map((statement: any, i: number) => {
                    const answer = submission.selectedAnswers?.[statement.id];
                    const isCorrect = String(statement.isTrue) === String(answer);
                    return (
                      <div key={statement.id} className="p-3 rounded-lg border bg-muted/10">
                        <p className="text-sm font-medium">{i + 1}. {statement.statement}</p>
                        <p className={isCorrect ? "text-green-600 font-bold" : "text-red-600 font-bold"}>Student: {answer || 'No answer'}</p>
                        {!isCorrect && <p className="text-xs text-muted-foreground">Correct: {String(statement.isTrue)}</p>}
                      </div>
                    );
                  })}
                </div>
              )}

              {activity?.type === 'gapFill' && (
                <div className="space-y-4">
                  <p className="text-sm font-bold text-muted-foreground uppercase tracking-wider">Gap Fill Answers</p>
                  {(activity as any).answers?.map((answer: string, i: number) => {
                    const studentAnswer = submission.selectedAnswers?.[i];
                    const isCorrect = String(studentAnswer).trim().toLowerCase() === String(answer).trim().toLowerCase();
                    return (
                      <div key={i} className="p-3 rounded-lg border bg-muted/10">
                        <p className={isCorrect ? "text-green-600 font-bold" : "text-red-600 font-bold"}>Gap {i + 1}: {studentAnswer || 'No answer'}</p>
                        {!isCorrect && <p className="text-xs text-muted-foreground">Correct: {answer}</p>}
                      </div>
                    );
                  })}
                </div>
              )}

              {activity?.type === 'readingPassage' && (
                <div className="space-y-4">
                  <p className="text-sm font-bold text-muted-foreground uppercase tracking-wider">Passage Read</p>
                  <div className="p-4 rounded-lg bg-muted/10 text-sm whitespace-pre-wrap">
                    {submission.content === 'read' ? 'Student confirmed reading the assigned passage.' : submission.content}
                  </div>
                </div>
              )}

              {(submission.type === 'writingResponse' || lessonTask?.type === 'longAnswer' || lessonTask?.type === 'shortAnswer') && (
                <div className="space-y-4">
                  <p className="text-sm font-bold text-muted-foreground uppercase tracking-wider">Student Response</p>
                  <div className="p-6 rounded-xl border bg-white shadow-sm leading-relaxed whitespace-pre-wrap">
                    {submission.content}
                  </div>
                  <div className="text-xs text-muted-foreground">
                    Word count: {submission.content?.split(/\s+/).filter(Boolean).length || 0}
                  </div>
                </div>
              )}

              {lessonTask && !['longAnswer', 'shortAnswer'].includes(lessonTask.type) && (
                 <div className="space-y-4">
                    <p className="text-sm font-bold text-muted-foreground uppercase tracking-wider">Linked Task Answer</p>
                    <div className="p-4 rounded-lg border bg-muted/5 text-sm whitespace-pre-wrap">
                      {typeof submission.content === 'string' && submission.content
                        ? submission.content
                        : JSON.stringify(submission.selectedAnswers || submission.content, null, 2)}
                    </div>
                 </div>
              )}

              {(!lessonTask && (!activity || !['mcq', 'matching', 'trueFalse', 'gapFill', 'writingResponse'].includes(activity.type))) && (
                 <div className="space-y-4">
                    <p className="text-sm font-bold text-muted-foreground uppercase tracking-wider">Submission Content</p>
                    <div className="p-4 rounded-lg border bg-muted/5 text-sm whitespace-pre-wrap">
                      {typeof submission.content === 'string' ? submission.content : JSON.stringify(submission.selectedAnswers || submission.content, null, 2)}
                    </div>
                 </div>
              )}
            </CardContent>
          </Card>

          {/* Grading Form */}
          <Card className="border-primary/20 shadow-md">
            <CardHeader className="bg-primary/5">
              <CardTitle>Grading & Feedback</CardTitle>
              <CardDescription>Assign scores and provide constructive comments for the student.</CardDescription>
            </CardHeader>
            <CardContent className="pt-6 space-y-6">
              <div className="grid grid-cols-2 gap-6">
                <div className="space-y-2">
                  <Label htmlFor="score">Score (max {submission.maxScore})</Label>
                  <div className="flex items-center space-x-2">
                    <Input 
                      id="score" 
                      type="number" 
                      max={submission.maxScore} 
                      value={score} 
                      onChange={(e) => setScore(Number(e.target.value))}
                      className="text-lg font-bold"
                    />
                    <span className="text-muted-foreground font-bold">/ {submission.maxScore}</span>
                  </div>
                </div>
                <div className="flex items-end pb-1">
                   {submission.autoScore !== null && (
                     <p className="text-xs text-muted-foreground italic">
                       System suggested: {submission.autoScore} / {submission.maxScore}
                     </p>
                   )}
                </div>
              </div>

              <div className="space-y-2">
                <Label htmlFor="feedback">Feedback for student</Label>
                <Textarea 
                  id="feedback" 
                  placeholder="Tell the student what they did well and where they can improve..." 
                  className="min-h-[150px]"
                  value={feedback}
                  onChange={(e) => setFeedback(e.target.value)}
                />
              </div>
            </CardContent>
            <CardFooter className="border-t bg-muted/5 pt-6">
              <Button className="w-full" size="lg" onClick={handleSaveGrade} disabled={saving}>
                <Save className="mr-2 h-4 w-4" /> {saving ? 'Saving Grade...' : 'Publish Grade & Feedback'}
              </Button>
            </CardFooter>
          </Card>
        </div>

        <div className="space-y-6">
          <Card>
            <CardHeader>
              <CardTitle className="text-sm font-bold uppercase tracking-wider text-muted-foreground">Student Info</CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="flex items-center space-x-3">
                <div className="w-10 h-10 rounded-full bg-primary/10 flex items-center justify-center text-primary font-bold">
                  {student?.displayName.charAt(0)}
                </div>
                <div>
                  <p className="font-bold">{student?.displayName}</p>
                  <p className="text-xs text-muted-foreground">{student?.email}</p>
                </div>
              </div>
              <div className="pt-4 space-y-2 border-t">
                 <div className="flex items-center justify-between text-xs">
                   <span className="text-muted-foreground flex items-center"><User className="w-3 h-3 mr-1" /> CEFR Level</span>
                   <Badge variant="outline">{student?.level || 'N/A'}</Badge>
                 </div>
                 <div className="flex items-center justify-between text-xs">
                   <span className="text-muted-foreground flex items-center"><Calendar className="w-3 h-3 mr-1" /> Submitted</span>
                   <span className="font-medium">{new Date(submission.createdAt).toLocaleDateString()}</span>
                 </div>
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="text-sm font-bold uppercase tracking-wider text-muted-foreground">Unit Progress</CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
               <div className="flex items-center space-x-3">
                 <div className="bg-primary/10 p-2 rounded-lg">
                    <BookOpen className="w-5 h-5 text-primary" />
                 </div>
                 <p className="text-sm font-medium">{unit?.title}</p>
               </div>
               <div className="pt-4 space-y-2 border-t">
                  <div className="flex items-center justify-between text-xs">
                    <span className="text-muted-foreground capitalize">Stage: {submission.stage}</span>
                  </div>
               </div>
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
}
