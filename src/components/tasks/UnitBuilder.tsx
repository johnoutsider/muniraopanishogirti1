'use client';

import React, { useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import { addDoc, collection, doc, updateDoc } from 'firebase/firestore';
import {
  ArrowLeft,
  BookOpen,
  CheckCircle,
  ClipboardList,
  FileText,
  GripVertical,
  Headphones,
  Image as ImageIcon,
  Link as LinkIcon,
  ListTodo,
  Plus,
  Save,
  Trash2,
  Type,
  Video,
} from 'lucide-react';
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
  Level,
  PublishStatus,
  Stage,
  Unit,
  VocabItem,
} from '@/lib/types';
import { cn } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Textarea } from '@/components/ui/textarea';

const generateId = () => Math.random().toString(36).slice(2, 10);
const sortableStages = ['preClass', 'inClass', 'postClass', 'unitTest'] as const;
type ActivityStage = Stage | 'unitTest';

const stageLabels: Record<ActivityStage, string> = {
  preClass: 'Pre-Class',
  inClass: 'In-Class',
  postClass: 'Post-Class',
  unitTest: 'Unit Test',
};

const inputLabels: Record<InputBlockType, string> = {
  youtube: 'YouTube',
  text: 'Text',
  image: 'Image',
  audio: 'Audio',
  file: 'File',
  vocabulary: 'Vocabulary',
};

const taskLabels: Record<LessonTaskType, string> = {
  mcq: 'MCQ',
  trueFalse: 'True / False',
  shortAnswer: 'Short Answer',
  longAnswer: 'Essay Writing',
  matching: 'Matching',
  gapFill: 'Gap Fill',
};

const defaultFeedbackMode = (type: LessonTaskType): FeedbackMode =>
  type === 'shortAnswer' || type === 'longAnswer' ? 'teacher_review' : 'instant';

const createLessonActivity = (order: number, stage: ActivityStage = 'preClass'): LessonActivity => ({
  id: generateId(),
  stage,
  title: `Activity ${order}`,
  description: '',
  order,
  status: 'draft',
  inputBlocks: [],
  tasks: [],
  createdAt: Date.now(),
  updatedAt: Date.now(),
});

const createInputBlock = (type: InputBlockType, order: number, activityId: string): InputBlock => ({
  id: generateId(),
  activityId,
  type,
  title: `${inputLabels[type]} input`,
  content: type === 'text' ? '' : undefined,
  url: type === 'youtube' || type === 'image' || type === 'audio' || type === 'file' ? '' : undefined,
  fileUrl: type === 'file' ? '' : undefined,
  order,
  metadata: type === 'vocabulary' ? { items: [] } : {},
});

function moveUnitVocabularyToInputs(unit: Unit | undefined, activities: LessonActivity[]): LessonActivity[] {
  const vocabulary = unit?.keyVocabulary || [];
  if (!vocabulary.length) return activities;

  const vocabularyBlock: InputBlock = {
    id: generateId(),
    type: 'vocabulary',
    title: 'Vocabulary',
    order: 1,
    metadata: { items: vocabulary },
  };

  if (!activities.length) {
    return [{
      ...createLessonActivity(1),
      title: 'Vocabulary',
      inputBlocks: [vocabularyBlock],
    }];
  }

  const [firstActivity, ...remainingActivities] = activities;
  return [{
    ...firstActivity,
    inputBlocks: [
      vocabularyBlock,
      ...firstActivity.inputBlocks.map((block, index) => ({ ...block, order: index + 2 })),
    ],
  }, ...remainingActivities];
}

const createLessonTask = (type: LessonTaskType, order: number, activityId: string): LessonTask => {
  const base: LessonTask = {
    id: generateId(),
    activityId,
    inputBlockId: null,
    type,
    title: taskLabels[type],
    question: '',
    instruction: '',
    order,
    points: 10,
    required: true,
    feedbackMode: defaultFeedbackMode(type),
    attemptsAllowed: 1,
  };

  if (type === 'mcq') {
    return {
      ...base,
      question: 'Choose the correct answer.',
      options: [0, 1, 2, 3].map((index) => ({
        id: generateId(),
        label: '',
        value: String(index),
        isCorrect: index === 0,
        order: index + 1,
      })),
    };
  }

  if (type === 'trueFalse') {
    return {
      ...base,
      question: 'Decide if the statements are true or false.',
      statements: [{ id: generateId(), statement: '', isTrue: true, order: 1 }],
    };
  }

  if (type === 'matching') {
    return {
      ...base,
      question: 'Match the items.',
      pairs: [{ id: generateId(), left: '', right: '', order: 1 }],
    };
  }

  if (type === 'gapFill') {
    return {
      ...base,
      question: 'Fill in the gaps.',
      textWithGaps: 'I [am] a student.',
      answers: ['am'],
    };
  }

  return base;
};

function migrateLegacyActivities(unit?: Unit): LessonActivity[] {
  if (!unit) return [];
  if (unit.activities?.length) {
    return unit.activities
      .map((activity, index) => ({
        ...activity,
        stage: activity.stage || 'preClass',
        status: activity.status || 'draft',
        order: activity.order || index + 1,
        inputBlocks: (activity.inputBlocks || []).map((block, blockIndex) => ({ ...block, order: block.order || blockIndex + 1 })),
        tasks: (activity.tasks || []).map((task, taskIndex) => ({
          ...task,
          feedbackMode: task.feedbackMode || defaultFeedbackMode(task.type),
          attemptsAllowed: 1 as const,
          required: task.required ?? true,
          order: task.order || taskIndex + 1,
        })),
      }))
      .sort((a, b) => a.order - b.order);
  }

  const inputTypes = new Set(['instructions', 'videoEmbed', 'listeningAudio', 'readingPassage', 'vocabularySet']);
  const migrated = sortableStages.flatMap((stage, stageIndex) => {
    const legacy = unit[stage] || [];
    if (legacy.length === 0) return [];

    const inputBlocks: InputBlock[] = [];
    const tasks: LessonTask[] = [];

    legacy.forEach((activity) => {
      if (inputTypes.has(activity.type)) {
        inputBlocks.push(convertLegacyInput(activity, inputBlocks.length + 1));
      } else {
        tasks.push(convertLegacyTask(activity, tasks.length + 1));
      }
    });

    return [{
      id: generateId(),
      stage,
      title: stageLabels[stage],
      description: 'Migrated from the old isolated exercise list.',
      order: stageIndex + 1,
      status: unit.status || 'draft',
      inputBlocks,
      tasks,
      createdAt: Date.now(),
      updatedAt: Date.now(),
    } satisfies LessonActivity];
  });

  return migrated;
}

function removeUndefined<T>(value: T): T {
  if (Array.isArray(value)) {
    return value.map((item) => removeUndefined(item)).filter((item) => item !== undefined) as T;
  }

  if (value && typeof value === 'object') {
    return Object.fromEntries(
      Object.entries(value as Record<string, unknown>)
        .filter(([, item]) => item !== undefined)
        .map(([key, item]) => [key, removeUndefined(item)])
    ) as T;
  }

  return value;
}

function convertLegacyInput(activity: Activity, order: number): InputBlock {
  if (activity.type === 'videoEmbed') {
    return { id: generateId(), type: 'youtube', title: activity.title, url: activity.videoUrl, order, content: activity.instructions };
  }
  if (activity.type === 'listeningAudio') {
    return { id: generateId(), type: 'audio', title: activity.title, url: activity.audioUrl, content: activity.transcript || activity.instructions, order };
  }
  if (activity.type === 'readingPassage') {
    return { id: generateId(), type: 'text', title: activity.title, content: activity.passage, order };
  }
  if (activity.type === 'vocabularySet') {
    return {
      id: generateId(),
      type: 'vocabulary',
      title: activity.title,
      order,
      metadata: { items: activity.items },
    };
  }
  return { id: generateId(), type: 'text', title: activity.title, content: (activity as any).content || activity.instructions || '', order };
}

function convertLegacyTask(activity: Activity, order: number): LessonTask {
  const base = createLessonTask(mapLegacyTaskType(activity.type), order, '');
  base.id = activity.id || base.id;
  base.title = activity.title;
  base.question = (activity as any).prompt || (activity as any).question || activity.title;
  base.instruction = activity.instructions || '';
  base.points = activity.points || 10;

  if (activity.type === 'mcq') {
    const firstQuestion = activity.questions?.[0];
    base.question = firstQuestion?.prompt || activity.title;
    base.options = (firstQuestion?.options || ['', '', '', '']).map((label, index) => ({
      id: generateId(),
      label,
      value: String(index),
      isCorrect: index === firstQuestion?.correctIndex,
      order: index + 1,
    }));
  }
  if (activity.type === 'trueFalse') base.statements = activity.statements?.map((s, i) => ({ ...s, order: i + 1 }));
  if (activity.type === 'matching') base.pairs = activity.pairs?.map((p, i) => ({ ...p, order: i + 1 }));
  if (activity.type === 'gapFill') {
    base.textWithGaps = activity.textWithGaps;
    base.answers = activity.answers;
  }
  if (activity.type === 'shortAnswer') base.keywords = activity.keywords;

  return base;
}

function mapLegacyTaskType(type: string): LessonTaskType {
  if (type === 'trueFalse') return 'trueFalse';
  if (type === 'matching') return 'matching';
  if (type === 'gapFill') return 'gapFill';
  if (type === 'writingResponse' || type === 'reflection' || type === 'audioResponse') return 'longAnswer';
  if (type === 'shortAnswer') return 'shortAnswer';
  return 'mcq';
}

function reorderByIndex<T extends { order: number }>(items: T[], from: number, to: number): T[] {
  if (from === to || from < 0 || to < 0 || from >= items.length || to >= items.length) return items;
  const next = [...items];
  const [moved] = next.splice(from, 1);
  next.splice(to, 0, moved);
  return next.map((item, index) => ({ ...item, order: index + 1 }));
}

interface UnitBuilderProps {
  initialData?: Unit;
}

export function UnitBuilder({ initialData }: UnitBuilderProps) {
  const { user } = useAuth();
  const router = useRouter();
  const [saving, setSaving] = useState(false);
  const [selectedActivityId, setSelectedActivityId] = useState<string | null>(null);
  const [dragItem, setDragItem] = useState<{ scope: string; index: number } | null>(null);

  const [unit, setUnit] = useState<Partial<Unit>>(() => {
    const activities = moveUnitVocabularyToInputs(initialData, migrateLegacyActivities(initialData));
    return {
      title: '',
      topic: '',
      level: 'A2',
      status: 'draft',
      learningObjectives: [''],
      preClass: [],
      inClass: [],
      postClass: [],
      unitTest: [],
      order: 1,
      ...initialData,
      keyVocabulary: [],
      activities,
    };
  });

  const activities = useMemo(() => [...(unit.activities || [])].sort((a, b) => a.order - b.order), [unit.activities]);
  const learningActivities = activities.filter((activity) => activity.stage !== 'unitTest');
  const unitTestActivity = activities.find((activity) => activity.stage === 'unitTest');
  const selectedActivity = learningActivities.find((activity) => activity.id === selectedActivityId) || learningActivities[0] || null;

  const setActivities = (nextActivities: LessonActivity[]) => {
    setUnit({
      ...unit,
      activities: nextActivities.map((activity, index) => ({
        ...activity,
        stage: activity.stage || 'preClass',
        order: index + 1,
        inputBlocks: [...(activity.inputBlocks || [])].sort((a, b) => a.order - b.order).map((block, blockIndex) => ({ ...block, order: blockIndex + 1, activityId: activity.id })),
        tasks: [...(activity.tasks || [])].sort((a, b) => a.order - b.order).map((task, taskIndex) => ({ ...task, order: taskIndex + 1, activityId: activity.id, attemptsAllowed: 1 as const })),
      })),
    });
  };

  const updateActivity = (activityId: string, updater: (activity: LessonActivity) => LessonActivity) => {
    setActivities(activities.map((activity) => activity.id === activityId ? updater(activity) : activity));
  };

  const persistUnit = async (unitForSave: Partial<Unit>, baseActivities: LessonActivity[]) => {
    if (!user) return;
    setSaving(true);
    try {
      const hasPublishedActivities = baseActivities.some((activity) => activity.status === 'published');
      const activitiesForSave = baseActivities.map((activity) => ({
        ...activity,
        status: unitForSave.status === 'published' && !hasPublishedActivities ? 'published' as const : activity.status,
      }));

      const unitData = removeUndefined({
        ...unitForSave,
        teacherId: user.uid,
        activities: activitiesForSave,
        updatedAt: Date.now(),
        createdAt: unitForSave.createdAt || Date.now(),
      } as Unit);

      if (unitForSave.id) {
        await updateDoc(doc(db, 'units', unitForSave.id), unitData as any);
        setUnit({ ...unitData, id: unitForSave.id });
      } else {
        const docRef = await addDoc(collection(db, 'units'), unitData);
        router.push(`/teacher/units/${docRef.id}/edit`);
      }
    } catch (error) {
      console.error('Error saving unit:', error);
    } finally {
      setSaving(false);
    }
  };

  const handleSave = async () => {
    await persistUnit(unit, activities);
  };

  const publishUnit = async () => {
    const publishedActivities = activities.map((activity, index) => ({
      ...activity,
      status: 'published' as const,
      order: index + 1,
    }));
    setUnit({ ...unit, status: 'published', activities: publishedActivities });
    await persistUnit({ ...unit, status: 'published', activities: publishedActivities }, publishedActivities);
  };

  const addActivity = () => {
    const activity = createLessonActivity(learningActivities.length + 1, learningActivities.at(-1)?.stage || 'preClass');
    setActivities([...activities, activity]);
    setSelectedActivityId(activity.id);
  };

  const removeActivity = (activityId: string) => {
    const next = activities.filter((activity) => activity.id !== activityId);
    setActivities(next);
    setSelectedActivityId(next[0]?.id || null);
  };

  const handleDrop = (scope: string, index: number) => {
    if (!dragItem || dragItem.scope !== scope) return;

    if (scope === 'activities') {
      setActivities(reorderByIndex(activities, dragItem.index, index));
    } else if (selectedActivity && scope === `inputs-${selectedActivity.id}`) {
      updateActivity(selectedActivity.id, (activity) => ({
        ...activity,
        inputBlocks: reorderByIndex([...activity.inputBlocks].sort((a, b) => a.order - b.order), dragItem.index, index),
      }));
    } else if (selectedActivity && scope === `tasks-${selectedActivity.id}`) {
      updateActivity(selectedActivity.id, (activity) => ({
        ...activity,
        tasks: reorderByIndex([...activity.tasks].sort((a, b) => a.order - b.order), dragItem.index, index),
      }));
    }

    setDragItem(null);
  };

  const addInput = (type: InputBlockType) => {
    if (!selectedActivity) return;
    updateActivity(selectedActivity.id, (activity) => ({
      ...activity,
      inputBlocks: [...activity.inputBlocks, createInputBlock(type, activity.inputBlocks.length + 1, activity.id)],
    }));
  };

  const addTask = (type: LessonTaskType) => {
    if (!selectedActivity) return;
    updateActivity(selectedActivity.id, (activity) => ({
      ...activity,
      tasks: [...activity.tasks, createLessonTask(type, activity.tasks.length + 1, activity.id)],
    }));
  };

  const createUnitTest = () => {
    const test = { ...createLessonActivity(activities.length + 1, 'unitTest'), title: 'Unit Test', description: 'Complete every question, then submit the whole test.' };
    setActivities([...activities, test]);
  };

  return (
    <div className="mx-auto max-w-7xl space-y-6 pb-20">
      <div className="sticky top-0 z-30 flex items-center justify-between border-b bg-background/95 py-4 backdrop-blur">
        <div className="flex items-center gap-3">
          <Button variant="ghost" size="icon" onClick={() => router.push('/teacher/units')}>
            <ArrowLeft className="h-4 w-4" />
          </Button>
          <div>
            <h1 className="text-2xl font-bold tracking-tight">{unit.id ? 'Edit Unit' : 'Create Unit'}</h1>
            <p className="text-sm text-muted-foreground">Build scroll-based activities with inputs first and linked tasks after them.</p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <Button variant="outline" onClick={() => router.push('/teacher/units')}>Cancel</Button>
          <Button variant="outline" onClick={publishUnit} disabled={saving}>
            Publish Unit
          </Button>
          <Button onClick={handleSave} disabled={saving}>
            <Save className="mr-2 h-4 w-4" /> {saving ? 'Saving...' : 'Save Unit'}
          </Button>
        </div>
      </div>

      <Tabs defaultValue="builder" className="space-y-6">
        <TabsList className="grid h-12 w-full grid-cols-4">
          <TabsTrigger value="builder">Activities</TabsTrigger>
          <TabsTrigger value="info">Unit Info</TabsTrigger>
          <TabsTrigger value="test">Unit Test</TabsTrigger>
          <TabsTrigger value="preview">Preview</TabsTrigger>
        </TabsList>

        <TabsContent value="builder">
          <div className="grid gap-6 lg:grid-cols-[280px_minmax(0,1fr)]">
            <Card className="h-fit">
              <CardHeader>
                <CardTitle className="text-base">Unit Outline</CardTitle>
                <CardDescription>Drag activities to reorder them.</CardDescription>
              </CardHeader>
              <CardContent className="space-y-3">
                {learningActivities.map((activity, index) => (
                  <button
                    key={activity.id}
                    draggable
                    onDragStart={() => setDragItem({ scope: 'activities', index })}
                    onDragOver={(event) => event.preventDefault()}
                    onDrop={() => handleDrop('activities', index)}
                    onClick={() => setSelectedActivityId(activity.id)}
                    className={cn(
                      'flex w-full items-center gap-2 rounded-md border p-3 text-left transition-colors',
                      selectedActivity?.id === activity.id ? 'border-primary bg-primary/5' : 'hover:bg-muted/50'
                    )}
                  >
                    <GripVertical className="h-4 w-4 shrink-0 text-muted-foreground" />
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-medium">{activity.title || `Activity ${index + 1}`}</p>
                      <p className="text-xs text-muted-foreground">
                        {stageLabels[activity.stage || 'preClass']} - {activity.inputBlocks.length} inputs, {activity.tasks.length} tasks
                      </p>
                    </div>
                    <Badge variant={activity.status === 'published' ? 'secondary' : 'outline'}>{activity.status}</Badge>
                  </button>
                ))}
                <Button variant="outline" className="w-full" onClick={addActivity}>
                  <Plus className="mr-2 h-4 w-4" /> Add Activity
                </Button>
              </CardContent>
            </Card>

            {selectedActivity ? (
              <ActivityEditor
                activity={selectedActivity}
                dragItem={dragItem}
                setDragItem={setDragItem}
                handleDrop={handleDrop}
                onUpdate={(data) => updateActivity(selectedActivity.id, (activity) => ({ ...activity, ...data, updatedAt: Date.now() }))}
                onRemove={() => removeActivity(selectedActivity.id)}
                onAddInput={addInput}
                onAddTask={addTask}
                onUpdateInput={(blockId, data) => updateActivity(selectedActivity.id, (activity) => ({
                  ...activity,
                  inputBlocks: activity.inputBlocks.map((block) => block.id === blockId ? { ...block, ...data } : block),
                }))}
                onRemoveInput={(blockId) => updateActivity(selectedActivity.id, (activity) => ({
                  ...activity,
                  inputBlocks: activity.inputBlocks.filter((block) => block.id !== blockId),
                }))}
                onUpdateTask={(taskId, data) => updateActivity(selectedActivity.id, (activity) => ({
                  ...activity,
                  tasks: activity.tasks.map((task) => task.id === taskId ? { ...task, ...data, attemptsAllowed: 1 as const } : task),
                }))}
                onRemoveTask={(taskId) => updateActivity(selectedActivity.id, (activity) => ({
                  ...activity,
                  tasks: activity.tasks.filter((task) => task.id !== taskId),
                }))}
              />
            ) : (
              <Card>
                <CardHeader>
                  <CardTitle>No activities yet</CardTitle>
                  <CardDescription>Create the first activity to add input content and tasks.</CardDescription>
                </CardHeader>
                <CardContent>
                  <Button onClick={addActivity}>
                    <Plus className="mr-2 h-4 w-4" /> Add Activity
                  </Button>
                </CardContent>
              </Card>
            )}
          </div>
        </TabsContent>

        <TabsContent value="info">
          <UnitInfo unit={unit} setUnit={setUnit} />
        </TabsContent>

        <TabsContent value="test">
          <UnitTestEditor
            activity={unitTestActivity}
            onCreate={createUnitTest}
            onUpdate={(data) => unitTestActivity && updateActivity(unitTestActivity.id, (activity) => ({ ...activity, ...data, updatedAt: Date.now() }))}
            onAddTask={(type) => unitTestActivity && updateActivity(unitTestActivity.id, (activity) => ({
              ...activity,
              tasks: [...activity.tasks, createLessonTask(type, activity.tasks.length + 1, activity.id)],
            }))}
            onUpdateTask={(taskId, data) => unitTestActivity && updateActivity(unitTestActivity.id, (activity) => ({
              ...activity,
              tasks: activity.tasks.map((task) => task.id === taskId ? { ...task, ...data, attemptsAllowed: 1 as const } : task),
            }))}
            onRemoveTask={(taskId) => unitTestActivity && updateActivity(unitTestActivity.id, (activity) => ({
              ...activity,
              tasks: activity.tasks.filter((task) => task.id !== taskId),
            }))}
          />
        </TabsContent>

        <TabsContent value="preview">
          <Preview unit={unit} activities={activities} />
        </TabsContent>
      </Tabs>
    </div>
  );
}

function UnitInfo({ unit, setUnit }: { unit: Partial<Unit>; setUnit: (unit: Partial<Unit>) => void }) {
  const updateObjective = (index: number, value: string) => {
    const learningObjectives = [...(unit.learningObjectives || [])];
    learningObjectives[index] = value;
    setUnit({ ...unit, learningObjectives });
  };

  return (
    <div className="grid gap-6 lg:grid-cols-2">
      <Card>
        <CardHeader>
          <CardTitle>Basic Information</CardTitle>
          <CardDescription>Students only see the unit when it is published.</CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="grid gap-4 md:grid-cols-2">
            <div className="space-y-2">
              <Label>Unit Title</Label>
              <Input value={unit.title || ''} onChange={(event) => setUnit({ ...unit, title: event.target.value })} />
            </div>
            <div className="space-y-2">
              <Label>Topic</Label>
              <Input value={unit.topic || ''} onChange={(event) => setUnit({ ...unit, topic: event.target.value })} />
            </div>
          </div>
          <div className="grid gap-4 md:grid-cols-3">
            <div className="space-y-2">
              <Label>Level</Label>
              <Select value={unit.level || 'A2'} onValueChange={(level) => setUnit({ ...unit, level: level as Level })}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="A2">A2</SelectItem>
                  <SelectItem value="B1">B1</SelectItem>
                  <SelectItem value="B2">B2</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-2">
              <Label>Order</Label>
              <Input type="number" value={unit.order || 1} onChange={(event) => setUnit({ ...unit, order: Number(event.target.value) || 1 })} />
            </div>
            <div className="space-y-2">
              <Label>Status</Label>
              <Select value={unit.status || 'draft'} onValueChange={(status) => setUnit({ ...unit, status: status as PublishStatus })}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="draft">Draft</SelectItem>
                  <SelectItem value="published">Published</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Learning Objectives</CardTitle>
          <CardDescription>Optional goals for this unit.</CardDescription>
        </CardHeader>
        <CardContent className="space-y-3">
          {(unit.learningObjectives || []).map((objective, index) => (
            <div key={index} className="flex gap-2">
              <Input value={objective} onChange={(event) => updateObjective(index, event.target.value)} />
              <Button
                variant="ghost"
                size="icon"
                className="text-destructive"
                onClick={() => setUnit({ ...unit, learningObjectives: (unit.learningObjectives || []).filter((_, i) => i !== index) })}
              >
                <Trash2 className="h-4 w-4" />
              </Button>
            </div>
          ))}
          <Button variant="outline" size="sm" onClick={() => setUnit({ ...unit, learningObjectives: [...(unit.learningObjectives || []), ''] })}>
            <Plus className="mr-2 h-4 w-4" /> Add Objective
          </Button>
        </CardContent>
      </Card>
    </div>
  );
}

function UnitTestEditor({
  activity,
  onCreate,
  onUpdate,
  onAddTask,
  onUpdateTask,
  onRemoveTask,
}: {
  activity?: LessonActivity;
  onCreate: () => void;
  onUpdate: (data: Partial<LessonActivity>) => void;
  onAddTask: (type: 'mcq' | 'trueFalse' | 'shortAnswer') => void;
  onUpdateTask: (taskId: string, data: Partial<LessonTask>) => void;
  onRemoveTask: (taskId: string) => void;
}) {
  if (!activity) {
    return (
      <Card>
        <CardHeader>
          <CardTitle>Unit Test</CardTitle>
          <CardDescription>Create one final test containing MCQ, True / False, and Short Answer questions.</CardDescription>
        </CardHeader>
        <CardContent>
          <Button onClick={onCreate}><Plus className="mr-2 h-4 w-4" /> Create Unit Test</Button>
        </CardContent>
      </Card>
    );
  }

  return (
    <div className="space-y-6">
      <Card>
        <CardHeader>
          <CardTitle>Unit Test Settings</CardTitle>
          <CardDescription>Students must answer every question before they can submit the full test.</CardDescription>
        </CardHeader>
        <CardContent className="grid gap-4 md:grid-cols-[1fr_180px]">
          <div className="space-y-2">
            <Label>Test Title</Label>
            <Input value={activity.title} onChange={(event) => onUpdate({ title: event.target.value })} />
          </div>
          <div className="space-y-2">
            <Label>Status</Label>
            <Select value={activity.status} onValueChange={(status) => onUpdate({ status: status as PublishStatus })}>
              <SelectTrigger><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="draft">Draft</SelectItem>
                <SelectItem value="published">Published</SelectItem>
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-2 md:col-span-2">
            <Label>Instructions</Label>
            <Textarea value={activity.description || ''} onChange={(event) => onUpdate({ description: event.target.value })} />
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Test Questions</CardTitle>
          <CardDescription>All questions are submitted together once.</CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          {[...activity.tasks].sort((a, b) => a.order - b.order).map((task) => (
            <TaskEditor
              key={task.id}
              task={task}
              inputBlocks={[]}
              hideInputLink
              draggableProps={{}}
              onUpdate={(data) => onUpdateTask(task.id, data)}
              onRemove={() => onRemoveTask(task.id)}
            />
          ))}
          <div className="grid gap-2 md:grid-cols-3">
            {(['mcq', 'trueFalse', 'shortAnswer'] as const).map((type) => (
              <Button key={type} variant="outline" onClick={() => onAddTask(type)}>
                {type === 'mcq' && <ListTodo className="mr-2 h-4 w-4" />}
                {type === 'trueFalse' && <CheckCircle className="mr-2 h-4 w-4" />}
                {type === 'shortAnswer' && <Type className="mr-2 h-4 w-4" />}
                {taskLabels[type]}
              </Button>
            ))}
          </div>
        </CardContent>
      </Card>
    </div>
  );
}

function ActivityEditor({
  activity,
  setDragItem,
  handleDrop,
  onUpdate,
  onRemove,
  onAddInput,
  onAddTask,
  onUpdateInput,
  onRemoveInput,
  onUpdateTask,
  onRemoveTask,
}: {
  activity: LessonActivity;
  dragItem: { scope: string; index: number } | null;
  setDragItem: (item: { scope: string; index: number } | null) => void;
  handleDrop: (scope: string, index: number) => void;
  onUpdate: (data: Partial<LessonActivity>) => void;
  onRemove: () => void;
  onAddInput: (type: InputBlockType) => void;
  onAddTask: (type: LessonTaskType) => void;
  onUpdateInput: (blockId: string, data: Partial<InputBlock>) => void;
  onRemoveInput: (blockId: string) => void;
  onUpdateTask: (taskId: string, data: Partial<LessonTask>) => void;
  onRemoveTask: (taskId: string) => void;
}) {
  const inputBlocks = [...activity.inputBlocks].sort((a, b) => a.order - b.order);
  const tasks = [...activity.tasks].sort((a, b) => a.order - b.order);

  return (
    <div className="space-y-6">
      <Card>
        <CardHeader className="flex flex-row items-start justify-between gap-4">
          <div className="w-full space-y-4">
            <div className="grid gap-4 md:grid-cols-[1fr_180px_180px]">
              <div className="space-y-2">
                <Label>Activity Title</Label>
                <Input value={activity.title} onChange={(event) => onUpdate({ title: event.target.value })} />
              </div>
              <div className="space-y-2">
                <Label>Stage</Label>
                <Select value={activity.stage || 'preClass'} onValueChange={(stage) => onUpdate({ stage: stage as ActivityStage })}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="preClass">Pre-Class</SelectItem>
                    <SelectItem value="inClass">In-Class</SelectItem>
                    <SelectItem value="postClass">Post-Class</SelectItem>
                    <SelectItem value="unitTest">Unit Test</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-2">
                <Label>Status</Label>
                <Select value={activity.status} onValueChange={(status) => onUpdate({ status: status as PublishStatus })}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="draft">Draft</SelectItem>
                    <SelectItem value="published">Published</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>
            <div className="space-y-2">
              <Label>Description</Label>
              <Textarea value={activity.description || ''} onChange={(event) => onUpdate({ description: event.target.value })} />
            </div>
          </div>
          <Button variant="ghost" size="icon" className="text-destructive" onClick={onRemove}>
            <Trash2 className="h-4 w-4" />
          </Button>
        </CardHeader>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Input Content</CardTitle>
          <CardDescription>Students see these blocks before tasks. Drag to reorder.</CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          {inputBlocks.map((block, index) => (
            <InputBlockEditor
              key={block.id}
              block={block}
              draggableProps={{
                draggable: true,
                onDragStart: () => setDragItem({ scope: `inputs-${activity.id}`, index }),
                onDragOver: (event: React.DragEvent) => event.preventDefault(),
                onDrop: () => handleDrop(`inputs-${activity.id}`, index),
              }}
              onUpdate={(data) => onUpdateInput(block.id, data)}
              onRemove={() => onRemoveInput(block.id)}
            />
          ))}
          <div className="grid grid-cols-2 gap-2 md:grid-cols-6">
            {(['youtube', 'text', 'image', 'audio', 'file', 'vocabulary'] as InputBlockType[]).map((type) => (
              <Button key={type} variant="outline" onClick={() => onAddInput(type)}>
                {type === 'youtube' && <Video className="mr-2 h-4 w-4" />}
                {type === 'text' && <FileText className="mr-2 h-4 w-4" />}
                {type === 'image' && <ImageIcon className="mr-2 h-4 w-4" />}
                {type === 'audio' && <Headphones className="mr-2 h-4 w-4" />}
                {type === 'file' && <LinkIcon className="mr-2 h-4 w-4" />}
                {type === 'vocabulary' && <BookOpen className="mr-2 h-4 w-4" />}
                {inputLabels[type]}
              </Button>
            ))}
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Tasks</CardTitle>
          <CardDescription>Each task is one attempt only. Linking to an input is optional.</CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          {tasks.map((task, index) => (
            <TaskEditor
              key={task.id}
              task={task}
              inputBlocks={inputBlocks}
              draggableProps={{
                draggable: true,
                onDragStart: () => setDragItem({ scope: `tasks-${activity.id}`, index }),
                onDragOver: (event: React.DragEvent) => event.preventDefault(),
                onDrop: () => handleDrop(`tasks-${activity.id}`, index),
              }}
              onUpdate={(data) => onUpdateTask(task.id, data)}
              onRemove={() => onRemoveTask(task.id)}
            />
          ))}
          <div className="grid grid-cols-2 gap-2 md:grid-cols-6">
            {(['mcq', 'trueFalse', 'shortAnswer', 'longAnswer', 'matching', 'gapFill'] as LessonTaskType[]).map((type) => (
              <Button key={type} variant="outline" onClick={() => onAddTask(type)}>
                {type === 'mcq' && <ListTodo className="mr-2 h-4 w-4" />}
                {type === 'trueFalse' && <CheckCircle className="mr-2 h-4 w-4" />}
                {type === 'shortAnswer' && <Type className="mr-2 h-4 w-4" />}
                {type === 'longAnswer' && <ClipboardList className="mr-2 h-4 w-4" />}
                {type === 'matching' && <BookOpen className="mr-2 h-4 w-4" />}
                {type === 'gapFill' && <FileText className="mr-2 h-4 w-4" />}
                {taskLabels[type]}
              </Button>
            ))}
          </div>
        </CardContent>
      </Card>
    </div>
  );
}

function InputBlockEditor({
  block,
  draggableProps,
  onUpdate,
  onRemove,
}: {
  block: InputBlock;
  draggableProps: React.HTMLAttributes<HTMLDivElement>;
  onUpdate: (data: Partial<InputBlock>) => void;
  onRemove: () => void;
}) {
  return (
    <div {...draggableProps} className="rounded-md border bg-background p-4">
      <div className="mb-4 flex items-center gap-3">
        <GripVertical className="h-4 w-4 text-muted-foreground" />
        <Badge variant="outline">{inputLabels[block.type]}</Badge>
        <Input className="font-medium" value={block.title} onChange={(event) => onUpdate({ title: event.target.value })} />
        <Button variant="ghost" size="icon" className="text-destructive" onClick={onRemove}>
          <Trash2 className="h-4 w-4" />
        </Button>
      </div>

      {block.type === 'vocabulary' ? (
        <VocabularyInputEditor
          items={(block.metadata?.items as VocabItem[] | undefined) || []}
          onChange={(items) => onUpdate({ metadata: { ...block.metadata, items } })}
        />
      ) : block.type === 'text' ? (
        <Textarea className="min-h-32" value={block.content || ''} onChange={(event) => onUpdate({ content: event.target.value })} />
      ) : (
        <div className="space-y-2">
          <Label>{block.type === 'youtube' ? 'YouTube URL' : block.type === 'image' ? 'Image URL' : block.type === 'audio' ? 'Audio URL' : 'File URL'}</Label>
          <Input value={block.url || block.fileUrl || ''} onChange={(event) => onUpdate({ url: event.target.value, fileUrl: block.type === 'file' ? event.target.value : block.fileUrl })} />
          <Textarea placeholder="Optional description, label, transcript, or notes" value={block.content || ''} onChange={(event) => onUpdate({ content: event.target.value })} />
        </div>
      )}
    </div>
  );
}

function VocabularyInputEditor({ items, onChange }: { items: VocabItem[]; onChange: (items: VocabItem[]) => void }) {
  return (
    <div className="space-y-3">
      <p className="text-sm text-muted-foreground">Add the vocabulary students should review in this activity.</p>
      {items.map((item, index) => (
        <div key={item.id} className="grid gap-3 rounded-md border p-4 md:grid-cols-[1fr_1fr_auto]">
          <Input placeholder="Word" value={item.word} onChange={(event) => {
            const next = [...items];
            next[index] = { ...item, word: event.target.value };
            onChange(next);
          }} />
          <Input placeholder="Translation" value={item.translation} onChange={(event) => {
            const next = [...items];
            next[index] = { ...item, translation: event.target.value };
            onChange(next);
          }} />
          <Button variant="ghost" size="icon" className="text-destructive" onClick={() => onChange(items.filter((_, itemIndex) => itemIndex !== index))}>
            <Trash2 className="h-4 w-4" />
          </Button>
          <Textarea
            className="md:col-span-3"
            placeholder="Example sentence (optional)"
            value={item.exampleSentence || ''}
            onChange={(event) => {
              const next = [...items];
              next[index] = { ...item, exampleSentence: event.target.value };
              onChange(next);
            }}
          />
        </div>
      ))}
      <Button variant="outline" size="sm" onClick={() => onChange([...items, { id: generateId(), word: '', translation: '' }])}>
        <Plus className="mr-2 h-4 w-4" /> Add Word
      </Button>
    </div>
  );
}

function TaskEditor({
  task,
  inputBlocks,
  hideInputLink = false,
  draggableProps,
  onUpdate,
  onRemove,
}: {
  task: LessonTask;
  inputBlocks: InputBlock[];
  hideInputLink?: boolean;
  draggableProps: React.HTMLAttributes<HTMLDivElement>;
  onUpdate: (data: Partial<LessonTask>) => void;
  onRemove: () => void;
}) {
  const updateOption = (optionId: string, data: Partial<NonNullable<LessonTask['options']>[number]>) => {
    onUpdate({ options: (task.options || []).map((option) => option.id === optionId ? { ...option, ...data } : option) });
  };

  return (
    <div {...draggableProps} className="rounded-md border bg-background p-4">
      <div className="mb-4 flex items-center gap-3">
        <GripVertical className="h-4 w-4 text-muted-foreground" />
        <Badge variant="outline">{taskLabels[task.type]}</Badge>
        <Input className="font-medium" value={task.title} onChange={(event) => onUpdate({ title: event.target.value })} />
        <Button variant="ghost" size="icon" className="text-destructive" onClick={onRemove}>
          <Trash2 className="h-4 w-4" />
        </Button>
      </div>

      <div className={cn('grid gap-4', hideInputLink ? 'md:grid-cols-2' : 'md:grid-cols-[1fr_180px_180px]')}>
        {!hideInputLink && <div className="space-y-2">
          <Label>Linked Input</Label>
          <Select value={task.inputBlockId || 'none'} onValueChange={(value) => onUpdate({ inputBlockId: value === 'none' ? null : value })}>
            <SelectTrigger><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem value="none">No specific input</SelectItem>
              {inputBlocks.map((block) => (
                <SelectItem key={block.id} value={block.id}>{block.title || inputLabels[block.type]}</SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>}
        <div className="space-y-2">
          <Label>Feedback</Label>
          <Select value={task.feedbackMode} onValueChange={(feedbackMode) => onUpdate({ feedbackMode: feedbackMode as FeedbackMode })}>
            <SelectTrigger><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem value="instant">Instant</SelectItem>
              <SelectItem value="after_submit">After Submit</SelectItem>
              <SelectItem value="teacher_review">Teacher Review</SelectItem>
              <SelectItem value="none">None</SelectItem>
            </SelectContent>
          </Select>
        </div>
        <div className="space-y-2">
          <Label>Points</Label>
          <Input type="number" value={task.points} onChange={(event) => onUpdate({ points: Number(event.target.value) || 0 })} />
        </div>
      </div>

      <div className="mt-4 space-y-2">
        <Label>Question</Label>
        <Textarea value={task.question} onChange={(event) => onUpdate({ question: event.target.value })} />
      </div>
      <div className="mt-4 space-y-2">
        <Label>Instructions</Label>
        <Textarea value={task.instruction || ''} onChange={(event) => onUpdate({ instruction: event.target.value })} />
      </div>

      {task.type === 'mcq' && (
        <div className="mt-4 space-y-2">
          <Label>Options</Label>
          {(task.options || []).map((option) => (
            <div key={option.id} className="flex items-center gap-2">
              <input type="radio" checked={!!option.isCorrect} onChange={() => onUpdate({ options: (task.options || []).map((item) => ({ ...item, isCorrect: item.id === option.id })) })} />
              <Input value={option.label} onChange={(event) => updateOption(option.id, { label: event.target.value })} />
              <Button variant="ghost" size="icon" className="text-destructive" onClick={() => onUpdate({ options: (task.options || []).filter((item) => item.id !== option.id) })}>
                <Trash2 className="h-4 w-4" />
              </Button>
            </div>
          ))}
          <Button variant="outline" size="sm" onClick={() => onUpdate({ options: [...(task.options || []), { id: generateId(), label: '', value: String(task.options?.length || 0), order: (task.options?.length || 0) + 1 }] })}>
            <Plus className="mr-2 h-4 w-4" /> Add Option
          </Button>
        </div>
      )}

      {task.type === 'trueFalse' && (
        <RepeatingRows
          rows={task.statements || []}
          addLabel="Add Statement"
          onAdd={() => onUpdate({ statements: [...(task.statements || []), { id: generateId(), statement: '', isTrue: true, order: (task.statements?.length || 0) + 1 }] })}
          render={(statement, index) => (
            <div key={statement.id} className="grid gap-2 md:grid-cols-[1fr_140px_auto]">
              <Input value={statement.statement} onChange={(event) => {
                const statements = [...(task.statements || [])];
                statements[index] = { ...statement, statement: event.target.value };
                onUpdate({ statements });
              }} />
              <Select value={statement.isTrue ? 'true' : 'false'} onValueChange={(value) => {
                const statements = [...(task.statements || [])];
                statements[index] = { ...statement, isTrue: value === 'true' };
                onUpdate({ statements });
              }}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="true">True</SelectItem>
                  <SelectItem value="false">False</SelectItem>
                </SelectContent>
              </Select>
              <Button variant="ghost" size="icon" className="text-destructive" onClick={() => onUpdate({ statements: (task.statements || []).filter((row) => row.id !== statement.id) })}>
                <Trash2 className="h-4 w-4" />
              </Button>
            </div>
          )}
        />
      )}

      {task.type === 'matching' && (
        <RepeatingRows
          rows={task.pairs || []}
          addLabel="Add Pair"
          onAdd={() => onUpdate({ pairs: [...(task.pairs || []), { id: generateId(), left: '', right: '', order: (task.pairs?.length || 0) + 1 }] })}
          render={(pair, index) => (
            <div key={pair.id} className="grid gap-2 md:grid-cols-[1fr_1fr_auto]">
              <Input placeholder="Left item" value={pair.left} onChange={(event) => {
                const pairs = [...(task.pairs || [])];
                pairs[index] = { ...pair, left: event.target.value };
                onUpdate({ pairs });
              }} />
              <Input placeholder="Matching answer" value={pair.right} onChange={(event) => {
                const pairs = [...(task.pairs || [])];
                pairs[index] = { ...pair, right: event.target.value };
                onUpdate({ pairs });
              }} />
              <Button variant="ghost" size="icon" className="text-destructive" onClick={() => onUpdate({ pairs: (task.pairs || []).filter((row) => row.id !== pair.id) })}>
                <Trash2 className="h-4 w-4" />
              </Button>
            </div>
          )}
        />
      )}

      {task.type === 'gapFill' && (
        <div className="mt-4 space-y-2">
          <Label>Text with gaps</Label>
          <Textarea
            value={task.textWithGaps || ''}
            placeholder="Use brackets for answers: I [am] a student."
            onChange={(event) => onUpdate({
              textWithGaps: event.target.value,
              answers: [...event.target.value.matchAll(/\[([^\]]+)\]/g)].map((match) => match[1]),
            })}
          />
          <p className="text-xs text-muted-foreground">Answers: {(task.answers || []).join(', ') || 'none'}</p>
        </div>
      )}

      {task.type === 'shortAnswer' && (
        <div className="mt-4 space-y-2">
          <Label>Keywords for auto-check</Label>
          <Input value={(task.keywords || []).join(', ')} onChange={(event) => onUpdate({ keywords: event.target.value.split(',').map((item) => item.trim()).filter(Boolean) })} />
        </div>
      )}
    </div>
  );
}

function RepeatingRows<T>({
  rows,
  addLabel,
  onAdd,
  render,
}: {
  rows: T[];
  addLabel: string;
  onAdd: () => void;
  render: (row: T, index: number) => React.ReactNode;
}) {
  return (
    <div className="mt-4 space-y-2">
      {rows.map(render)}
      <Button variant="outline" size="sm" onClick={onAdd}>
        <Plus className="mr-2 h-4 w-4" /> {addLabel}
      </Button>
    </div>
  );
}

function VocabEditor({ vocab, onChange }: { vocab: VocabItem[]; onChange: (vocab: VocabItem[]) => void }) {
  return (
    <Card>
      <CardHeader>
        <CardTitle>Key Vocabulary</CardTitle>
        <CardDescription>Optional unit vocabulary for teacher planning.</CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        {vocab.map((item, index) => (
          <div key={item.id} className="grid gap-3 rounded-md border p-4 md:grid-cols-[1fr_1fr_auto]">
            <Input placeholder="Word" value={item.word} onChange={(event) => {
              const next = [...vocab];
              next[index] = { ...item, word: event.target.value };
              onChange(next);
            }} />
            <Input placeholder="Translation" value={item.translation} onChange={(event) => {
              const next = [...vocab];
              next[index] = { ...item, translation: event.target.value };
              onChange(next);
            }} />
            <Button variant="ghost" size="icon" className="text-destructive" onClick={() => onChange(vocab.filter((_, i) => i !== index))}>
              <Trash2 className="h-4 w-4" />
            </Button>
            <Textarea
              className="md:col-span-3"
              placeholder="Example sentence"
              value={item.exampleSentence || ''}
              onChange={(event) => {
                const next = [...vocab];
                next[index] = { ...item, exampleSentence: event.target.value };
                onChange(next);
              }}
            />
          </div>
        ))}
        <Button variant="outline" onClick={() => onChange([...vocab, { id: generateId(), word: '', translation: '' }])}>
          <Plus className="mr-2 h-4 w-4" /> Add Word
        </Button>
      </CardContent>
    </Card>
  );
}

function Preview({ unit, activities }: { unit: Partial<Unit>; activities: LessonActivity[] }) {
  const publishedActivities = activities.filter((activity) => activity.status === 'published');
  const visibleActivities = publishedActivities.length ? publishedActivities : activities;
  const learningActivities = visibleActivities.filter((activity) => activity.stage !== 'unitTest');
  const unitTest = visibleActivities.find((activity) => activity.stage === 'unitTest');
  return (
    <div className="mx-auto max-w-4xl space-y-8 pb-20">
      <div className="border-b bg-background py-4">
        <div className="flex items-center justify-between gap-4">
          <Button variant="ghost" disabled><ArrowLeft className="mr-2 h-4 w-4" /> Back to Units</Button>
          <Badge variant="outline">0/{learningActivities.flatMap((activity) => activity.tasks).length} tasks completed</Badge>
        </div>
        <div className="mt-4 space-y-2">
          <div className="flex items-end justify-between gap-4">
            <div><h1 className="text-2xl font-bold tracking-tight">{unit.title || 'Unit title'}</h1>{unit.topic && <p className="text-sm text-muted-foreground">{unit.topic}</p>}</div>
            <span className="text-sm font-semibold text-primary">0%</span>
          </div>
          <div className="h-2 rounded-full bg-muted" />
        </div>
      </div>

      {learningActivities.map((activity, activityIndex) => (
        <section key={activity.id} className="space-y-5">
          <div className="space-y-1">
            <p className="text-xs font-bold uppercase tracking-widest text-muted-foreground">{stageLabels[activity.stage as ActivityStage] || 'Activity'} - Activity {activityIndex + 1}</p>
            <h2 className="text-2xl font-bold">{activity.title}</h2>
            {activity.description && <p className="text-muted-foreground">{activity.description}</p>}
          </div>
          {[...activity.inputBlocks].sort((a, b) => a.order - b.order).map((block) => <StudentInputPreview key={block.id} block={block} />)}
          {[...activity.tasks].sort((a, b) => a.order - b.order).map((task, taskIndex) => <StudentTaskPreview key={task.id} task={task} taskNumber={taskIndex + 1} />)}
        </section>
      ))}

      {unitTest && <StudentUnitTestPreview activity={unitTest} />}
    </div>
  );
}

function StudentInputPreview({ block }: { block: InputBlock }) {
  const embedUrl = block.url?.replace('watch?v=', 'embed/').replace('youtu.be/', 'www.youtube.com/embed/');
  const vocabulary = (block.metadata?.items as VocabItem[] | undefined) || [];
  return <Card className="overflow-hidden"><CardHeader className="pb-3"><div className="flex items-center gap-2"><Badge variant="outline">{inputLabels[block.type]}</Badge><CardTitle className="text-lg">{block.title || inputLabels[block.type]}</CardTitle></div></CardHeader><CardContent className="space-y-4">
    {block.type === 'youtube' && block.url && <div className="aspect-video overflow-hidden rounded-md bg-black"><iframe className="h-full w-full" src={embedUrl} title={block.title} allowFullScreen /></div>}
    {block.type === 'image' && block.url && <img src={block.url} alt={block.title} className="max-h-[520px] w-full rounded-md object-contain" />}
    {block.type === 'audio' && block.url && <audio controls className="w-full" src={block.url} />}
    {block.type === 'file' && (block.url || block.fileUrl) && <Button variant="outline" disabled><LinkIcon className="mr-2 h-4 w-4" /> Open resource</Button>}
    {block.type === 'vocabulary' && <div className="grid gap-3 sm:grid-cols-2">{vocabulary.map((item) => <div key={item.id} className="rounded-md border bg-muted/30 p-4"><div className="flex justify-between gap-3"><p className="font-semibold">{item.word}</p><p className="text-sm text-muted-foreground">{item.translation}</p></div>{item.exampleSentence && <p className="mt-2 text-sm text-muted-foreground">{item.exampleSentence}</p>}</div>)}</div>}
    {block.content && <div className="whitespace-pre-wrap rounded-md bg-muted/30 p-4 leading-relaxed">{block.content}</div>}
  </CardContent></Card>;
}

function StudentTaskPreview({ task, taskNumber }: { task: LessonTask; taskNumber: number }) {
  return <Card><CardHeader className="pb-4"><div className="mb-2 flex flex-wrap items-center gap-2"><Badge variant="outline">Task {taskNumber}</Badge><Badge variant="secondary">{taskLabels[task.type]}</Badge><Badge variant="outline">{task.points} pts</Badge></div><CardTitle className="text-lg">{task.question || task.title}</CardTitle>{task.instruction && <CardDescription className="mt-2">{task.instruction}</CardDescription>}</CardHeader><CardContent className="space-y-3">
    {task.type === 'mcq' && (task.options || []).map((option) => <label key={option.id} className="flex items-center gap-3 rounded-md border p-3"><input type="radio" disabled name={`preview-${task.id}`} /><span>{option.label}</span></label>)}
    {task.type === 'trueFalse' && (task.statements || []).map((statement, index) => <div key={statement.id} className="rounded-md border p-3"><p className="mb-3 font-medium">{index + 1}. {statement.statement}</p><div className="flex gap-4"><label><input type="radio" disabled name={`${statement.id}-preview`} /> True</label><label><input type="radio" disabled name={`${statement.id}-preview`} /> False</label></div></div>)}
    {(task.type === 'shortAnswer' || task.type === 'longAnswer') && <Textarea disabled className={task.type === 'longAnswer' ? 'min-h-48' : 'min-h-28'} placeholder="Type your answer here..." />}
    {task.type === 'matching' && (task.pairs || []).map((pair, index) => <div key={pair.id} className="grid gap-3 rounded-md border p-3 md:grid-cols-[1fr_240px]"><p>{index + 1}. {pair.left}</p><select disabled className="h-10 rounded-md border bg-background px-3"><option>Choose match...</option></select></div>)}
    {task.type === 'gapFill' && <div className="rounded-md border p-4">{task.textWithGaps || 'Text with gaps'}</div>}
    <Button className="w-full" disabled>Submit once</Button>
  </CardContent></Card>;
}

function StudentUnitTestPreview({ activity }: { activity: LessonActivity }) {
  return <Card className="border-primary/30"><CardHeader><Badge variant="secondary" className="mb-2 w-fit">Unit Test</Badge><CardTitle>{activity.title || 'Unit Test'}</CardTitle><CardDescription className="mt-2">{activity.description || 'Answer every question before submitting the complete test.'}</CardDescription></CardHeader><CardContent className="space-y-6">
    {[...activity.tasks].sort((a, b) => a.order - b.order).map((task, index) => <StudentTaskPreview key={task.id} task={task} taskNumber={index + 1} />)}
    <Button className="w-full" size="lg" disabled>Submit Unit Test</Button>
  </CardContent></Card>;
}
