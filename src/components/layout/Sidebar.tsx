'use client';

import React from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { cn } from '@/lib/utils';
import { 
  LayoutDashboard, 
  Users, 
  BookOpen, 
  ClipboardCheck, 
  BarChart3, 
  Settings,
  Home,
  TrendingUp,
  User,
  ChevronLeft,
  ChevronRight,
  Menu
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Role } from '@/lib/types';

interface SidebarProps {
  role: Role;
  collapsed: boolean;
  setCollapsed: (collapsed: boolean) => void;
}

const teacherNav = [
  { icon: LayoutDashboard, label: 'Dashboard', href: '/teacher/dashboard' },
  { icon: Users, label: 'Classes', href: '/teacher/classes' },
  { icon: BookOpen, label: 'Units', href: '/teacher/units' },
  { icon: ClipboardCheck, label: 'Grading', href: '/teacher/grading' },
  { icon: BarChart3, label: 'Reports', href: '/teacher/reports' },
  { icon: Settings, label: 'Settings', href: '/teacher/settings' },
];

const studentNav = [
  { icon: Home, label: 'Home', href: '/student/dashboard' },
  { icon: BookOpen, label: 'Four Skills Practice', href: '/student/units' },
  { icon: TrendingUp, label: 'My Progress', href: '/student/progress' },
  { icon: User, label: 'Profile', href: '/student/profile' },
];

export function Sidebar({ role, collapsed, setCollapsed }: SidebarProps) {
  const pathname = usePathname();
  const navItems = role === 'teacher' ? teacherNav : studentNav;

  return (
    <aside className={cn(
      "bg-sidebar text-sidebar-foreground border-r border-sidebar-border transition-all duration-300 flex flex-col h-screen sticky top-0",
      collapsed ? "w-20" : "w-64"
    )}>
      <div className="p-6 flex items-center space-x-3 border-b border-sidebar-border">
        <div className="w-10 h-10 bg-primary rounded-xl flex items-center justify-center shrink-0">
          <span className="text-primary-foreground font-bold text-xl">F</span>
        </div>
        {!collapsed && (
          <h1 className="text-xl font-semibold tracking-tight whitespace-nowrap">Flip4Skills</h1>
        )}
      </div>

      <nav className="flex-1 px-4 py-6 space-y-2 overflow-y-auto">
        {navItems.map((item) => {
          const active = pathname === item.href || pathname.startsWith(item.href + '/');
          return (
            <Link key={item.href} href={item.href}>
              <div className={cn(
                "flex items-center space-x-3 p-3 rounded-lg transition-colors group cursor-pointer",
                active 
                  ? "bg-primary text-primary-foreground shadow-sm" 
                  : "hover:bg-sidebar-accent hover:text-sidebar-accent-foreground text-sidebar-foreground/70"
              )}>
                <item.icon className={cn(
                  "w-5 h-5 shrink-0",
                  active ? "text-primary-foreground" : "group-hover:text-sidebar-accent-foreground"
                )} />
                {!collapsed && (
                  <span className="text-sm font-medium whitespace-nowrap">{item.label}</span>
                )}
              </div>
            </Link>
          );
        })}
      </nav>

      <div className="p-4 border-t border-sidebar-border mt-auto">
        <Button 
          variant="ghost" 
          size="icon" 
          onClick={() => setCollapsed(!collapsed)}
          className="w-full flex justify-center hover:bg-sidebar-accent"
        >
          {collapsed ? <ChevronRight className="w-5 h-5" /> : <ChevronLeft className="w-5 h-5" />}
        </Button>
      </div>
    </aside>
  );
}
