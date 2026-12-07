export const CATEGORIES = [
  'System Design', 'Distributed Systems', 'Data Structures and Algorithms', 'Artificial Intelligence',
  'Generative AI', 'Agentic AI', 'AI Engineering', 'Machine Learning', 'Large Language Models', 'RAG', 'MCP',
  'Prompt Engineering', 'JavaScript', 'TypeScript', 'React', 'Angular', 'Node.js', 'Python', 'Java', 'Golang',
  'Rust', 'Frontend Engineering', 'Backend Engineering', 'Full Stack Development', 'AWS', 'Google Cloud',
  'Microsoft Azure', 'Kubernetes', 'Docker', 'DevOps', 'SRE', 'Linux', 'Networking', 'Cybersecurity',
  'Database Engineering', 'SQL', 'NoSQL', 'Software Architecture', 'Engineering Management',
  'Technical Leadership', 'Interview Preparation', 'Career Development',
] as const;

export const DIFFICULTIES = ['Beginner', 'Intermediate', 'Advanced', 'Expert', 'Interview-focused'] as const;
export type Difficulty = (typeof DIFFICULTIES)[number];

export const CONTENT_TYPES = [
  { id: 'infographic', label: 'Technical infographic' },
  { id: 'architecture', label: 'Architecture diagram' },
  { id: 'comparison', label: 'Technology comparison' },
  { id: 'cheat-sheet', label: 'Cheat sheet' },
  { id: 'roadmap', label: 'Technical roadmap' },
  { id: 'interview-qa', label: 'Interview question and answer' },
  { id: 'tutorial', label: 'Step-by-step tutorial' },
  { id: 'workflow', label: 'Workflow diagram' },
  { id: 'sequence', label: 'Sequence diagram' },
  { id: 'decision-tree', label: 'Decision tree' },
  { id: 'stack-overview', label: 'Technology stack overview' },
  { id: 'myth-fact', label: 'Myth versus fact' },
  { id: 'common-mistakes', label: 'Common mistakes' },
  { id: 'best-practices', label: 'Best practices' },
  { id: 'coding-tips', label: 'Coding tips' },
  { id: 'design-patterns', label: 'Design patterns' },
  { id: 'algorithm', label: 'Algorithm visualization' },
  { id: 'case-study', label: 'System design case study' },
  { id: 'glossary', label: 'Technical glossary' },
  { id: 'mcq', label: 'Multiple-choice question' },
  { id: 'quiz', label: 'Daily quiz' },
  { id: 'instagram-carousel', label: 'Instagram carousel' },
  { id: 'linkedin-carousel', label: 'LinkedIn document carousel' },
  { id: 'poster', label: 'Educational poster' },
  { id: 'checklist', label: 'Technical checklist' },
  { id: 'code-card', label: 'Code snippet card' },
  { id: 'flashcard', label: 'Interview preparation flashcard' },
  { id: 'reel-storyboard', label: 'Reel storyboard' },
] as const;
export type ContentTypeId = (typeof CONTENT_TYPES)[number]['id'];

export const PLATFORMS = ['LinkedIn', 'Instagram', 'Facebook', 'X', 'WhatsApp', 'Telegram', 'Pinterest', 'YouTube Shorts'] as const;
export type Platform = (typeof PLATFORMS)[number];

export interface SizePreset { id: string; label: string; width: number; height: number; platform?: Platform }
export const SIZE_PRESETS: SizePreset[] = [
  { id: 'ig-square', label: 'Instagram square', width: 1080, height: 1080, platform: 'Instagram' },
  { id: 'ig-portrait', label: 'Instagram portrait', width: 1080, height: 1350, platform: 'Instagram' },
  { id: 'ig-reel', label: 'Instagram Reel / Story', width: 1080, height: 1920, platform: 'Instagram' },
  { id: 'li-portrait', label: 'LinkedIn portrait', width: 1080, height: 1350, platform: 'LinkedIn' },
  { id: 'li-landscape', label: 'LinkedIn landscape', width: 1200, height: 627, platform: 'LinkedIn' },
  { id: 'li-carousel', label: 'LinkedIn carousel page', width: 1080, height: 1350, platform: 'LinkedIn' },
  { id: 'x-landscape', label: 'X landscape', width: 1600, height: 900, platform: 'X' },
  { id: 'fb-landscape', label: 'Facebook landscape', width: 1200, height: 630, platform: 'Facebook' },
  { id: 'pinterest', label: 'Pinterest', width: 1000, height: 1500, platform: 'Pinterest' },
  { id: 'a4', label: 'A4 (portrait, 96dpi)', width: 794, height: 1123 },
];

export const DEFAULT_SIZE_FOR_PLATFORM: Record<Platform, string> = {
  LinkedIn: 'li-portrait', Instagram: 'ig-portrait', Facebook: 'ig-portrait', X: 'ig-portrait',
  WhatsApp: 'ig-square', Telegram: 'ig-portrait', Pinterest: 'pinterest', 'YouTube Shorts': 'ig-reel',
};

export const CONTENT_STATUSES = [
  'idea', 'draft', 'generating', 'generated', 'technical_review', 'design_review',
  'approved', 'scheduled', 'published', 'archived',
] as const;
export type ContentStatus = (typeof CONTENT_STATUSES)[number];
export const STATUS_LABELS: Record<ContentStatus, string> = {
  idea: 'Idea', draft: 'Draft', generating: 'Generating', generated: 'Generated',
  technical_review: 'Technical Review', design_review: 'Design Review', approved: 'Approved',
  scheduled: 'Scheduled', published: 'Published', archived: 'Archived',
};

export const DEFAULT_TIMEZONE = 'Asia/Kolkata';
