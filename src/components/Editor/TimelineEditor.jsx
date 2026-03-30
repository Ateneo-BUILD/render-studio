import { useCallback, useEffect, useRef, useState } from 'react';
import CodeMirror from '@uiw/react-codemirror';
import { json } from '@codemirror/lang-json';
import { dracula } from '@uiw/codemirror-theme-dracula';
import { Plus, Share2 } from 'lucide-react';
import ShareDialog from '../Share/ShareDialog.jsx';
import useStore from '../../store/index.js';
import { studioTheme, baseKeymap, lineWrap, useDebounce } from './editorTheme.js';
import AIGeneratePanel from './AIGeneratePanel.jsx';
import { useProjectAiContext } from './useProjectAiContext.js';
import TemplateDropdown from './TemplateDropdown.jsx';
import DataBindDialog from './DataBindDialog.jsx';

// ── Timeline templates ────────────────────────────────────────────────────────

const TIMELINE_TEMPLATES = {
  'Project Roadmap': JSON.stringify([
    { date: '2024-01-10', title: 'Kickoff Meeting',    description: 'Aligned on goals, scope, and team roles.' },
    { date: '2024-02-01', title: 'Design Sprint',      description: 'Wireframes and prototypes approved by stakeholders.' },
    { date: '2024-03-15', title: 'Development Begins', description: 'Engineering team starts backend and frontend work.' },
    { date: '2024-05-01', title: 'Alpha Release',      description: 'Internal testing with 10 pilot users.' },
    { date: '2024-07-01', title: 'Beta Launch',        description: 'Open beta — 500 early access users onboarded.' },
    { date: '2024-09-15', title: 'Public Launch',      description: '🚀 Product goes live for everyone.' },
    { date: '2024-11-01', title: 'v1.1 Patch',         description: 'Performance improvements and top user-requested fixes.' },
  ], null, 2),

  'History of the Internet': JSON.stringify([
    { date: '1969-10-29', title: 'ARPANET First Message',   description: 'The first message sent over ARPANET — "lo" (login crashed after two letters).' },
    { date: '1983-01-01', title: 'TCP/IP Adopted',          description: 'ARPANET switches to TCP/IP, the foundation of the modern internet.' },
    { date: '1991-08-06', title: 'World Wide Web Launches', description: 'Tim Berners-Lee publishes the first website at CERN.' },
    { date: '1993-04-30', title: 'Web Goes Public Domain',  description: 'CERN releases the WWW technology royalty-free.' },
    { date: '1995-08-09', title: 'Netscape IPO',            description: 'Netscape Navigator IPO ignites the dot-com boom.' },
    { date: '1998-09-04', title: 'Google Founded',          description: 'Larry Page and Sergey Brin incorporate Google.' },
    { date: '2004-02-04', title: 'Facebook Launches',       description: 'The social network opens to Harvard students.' },
    { date: '2007-01-09', title: 'iPhone Announced',        description: 'Steve Jobs introduces the iPhone, reshaping mobile internet.' },
  ], null, 2),

  'History of AI': JSON.stringify([
    { date: '1950-10-01', title: 'Turing Test Proposed',   description: 'Alan Turing publishes "Computing Machinery and Intelligence."' },
    { date: '1956-07-01', title: 'AI Term Coined',         description: 'John McCarthy coins "Artificial Intelligence" at the Dartmouth Conference.' },
    { date: '1997-05-11', title: 'Deep Blue Wins',         description: 'IBM\'s Deep Blue defeats world chess champion Garry Kasparov.' },
    { date: '2011-02-16', title: 'Watson Wins Jeopardy!',  description: 'IBM Watson defeats Ken Jennings and Brad Rutter on Jeopardy!' },
    { date: '2012-09-30', title: 'AlexNet Breakthrough',   description: 'Deep learning surges: AlexNet wins ImageNet by a wide margin.' },
    { date: '2016-03-15', title: 'AlphaGo Wins',           description: 'DeepMind\'s AlphaGo defeats Lee Sedol 4-1 at the game of Go.' },
    { date: '2022-11-30', title: 'ChatGPT Launches',       description: 'OpenAI releases ChatGPT, reaching 1M users in 5 days.' },
    { date: '2023-03-14', title: 'GPT-4 Released',         description: 'OpenAI releases GPT-4, a multimodal LLM.' },
  ], null, 2),

  'Startup Journey': JSON.stringify([
    { date: '2023-01-15', title: 'Idea & Co-founders',    description: 'Three friends decide to build the product during a hackathon.' },
    { date: '2023-03-01', title: 'Incorporated',          description: 'Company legally formed; first domain registered.' },
    { date: '2023-04-15', title: 'Pre-Seed Round',        description: '$150K raised from angel investors and friends & family.' },
    { date: '2023-07-01', title: 'MVP Shipped',           description: 'First version launched to 50 design partners.' },
    { date: '2023-10-01', title: 'Product-Market Fit',    description: 'Retention improves; 40% weekly active rate achieved.' },
    { date: '2024-01-20', title: 'Seed Round Closed',     description: '$2M seed led by a top-tier venture firm.' },
    { date: '2024-06-01', title: 'Team Grows to 12',      description: 'Key engineering, sales, and design hires onboarded.' },
    { date: '2024-12-01', title: 'Series A',              description: '$10M raised; expanding to three new markets.' },
  ], null, 2),

  'Personal Milestones': JSON.stringify([
    { date: '2000-06-15', title: 'Born',                description: 'A new adventure begins.' },
    { date: '2006-09-01', title: 'Started School',     description: 'First day of primary school.' },
    { date: '2012-06-20', title: 'Graduated Grade 6',  description: 'Moved on to secondary school.' },
    { date: '2018-03-10', title: 'First Job',          description: 'Part-time job at a local café — learning independence.' },
    { date: '2019-06-15', title: 'High School Graduate', description: 'Received diploma with honors.' },
    { date: '2020-09-01', title: 'University',         description: 'Enrolled in Computer Science.' },
    { date: '2023-05-20', title: 'Graduation',         description: 'Earned a Bachelor\'s degree.' },
    { date: '2023-08-01', title: 'First Career Role',  description: 'Started as a junior developer at a tech company.' },
  ], null, 2),

  'Scientific Discoveries': JSON.stringify([
    { date: '1543-01-01', title: 'Heliocentric Model',    description: 'Copernicus publishes his heliocentric model of the solar system.' },
    { date: '1687-07-05', title: 'Newton\'s Principia',  description: 'Isaac Newton publishes laws of motion and universal gravitation.' },
    { date: '1859-11-24', title: 'On the Origin of Species', description: 'Darwin publishes his theory of evolution by natural selection.' },
    { date: '1905-06-30', title: 'Special Relativity',   description: 'Einstein publishes his special theory of relativity.' },
    { date: '1928-09-28', title: 'Penicillin Discovered', description: 'Alexander Fleming discovers penicillin.' },
    { date: '1953-04-25', title: 'DNA Double Helix',     description: 'Watson and Crick publish the structure of DNA.' },
    { date: '2012-07-04', title: 'Higgs Boson Found',    description: 'CERN announces the discovery of the Higgs boson.' },
  ], null, 2),
};

const TEMPLATE_KEYS = Object.keys(TIMELINE_TEMPLATES);

const AI_SYSTEM_HINT = `You are generating a JSON timeline for Render Studio.
Output ONLY a valid JSON array. Do NOT wrap it in markdown code fences. Do NOT add any explanation text.
Each element must have: { "date": "YYYY-MM-DD", "title": "...", "description": "..." }
The array must be sorted chronologically by date.`;

// ── Component ────────────────────────────────────────────────────────────────

export default function TimelineEditor({ fileId }) {
  const openFiles     = useStore(s => s.openFiles);
  const updateContent = useStore(s => s.updateFileContent);
  const saveFile      = useStore(s => s.saveFile);
  const appTheme      = useStore(s => s.theme);

  const file    = openFiles.find(f => f.id === fileId);
  const content = file?.content ?? '';
  const isDirty = file?.isDirty ?? false;

  const [dropdownOpen, setDropdownOpen] = useState(false);
  const [aiOpen,       setAiOpen]       = useState(false);
  const [bindOpen,     setBindOpen]     = useState(false);
  const [shareOpen,    setShareOpen]    = useState(false);
  const activeProjectId = useStore(s => s.activeProjectId);
  const projectFiles    = useStore(s => s.projectFiles);
  const dsFiles = projectFiles.filter(f => f.name.endsWith('.datasource'));
  const dropdownRef = useRef(null);
  const extraContext = useProjectAiContext(fileId, aiOpen);

  const debouncedSave = useDebounce(() => saveFile(fileId), 1500);

  const onChange = useCallback((val) => {
    updateContent(fileId, val);
    debouncedSave();
  }, [fileId, updateContent, debouncedSave]);

  // Close dropdown on outside click
  useEffect(() => {
    const handler = (e) => {
      if (dropdownRef.current && !dropdownRef.current.contains(e.target)) {
        setDropdownOpen(false);
      }
    };
    document.addEventListener('mousedown', handler);
    return () => document.removeEventListener('mousedown', handler);
  }, []);

  // ⌘S / Ctrl+S → immediate save
  useEffect(() => {
    const handler = (e) => {
      if ((e.metaKey || e.ctrlKey) && e.key === 's') {
        e.preventDefault();
        saveFile(fileId);
      }
    };
    window.addEventListener('keydown', handler);
    return () => window.removeEventListener('keydown', handler);
  }, [fileId, saveFile]);

  // Append a blank event to the JSON array
  const handleAddEvent = useCallback(() => {
    let events = [];
    try { events = JSON.parse(content || '[]'); } catch { /* ignore */ }
    if (!Array.isArray(events)) events = [];

    const today = new Date().toISOString().slice(0, 10);
    events.push({ date: today, title: 'New Event', description: '' });
    updateContent(fileId, JSON.stringify(events, null, 2));
    saveFile(fileId);
  }, [content, fileId, updateContent, saveFile]);

  const applyTemplate = (key) => {
    updateContent(fileId, TIMELINE_TEMPLATES[key]);
    saveFile(fileId);
    setDropdownOpen(false);
  };

  const handleAiApply = (generated) => {
    updateContent(fileId, generated);
    saveFile(fileId);
    setAiOpen(false);
  };

  if (!file) return null;

  return (
    <div className="md-editor-wrap">
      {/* Toolbar */}
      <div className="md-editor-toolbar">
        <span className="editor-badge">
          <span className="badge-dot" style={{ background: '#06b6d4' }} />
          .timeline
        </span>

        <span className="md-toolbar-sep" />

        {/* Add event button */}
        <button
          className="editor-template-btn"
          onClick={handleAddEvent}
          title="Append a new event to the JSON array"
          style={{ display: 'flex', alignItems: 'center', gap: '4px' }}
        >
          <Plus size={11} />
          Add event
        </button>

        <span className="md-toolbar-sep" />

        {/* Templates dropdown */}
        <TemplateDropdown
          templates={TIMELINE_TEMPLATES}
          onApply={(content) => { updateContent(fileId, content); saveFile(fileId); }}
        />

        <span className="md-toolbar-sep" />

        {/* AI generate button */}
        <button
          className={`editor-template-btn${aiOpen ? ' active' : ''}`}
          onClick={() => setAiOpen(v => !v)}
          title="Generate timeline with AI (Gemini)"
        >
          ✨ AI
        </button>

        <span className="md-toolbar-sep" />
        <button
          className="editor-template-btn"
          onClick={() => setBindOpen(true)}
          title="Import data from a CSV datasource"
        >
          ⬆ Data
        </button>

        <span className="md-toolbar-sep" />
        <span className={`md-save-indicator${isDirty ? ' dirty' : ''}`}>
          {isDirty ? '● unsaved' : '✓ saved'}
        </span>
        <span className="md-toolbar-spacer" />
        <button
          className="editor-template-btn"
          onClick={() => setShareOpen(true)}
          title="Share this file"
          style={{ display: 'flex', alignItems: 'center', gap: '4px' }}
        >
          <Share2 size={11} /> Share
        </button>
        <span style={{ fontSize: '11px', color: 'var(--color-dim)', marginLeft: 6 }}>{file.name}</span>
      </div>

      {shareOpen && <ShareDialog fileId={fileId} onClose={() => setShareOpen(false)} />}

      {/* Data bind dialog */}
      {bindOpen && (
        <DataBindDialog
          fileType="timeline"
          projectId={activeProjectId}
          dsFiles={dsFiles}
          currentTitle=""
          onApply={(json) => { updateContent(fileId, json); saveFile(fileId); }}
          onClose={() => setBindOpen(false)}
        />
      )}

      {/* AI panel */}
      {aiOpen && (
        <AIGeneratePanel
          docType="timeline"
          systemHint={AI_SYSTEM_HINT}
          currentContent={content}
          extraContext={extraContext}
          onApply={handleAiApply}
          onClose={() => setAiOpen(false)}
        />
      )}

      {/* CodeMirror */}
      <div className="md-codemirror">
        <CodeMirror
          value={content}
          onChange={onChange}
          theme={appTheme === 'light' ? 'light' : dracula}
          extensions={[json(), studioTheme, baseKeymap, lineWrap]}
          basicSetup={{ tabSize: 2 }}
        />
      </div>
    </div>
  );
}
