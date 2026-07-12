'use client';

import React, { useEffect, useMemo, useState } from 'react';
import { addDoc, collection, getDocs, query, where } from 'firebase/firestore';
import {
  ArrowLeft,
  BookOpen,
  Check,
  CheckCircle2,
  FileText,
  Headphones,
  Image as ImageIcon,
  Link as LinkIcon,
  Lock,
  Video,
} from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useAuth } from '@/components/auth-provider';
import { db } from '@/lib/firebase';
import {
  Activity,
  FeedbackMode,
  InputBlock,
  InputBlockType,
  LessonActivity,
  LessonTask,
  LessonTaskType,
  Submission,
  Unit,
  VocabItem,
} from '@/lib/types';
import { cn } from '@/lib/utils';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Progress } from '@/components/ui/progress';
import { RadioGroup, RadioGroupItem } from '@/components/ui/radio-group';
import { Textarea } from '@/components/ui/textarea';

const normalizeAnswer = (value: unknown) => String(value ?? '').trim().toLowerCase();

const inputLabels: Record<InputBlockType, string> = {
  youtube: 'Video',
  text: 'Text',
  image: 'Image',
  audio: 'Listening',
  file: 'Resource',
  vocabulary: 'Vocabulary',
};

const taskLabels: Record<LessonTaskType, string> = {
  mcq: 'Multiple Choice',
  trueFalse: 'True / False',
  shortAnswer: 'Short Answer',
  longAnswer: 'Essay Writing',
  matching: 'Matching',
  gapFill: 'Gap Fill',
};

interface UnitPlayerProps {
  unit: Unit;
}

export function UnitPlayer({ unit }: UnitPlayerProps) {
  const { user, profile } = useAuth();
  const router = useRouter();
  const [submissions, setSubmissions] = useState<Record<string, Submission>>({});
  const [loading, setLoading] = useState(true);

  const activities = useMemo(() => getVisibleActivities(unit), [unit]);
  const learningActivities = activities.filter((activity) => activity.stage !== 'unitTest');
  const unitTestActivity = activities.find((activity) => activity.stage === 'unitTest');
  const tasks = learningActivities.flatMap((activity) => activity.tasks || []);
  const completedCount = tasks.filter((task) => submissions[task.id]).length;
  const progress = tasks.length ? (completedCount / tasks.length) * 100 : 0;

  useEffect(() => {
    if (!user || !unit.id) {
      setLoading(false);
      return;
    }
    fetchSubmissions();
  }, [user?.uid, unit.id]);

  const fetchSubmissions = async () => {
    try {
      const q = query(
        collection(db, 'submissions'),
        where('studentId', '==', user?.uid),
        where('unitId', '==', unit.id)
      );
      const snapshot = await getDocs(q);
      const next: Record<string, Submission> = {};
      snapshot.docs.forEach((submissionDoc) => {
        const submission = { id: submissionDoc.id, ...submissionDoc.data() } as Submission;
        if (submission.taskId) next[submission.taskId] = submission;
        else if (submission.activityId) next[submission.activityId] = submission;
      });
      setSubmissions(next);
    } catch (error) {
      console.error('Error fetching submissions:', error);
    } finally {
      setLoading(false);
    }
  };

  const saveSubmission = async (activity: LessonActivity, task: LessonTask, answerData: any) => {
    if (!user || !unit.id || submissions[task.id]) return;

    const submissionData: Omit<Submission, 'id'> = {
      studentId: user.uid,
      classId: profile?.classId || '',
      unitId: unit.id,
      stage: activity.stage || 'activityFlow',
      activityId: activity.id,
      taskId: task.id,
      type: task.type as any,
      skill: null,
      ...answerData,
      autoScore: answerData.autoScore ?? null,
      maxScore: task.points,
      teacherScore: null,
      status: task.feedbackMode === 'teacher_review' ? 'needs_review' : 'submitted',
      feedbackMode: task.feedbackMode,
      createdAt: Date.now(),
    };

    try {
      const docRef = await addDoc(collection(db, 'submissions'), submissionData);
      setSubmissions((current) => ({
        ...current,
        [task.id]: { id: docRef.id, ...submissionData } as Submission,
      }));
    } catch (error) {
      console.error('Error saving submission:', error);
    }
  };

  const saveUnitTest = async (activity: LessonActivity, answers: Record<string, any>) => {
    if (!user || !unit.id) return;

    try {
      const saved = await Promise.all(activity.tasks.map(async (task) => {
        const answer = answers[task.id];
        const result = gradeTask(task, answer);
        const submissionData: Omit<Submission, 'id'> = {
          studentId: user.uid,
          classId: profile?.classId || '',
          unitId: unit.id,
          stage: 'unitTest',
          activityId: activity.id,
          taskId: task.id,
          type: task.type as any,
          skill: null,
          selectedAnswers: typeof answer === 'object' ? answer : undefined,
          content: typeof answer === 'string' ? answer : undefined,
          autoScore: result.autoScore,
          maxScore: task.points,
          teacherScore: null,
          status: task.feedbackMode === 'teacher_review' ? 'needs_review' : 'submitted',
          feedbackMode: task.feedbackMode,
          isCorrect: result.isCorrect,
          createdAt: Date.now(),
        };
        const docRef = await addDoc(collection(db, 'submissions'), submissionData);
        return [task.id, { id: docRef.id, ...submissionData } as Submission] as const;
      }));
      setSubmissions((current) => ({ ...current, ...Object.fromEntries(saved) }));
    } catch (error) {
      console.error('Error submitting unit test:', error);
    }
  };

  if (loading) {
    return <div className="flex justify-center py-12"><div className="h-8 w-8 animate-spin rounded-full border-b-2 border-primary" /></div>;
  }

  if (unit.status !== 'published') {
    return (
      <EmptyState
        title="Unit is not published"
        description="This unit is still a draft and is not available to students."
        onBack={() => router.push('/student/units')}
      />
    );
  }

  if (activities.length === 0) {
    return (
      <EmptyState
        title="No published activities"
        description="Your teacher has not published any activities in this unit yet."
        onBack={() => router.push('/student/units')}
      />
    );
  }

  return (
    <div className="mx-auto max-w-4xl space-y-8 pb-20">
      <div className="relative z-10 border-b bg-background py-4">
        <div className="flex items-center justify-between gap-4">
          <Button variant="ghost" onClick={() => router.push('/student/units')}>
            <ArrowLeft className="mr-2 h-4 w-4" /> Back to Units
          </Button>
          <Badge variant="outline">{completedCount}/{tasks.length} tasks completed</Badge>
        </div>
        <div className="mt-4 space-y-2">
          <div className="flex items-end justify-between gap-4">
            <div>
              <h1 className="text-2xl font-bold tracking-tight">{unit.title}</h1>
              {unit.topic && <p className="text-sm text-muted-foreground">{unit.topic}</p>}
            </div>
            <span className="text-sm font-semibold text-primary">{Math.round(progress)}%</span>
          </div>
          <Progress value={progress} className="h-2" />
        </div>
      </div>

      {learningActivities.map((activity, activityIndex) => (
        <section key={activity.id} className="scroll-mt-28 space-y-5">
          <div className="space-y-1">
            <p className="text-xs font-bold uppercase tracking-widest text-muted-foreground">
              {formatStage(activity.stage)} - Activity {activityIndex + 1}
            </p>
            <h2 className="text-2xl font-bold">{activity.title}</h2>
            {activity.description && <p className="text-muted-foreground">{activity.description}</p>}
          </div>

          {[...activity.inputBlocks].sort((a, b) => a.order - b.order).map((block) => (
            <InputBlockRenderer key={block.id} block={block} />
          ))}

          {[...activity.tasks].sort((a, b) => a.order - b.order).map((task, taskIndex) => (
            <TaskRenderer
              key={task.id}
              activity={activity}
              task={task}
              taskNumber={taskIndex + 1}
              submission={submissions[task.id]}
              onSubmit={(answerData) => saveSubmission(activity, task, answerData)}
            />
          ))}
        </section>
      ))}

      {unitTestActivity && unitTestActivity.tasks.length > 0 && (
        <UnitTestPlayer
          activity={unitTestActivity}
          submissions={submissions}
          onSubmit={(answers) => saveUnitTest(unitTestActivity, answers)}
        />
      )}
    </div>
  );
}

function EmptyState({ title, description, onBack }: { title: string; description: string; onBack: () => void }) {
  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <Button variant="ghost" onClick={onBack}>
        <ArrowLeft className="mr-2 h-4 w-4" /> Back to Units
      </Button>
      <Card>
        <CardHeader>
          <CardTitle>{title}</CardTitle>
          <CardDescription>{description}</CardDescription>
        </CardHeader>
      </Card>
    </div>
  );
}

function InputBlockRenderer({ block }: { block: InputBlock }) {
  return (
    <Card className="overflow-hidden">
      <CardHeader className="pb-3">
        <div className="flex items-center gap-2">
          {block.type === 'youtube' && <Video className="h-4 w-4 text-primary" />}
          {block.type === 'text' && <FileText className="h-4 w-4 text-primary" />}
          {block.type === 'image' && <ImageIcon className="h-4 w-4 text-primary" />}
          {block.type === 'audio' && <Headphones className="h-4 w-4 text-primary" />}
          {block.type === 'file' && <LinkIcon className="h-4 w-4 text-primary" />}
          {block.type === 'vocabulary' && <BookOpen className="h-4 w-4 text-primary" />}
          <CardTitle className="text-lg">{block.title || inputLabels[block.type]}</CardTitle>
        </div>
      </CardHeader>
      <CardContent className="space-y-4">
        {block.type === 'youtube' && block.url && (
          <div className="aspect-video overflow-hidden rounded-md bg-black">
            <iframe
              className="h-full w-full"
              src={toYouTubeEmbedUrl(block.url)}
              title={block.title || 'YouTube video'}
              allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
              allowFullScreen
            />
          </div>
        )}
        {block.type === 'image' && block.url && (
          <img src={block.url} alt={block.title || 'Activity image'} className="max-h-[520px] w-full rounded-md object-contain" />
        )}
        {block.type === 'audio' && block.url && (
          <audio controls className="w-full" src={block.url}>
            Your browser does not support the audio element.
          </audio>
        )}
        {block.type === 'file' && (block.fileUrl || block.url) && (
          <a href={block.fileUrl || block.url} target="_blank" rel="noreferrer" className="inline-flex items-center gap-2 rounded-md border px-3 py-2 text-sm font-medium hover:bg-muted">
            <LinkIcon className="h-4 w-4" /> Open resource
          </a>
        )}
        {block.type === 'vocabulary' && <VocabularyRenderer items={(block.metadata?.items as VocabItem[] | undefined) || []} />}
        {block.content && <div className="whitespace-pre-wrap rounded-md bg-muted/30 p-4 leading-relaxed">{block.content}</div>}
      </CardContent>
    </Card>
  );
}

function UnitTestPlayer({
  activity,
  submissions,
  onSubmit,
}: {
  activity: LessonActivity;
  submissions: Record<string, Submission>;
  onSubmit: (answers: Record<string, any>) => Promise<void>;
}) {
  const tasks = [...activity.tasks].sort((a, b) => a.order - b.order);
  const [answers, setAnswers] = useState<Record<string, any>>({});
  const [submitting, setSubmitting] = useState(false);
  const submitted = tasks.some((task) => submissions[task.id]);
  const allAnswered = tasks.every((task) => hasAnswer(task, answers[task.id]));

  const submit = async () => {
    if (!allAnswered || submitting) return;
    setSubmitting(true);
    await onSubmit(answers);
    setSubmitting(false);
  };

  return (
    <Card className="border-primary/30">
      <CardHeader>
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <Badge variant="secondary" className="mb-2">Unit Test</Badge>
            <CardTitle>{activity.title || 'Unit Test'}</CardTitle>
            <CardDescription className="mt-2">{activity.description || 'Answer every question before submitting the complete test.'}</CardDescription>
          </div>
          <Badge variant="outline">{tasks.length} questions</Badge>
        </div>
      </CardHeader>
      <CardContent className="space-y-6">
        {tasks.map((task, index) => (
          <div key={task.id} className="rounded-lg border p-4">
            <div className="mb-4">
              <p className="text-sm font-semibold text-muted-foreground">Question {index + 1} · {taskLabels[task.type]}</p>
              <p className="mt-1 font-medium">{task.question || task.title}</p>
              {task.instruction && <p className="mt-1 text-sm text-muted-foreground">{task.instruction}</p>}
            </div>

            {task.type === 'mcq' && (
              <RadioGroup value={String(answers[task.id] || '')} disabled={submitted} onValueChange={(value) => setAnswers((current) => ({ ...current, [task.id]: value }))}>
                <div className="space-y-2">
                  {(task.options || []).sort((a, b) => a.order - b.order).map((option) => (
                    <div key={option.id} className="flex items-center gap-3 rounded-md border p-3">
                      <RadioGroupItem id={`unit-test-${task.id}-${option.id}`} value={option.value} />
                      <Label htmlFor={`unit-test-${task.id}-${option.id}`} className="flex-1 cursor-pointer">{option.label}</Label>
                    </div>
                  ))}
                </div>
              </RadioGroup>
            )}

            {task.type === 'trueFalse' && (
              <div className="space-y-4">
                {(task.statements || []).sort((a, b) => a.order - b.order).map((statement, statementIndex) => (
                  <div key={statement.id} className="rounded-md border p-3">
                    <p className="mb-3 text-sm font-medium">{statementIndex + 1}. {statement.statement}</p>
                    <RadioGroup value={answers[task.id]?.[statement.id] || ''} disabled={submitted} onValueChange={(value) => setAnswers((current) => ({ ...current, [task.id]: { ...current[task.id], [statement.id]: value } }))} className="flex gap-4">
                      <div className="flex items-center gap-2"><RadioGroupItem value="true" id={`unit-test-${statement.id}-true`} /><Label htmlFor={`unit-test-${statement.id}-true`}>True</Label></div>
                      <div className="flex items-center gap-2"><RadioGroupItem value="false" id={`unit-test-${statement.id}-false`} /><Label htmlFor={`unit-test-${statement.id}-false`}>False</Label></div>
                    </RadioGroup>
                  </div>
                ))}
              </div>
            )}

            {task.type === 'shortAnswer' && (
              <Textarea
                className="min-h-28"
                disabled={submitted}
                value={answers[task.id] || ''}
                onChange={(event) => setAnswers((current) => ({ ...current, [task.id]: event.target.value }))}
                placeholder="Type your answer here..."
              />
            )}
          </div>
        ))}

        {submitted ? (
          <div className="rounded-md border bg-green-50 p-4 text-sm font-medium text-green-800">Your unit test has been submitted.</div>
        ) : (
          <div className="space-y-2">
            <Button className="w-full" size="lg" onClick={submit} disabled={!allAnswered || submitting}>
              {submitting ? 'Submitting Unit Test...' : 'Submit Unit Test'}
            </Button>
            {!allAnswered && <p className="text-center text-sm text-muted-foreground">Answer every question to enable submission.</p>}
          </div>
        )}
      </CardContent>
    </Card>
  );
}

function VocabularyRenderer({ items }: { items: VocabItem[] }) {
  if (!items.length) return <p className="text-sm text-muted-foreground">No vocabulary has been added yet.</p>;

  return (
    <div className="grid gap-3 sm:grid-cols-2">
      {items.map((item) => (
        <div key={item.id} className="rounded-md border bg-muted/30 p-4">
          <div className="flex items-baseline justify-between gap-3">
            <p className="font-semibold">{item.word}</p>
            {item.translation && <p className="text-sm text-muted-foreground">{item.translation}</p>}
          </div>
          {item.exampleSentence && <p className="mt-2 text-sm text-muted-foreground">{item.exampleSentence}</p>}
        </div>
      ))}
    </div>
  );
}

function TaskRenderer({
  activity,
  task,
  taskNumber,
  submission,
  onSubmit,
}: {
  activity: LessonActivity;
  task: LessonTask;
  taskNumber: number;
  submission?: Submission;
  onSubmit: (answerData: any) => void;
}) {
  const [answer, setAnswer] = useState<any>(submission?.selectedAnswers || submission?.content || '');
  const locked = !!submission;

  useEffect(() => {
    setAnswer(submission?.selectedAnswers || submission?.content || '');
  }, [submission?.id, task.id]);

  const submit = () => {
    const result = gradeTask(task, answer);
    onSubmit({
      selectedAnswers: typeof answer === 'object' ? answer : undefined,
      content: typeof answer === 'string' ? answer : undefined,
      autoScore: result.autoScore,
      isCorrect: result.isCorrect,
    });
  };

  return (
    <Card className={cn(locked && 'border-green-200 bg-green-50/30')}>
      <CardHeader className="pb-4">
        <div className="flex items-start justify-between gap-4">
          <div>
            <div className="mb-2 flex flex-wrap items-center gap-2">
              <Badge variant="outline">Task {taskNumber}</Badge>
              <Badge variant="secondary">{taskLabels[task.type]}</Badge>
              <Badge variant="outline">{task.points} pts</Badge>
            </div>
            <CardTitle className="text-lg">{task.question || task.title}</CardTitle>
            {task.instruction && <CardDescription className="mt-2">{task.instruction}</CardDescription>}
          </div>
          {locked && (
            <div className="flex items-center gap-2 rounded-full bg-green-100 px-3 py-1 text-xs font-semibold text-green-700">
              <Lock className="h-3.5 w-3.5" /> Submitted
            </div>
          )}
        </div>
      </CardHeader>
      <CardContent className="space-y-4">
        {task.type === 'mcq' && (
          <RadioGroup value={String(answer || '')} disabled={locked} onValueChange={(value) => setAnswer(value)}>
            <div className="space-y-2">
              {(task.options || []).sort((a, b) => a.order - b.order).map((option) => (
                <div key={option.id} className={cn(
                  'flex items-center gap-3 rounded-md border p-3',
                  answer === option.value ? 'border-primary bg-primary/5' : '',
                  shouldShowFeedback(task.feedbackMode, submission) && option.isCorrect ? 'border-green-300 bg-green-50' : '',
                  shouldShowFeedback(task.feedbackMode, submission) && answer === option.value && !option.isCorrect ? 'border-red-300 bg-red-50' : ''
                )}>
                  <RadioGroupItem id={`${task.id}-${option.id}`} value={option.value} />
                  <Label htmlFor={`${task.id}-${option.id}`} className="flex-1 cursor-pointer">{option.label}</Label>
                  {shouldShowFeedback(task.feedbackMode, submission) && option.isCorrect && <Check className="h-4 w-4 text-green-600" />}
                </div>
              ))}
            </div>
          </RadioGroup>
        )}

        {task.type === 'trueFalse' && (
          <div className="space-y-4">
            {(task.statements || []).sort((a, b) => a.order - b.order).map((statement, index) => (
              <div key={statement.id} className="rounded-md border p-3">
                <p className="mb-3 font-medium">{index + 1}. {statement.statement}</p>
                <RadioGroup value={answer?.[statement.id] || ''} disabled={locked} onValueChange={(value) => setAnswer({ ...answer, [statement.id]: value })} className="flex gap-4">
                  <div className="flex items-center gap-2">
                    <RadioGroupItem value="true" id={`${statement.id}-true`} />
                    <Label htmlFor={`${statement.id}-true`}>True</Label>
                  </div>
                  <div className="flex items-center gap-2">
                    <RadioGroupItem value="false" id={`${statement.id}-false`} />
                    <Label htmlFor={`${statement.id}-false`}>False</Label>
                  </div>
                </RadioGroup>
              </div>
            ))}
          </div>
        )}

        {task.type === 'matching' && (
          <div className="space-y-3">
            {(task.pairs || []).sort((a, b) => a.order - b.order).map((pair, index) => (
              <div key={pair.id} className="grid gap-3 rounded-md border p-3 md:grid-cols-[1fr_240px]">
                <p className="font-medium">{index + 1}. {pair.left}</p>
                <select
                  className="h-10 rounded-md border bg-background px-3 text-sm"
                  disabled={locked}
                  value={answer?.[pair.id] || ''}
                  onChange={(event) => setAnswer({ ...answer, [pair.id]: event.target.value })}
                >
                  <option value="">Choose match...</option>
                  {[...(task.pairs || [])].sort((a, b) => a.right.localeCompare(b.right)).map((option) => (
                    <option key={option.id} value={option.right}>{option.right}</option>
                  ))}
                </select>
              </div>
            ))}
          </div>
        )}

        {task.type === 'gapFill' && (
          <div className="rounded-md border p-4 text-lg leading-10">
            {(task.textWithGaps || '').split(/(\[[^\]]+\])/g).map((part, index, parts) => {
              if (!/^\[[^\]]+\]$/.test(part)) return <span key={index}>{part}</span>;
              const gapIndex = parts.slice(0, index).filter((item) => /^\[[^\]]+\]$/.test(item)).length;
              return (
                <Input
                  key={index}
                  className="mx-1 inline-flex h-9 w-32"
                  disabled={locked}
                  value={answer?.[gapIndex] || ''}
                  onChange={(event) => setAnswer({ ...answer, [gapIndex]: event.target.value })}
                />
              );
            })}
          </div>
        )}

        {(task.type === 'shortAnswer' || task.type === 'longAnswer') && (
          <Textarea
            className={task.type === 'longAnswer' ? 'min-h-48' : 'min-h-28'}
            disabled={locked}
            value={typeof answer === 'string' ? answer : ''}
            onChange={(event) => setAnswer(event.target.value)}
            placeholder="Type your answer here..."
          />
        )}

        {locked && <Feedback task={task} submission={submission} />}

        {!locked && (
          <Button className="w-full" onClick={submit} disabled={!hasAnswer(task, answer)}>
            Submit once
          </Button>
        )}
      </CardContent>
    </Card>
  );
}

function Feedback({ task, submission }: { task: LessonTask; submission?: Submission }) {
  if (!submission || task.feedbackMode === 'none') return null;
  if (task.feedbackMode === 'teacher_review') {
    return <div className="rounded-md border bg-amber-50 p-3 text-sm text-amber-800">Submitted for teacher review.</div>;
  }
  if (!shouldShowFeedback(task.feedbackMode, submission)) return null;
  const score = submission.autoScore ?? 0;
  return (
    <div className="flex items-center gap-2 rounded-md border bg-muted/30 p-3 text-sm">
      <CheckCircle2 className="h-4 w-4 text-primary" />
      Score: {Math.round(score * 10) / 10} / {submission.maxScore}
    </div>
  );
}

function shouldShowFeedback(mode: FeedbackMode, submission?: Submission) {
  if (!submission) return false;
  return mode === 'instant' || mode === 'after_submit';
}

function hasAnswer(task: LessonTask, answer: any) {
  if (task.type === 'mcq') return answer !== '' && answer !== undefined;
  if (task.type === 'shortAnswer' || task.type === 'longAnswer') return String(answer || '').trim().length > 1;
  if (task.type === 'trueFalse') return (task.statements || []).every((statement) => answer?.[statement.id]);
  if (task.type === 'matching') return (task.pairs || []).every((pair) => answer?.[pair.id]);
  if (task.type === 'gapFill') return (task.answers || []).every((_, index) => answer?.[index]);
  return false;
}

function gradeTask(task: LessonTask, answer: any): { autoScore: number | null; isCorrect: boolean | null } {
  if (task.feedbackMode === 'teacher_review' || task.type === 'longAnswer') return { autoScore: null, isCorrect: null };

  if (task.type === 'mcq') {
    const correct = (task.options || []).find((option) => option.isCorrect);
    const isCorrect = !!correct && answer === correct.value;
    return { autoScore: isCorrect ? task.points : 0, isCorrect };
  }

  if (task.type === 'trueFalse') {
    const statements = task.statements || [];
    const correct = statements.filter((statement) => String(statement.isTrue) === answer?.[statement.id]).length;
    const ratio = statements.length ? correct / statements.length : 0;
    return { autoScore: ratio * task.points, isCorrect: ratio === 1 };
  }

  if (task.type === 'matching') {
    const pairs = task.pairs || [];
    const correct = pairs.filter((pair) => normalizeAnswer(answer?.[pair.id]) === normalizeAnswer(pair.right)).length;
    const ratio = pairs.length ? correct / pairs.length : 0;
    return { autoScore: ratio * task.points, isCorrect: ratio === 1 };
  }

  if (task.type === 'gapFill') {
    const answers = task.answers || [];
    const correct = answers.filter((expected, index) => normalizeAnswer(answer?.[index]) === normalizeAnswer(expected)).length;
    const ratio = answers.length ? correct / answers.length : 0;
    return { autoScore: ratio * task.points, isCorrect: ratio === 1 };
  }

  if (task.type === 'shortAnswer') {
    const keywords = (task.keywords || []).filter(Boolean);
    if (keywords.length === 0) return { autoScore: null, isCorrect: null };
    const correct = keywords.filter((keyword) => normalizeAnswer(answer).includes(normalizeAnswer(keyword))).length;
    const ratio = correct / keywords.length;
    return { autoScore: ratio * task.points, isCorrect: ratio === 1 };
  }

  return { autoScore: null, isCorrect: null };
}

function getVisibleActivities(unit: Unit): LessonActivity[] {
  if (unit.activities?.length) {
    return unit.activities
      .filter((activity) => activity.status === 'published')
      .map((activity) => ({
        ...activity,
        stage: activity.stage || 'preClass',
        inputBlocks: [...(activity.inputBlocks || [])].sort((a, b) => a.order - b.order),
        tasks: [...(activity.tasks || [])].sort((a, b) => a.order - b.order),
      }))
      .sort((a, b) => a.order - b.order);
  }

  const inputTypes = new Set(['instructions', 'videoEmbed', 'listeningAudio', 'readingPassage', 'vocabularySet']);
  const stages = [
    { key: 'preClass' as const, title: 'Pre-Class' },
    { key: 'inClass' as const, title: 'In-Class' },
    { key: 'postClass' as const, title: 'Post-Class' },
    { key: 'unitTest' as const, title: 'Unit Test' },
  ];

  return stages.flatMap((stage, stageIndex) => {
    const legacy = unit[stage.key] || [];
    if (legacy.length === 0) return [];

    const inputBlocks: InputBlock[] = [];
    const tasks: LessonTask[] = [];

    legacy.forEach((activity) => {
      if (inputTypes.has(activity.type)) inputBlocks.push(convertLegacyInput(activity, inputBlocks.length + 1));
      else tasks.push(convertLegacyTask(activity, tasks.length + 1));
    });

    return [{
      id: `legacy-${stage.key}`,
      stage: stage.key,
      title: stage.title,
      description: 'Activities from this unit.',
      order: stageIndex + 1,
      status: 'published',
      inputBlocks,
      tasks,
    } satisfies LessonActivity];
  });
}

function formatStage(stage?: string) {
  if (stage === 'preClass') return 'Pre-Class';
  if (stage === 'inClass') return 'In-Class';
  if (stage === 'postClass') return 'Post-Class';
  if (stage === 'unitTest') return 'Unit Test';
  return 'Activity';
}

function convertLegacyInput(activity: Activity, order: number): InputBlock {
  if (activity.type === 'videoEmbed') return { id: activity.id, type: 'youtube', title: activity.title, url: activity.videoUrl, content: activity.instructions, order };
  if (activity.type === 'listeningAudio') return { id: activity.id, type: 'audio', title: activity.title, url: activity.audioUrl, content: activity.transcript || activity.instructions, order };
  if (activity.type === 'readingPassage') return { id: activity.id, type: 'text', title: activity.title, content: activity.passage, order };
  if (activity.type === 'vocabularySet') {
    return {
      id: activity.id,
      type: 'text',
      title: activity.title,
      content: activity.items.map((item) => `${item.word} - ${item.translation}${item.exampleSentence ? `\n${item.exampleSentence}` : ''}`).join('\n\n'),
      order,
    };
  }
  return { id: activity.id, type: 'text', title: activity.title, content: (activity as any).content || activity.instructions || '', order };
}

function convertLegacyTask(activity: Activity, order: number): LessonTask {
  const base: LessonTask = {
    id: activity.id,
    type: mapLegacyTaskType(activity.type),
    title: activity.title,
    question: (activity as any).prompt || activity.title,
    instruction: activity.instructions,
    order,
    points: activity.points || 10,
    required: true,
    feedbackMode: activity.type === 'writingResponse' || activity.type === 'audioResponse' ? 'teacher_review' : 'instant',
    attemptsAllowed: 1,
  };

  if (activity.type === 'mcq') {
    const firstQuestion = activity.questions?.[0];
    return {
      ...base,
      question: firstQuestion?.prompt || activity.title,
      options: (firstQuestion?.options || []).map((label, index) => ({
        id: `${activity.id}-${index}`,
        label,
        value: String(index),
        isCorrect: index === firstQuestion?.correctIndex,
        order: index + 1,
      })),
    };
  }

  if (activity.type === 'trueFalse') return { ...base, statements: activity.statements.map((statement, index) => ({ ...statement, order: index + 1 })) };
  if (activity.type === 'matching') return { ...base, pairs: activity.pairs.map((pair, index) => ({ ...pair, order: index + 1 })) };
  if (activity.type === 'gapFill') return { ...base, textWithGaps: activity.textWithGaps, answers: activity.answers };
  if (activity.type === 'shortAnswer') return { ...base, keywords: activity.keywords };
  return base;
}

function mapLegacyTaskType(type: string): LessonTaskType {
  if (type === 'trueFalse') return 'trueFalse';
  if (type === 'matching') return 'matching';
  if (type === 'gapFill') return 'gapFill';
  if (type === 'shortAnswer') return 'shortAnswer';
  if (type === 'writingResponse' || type === 'reflection' || type === 'audioResponse') return 'longAnswer';
  return 'mcq';
}

function toYouTubeEmbedUrl(url: string) {
  try {
    const parsed = new URL(url);
    if (parsed.hostname.includes('youtu.be')) return `https://www.youtube.com/embed/${parsed.pathname.slice(1)}`;
    if (parsed.hostname.includes('youtube.com')) {
      const videoId = parsed.searchParams.get('v');
      if (videoId) return `https://www.youtube.com/embed/${videoId}`;
    }
  } catch {
    return url.replace('watch?v=', 'embed/');
  }
  return url.replace('watch?v=', 'embed/');
}
