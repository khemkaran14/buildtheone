import {
  Server, Database, Cpu, Cloud, Globe, Smartphone, Monitor, Network, Layers, Shield, Lock, Key, Zap, Boxes, Box,
  Container, GitBranch, Workflow, Bot, Brain, Search, HardDrive, MessageSquare, Mail, Send, Activity, ChartBar,
  FileText, Code, Terminal, Settings, Users, User, Check, X, TriangleAlert, Lightbulb, BookOpen, Rocket, Target,
  Clock, RefreshCw, ArrowRight, Split, Merge, Filter, Gauge, Scale, Puzzle, Plug, Webhook, Radio, ListChecks,
  CircleCheck, CircleX, Sparkles, Wrench, Eye, Fingerprint, Router, Package, Archive, Table, Shuffle, Cable, Bug,
  Inbox, Waypoints, MemoryStick, Binary, Braces, FileJson, Layout, Timer, TrendingUp, Hash, Link, ShieldCheck,
  Building2, Flame, Map, Milestone, GraduationCap, CircleHelp, Info, MessageCircleQuestion, Repeat, Hourglass,
  Wallet, Gem, Star, Heart, ThumbsUp, ThumbsDown, Ban, Layers3, Scissors, Combine, ScanSearch, Library,
} from 'lucide';

type IconNode = [string, Record<string, string | number>, IconNode[]?];

/** Curated technical icon set (Lucide, ISC licensed). Ids are kebab-case. */
const ICONS: Record<string, unknown> = {
  server: Server, database: Database, cpu: Cpu, cloud: Cloud, globe: Globe, smartphone: Smartphone, monitor: Monitor,
  network: Network, layers: Layers, shield: Shield, lock: Lock, key: Key, zap: Zap, boxes: Boxes, box: Box,
  container: Container, 'git-branch': GitBranch, workflow: Workflow, bot: Bot, brain: Brain, search: Search,
  'hard-drive': HardDrive, message: MessageSquare, mail: Mail, send: Send, activity: Activity, chart: ChartBar,
  file: FileText, code: Code, terminal: Terminal, settings: Settings, users: Users, user: User, check: Check, x: X,
  alert: TriangleAlert, lightbulb: Lightbulb, book: BookOpen, rocket: Rocket, target: Target, clock: Clock,
  refresh: RefreshCw, 'arrow-right': ArrowRight, split: Split, merge: Merge, filter: Filter, gauge: Gauge,
  scale: Scale, puzzle: Puzzle, plug: Plug, webhook: Webhook, radio: Radio, 'list-checks': ListChecks,
  'circle-check': CircleCheck, 'circle-x': CircleX, sparkles: Sparkles, wrench: Wrench, eye: Eye,
  fingerprint: Fingerprint, router: Router, package: Package, archive: Archive, table: Table, shuffle: Shuffle,
  cable: Cable, bug: Bug, inbox: Inbox, waypoints: Waypoints, memory: MemoryStick, binary: Binary, braces: Braces,
  json: FileJson, layout: Layout, timer: Timer, trending: TrendingUp, hash: Hash, link: Link,
  'shield-check': ShieldCheck, building: Building2, flame: Flame, map: Map, milestone: Milestone,
  graduation: GraduationCap, help: CircleHelp, info: Info, question: MessageCircleQuestion, repeat: Repeat,
  hourglass: Hourglass, wallet: Wallet, gem: Gem, star: Star, heart: Heart, 'thumbs-up': ThumbsUp,
  'thumbs-down': ThumbsDown, ban: Ban, 'layers-3': Layers3, scissors: Scissors, combine: Combine,
  'scan-search': ScanSearch, library: Library,
};

export const ICON_IDS = Object.keys(ICONS).sort();

/** Maps diagram component kinds to icons. */
export const KIND_ICONS: Record<string, string> = {
  client: 'user', user: 'user', browser: 'globe', mobile: 'smartphone', web: 'monitor', frontend: 'monitor',
  'api-gateway': 'router', gateway: 'router', 'load-balancer': 'split', lb: 'split', cdn: 'globe',
  'web-server': 'server', server: 'server', 'app-server': 'server', service: 'boxes', microservice: 'box',
  database: 'database', db: 'database', sql: 'database', nosql: 'database', cache: 'zap', redis: 'zap',
  kafka: 'waypoints', queue: 'inbox', 'message-queue': 'inbox', 'event-bus': 'waypoints', storage: 'hard-drive',
  'object-storage': 'archive', search: 'search', 'vector-db': 'layers-3', 'vector-database': 'layers-3',
  llm: 'brain', model: 'brain', agent: 'bot', 'ai-agent': 'bot', embedding: 'binary', 'embedding-model': 'binary',
  retriever: 'scan-search', reranker: 'filter', 'mcp-client': 'plug', 'mcp-server': 'server', tool: 'wrench',
  memory: 'memory', monitoring: 'activity', logging: 'file', auth: 'shield-check', authentication: 'shield-check',
  kubernetes: 'boxes', cluster: 'boxes', docker: 'container', container: 'container', firewall: 'shield',
  vpc: 'cloud', dns: 'globe', cloud: 'cloud', pipeline: 'workflow', ci: 'git-branch', document: 'file',
  prompt: 'message', worker: 'cpu', scheduler: 'clock', api: 'braces', webhook: 'webhook', notification: 'send',
};

export function iconForKind(kind?: string): string {
  if (!kind) return 'box';
  const k = kind.toLowerCase().replace(/[\s_]+/g, '-');
  return KIND_ICONS[k] ?? (ICONS[k] ? k : 'box');
}

const esc = (s: string | number) => String(s).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

function nodeToSvg(node: IconNode): string {
  const [tag, attrs, children] = node;
  const a = Object.entries(attrs).map(([k, v]) => `${k}="${esc(v)}"`).join(' ');
  return `<${tag} ${a}>${(children ?? []).map(nodeToSvg).join('')}</${tag}>`;
}

/** Returns the inner SVG markup (24x24 viewBox) of an icon, or a fallback square. */
export function iconInnerSvg(id: string): string {
  const icon = ICONS[id] as IconNode | undefined;
  if (!icon) return '<rect x="4" y="4" width="16" height="16" rx="3" />';
  // lucide exports either the full ["svg", attrs, children] node or the children array depending on version
  const children: IconNode[] = icon[0] === 'svg' ? (icon[2] ?? []) : (icon as unknown as IconNode[]);
  return children.map(nodeToSvg).join('');
}
