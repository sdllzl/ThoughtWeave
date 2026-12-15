// Lucide icon subset, tree-shaken into plain SVG strings for fast HTML templating.
import {
  Undo2, Redo2, Plus, Pin, PinOff, Minus, X, Home, LayoutGrid, Palette, Download, Upload, Search,
  Trash2, StickyNote, Link2, Bold, Italic, ChevronDown, ChevronRight, ChevronLeft, ChevronUp, Check,
  FolderOpen, History, Keyboard, CornerDownRight, Sparkles, ZoomIn, ZoomOut, Scan, CircleHelp, Copy,
  Scissors, Clipboard, RotateCcw, PanelRight, PanelRightClose, Square, Save, FilePlus2, Folder, Clock,
  ShieldCheck, Image, FileCode2, FileJson, FileText, Info, MoreHorizontal, Pencil, Move, ArrowUp,
  ArrowDown, ListTree, Heart, Flag, Star, Lightbulb, TriangleAlert, CircleCheck, Circle, ExternalLink,
  HardDrive, ArchiveRestore, Maximize2, Minimize2, FileInput, FileOutput, Shapes, Workflow, Waypoints,
  GitFork, Milestone, Spline, Equal, Grip, Network, Expand, Shrink, Type, MousePointer2, Share2,
  CircleDot, AlignLeft, Eye, FileDown, FolderPlus, Layers, GitBranch, CirclePlus, Paintbrush, PackageOpen,
  BringToFront, SendToBack, ArrowUpRight, ArrowDownLeft, TextCursorInput, Blend, Grid2x2, Braces, Route,
  ListOrdered, CircleSlash, PanelLeft, LayoutTemplate, FilePenLine, Clock3, Undo, Redo, CircleAlert,
} from 'lucide';

const ICONS = {
  Undo2, Redo2, Plus, Pin, PinOff, Minus, X, Home, LayoutGrid, Palette, Download, Upload, Search,
  Trash2, StickyNote, Link2, Bold, Italic, ChevronDown, ChevronRight, ChevronLeft, ChevronUp, Check,
  FolderOpen, History, Keyboard, CornerDownRight, Sparkles, ZoomIn, ZoomOut, Scan, CircleHelp, Copy,
  Scissors, Clipboard, RotateCcw, PanelRight, PanelRightClose, Square, Save, FilePlus2, Folder, Clock,
  ShieldCheck, Image, FileCode2, FileJson, FileText, Info, MoreHorizontal, Pencil, Move, ArrowUp,
  ArrowDown, ListTree, Heart, Flag, Star, Lightbulb, TriangleAlert, CircleCheck, Circle, ExternalLink,
  HardDrive, ArchiveRestore, Maximize2, Minimize2, FileInput, FileOutput, Shapes, Workflow, Waypoints,
  GitFork, Milestone, Spline, Equal, Grip, Network, Expand, Shrink, Type, MousePointer2, Share2,
  CircleDot, AlignLeft, Eye, FileDown, FolderPlus, Layers, GitBranch, CirclePlus, Paintbrush, PackageOpen,
  BringToFront, SendToBack, ArrowUpRight, ArrowDownLeft, TextCursorInput, Blend, Grid2x2, Braces, Route,
  ListOrdered, CircleSlash, PanelLeft, LayoutTemplate, FilePenLine, Clock3, Undo, Redo, CircleAlert,
};

function attrsToString(attrs) {
  return Object.entries(attrs)
    .filter(([, v]) => v !== undefined && v !== null && v !== false)
    .map(([k, v]) => `${k}="${String(v).replace(/"/g, '&quot;')}"`)
    .join(' ');
}

/** Full <svg> string for an icon. */
export function iconSvg(name, cls = '', extra = '') {
  const node = ICONS[name];
  if (!node) return '';
  const [, attrs, children] = node;
  const base = {
    xmlns: 'http://www.w3.org/2000/svg',
    width: 24,
    height: 24,
    viewBox: '0 0 24 24',
    fill: 'none',
    stroke: 'currentColor',
    'stroke-width': 1.75,
    'stroke-linecap': 'round',
    'stroke-linejoin': 'round',
    ...attrs,
    class: `ic${cls ? ' ' + cls : ''}`,
    'aria-hidden': 'true',
  };
  const kids = children.map(([tag, a]) => `<${tag} ${attrsToString(a)}/>`).join('');
  return `<svg ${attrsToString(base)} ${extra}>${kids}</svg>`;
}

/** Inner markup of an icon (paths, circles...) for embedding in exported SVG. */
export function iconInner(name) {
  const node = ICONS[name];
  if (!node) return '';
  return node[2].map(([tag, a]) => `<${tag} ${attrsToString(a)}/>`).join('');
}

export const ic = (name, cls = '') => iconSvg(name, cls);
export const hasIcon = (name) => !!ICONS[name];
