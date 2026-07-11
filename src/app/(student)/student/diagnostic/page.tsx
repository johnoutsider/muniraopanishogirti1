'use client';

import React, { useState } from 'react';
import { useAuth } from '@/components/auth-provider';
import { db } from '@/lib/firebase';
import { collection, addDoc, doc, updateDoc } from 'firebase/firestore';
import { Skill, Level } from '@/lib/types';
import { Card, CardContent, CardDescription, CardHeader, CardTitle, CardFooter } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Progress } from '@/components/ui/progress';
import { 
  Activity, 
  CheckCircle2, 
  BrainCircuit, 
  BarChart3, 
  Target,
  ArrowRight
} from 'lucide-react';
import { useRouter } from 'next/navigation';

export default function DiagnosticPage() {
  const { user, profile } = useAuth();
  const router = useRouter();
  const [stage, setStage] = useState<'intro' | 'testing' | 'results'>('intro');
  const [currentIndex, setCurrentIndex] = useState(0);
  const [scores, setScores] = useState<Record<Skill, number>>({
    listening: 0,
    reading: 0,
    speaking: 0,
    writing: 0,
    integrated: 0
  });

  // Mock Diagnostic Questions for demonstration
  const questions = [
    { 
      skill: 'listening' as Skill, 
      prompt: 'Can you understand the main ideas of complex text on both concrete and abstract topics?',
      options: ['Not at all', 'With effort', 'Mainly yes', 'Easily']
    },
    { 
      skill: 'reading' as Skill, 
      prompt: 'Can you read articles and reports concerned with contemporary problems?',
      options: ['Not at all', 'With effort', 'Mainly yes', 'Easily']
    },
    { 
      skill: 'speaking' as Skill, 
      prompt: 'Can you interact with a degree of fluency and spontaneity that makes regular interaction possible?',
      options: ['Not at all', 'With effort', 'Mainly yes', 'Easily']
    },
    { 
      skill: 'writing' as Skill, 
      prompt: 'Can you produce clear, detailed text on a wide range of subjects?',
      options: ['Not at all', 'With effort', 'Mainly yes', 'Easily']
    }
  ];

  const handleAnswer = (optionIndex: number) => {
    const currentQ = questions[currentIndex];
    const newScores = { ...scores, [currentQ.skill]: optionIndex + 1 };
    setScores(newScores);

    if (currentIndex < questions.length - 1) {
      setCurrentIndex(currentIndex + 1);
    } else {
      calculateResult(newScores);
    }
  };

  const calculateResult = async (finalScores: Record<Skill, number>) => {
    setStage('results');
    const total = Object.values(finalScores).reduce((a, b) => a + b, 0);
    const avg = total / questions.length;
    
    let level: Level = 'A2';
    if (avg > 3) level = 'B2';
    else if (avg > 2) level = 'B1';

    if (user) {
      await updateDoc(doc(db, 'users', user.uid), {
        level: level
      });
      
      await addDoc(collection(db, 'diagnostics'), {
        studentId: user.uid,
        type: 'pre',
        perSkillScores: finalScores,
        totalScore: total,
        assignedLevel: level,
        completedAt: Date.now()
      });
    }
  };

  if (stage === 'intro') {
    return (
      <div className="max-w-2xl mx-auto py-12 text-center space-y-8">
        <div className="bg-primary/10 w-20 h-20 rounded-2xl flex items-center justify-center mx-auto">
          <BrainCircuit className="w-10 h-10 text-primary" />
        </div>
        <div className="space-y-4">
          <h1 className="text-4xl font-bold tracking-tight">Diagnostic Test</h1>
          <p className="text-muted-foreground text-lg">
            Let's determine your current English proficiency level (CEFR) to personalize your learning experience.
          </p>
        </div>
        <Card className="bg-muted/30 border-none">
          <CardContent className="pt-6 text-sm text-left space-y-4">
            <div className="flex items-start space-x-3">
              <CheckCircle2 className="w-5 h-5 text-green-500 shrink-0 mt-0.5" />
              <p>This test evaluates all four language skills: Listening, Reading, Speaking, and Writing.</p>
            </div>
            <div className="flex items-start space-x-3">
              <CheckCircle2 className="w-5 h-5 text-green-500 shrink-0 mt-0.5" />
              <p>It takes approximately 5 minutes to complete the self-assessment.</p>
            </div>
            <div className="flex items-start space-x-3">
              <CheckCircle2 className="w-5 h-5 text-green-500 shrink-0 mt-0.5" />
              <p>Your results will place you in the appropriate level (A2, B1, or B2).</p>
            </div>
          </CardContent>
        </Card>
        <Button size="lg" className="px-12 h-14 text-lg font-bold rounded-xl shadow-lg" onClick={() => setStage('testing')}>
          Start Assessment
        </Button>
      </div>
    );
  }

  if (stage === 'testing') {
    const q = questions[currentIndex];
    const progress = ((currentIndex + 1) / questions.length) * 100;

    return (
      <div className="max-w-2xl mx-auto py-12 space-y-8">
        <div className="space-y-2">
          <div className="flex justify-between text-xs font-bold uppercase tracking-widest text-muted-foreground">
            <span>Skill: {q.skill}</span>
            <span>Question {currentIndex + 1} of {questions.length}</span>
          </div>
          <Progress value={progress} className="h-2" />
        </div>

        <Card className="shadow-xl border-none">
          <CardHeader className="text-center pb-8">
            <CardTitle className="text-2xl">{q.prompt}</CardTitle>
          </CardHeader>
          <CardContent className="grid gap-4">
            {q.options.map((option, i) => (
              <Button 
                key={i} 
                variant="outline" 
                className="h-16 text-lg justify-start px-6 rounded-xl hover:bg-primary/5 hover:border-primary/30 transition-all"
                onClick={() => handleAnswer(i)}
              >
                <div className="w-8 h-8 rounded-full bg-muted flex items-center justify-center mr-4 text-xs font-bold">
                  {String.fromCharCode(65 + i)}
                </div>
                {option}
              </Button>
            ))}
          </CardContent>
        </Card>
      </div>
    );
  }

  return (
    <div className="max-w-3xl mx-auto py-12 text-center space-y-10">
      <div className="bg-green-100 w-20 h-20 rounded-full flex items-center justify-center mx-auto animate-bounce">
        <Target className="w-10 h-10 text-green-600" />
      </div>
      
      <div className="space-y-4">
        <h1 className="text-4xl font-bold tracking-tight">Assessment Complete!</h1>
        <p className="text-muted-foreground text-lg">
          Based on your self-assessment, we have determined your placement level.
        </p>
      </div>

      <div className="grid md:grid-cols-2 gap-6">
        <Card className="border-primary bg-primary/5">
          <CardHeader className="pb-2">
            <CardTitle className="text-sm uppercase font-bold text-primary tracking-widest">Assigned Level</CardTitle>
          </CardHeader>
          <CardContent>
             <div className="text-6xl font-black text-primary">
               {profile?.level || 'B1'}
             </div>
             <p className="text-sm font-medium mt-2 text-primary/70">
               {profile?.level === 'A2' ? 'Waystage / Elementary' : profile?.level === 'B1' ? 'Threshold / Intermediate' : 'Vantage / Upper Intermediate'}
             </p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm uppercase font-bold text-muted-foreground tracking-widest">Skill Profile</CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
             {Object.entries(scores).filter(([k]) => k !== 'integrated').map(([skill, score]) => (
               <div key={skill} className="space-y-1">
                 <div className="flex justify-between text-[10px] font-bold uppercase">
                    <span>{skill}</span>
                    <span>{score}/4</span>
                 </div>
                 <Progress value={(score / 4) * 100} className="h-1.5" />
               </div>
             ))}
          </CardContent>
        </Card>
      </div>

      <div className="bg-muted/30 p-6 rounded-2xl flex items-center justify-between">
        <div className="text-left">
          <p className="font-bold">Ready to start?</p>
          <p className="text-sm text-muted-foreground">Your dashboard has been updated with units matching your level.</p>
        </div>
        <Button size="lg" className="rounded-xl font-bold" onClick={() => router.push('/student/dashboard')}>
          Go to Dashboard <ArrowRight className="ml-2 h-4 w-4" />
        </Button>
      </div>
    </div>
  );
}
