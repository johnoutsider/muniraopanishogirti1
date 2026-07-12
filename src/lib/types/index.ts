export type Role = 'teacher' | 'student';
export type Level = 'A2' | 'B1' | 'B2';
export type Skill = 'listening' | 'reading' | 'speaking' | 'writing' | 'integrated';
export type Stage = 'preClass' | 'inClass' | 'postClass';
export type ExperimentGroup = 'treatment' | 'control';
export type PublishStatus = 'draft' | 'published';
export type InputBlockType = 'youtube' | 'text' | 'image' | 'audio' | 'file' | 'vocabulary';
export type LessonTaskType =
  | 'mcq'
  | 'trueFalse'
  | 'shortAnswer'
  | 'longAnswer'
  | 'matching'
  | 'gapFill';
export type FeedbackMode = 'instant' | 'after_submit' | 'teacher_review' | 'none';

export interface AppUser {
  uid: string;
  email: string;
  displayName: string;
  role: Role;
  level?: Level;
  classId?: string;
  group?: ExperimentGroup;
  badges: string[];
  createdAt: number;
}

export interface Class {
  id: string;
  teacherId: string;
  name: string;
  joinCode: string;
  level?: Level;
  studentIds: string[];
  createdAt: number;
}

export type TaskType =
  | 'instructions'
  | 'videoEmbed'
  | 'listeningAudio'
  | 'readingPassage'
  | 'vocabularySet'
  | 'mcq'
  | 'matching'
  | 'trueFalse'
  | 'gapFill'
  | 'shortAnswer'
  | 'audioResponse'
  | 'writingResponse'
  | 'reflection'
  | 'selfAssessment'
  | 'peerAssessment';

export interface VocabItem {
  id: string;
  word: string;
  translation: string;
  definition?: string;
  pronunciation?: string;
  audioUrl?: string;
  imageUrl?: string;
  exampleSentence?: string;
}

export interface BaseActivity {
  id: string;
  type: TaskType;
  title: string;
  instructions?: string;
  skill: Skill | null;
  order: number;
  points: number;
}

export interface InstructionsActivity extends BaseActivity {
  type: 'instructions';
  content: string;
}

export interface VideoEmbedActivity extends BaseActivity {
  type: 'videoEmbed';
  videoUrl: string;
}

export interface ListeningAudioActivity extends BaseActivity {
  type: 'listeningAudio';
  audioUrl: string;
  transcript?: string;
}

export interface ReadingPassageActivity extends BaseActivity {
  type: 'readingPassage';
  passage: string;
}

export interface VocabularySetActivity extends BaseActivity {
  type: 'vocabularySet';
  items: VocabItem[];
}

export interface McqActivity extends BaseActivity {
  type: 'mcq';
  questions: {
    id: string;
    prompt: string;
    options: string[];
    correctIndex: number;
  }[];
}

export interface MatchingActivity extends BaseActivity {
  type: 'matching';
  pairs: {
    id: string;
    left: string;
    right: string;
  }[];
}

export interface TrueFalseActivity extends BaseActivity {
  type: 'trueFalse';
  statements: {
    id: string;
    statement: string;
    isTrue: boolean;
  }[];
}

export interface GapFillActivity extends BaseActivity {
  type: 'gapFill';
  textWithGaps: string; // e.g. "The [dog] jumped over the [fence]."
  answers: string[]; // ['dog', 'fence']
}

export interface ShortAnswerActivity extends BaseActivity {
  type: 'shortAnswer';
  prompt: string;
  keywords: string[];
}

export interface AudioResponseActivity extends BaseActivity {
  type: 'audioResponse';
  prompt: string;
  minSeconds?: number;
  maxSeconds?: number;
}

export interface WritingResponseActivity extends BaseActivity {
  type: 'writingResponse';
  prompt: string;
  minWords?: number;
  maxWords?: number;
}

export interface ReflectionActivity extends BaseActivity {
  type: 'reflection';
  prompt: string;
}

export interface SelfAssessmentActivity extends BaseActivity {
  type: 'selfAssessment';
  statements: string[];
}

export interface PeerAssessmentActivity extends BaseActivity {
  type: 'peerAssessment';
  criteria: string[];
}

export type Activity =
  | InstructionsActivity
  | VideoEmbedActivity
  | ListeningAudioActivity
  | ReadingPassageActivity
  | VocabularySetActivity
  | McqActivity
  | MatchingActivity
  | TrueFalseActivity
  | GapFillActivity
  | ShortAnswerActivity
  | AudioResponseActivity
  | WritingResponseActivity
  | ReflectionActivity
  | SelfAssessmentActivity
  | PeerAssessmentActivity;

export interface InputBlock {
  id: string;
  activityId?: string;
  type: InputBlockType;
  title: string;
  content?: string;
  url?: string;
  fileUrl?: string;
  order: number;
  metadata?: Record<string, any>;
}

export interface LessonTaskOption {
  id: string;
  label: string;
  value: string;
  isCorrect?: boolean;
  order: number;
}

export interface LessonTask {
  id: string;
  activityId?: string;
  inputBlockId?: string | null;
  type: LessonTaskType;
  title: string;
  question: string;
  instruction?: string;
  order: number;
  points: number;
  required: boolean;
  feedbackMode: FeedbackMode;
  attemptsAllowed: 1;
  options?: LessonTaskOption[];
  pairs?: { id: string; left: string; right: string; order: number }[];
  statements?: { id: string; statement: string; isTrue: boolean; order: number }[];
  textWithGaps?: string;
  answers?: string[];
  keywords?: string[];
  settings?: Record<string, any>;
}

export interface LessonActivity {
  id: string;
  unitId?: string;
  stage?: Stage | 'unitTest';
  title: string;
  description?: string;
  order: number;
  status: PublishStatus;
  inputBlocks: InputBlock[];
  tasks: LessonTask[];
  createdAt?: number;
  updatedAt?: number;
}

export interface Unit {
  id: string;
  teacherId: string;
  classId?: string;
  title: string;
  topic?: string;
  level: Level;
  order: number;
  status: PublishStatus;
  learningObjectives: string[];
  keyVocabulary: VocabItem[];
  activities?: LessonActivity[];
  preClass: Activity[];
  inClass: Activity[];
  postClass: Activity[];
  unitTest: Activity[];
  badgeId?: string;
  createdAt: number;
  updatedAt: number;
}

export interface Submission {
  id: string;
  studentId: string;
  classId: string;
  unitId: string;
  stage: Stage | 'unitTest' | 'diagnostic' | 'activityFlow';
  activityId: string;
  taskId?: string;
  type: TaskType;
  skill: Skill | null;
  content?: string;
  audioUrl?: string;
  selectedAnswers?: any;
  autoScore: number | null;
  maxScore: number;
  teacherScore: number | null;
  rubricScores?: Record<string, number>;
  feedbackText?: string;
  feedbackAudioUrl?: string;
  status: 'submitted' | 'needs_review' | 'graded';
  isCorrect?: boolean | null;
  feedbackMode?: FeedbackMode;
  createdAt: number;
  gradedAt?: number;
  gradedBy?: string;
}

export interface Diagnostic {
  id: string;
  studentId: string;
  type: 'pre' | 'post';
  perSkillScores: Record<Skill, number>;
  totalScore: number;
  assignedLevel?: Level;
  completedAt: number;
}

export interface Badge {
  id: string;
  name: string;
  description: string;
  iconName: string;
}
