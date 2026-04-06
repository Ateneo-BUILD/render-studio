import { useCallback, useEffect, useState } from 'react';
import CodeMirror from '@uiw/react-codemirror';
import { json } from '@codemirror/lang-json';
import { dracula } from '@uiw/codemirror-theme-dracula';
import { Share2 } from 'lucide-react';
import useStore from '../../store/index.js';
import ShareDialog from '../Share/ShareDialog.jsx';
import { studioTheme, baseKeymap, lineWrap, useDebounce } from './editorTheme.js';
import AIGeneratePanel from './AIGeneratePanel.jsx';
import { useProjectAiContext } from './useProjectAiContext.js';
import TemplateDropdown from './TemplateDropdown.jsx';
import ReelExport from './ReelExport.jsx';
import DataBindDialog from './DataBindDialog.jsx';
import ChartVisualEditor from './ChartVisualEditor.jsx';

// ── Chart templates ──────────────────────────────────────────────────────────

const CHART_TEMPLATES = {
  'Bar – Monthly Revenue': JSON.stringify({
    type: 'bar',
    title: 'Monthly Revenue ($)',
    data: [
      { label: 'Jan', value: 42000, color: '#4299e1' },
      { label: 'Feb', value: 55000, color: '#48bb78' },
      { label: 'Mar', value: 38000, color: '#ed8936' },
      { label: 'Apr', value: 67000, color: '#9f7aea' },
      { label: 'May', value: 71000, color: '#f56565' },
      { label: 'Jun', value: 83000, color: '#38b2ac' },
    ],
  }, null, 2),

  'Bar – Team Scores': JSON.stringify({
    type: 'bar',
    title: 'Team Performance Scores',
    data: [
      { label: 'Engineering', value: 92 },
      { label: 'Design', value: 87 },
      { label: 'Marketing', value: 74 },
      { label: 'Sales', value: 81 },
      { label: 'Support', value: 95 },
    ],
  }, null, 2),

  'Bar – Survey Results': JSON.stringify({
    type: 'bar',
    title: 'Feature Satisfaction Survey',
    data: [
      { label: 'Performance', value: 78, color: '#6ee7b7' },
      { label: 'UI Design',   value: 91, color: '#93c5fd' },
      { label: 'Reliability', value: 85, color: '#fca5a5' },
      { label: 'Docs',        value: 62, color: '#fde68a' },
      { label: 'Support',     value: 88, color: '#c4b5fd' },
    ],
  }, null, 2),

  'Racing Bar – World Cities': JSON.stringify({
    type: 'racingbar',
    title: "World's Largest Cities (millions)",
    topN: 5,
    fps: 1.5,
    frames: [
      { year: 2000, data: [
        { label: 'Tokyo',       value: 34.5 },
        { label: 'Mexico City', value: 18.1 },
        { label: 'New York',    value: 17.8 },
        { label: 'Mumbai',      value: 16.1 },
        { label: 'São Paulo',   value: 15.5 },
      ]},
      { year: 2010, data: [
        { label: 'Tokyo',       value: 36.9 },
        { label: 'Delhi',       value: 21.9 },
        { label: 'Mexico City', value: 20.1 },
        { label: 'New York',    value: 18.4 },
        { label: 'São Paulo',   value: 17.7 },
      ]},
      { year: 2020, data: [
        { label: 'Tokyo',       value: 37.4 },
        { label: 'Delhi',       value: 30.3 },
        { label: 'Shanghai',    value: 27.1 },
        { label: 'São Paulo',   value: 22.0 },
        { label: 'Mexico City', value: 21.7 },
      ]},
    ],
  }, null, 2),

  'Racing Bar – GitHub Stars (K)': JSON.stringify({
    type: 'racingbar',
    title: 'Frontend Framework GitHub Stars (K)',
    topN: 6,
    fps: 1.5,
    frames: [
      { year: 2018, data: [
        { label: 'React',   value: 110 },
        { label: 'Vue',     value: 112 },
        { label: 'Angular', value: 45  },
        { label: 'Svelte',  value: 8   },
        { label: 'Next.js', value: 24  },
      ]},
      { year: 2020, data: [
        { label: 'React',   value: 160 },
        { label: 'Vue',     value: 178 },
        { label: 'Angular', value: 68  },
        { label: 'Svelte',  value: 38  },
        { label: 'Next.js', value: 55  },
      ]},
      { year: 2022, data: [
        { label: 'React',   value: 200 },
        { label: 'Vue',     value: 203 },
        { label: 'Angular', value: 84  },
        { label: 'Svelte',  value: 65  },
        { label: 'Next.js', value: 100 },
      ]},
      { year: 2024, data: [
        { label: 'React',   value: 222 },
        { label: 'Vue',     value: 208 },
        { label: 'Angular', value: 93  },
        { label: 'Svelte',  value: 78  },
        { label: 'Next.js', value: 126 },
      ]},
    ],
  }, null, 2),

  'Racing Bar – Market Share': JSON.stringify({
    type: 'racingbar',
    title: 'Browser Market Share (%)',
    topN: 5,
    fps: 2,
    frames: [
      { year: 2012, data: [
        { label: 'Chrome',  value: 31.7 },
        { label: 'IE',      value: 32.1 },
        { label: 'Firefox', value: 25.1 },
        { label: 'Safari',  value: 7.2  },
        { label: 'Opera',   value: 2.0  },
      ]},
      { year: 2016, data: [
        { label: 'Chrome',  value: 58.1 },
        { label: 'IE',      value: 16.2 },
        { label: 'Firefox', value: 12.8 },
        { label: 'Safari',  value: 9.7  },
        { label: 'Edge',    value: 2.5  },
      ]},
      { year: 2020, data: [
        { label: 'Chrome',  value: 65.9 },
        { label: 'Safari',  value: 18.8 },
        { label: 'Firefox', value: 4.2  },
        { label: 'Edge',    value: 4.0  },
        { label: 'IE',      value: 2.6  },
      ]},
      { year: 2024, data: [
        { label: 'Chrome',  value: 65.3 },
        { label: 'Safari',  value: 19.0 },
        { label: 'Edge',    value: 5.2  },
        { label: 'Firefox', value: 3.9  },
        { label: 'Samsung', value: 2.8  },
      ]},
    ],
  }, null, 2),

  'Voronoi – Standard': JSON.stringify({
    type: 'voronoi',
    title: 'Dynamic Voronoi',
    points: 30,
    speed: 1.0,
  }, null, 2),

  'Voronoi – Dense & Slow': JSON.stringify({
    type: 'voronoi',
    title: 'Dense Voronoi',
    points: 60,
    speed: 0.4,
  }, null, 2),

  'Voronoi – Fast Chaos': JSON.stringify({
    type: 'voronoi',
    title: 'Chaotic Voronoi',
    points: 20,
    speed: 3.5,
  }, null, 2),

  'Heatmap – Weekly Activity': JSON.stringify({
    type: 'heatmap',
    title: 'Weekly Activity (commits)',
    rows: ['Mon', 'Tue', 'Wed', 'Thu', 'Fri'],
    cols: ['9am', '10am', '11am', '12pm', '1pm', '2pm', '3pm', '4pm', '5pm'],
    data: [
      [2, 5, 8, 4, 3, 6, 9, 7, 1],
      [3, 7, 12, 6, 2, 8, 11, 5, 3],
      [1, 4, 9, 14, 5, 7, 10, 8, 2],
      [4, 6, 7, 3, 8, 12, 6, 4, 1],
      [6, 3, 5, 2, 1, 4, 3, 2, 0],
    ],
    colorRange: ['#0f172a', '#3b82f6'],
  }, null, 2),

  'Gauge – Server Load': JSON.stringify({
    type: 'gauge',
    title: 'Server CPU Load',
    value: 72,
    min: 0,
    max: 100,
    unit: '%',
    zones: [
      { from: 0, to: 40, color: '#22c55e' },
      { from: 40, to: 75, color: '#f59e0b' },
      { from: 75, to: 100, color: '#ef4444' },
    ],
  }, null, 2),

  'Funnel – Sales Pipeline': JSON.stringify({
    type: 'funnel',
    title: 'Sales Pipeline',
    data: [
      { label: 'Leads', value: 12000, color: '#1d4ed8' },
      { label: 'Qualified', value: 7200, color: '#2563eb' },
      { label: 'Proposal', value: 3100, color: '#0ea5e9' },
      { label: 'Negotiation', value: 1400, color: '#06b6d4' },
      { label: 'Closed Won', value: 680, color: '#22c55e' },
    ],
  }, null, 2),

  'Bubble – Country Metrics': JSON.stringify({
    type: 'bubble',
    title: 'GDP vs Life Expectancy',
    xLabel: 'GDP per capita (K)',
    yLabel: 'Life Expectancy',
    data: [
      { label: 'US', x: 63, y: 78, size: 331, color: '#3b82f6' },
      { label: 'China', x: 12, y: 77, size: 1400, color: '#ef4444' },
      { label: 'Japan', x: 40, y: 84, size: 126, color: '#f59e0b' },
      { label: 'Germany', x: 46, y: 81, size: 83, color: '#22c55e' },
      { label: 'India', x: 2.3, y: 70, size: 1380, color: '#0891b2' },
      { label: 'Brazil', x: 8.7, y: 76, size: 212, color: '#06b6d4' },
      { label: 'Nigeria', x: 2.1, y: 55, size: 206, color: '#f97316' },
    ],
  }, null, 2),

  'Sankey – Energy Flow': JSON.stringify({
    type: 'sankey',
    title: 'Energy Sources → Usage',
    nodes: ['Solar', 'Wind', 'Gas', 'Electricity', 'Heat', 'Transport'],
    links: [
      { source: 0, target: 3, value: 40 },
      { source: 1, target: 3, value: 30 },
      { source: 2, target: 3, value: 20 },
      { source: 2, target: 4, value: 35 },
      { source: 3, target: 5, value: 50 },
      { source: 3, target: 4, value: 25 },
    ],
  }, null, 2),

  'Pictorial – Smartphone Sales': JSON.stringify({
    type: 'pictorial',
    title: 'Smartphone Sales by Brand (millions)',
    icon: 'phone',
    unitValue: 50,
    unitLabel: '= 50M units',
    iconSize: 18,
    data: [
      { label: 'Samsung', value: 270, color: '#3b82f6' },
      { label: 'Apple', value: 230, color: '#64748b' },
      { label: 'Xiaomi', value: 150, color: '#f59e0b' },
      { label: 'Oppo', value: 110, color: '#22c55e' },
    ],
  }, null, 2),

  'Pictorial – Population': JSON.stringify({
    type: 'pictorial',
    title: 'City Population (millions)',
    icon: 'person',
    unitValue: 5,
    unitLabel: '= 5M people',
    vertical: false,
    iconSize: 16,
    data: [
      { label: 'Tokyo', value: 37, color: '#ef4444' },
      { label: 'Delhi', value: 30, color: '#f59e0b' },
      { label: 'Shanghai', value: 27, color: '#3b82f6' },
      { label: 'São Paulo', value: 22, color: '#22c55e' },
    ],
  }, null, 2),

  'Choropleth – World GDP': JSON.stringify({
    type: 'choropleth',
    title: 'GDP by Country (trillions USD)',
    map: 'world',
    data: {
      US: 25.5, CN: 18.0, JP: 4.2, DE: 4.1, GB: 3.1, IN: 3.4,
      FR: 2.8, BR: 1.9, CA: 2.1, KR: 1.7, AU: 1.7, RU: 1.8,
      MX: 1.3, ID: 1.3, SA: 1.1, IT: 2.0, ES: 1.4,
    },
    colorRange: ['#dbeafe', '#1e3a8a'],
  }, null, 2),

  'Line – Monthly Revenue': JSON.stringify({
    type: 'line',
    title: 'Monthly Revenue by Product',
    xLabel: 'Month',
    labels: ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun'],
    series: [
      { label: 'Product A', values: [42, 55, 38, 67, 71, 83], color: '#3b82f6' },
      { label: 'Product B', values: [28, 32, 45, 41, 52, 60], color: '#22c55e' },
    ],
  }, null, 2),

  'Pie – Market Share': JSON.stringify({
    type: 'pie',
    title: 'Browser Market Share 2024',
    data: [
      { label: 'Chrome', value: 65, color: '#3b82f6' },
      { label: 'Safari', value: 19, color: '#64748b' },
      { label: 'Edge', value: 5, color: '#06b6d4' },
      { label: 'Firefox', value: 3, color: '#f97316' },
      { label: 'Other', value: 8, color: '#475569' },
    ],
  }, null, 2),

  'Donut – Budget Allocation': JSON.stringify({
    type: 'donut',
    title: 'Q4 Budget Allocation',
    centerLabel: '$2.4M',
    data: [
      { label: 'Engineering', value: 980, color: '#6366f1' },
      { label: 'Marketing', value: 540, color: '#f59e0b' },
      { label: 'Sales', value: 420, color: '#22c55e' },
      { label: 'Operations', value: 310, color: '#ef4444' },
      { label: 'R&D', value: 150, color: '#06b6d4' },
    ],
  }, null, 2),

  'Stacked Bar – Quarterly': JSON.stringify({
    type: 'stackedbar',
    title: 'Revenue by Region (quarterly)',
    categories: ['Q1', 'Q2', 'Q3', 'Q4'],
    series: [
      { label: 'Americas', values: [120, 135, 142, 168], color: '#3b82f6' },
      { label: 'EMEA', values: [80, 92, 88, 105], color: '#22c55e' },
      { label: 'APAC', values: [60, 74, 85, 97], color: '#f59e0b' },
    ],
  }, null, 2),

  'Grouped Bar – Comparison': JSON.stringify({
    type: 'stackedbar',
    title: 'Feature Scores: Ours vs Competitor',
    grouped: true,
    categories: ['Performance', 'UX', 'Reliability', 'Docs', 'Support'],
    series: [
      { label: 'Ours', values: [92, 88, 95, 78, 91], color: '#3b82f6' },
      { label: 'Competitor', values: [85, 79, 90, 82, 73], color: '#94a3b8' },
    ],
  }, null, 2),

  'Radar – Team Skills': JSON.stringify({
    type: 'radar',
    title: 'Team Capability Assessment',
    axes: ['Frontend', 'Backend', 'DevOps', 'Design', 'Data', 'Security'],
    series: [
      { label: 'Current', values: [85, 90, 60, 70, 55, 65], color: '#3b82f6' },
      { label: 'Target', values: [90, 90, 85, 80, 80, 85], color: '#22c55e' },
    ],
  }, null, 2),

  'Treemap – Disk Usage': JSON.stringify({
    type: 'treemap',
    title: 'Disk Usage by Category',
    data: {
      name: 'root',
      children: [
        { name: 'Videos', value: 42000, color: '#6366f1' },
        { name: 'Photos', value: 28000, color: '#3b82f6' },
        { name: 'Documents', value: 12000, color: '#22c55e' },
        { name: 'Apps', value: 18000, color: '#f59e0b' },
        { name: 'Music', value: 8000, color: '#ef4444' },
        { name: 'System', value: 15000, color: '#64748b' },
        { name: 'Cache', value: 6000, color: '#475569' },
      ],
    },
  }, null, 2),

  'KPI – Monthly Revenue': JSON.stringify({
    type: 'kpi',
    title: 'Monthly Recurring Revenue',
    value: 284000,
    previous: 256000,
    unit: '',
    subtitle: 'vs last month',
  }, null, 2),

  'Choropleth – Layered (Trade Routes)': JSON.stringify({
    type: 'choropleth',
    title: 'ASEAN Trade Hubs & Routes',
    map: 'world',
    layers: [
      {
        type: 'fill',
        data: { PH: 80, SG: 95, TH: 70, VN: 65, MY: 75, ID: 60 },
        colorRange: ['#1e293b', '#3b82f6'],
      },
      {
        type: 'bubble',
        data: [
          { lat: 14.5, lng: 121.0, size: 40, label: 'Manila', color: '#f59e0b' },
          { lat: 1.35, lng: 103.8, size: 55, label: 'Singapore', color: '#22c55e' },
          { lat: 13.75, lng: 100.5, size: 35, label: 'Bangkok', color: '#06b6d4' },
          { lat: 21.0, lng: 105.8, size: 30, label: 'Hanoi', color: '#0891b2' },
        ],
      },
      {
        type: 'line',
        data: [
          { from: [1.35, 103.8], to: [14.5, 121.0], value: 25, color: '#22c55e' },
          { from: [1.35, 103.8], to: [13.75, 100.5], value: 20, color: '#22c55e' },
          { from: [14.5, 121.0], to: [21.0, 105.8], value: 12, color: '#f59e0b' },
        ],
      },
    ],
  }, null, 2),

  // ── Simulation starters ───────────────────────────────────────────────────

  'Sim – Restaurant Queue (M/M/3)': JSON.stringify({
    type: 'queuing',
    title: 'Restaurant Queue',
    servers: 3,
    arrivalRate: 10,
    serviceRate: 5,
  }, null, 2),

  'Sim – Call Centre (understaffed)': JSON.stringify({
    type: 'queuing',
    title: 'Call Centre — Understaffed',
    servers: 2,
    arrivalRate: 12,
    serviceRate: 5,
  }, null, 2),

  'Sim – Monte Carlo π': JSON.stringify({
    type: 'montecarlo-pi',
    title: 'Estimating π with Monte Carlo',
    speed: 20,
  }, null, 2),

  'Sim – Startup Runway': JSON.stringify({
    type: 'burnrate',
    title: 'Startup Runway Projection',
    startingCash: 1000000,
    monthlyBurn: 85000,
    monthlyRevenue: 20000,
    revenueGrowth: 0.08,
  }, null, 2),

  'Sim – SIR Epidemic': JSON.stringify({
    type: 'sir',
    title: 'SIR Epidemic Model',
    population: 10000,
    infected0: 10,
    beta: 0.3,
    gamma: 0.1,
  }, null, 2),
};


const AI_SYSTEM_HINT = `You are generating a JSON chart specification for Render Studio.
The output must be a single valid JSON object. Do NOT wrap it in markdown code fences.
Do NOT add any explanation text — output ONLY the JSON.

Supported chart types:

1. Bar chart:
{ "type": "bar", "title": "...", "data": [{ "label": "...", "value": N, "color": "#hex" }] }

2. Racing bar chart:
{ "type": "racingbar", "title": "...", "topN": 8, "fps": 2,
  "frames": [{ "year": N, "data": [{ "label": "...", "value": N }] }] }

3. Voronoi tessellation:
{ "type": "voronoi", "title": "...", "points": 30, "speed": 1.0 }

4. Heatmap:
{ "type": "heatmap", "title": "...", "rows": ["R1","R2"], "cols": ["C1","C2"],
  "data": [[1,2],[3,4]], "colorRange": ["#low","#high"] }

5. Gauge:
{ "type": "gauge", "title": "...", "value": 72, "min": 0, "max": 100, "unit": "%",
  "zones": [{ "from": 0, "to": 50, "color": "#hex" }] }

6. Funnel:
{ "type": "funnel", "title": "...", "data": [{ "label": "Step", "value": N, "color": "#hex" }] }

7. Bubble chart:
{ "type": "bubble", "title": "...", "xLabel": "X", "yLabel": "Y",
  "data": [{ "label": "A", "x": 10, "y": 20, "size": 5, "color": "#hex" }] }

8. Sankey diagram:
{ "type": "sankey", "title": "...",
  "nodes": ["A","B","C"], "links": [{ "source": 0, "target": 2, "value": 10 }] }

9. Choropleth map (simple):
{ "type": "choropleth", "title": "...", "map": "world",
  "data": { "US": 100, "CN": 80 }, "colorRange": ["#low","#high"] }

10. Line chart:
{ "type": "line", "title": "...", "xLabel": "X", "labels": ["Jan","Feb"],
  "series": [{ "label": "A", "values": [10,20], "color": "#hex" }] }

11. Pie / donut:
{ "type": "pie", "title": "...", "data": [{ "label": "A", "value": 50, "color": "#hex" }] }
For donut: use "type": "donut" and optionally "centerLabel": "$2.4M"

12. Stacked / grouped bar:
{ "type": "stackedbar", "title": "...", "grouped": false,
  "categories": ["Q1","Q2"], "series": [{ "label": "A", "values": [10,20], "color": "#hex" }] }

13. Radar / spider:
{ "type": "radar", "title": "...", "axes": ["A","B","C"],
  "series": [{ "label": "Team", "values": [80,90,70], "color": "#hex" }] }

14. Treemap:
{ "type": "treemap", "title": "...",
  "data": { "name": "root", "children": [{ "name": "A", "value": 100, "color": "#hex" }] } }

15. KPI card:
{ "type": "kpi", "title": "...", "value": 284000, "previous": 256000, "unit": "$", "subtitle": "vs last month" }

16. Pictorial / isotype chart:
{ "type": "pictorial", "title": "...", "icon": "person", "unitValue": 10, "unitLabel": "= 10M",
  "vertical": true, "iconSize": 20,
  "data": [{ "label": "A", "value": 100, "color": "#hex" }] }
Icons: person, phone, car, house, coffin, cigarette, bullet, bag, tree, dollar, heart, star, drop, bolt, skull

17. Choropleth with layers (for geospatial):
{ "type": "choropleth", "title": "...", "map": "world",
  "layers": [
    { "type": "fill", "data": { "US": 100 }, "colorRange": ["#low","#high"] },
    { "type": "bubble", "data": [{ "lat": 40.7, "lng": -74.0, "size": 50, "label": "NYC", "color": "#hex" }] },
    { "type": "line", "data": [{ "from": [40.7,-74], "to": [51.5,-0.1], "value": 30, "color": "#hex" }] },
    { "type": "heatmap", "data": [{ "lat": 40.7, "lng": -74.0, "value": 80 }], "radius": 20, "colorRange": ["rgba(0,0,255,0)","rgba(255,0,0,0.6)"] }
  ] }

INTERACTIVE SIMULATION STARTERS (params control the starting state; live controls are built into the preview):

18. M/M/c Queuing theory (restaurant, bank, call centre):
{ "type": "queuing", "title": "Restaurant Queue", "servers": 3, "arrivalRate": 10, "serviceRate": 5 }
  servers: number of parallel servers (1–6)
  arrivalRate: customers per sim-minute (Poisson process)
  serviceRate: customers served per server per sim-minute (Exponential service times)
  Live controls: λ, μ, c sliders + play/pause/reset. Metrics: ρ utilisation, Lq, Wq, served count.

19. Monte Carlo π estimation:
{ "type": "montecarlo-pi", "title": "Estimating π with Monte Carlo", "speed": 20 }
  speed: initial points-per-frame (1–200). User can adjust. Shows running π estimate and % error.

20. Burn rate / runway projection:
{ "type": "burnrate", "title": "Startup Runway", "startingCash": 1000000,
  "monthlyBurn": 85000, "monthlyRevenue": 20000, "revenueGrowth": 0.08 }
  revenueGrowth: fractional monthly growth (0.08 = 8%/mo). Live sliders update chart instantly.

21. SIR epidemic model:
{ "type": "sir", "title": "COVID-19 Spread Simulation", "population": 10000,
  "infected0": 10, "beta": 0.3, "gamma": 0.1 }
  beta: transmission rate per day, gamma: recovery rate per day.
  R₀ = β/γ is shown live. Herd immunity threshold = 1 − 1/R₀.

OPTIONAL STYLE OBJECT (all chart types support this):
Add a "style" key to control fonts and colors. All fields are optional; unset fields use defaults.
{ "style": {
    "fontFamily": "Georgia, serif",   // font for all chart text (default: inherited from page)
    "labelSize": 10,                  // axis tick labels, legend text (default: 10)
    "valueSize": 12,                  // bar values, data labels (default: 12)
    "titleSize": 15,                  // chart title font size in px (default: 15)
    "labelColor": "#94a3b8",          // axis labels / legend (default: #94a3b8)
    "valueColor": "#e2e8f0",          // data value labels (default: #e2e8f0)
    "dimColor": "#64748b",            // secondary/dim text (default: #64748b)
    "titleColor": "#e2e8f0",          // title color (default: #e2e8f0)
    "titleWeight": "600"              // title font-weight (default: "600")
  } }
Example: { "type": "bar", "title": "Sales", "style": { "fontFamily": "Georgia", "labelSize": 12 }, "data": [...] }`;

// ── Component ────────────────────────────────────────────────────────────────

// Map brand tokens → chart bar colors (primary, secondary, accent as first 3 bars)
function brandToChartColors(brand, doc) {
  try {
    const parsed = JSON.parse(doc);
    if (parsed.type === 'bar' && Array.isArray(parsed.data)) {
      const palette = [brand.primary, brand.secondary, brand.accent, brand.surface, brand.border];
      const data = parsed.data.map((item, i) => ({
        ...item,
        color: palette[i % palette.length],
      }));
      return JSON.stringify({ ...parsed, data }, null, 2);
    }
    if (parsed.type === 'racingbar') {
      // Apply palette to labels across all frames
      const labels = [...new Set(
        (parsed.frames || []).flatMap(f => (f.data || []).map(d => d.label))
      )];
      const palette = [brand.primary, brand.secondary, brand.accent, brand.surface, brand.border];
      const colorMap = Object.fromEntries(labels.map((l, i) => [l, palette[i % palette.length]]));
      const frames = (parsed.frames || []).map(frame => ({
        ...frame,
        data: (frame.data || []).map(d => ({ ...d, color: colorMap[d.label] })),
      }));
      return JSON.stringify({ ...parsed, frames }, null, 2);
    }
    if (parsed.type === 'voronoi') {
      return JSON.stringify({ ...parsed, color: brand.primary, bgColor: brand.background }, null, 2);
    }
  } catch { /* invalid JSON — leave unchanged */ }
  return doc;
}

export default function ChartEditor({ fileId }) {
  const openFiles       = useStore(s => s.openFiles);
  const updateContent   = useStore(s => s.updateFileContent);
  const saveFile        = useStore(s => s.saveFile);
  const appTheme        = useStore(s => s.theme);
  const projects        = useStore(s => s.projects);
  const activeProjectId = useStore(s => s.activeProjectId);

  const file    = openFiles.find(f => f.id === fileId);
  const content = file?.content ?? '';
  const isDirty = file?.isDirty ?? false;

  const projectBrand = projects.find(p => p.id === activeProjectId)?.brand ?? null;

  const [aiOpen,       setAiOpen]       = useState(false);
  const [reelOpen,     setReelOpen]     = useState(false);
  const [bindOpen,     setBindOpen]     = useState(false);
  const [shareOpen,    setShareOpen]    = useState(false);
  const [viewMode,     setViewMode]     = useState('visual'); // 'source' | 'visual'
  const projectFiles = useStore(s => s.projectFiles);
  const dsFiles = projectFiles.filter(f => f.name.endsWith('.datasource'));
  const extraContext = useProjectAiContext(fileId, aiOpen);

  const debouncedSave = useDebounce(() => saveFile(fileId), 1500);

  const onChange = useCallback((val) => {
    updateContent(fileId, val);
    debouncedSave();
  }, [fileId, updateContent, debouncedSave]);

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

  const handleAiApply = (generated) => {
    updateContent(fileId, generated);
    saveFile(fileId);
    setAiOpen(false);
  };

  const handleApplyBrand = useCallback(() => {
    if (!projectBrand) return;
    const branded = brandToChartColors(projectBrand, content);
    updateContent(fileId, branded);
    saveFile(fileId);
  }, [projectBrand, content, fileId, updateContent, saveFile]);

  // Detect racingbar type for Reel button
  let parsedSpec = null;
  try { parsedSpec = JSON.parse(content); } catch {}
  const isRacingBar = parsedSpec?.type === 'racingbar';

  if (!file) return null;

  return (
    <div className="md-editor-wrap">
      {/* Toolbar */}
      <div className="md-editor-toolbar">
        <span className="editor-badge">
          <span className="badge-dot" style={{ background: '#f59e0b' }} />
          .chart
        </span>

        <span className="md-toolbar-sep" />

        {/* Templates dropdown */}
        <TemplateDropdown
          templates={CHART_TEMPLATES}
          onApply={(content) => { updateContent(fileId, content); saveFile(fileId); }}
        />

        <span className="md-toolbar-sep" />

        {/* AI generate button */}
        <button
          className={`editor-template-btn${aiOpen ? ' active' : ''}`}
          onClick={() => setAiOpen(v => !v)}
          title="Generate chart with AI (Gemini)"
        >
          ✨ AI
        </button>

        {isRacingBar && (
          <>
            <span className="md-toolbar-sep" />
            <button
              className={`editor-template-btn${reelOpen ? ' active' : ''}`}
              onClick={() => setReelOpen(v => !v)}
              title="Export as animated reel (FB Reels, Instagram, TikTok)"
            >
              🎬 Reel
            </button>
          </>
        )}

        {projectBrand && (
          <>
            <span className="md-toolbar-sep" />
            <button
              className="editor-template-btn brand-apply-btn"
              onClick={handleApplyBrand}
              title="Apply project brand colors to this chart"
            >
              <span className="brand-apply-dot" style={{ background: projectBrand.primary }} />
              Brand
            </button>
          </>
        )}

        <span className="md-toolbar-sep" />
        <button
          className="editor-template-btn"
          onClick={() => setBindOpen(true)}
          title="Import data from a CSV datasource"
        >
          ⬆ Data
        </button>

        <span className="md-toolbar-sep" />
        <div className="chart-view-toggle">
          <button
            type="button"
            className={`chart-view-btn${viewMode === 'visual' ? ' active' : ''}`}
            onMouseDown={(e) => { e.preventDefault(); setViewMode('visual'); }}
            title="Visual editor"
          >Visual</button>
          <button
            type="button"
            className={`chart-view-btn${viewMode === 'source' ? ' active' : ''}`}
            onMouseDown={(e) => { e.preventDefault(); setViewMode('source'); }}
            title="JSON source"
          >Source</button>
        </div>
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
          fileType="bar"
          projectId={activeProjectId}
          dsFiles={dsFiles}
          currentTitle={parsedSpec?.title ?? ''}
          onApply={(json) => { updateContent(fileId, json); saveFile(fileId); }}
          onClose={() => setBindOpen(false)}
        />
      )}

      {/* AI panel */}
      {aiOpen && (
        <AIGeneratePanel
          docType="chart"
          systemHint={AI_SYSTEM_HINT}
          currentContent={content}
          extraContext={extraContext}
          onApply={handleAiApply}
          onClose={() => setAiOpen(false)}
        />
      )}

      {/* Source / Visual toggle */}
      {viewMode === 'source' ? (
        <div className="md-codemirror">
          <CodeMirror
            value={content}
            onChange={onChange}
            theme={appTheme === 'light' ? 'light' : dracula}
            extensions={[json(), studioTheme, baseKeymap, lineWrap]}
            basicSetup={{ tabSize: 2 }}
          />
        </div>
      ) : (
        <ChartVisualEditor
          spec={parsedSpec}
          onChange={(newSpec) => {
            const json = JSON.stringify(newSpec, null, 2);
            updateContent(fileId, json);
            debouncedSave();
          }}
        />
      )}

      {/* Reel export modal */}
      {reelOpen && parsedSpec && (
        <ReelExport spec={parsedSpec} onClose={() => setReelOpen(false)} />
      )}
    </div>
  );
}
