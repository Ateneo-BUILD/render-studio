/**
 * Gallery template definitions — shared between GalleryHome and TemplatesTab.
 */

// ── AQI 24h timelapse Theatre template ─────────────────────────────────────
// Built procedurally because each sensor circle needs 8 keyframes with the
// same shape repeated, and inlining the JSON literal is unreadable.
// EPA AQI bands: green / yellow / orange / red / "very unhealthy" / hazardous.
function buildAqiTheatreDoc() {
  const DURATION = 8;
  const SENSORS = [
    { id: 'bgc', label: 'BGC',       x:  80, bands: ['#00e400','#00e400','#ffff00','#ffff00','#ff7e00','#ff7e00','#ffff00','#00e400'] },
    { id: 'mkt', label: 'Makati',    x: 220, bands: ['#00e400','#ffff00','#ffff00','#ff7e00','#ff7e00','#ff7e00','#ffff00','#ffff00'] },
    { id: 'qc',  label: 'Q. City',   x: 360, bands: ['#ffff00','#ffff00','#ff7e00','#ff7e00','#ff0000','#ff7e00','#ff7e00','#ffff00'] },
    { id: 'mnl', label: 'Manila',    x: 500, bands: ['#ffff00','#ff7e00','#ff7e00','#ff0000','#ff0000','#ff0000','#ff7e00','#ffff00'] },
    { id: 'clc', label: 'Caloocan',  x: 640, bands: ['#ff7e00','#ff7e00','#ff0000','#ff0000','#8f3f97','#ff0000','#ff0000','#ff7e00'] },
    { id: 'nvt', label: 'Navotas',   x: 780, bands: ['#ff0000','#ff0000','#8f3f97','#8f3f97','#7e0023','#8f3f97','#ff0000','#ff0000'] },
  ];
  const titleObj = {
    id: 'title', type: 'text', label: 'Title',
    content: 'Metro Manila PM2.5 — 24h Timelapse',
    easing: 'linear',
    defaults: { x: 60, y: 40, width: 840, height: 44, rotation: 0, opacity: 1,
                fill: '#0f172a', fontSize: 28, fontFamily: 'DM Sans',
                fontWeight: 700, fontStyle: 'normal', textAlign: 'left',
                strokeColor: '#0f172a', strokeWidth: 0 },
    keyframes: [
      { t: 0, state: { x: 60, y: 40, width: 840, height: 44, rotation: 0, opacity: 1, fill: '#0f172a', fontSize: 28 } },
    ],
  };
  const subObj = {
    id: 'sub', type: 'text', label: 'Caption',
    content: 'EPA AQI band  ·  green → yellow → orange → red → purple → maroon',
    easing: 'linear',
    defaults: { x: 60, y: 84, width: 840, height: 24, rotation: 0, opacity: 1,
                fill: '#64748b', fontSize: 14, fontFamily: 'DM Sans',
                fontWeight: 400, fontStyle: 'normal', textAlign: 'left',
                strokeColor: '#0f172a', strokeWidth: 0 },
    keyframes: [
      { t: 0, state: { x: 60, y: 84, width: 840, height: 24, rotation: 0, opacity: 1, fill: '#64748b', fontSize: 14 } },
    ],
  };
  const sensorObjs = SENSORS.map(s => {
    const baseDefaults = {
      x: s.x, y: 220, width: 100, height: 100,
      rotation: 0, opacity: 1,
      strokeColor: '#0f172a', strokeWidth: 2,
    };
    return {
      id: s.id, type: 'circle', label: s.label,
      easing: 'easeInOut',
      defaults: { ...baseDefaults, fill: s.bands[0] },
      keyframes: s.bands.map((color, i) => ({
        t: (i / (s.bands.length - 1)) * DURATION,
        state: { ...baseDefaults, fill: color },
      })),
    };
  });
  // Static sensor labels under each circle
  const labelObjs = SENSORS.map(s => ({
    id: `${s.id}-lbl`, type: 'text', label: `${s.label} label`,
    content: s.label,
    easing: 'linear',
    defaults: { x: s.x - 10, y: 340, width: 120, height: 22, rotation: 0, opacity: 1,
                fill: '#475569', fontSize: 13, fontFamily: 'DM Sans',
                fontWeight: 500, fontStyle: 'normal', textAlign: 'left',
                strokeColor: '#0f172a', strokeWidth: 0 },
    keyframes: [
      { t: 0, state: { x: s.x - 10, y: 340, width: 120, height: 22, rotation: 0, opacity: 1, fill: '#475569', fontSize: 13 } },
    ],
  }));

  const doc = {
    version: 1, width: 960, height: 540, duration: DURATION,
    backgroundColor: '#ffffff', projectState: {},
    objects: [titleObj, subObj, ...sensorObjs, ...labelObjs],
  };
  return JSON.stringify(doc, null, 2);
}

export const GALLERY_ITEMS = [
  {
    id: 'flight-route',
    icon: 'Plane',
    title: 'Global Flight Route',
    desc: 'Animated arc from Manila to Tokyo with country highlights.',
    category: 'Map Video',
    accent: '#06b6d4',
    filename: 'flight-route.mapvideo',
    content: JSON.stringify({
      version: 1, title: 'Manila to Tokyo Flight', map: 'world',
      style: { bgColor: '#0f172a', landColor: '#5b8a72', borderColor: '#8fbca7', highlightColor: '#e94560', labelColor: '#ffffff' },
      scenes: [
        { type: 'show_map', duration: 1 },
        { type: 'zoom', target: { lat: 25, lng: 130 }, scale: 0.3, duration: 1.5 },
        { type: 'highlight', regions: ['PH'], color: '#e94560', duration: 0.5 },
        { type: 'marker', position: { lat: 14.6, lng: 121.0 }, icon: 'pin', label: 'Manila', color: '#e94560', duration: 0.3 },
        { type: 'arrow', from: { lat: 14.6, lng: 121.0 }, to: { lat: 35.7, lng: 139.7 }, curved: true, transport: 'airplane', color: '#4cc9f0', duration: 1.5 },
        { type: 'highlight', regions: ['JP'], color: '#4cc9f0', duration: 0.5 },
        { type: 'marker', position: { lat: 35.7, lng: 139.7 }, icon: 'pin', label: 'Tokyo', color: '#4cc9f0', duration: 0.3 },
        { type: 'pause', duration: 2 },
      ],
    }, null, 2),
  },
  {
    id: 'supply-chain',
    icon: 'Truck',
    title: 'Global Supply Chain',
    desc: 'Trace a product\'s journey: Shanghai → Singapore → London → New York.',
    category: 'Map Video',
    accent: '#06b6d4',
    filename: 'supply-chain.mapvideo',
    content: JSON.stringify({
      version: 1, title: 'Global Supply Chain', map: 'world',
      style: { bgColor: '#0f172a', landColor: '#5b8a72', borderColor: '#8fbca7', highlightColor: '#ffd60a', labelColor: '#ffffff' },
      scenes: [
        { type: 'show_map', duration: 1 },
        { type: 'marker', position: { lat: 31.2, lng: 121.5 }, icon: 'pin', label: 'Shanghai', color: '#ffd60a', duration: 0.3 },
        { type: 'arrow', from: { lat: 31.2, lng: 121.5 }, to: { lat: 1.3, lng: 103.8 }, curved: true, transport: 'boat', color: '#ffd60a', duration: 1 },
        { type: 'marker', position: { lat: 1.3, lng: 103.8 }, icon: 'pin', label: 'Singapore', color: '#ffd60a', duration: 0.3 },
        { type: 'arrow', from: { lat: 1.3, lng: 103.8 }, to: { lat: 51.5, lng: -0.1 }, curved: true, transport: 'boat', color: '#ffd60a', duration: 1.5 },
        { type: 'marker', position: { lat: 51.5, lng: -0.1 }, icon: 'pin', label: 'London', color: '#ffd60a', duration: 0.3 },
        { type: 'arrow', from: { lat: 51.5, lng: -0.1 }, to: { lat: 40.7, lng: -74.0 }, curved: true, transport: 'airplane', color: '#e94560', duration: 1.5 },
        { type: 'marker', position: { lat: 40.7, lng: -74.0 }, icon: 'star', label: 'New York', color: '#e94560', duration: 0.3 },
        { type: 'pause', duration: 2 },
      ],
    }, null, 2),
  },
  {
    id: 'asean-trade',
    icon: 'Globe',
    title: 'ASEAN Member States',
    desc: 'Highlight each ASEAN nation with flags and regional shipping routes.',
    category: 'Map Video',
    accent: '#06b6d4',
    filename: 'asean-trade.mapvideo',
    content: JSON.stringify({
      version: 1, title: 'ASEAN Member States', map: 'asean',
      style: { bgColor: '#0f172a', landColor: '#64748b', borderColor: '#94a3b8', highlightColor: '#58a6ff', labelColor: '#f0f6fc' },
      scenes: [
        { type: 'show_map', duration: 1 },
        { type: 'highlight', regions: ['ID'], color: '#f97583', duration: 0.3 },
        { type: 'marker', position: { lat: -2, lng: 118 }, icon: 'flag', label: 'Indonesia', color: '#f97583', duration: 0.3 },
        { type: 'highlight', regions: ['PH'], color: '#56d364', duration: 0.3 },
        { type: 'marker', position: { lat: 13, lng: 122 }, icon: 'flag', label: 'Philippines', color: '#56d364', duration: 0.3 },
        { type: 'highlight', regions: ['TH'], color: '#d2a8ff', duration: 0.3 },
        { type: 'marker', position: { lat: 13.5, lng: 101 }, icon: 'flag', label: 'Thailand', color: '#d2a8ff', duration: 0.3 },
        { type: 'highlight', regions: ['VN'], color: '#ffa657', duration: 0.3 },
        { type: 'marker', position: { lat: 16, lng: 108 }, icon: 'flag', label: 'Vietnam', color: '#ffa657', duration: 0.3 },
        { type: 'arrow', from: { lat: 1.3, lng: 103.8 }, to: { lat: -2, lng: 118 }, curved: true, transport: 'boat', color: '#58a6ff', duration: 1 },
        { type: 'pause', duration: 2 },
      ],
    }, null, 2),
  },
  {
    id: 'eu-vs-asean',
    icon: 'Map',
    title: 'EU vs ASEAN Comparison',
    desc: 'Camera pans from Europe to Southeast Asia, highlighting both economic blocs.',
    category: 'Map Video',
    accent: '#06b6d4',
    filename: 'eu-vs-asean.mapvideo',
    content: JSON.stringify({
      version: 1, title: 'EU vs ASEAN', map: 'world',
      style: { bgColor: '#0f172a', landColor: '#64748b', borderColor: '#94a3b8', highlightColor: '#00d4aa', labelColor: '#ffffff' },
      scenes: [
        { type: 'show_map', duration: 1 },
        { type: 'zoom', target: { lat: 48, lng: 15 }, scale: 0.35, duration: 1 },
        { type: 'highlight', regions: ['DE', 'FR', 'IT', 'ES', 'NL', 'BE', 'AT', 'PL'], color: '#4cc9f0', duration: 0.5 },
        { type: 'marker', position: { lat: 48, lng: 15 }, icon: 'flag', label: 'European Union', color: '#4cc9f0', duration: 0.3 },
        { type: 'zoom', target: { lat: 5, lng: 115 }, scale: 0.35, duration: 1.5 },
        { type: 'highlight', regions: ['ID', 'TH', 'VN', 'PH', 'MY', 'SG'], color: '#f72585', duration: 0.5 },
        { type: 'marker', position: { lat: 5, lng: 115 }, icon: 'flag', label: 'ASEAN', color: '#f72585', duration: 0.3 },
        { type: 'zoom', target: { lat: 25, lng: 60 }, scale: 1, duration: 1 },
        { type: 'pause', duration: 2 },
      ],
    }, null, 2),
  },
  {
    id: 'racing-bar',
    icon: 'Play',
    title: 'Racing Bar Chart',
    desc: 'Animated bar race with play/pause controls — great for time-series rankings.',
    category: 'Chart',
    accent: '#ef4444',
    filename: 'city-growth.chart',
    content: JSON.stringify({
      type: 'racingbar', title: "World's Largest Cities (millions)", topN: 5, fps: 1.5,
      frames: [
        { year: 2000, data: [
          { label: 'Tokyo', value: 34.5 }, { label: 'Mexico City', value: 18.1 },
          { label: 'New York', value: 17.8 }, { label: 'Mumbai', value: 16.1 },
          { label: 'São Paulo', value: 15.5 },
        ]},
        { year: 2010, data: [
          { label: 'Tokyo', value: 36.9 }, { label: 'Delhi', value: 21.9 },
          { label: 'Mexico City', value: 20.1 }, { label: 'New York', value: 18.4 },
          { label: 'São Paulo', value: 17.7 },
        ]},
        { year: 2020, data: [
          { label: 'Tokyo', value: 37.4 }, { label: 'Delhi', value: 30.3 },
          { label: 'Shanghai', value: 27.1 }, { label: 'São Paulo', value: 22.0 },
          { label: 'Mexico City', value: 21.7 },
        ]},
      ],
    }, null, 2),
  },
  {
    id: 'voronoi-chart',
    icon: 'Hexagon',
    title: 'Voronoi Tessellation',
    desc: 'Mesmerising animated Voronoi diagram with bouncing points at 60fps.',
    category: 'Chart',
    accent: '#0ea5e9',
    filename: 'voronoi.chart',
    content: JSON.stringify({
      type: 'voronoi', title: 'Dynamic Voronoi', points: 30, speed: 1.0,
    }, null, 2),
  },
  {
    id: 'heatmap-chart',
    icon: 'Grid3x3',
    title: 'Activity Heatmap',
    desc: 'Colour-coded matrix showing intensity patterns across two dimensions.',
    category: 'Chart',
    accent: '#3b82f6',
    filename: 'activity.chart',
    content: JSON.stringify({
      type: 'heatmap', title: 'Weekly Activity (commits)',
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
  },
  {
    id: 'gauge-chart',
    icon: 'Gauge',
    title: 'Gauge / KPI Dial',
    desc: 'Radial gauge with animated needle, colour zones, and value readout.',
    category: 'Chart',
    accent: '#22c55e',
    filename: 'server-load.chart',
    content: JSON.stringify({
      type: 'gauge', title: 'Server CPU Load', value: 72, min: 0, max: 100, unit: '%',
      zones: [
        { from: 0, to: 40, color: '#22c55e' },
        { from: 40, to: 75, color: '#f59e0b' },
        { from: 75, to: 100, color: '#ef4444' },
      ],
    }, null, 2),
  },
  {
    id: 'bubble-chart',
    icon: 'Circle',
    title: 'Bubble Chart',
    desc: 'Scatter plot with a third size dimension — ideal for multi-variable comparisons.',
    category: 'Chart',
    accent: '#06b6d4',
    filename: 'countries.chart',
    content: JSON.stringify({
      type: 'bubble', title: 'GDP vs Life Expectancy', xLabel: 'GDP per capita (K)', yLabel: 'Life Expectancy',
      data: [
        { label: 'US', x: 63, y: 78, size: 331, color: '#3b82f6' },
        { label: 'China', x: 12, y: 77, size: 1400, color: '#ef4444' },
        { label: 'Japan', x: 40, y: 84, size: 126, color: '#f59e0b' },
        { label: 'Germany', x: 46, y: 81, size: 83, color: '#22c55e' },
        { label: 'India', x: 2.3, y: 70, size: 1380, color: '#0891b2' },
        { label: 'Brazil', x: 8.7, y: 76, size: 212, color: '#06b6d4' },
      ],
    }, null, 2),
  },
  {
    id: 'kpi-chart',
    icon: 'Hash',
    title: 'KPI Card',
    desc: 'Big number with trend indicator — perfect for dashboards and status boards.',
    category: 'Chart',
    accent: '#22c55e',
    filename: 'mrr.chart',
    content: JSON.stringify({
      type: 'kpi', title: 'Monthly Recurring Revenue',
      value: 284000, previous: 256000, subtitle: 'vs last month',
    }, null, 2),
  },
  {
    id: 'pictorial-chart',
    icon: 'Users',
    title: 'Pictorial / Isotype Chart',
    desc: 'Magazine-style stacked icon chart — each icon represents a unit of data.',
    category: 'Chart',
    accent: '#f97316',
    filename: 'phones-sold.chart',
    content: JSON.stringify({
      type: 'pictorial', title: 'Smartphone Sales by Brand (millions)',
      icon: 'phone', unitValue: 50, unitLabel: '= 50M units', iconSize: 18,
      data: [
        { label: 'Samsung', value: 270, color: '#3b82f6' },
        { label: 'Apple', value: 230, color: '#64748b' },
        { label: 'Xiaomi', value: 150, color: '#f59e0b' },
        { label: 'Oppo', value: 110, color: '#22c55e' },
      ],
    }, null, 2),
  },
  {
    id: 'bar-chart',
    icon: 'BarChart2',
    title: 'Animated Bar Chart',
    desc: 'Compare categories side-by-side with a clean, data-bound bar chart.',
    category: 'Chart',
    accent: '#f59e0b',
    filename: 'comparison.chart',
    content: JSON.stringify({
      type: 'bar',
      title: 'Category Comparison',
      data: [
        { label: 'Category A', value: 420 },
        { label: 'Category B', value: 380 },
        { label: 'Category C', value: 290 },
        { label: 'Category D', value: 510 },
        { label: 'Category E', value: 340 },
      ],
    }, null, 2),
  },
  {
    id: 'line-chart',
    icon: 'TrendingUp',
    title: 'Multi-Series Line Chart',
    desc: 'Track trends over time with animated line series and data points.',
    category: 'Chart',
    accent: '#3b82f6',
    filename: 'revenue-trend.chart',
    content: JSON.stringify({
      type: 'line', title: 'Monthly Revenue by Product',
      xLabel: 'Month', labels: ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun'],
      series: [
        { label: 'Product A', values: [42, 55, 38, 67, 71, 83], color: '#3b82f6' },
        { label: 'Product B', values: [28, 32, 45, 41, 52, 60], color: '#22c55e' },
      ],
    }, null, 2),
  },
  {
    id: 'pie-chart',
    icon: 'PieChart',
    title: 'Donut Chart',
    desc: 'Show proportional data as an animated donut with a center KPI label.',
    category: 'Chart',
    accent: '#6366f1',
    filename: 'budget.chart',
    content: JSON.stringify({
      type: 'donut', title: 'Q4 Budget Allocation', centerLabel: '$2.4M',
      data: [
        { label: 'Engineering', value: 980, color: '#6366f1' },
        { label: 'Marketing', value: 540, color: '#f59e0b' },
        { label: 'Sales', value: 420, color: '#22c55e' },
        { label: 'Operations', value: 310, color: '#ef4444' },
        { label: 'R&D', value: 150, color: '#06b6d4' },
      ],
    }, null, 2),
  },
  {
    id: 'radar-chart',
    icon: 'Hexagon',
    title: 'Radar Chart',
    desc: 'Compare multiple dimensions across teams or products on a spider diagram.',
    category: 'Chart',
    accent: '#22c55e',
    filename: 'skills.chart',
    content: JSON.stringify({
      type: 'radar', title: 'Team Capability Assessment',
      axes: ['Frontend', 'Backend', 'DevOps', 'Design', 'Data', 'Security'],
      series: [
        { label: 'Current', values: [85, 90, 60, 70, 55, 65], color: '#3b82f6' },
        { label: 'Target', values: [90, 90, 85, 80, 80, 85], color: '#22c55e' },
      ],
    }, null, 2),
  },
  {
    id: 'funnel-chart',
    icon: 'Filter',
    title: 'Sales Funnel',
    desc: 'Visualise conversion rates through each stage of a pipeline.',
    category: 'Chart',
    accent: '#0891b2',
    filename: 'pipeline.chart',
    content: JSON.stringify({
      type: 'funnel', title: 'Sales Pipeline',
      data: [
        { label: 'Leads', value: 12000, color: '#3b82f6' },
        { label: 'Qualified', value: 7200, color: '#6366f1' },
        { label: 'Proposal', value: 3100, color: '#0ea5e9' },
        { label: 'Negotiation', value: 1400, color: '#0891b2' },
        { label: 'Closed Won', value: 680, color: '#22c55e' },
      ],
    }, null, 2),
  },
  {
    id: 'treemap-chart',
    icon: 'LayoutGrid',
    title: 'Treemap',
    desc: 'Show hierarchical data as nested, proportionally-sized rectangles.',
    category: 'Chart',
    accent: '#f59e0b',
    filename: 'disk-usage.chart',
    content: JSON.stringify({
      type: 'treemap', title: 'Disk Usage by Category',
      data: { name: 'root', children: [
        { name: 'Videos', value: 42000, color: '#6366f1' },
        { name: 'Photos', value: 28000, color: '#3b82f6' },
        { name: 'Documents', value: 12000, color: '#22c55e' },
        { name: 'Apps', value: 18000, color: '#f59e0b' },
        { name: 'Music', value: 8000, color: '#ef4444' },
        { name: 'System', value: 15000, color: '#64748b' },
      ]},
    }, null, 2),
  },
  {
    id: 'sankey-chart',
    icon: 'GitMerge',
    title: 'Sankey Diagram',
    desc: 'Map flows between sources and destinations with proportional link widths.',
    category: 'Chart',
    accent: '#06b6d4',
    filename: 'energy-flow.chart',
    content: JSON.stringify({
      type: 'sankey', title: 'Energy Sources \u2192 Usage',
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
  },
  {
    id: 'choropleth-chart',
    icon: 'Globe',
    title: 'World Choropleth',
    desc: 'Colour countries by data values on an interactive world map.',
    category: 'Chart',
    accent: '#1e3a8a',
    filename: 'world-gdp.chart',
    content: JSON.stringify({
      type: 'choropleth', title: 'GDP by Country (trillions USD)', map: 'world',
      data: {
        US: 25.5, CN: 18.0, JP: 4.2, DE: 4.1, GB: 3.1, IN: 3.4,
        FR: 2.8, BR: 1.9, CA: 2.1, KR: 1.7, AU: 1.7, RU: 1.8,
      },
      colorRange: ['#dbeafe', '#1e3a8a'],
    }, null, 2),
  },
  {
    id: 'mermaid-flow',
    icon: 'GitBranch',
    title: 'Process Flowchart',
    desc: 'Document a system or workflow with a Mermaid flowchart diagram.',
    category: 'Diagram',
    accent: '#0ea5e9',
    filename: 'process-flow.mermaid',
    content: `flowchart TD
    A([Start]) --> B{Input valid?}
    B -- Yes --> C[Process data]
    B -- No --> D[Show error]
    C --> E[Save result]
    E --> F([End])
    D --> A`,
  },
  {
    id: 'research-notebook',
    icon: 'BookOpen',
    title: 'Research Notebook',
    desc: 'Combine markdown notes, a chart, and a diagram in one multi-cell document.',
    category: 'Notebook',
    accent: '#22c55e',
    filename: 'research.notebook',
    content: JSON.stringify({
      version: 1,
      cells: [
        { id: 'c1', type: 'md', source: '# Research Report\n\nWrite your analysis here. This notebook combines multiple content types in a single document.' },
        { id: 'c2', type: 'chart', source: JSON.stringify({ type: 'bar', title: 'Key Metrics', data: [{ label: 'Q1', value: 120 }, { label: 'Q2', value: 185 }, { label: 'Q3', value: 210 }, { label: 'Q4', value: 170 }] }) },
        { id: 'c3', type: 'mermaid', source: 'graph LR\n  Data --> Analysis\n  Analysis --> Insights\n  Insights --> Report' },
        { id: 'c4', type: 'md', source: '## Conclusions\n\nSummarize your findings here.' },
      ],
    }, null, 2),
  },
  {
    id: 'asean-infographic',
    icon: 'LayoutDashboard',
    title: 'ASEAN GDP Infographic',
    desc: 'Choropleth map + bar chart + legend — light background, Lena-approved.',
    category: 'Infographic',
    accent: '#6366f1',
    filename: 'asean-gdp.infographic',
    content: JSON.stringify({
      version: 1, title: 'ASEAN GDP 2022', width: 1200, height: 630,
      background: '#ffffff',
      elements: [
        { id: 'e1', type: 'text', x: 40, y: 20, w: 1120, h: 52,
          data: { content: 'ASEAN Economies by GDP', fontSize: 38, fontWeight: '700', color: '#0f172a', align: 'left', fontFamily: 'DM Sans' } },
        { id: 'e2', type: 'text', x: 40, y: 74, w: 700, h: 24,
          data: { content: 'Gross Domestic Product (USD billions), 2022', fontSize: 13, fontWeight: '400', color: '#475569', align: 'left', fontFamily: 'DM Sans' } },
        { id: 'e3', type: 'map', x: 40, y: 108, w: 580, h: 460,
          data: { map: 'asean', colorScale: 'greens', nullColor: '#e2e8f0', unit: 'USD bn',
                  values: { ID: 1319, PH: 404, VN: 409, TH: 495, MY: 399, SG: 466, MM: 65, KH: 28, LA: 15, BN: 14 },
                  dataSource: { type: 'worldbank', indicator: 'NY.GDP.MKTP.CD', year: 2022 } } },
        { id: 'e4', type: 'chart', x: 640, y: 108, w: 520, h: 420,
          data: { chartType: 'bar', title: 'GDP by Country (USD billions)', barColor: '#16a34a', labelColor: '#374151',
                  data: [{ label: 'Indonesia', value: 1319 }, { label: 'Thailand', value: 495 }, { label: 'Singapore', value: 466 }, { label: 'Vietnam', value: 409 }, { label: 'Philippines', value: 404 }, { label: 'Malaysia', value: 399 }] } },
        { id: 'e5', type: 'legend', x: 40, y: 588, w: 280, h: 28,
          data: { style: 'gradient', title: 'GDP', colorRange: ['#bbf7d0', '#14532d'], minLabel: 'Lower', maxLabel: 'Higher', labelColor: '#374151' } },
        { id: 'e6', type: 'text', x: 640, y: 546, w: 520, h: 20,
          data: { content: 'Source: World Bank, 2022', fontSize: 11, fontWeight: '400', color: '#64748b', align: 'left', fontFamily: 'DM Sans' } },
      ],
    }, null, 2),
  },
  {
    id: 'event-timeline',
    icon: 'Clock',
    title: 'Event Timeline',
    desc: 'Visualize a sequence of milestones in chronological order.',
    category: 'Timeline',
    accent: '#e94560',
    filename: 'events.timeline',
    content: JSON.stringify([
      { date: '2024-01-15', title: 'Project Kickoff', description: 'Initial planning and team formation' },
      { date: '2024-03-01', title: 'Phase 1 Complete', description: 'Core features shipped and tested' },
      { date: '2024-06-15', title: 'Beta Launch', description: 'Public beta with early adopters' },
      { date: '2024-09-01', title: 'v1.0 Release', description: 'Full public launch' },
      { date: '2025-01-01', title: 'Series A', description: 'Funding round completed' },
    ], null, 2),
  },
  // ── Animated Slides ─────────────────────────────────────────────────────────
  {
    id: 'venture-pitch-slides',
    icon: 'Rocket',
    title: 'Venture Pitch Deck',
    desc: '7-slide investor pitch — problem, solution, market, traction, team & the ask. Full staggered entrances.',
    category: 'Animated Slides',
    accent: '#6366f1',
    filename: 'venture-pitch.rslides',
    content: JSON.stringify({
      version: 1, width: 1920, height: 1080,
      slides: [
        // ── Slide 1: Cover ───────────────────────────────────────────────────
        {
          id: 's1', label: 'Cover', background: '#080c18', richObjects: [],
          fabricJSON: { version: '6.0.0', objects: [
            { type: 'Rect', left: 0, top: 0, width: 1920, height: 4, fill: '#6366f1' },
            { type: 'Circle', left: 900, top: -380, radius: 700, fill: 'rgba(99,102,241,0.06)', stroke: 'rgba(99,102,241,0.10)', strokeWidth: 1 },
            { type: 'Circle', left: 1440, top: 520, radius: 280, fill: 'rgba(6,182,212,0.05)', stroke: 'rgba(6,182,212,0.09)', strokeWidth: 1 },
            { type: 'Rect', left: 80, top: 256, width: 168, height: 38, fill: 'rgba(99,102,241,0.22)', rx: 19, ry: 19, enterAnimation: { type: 'fadeIn', delay: 0, duration: 0.4 } },
            { type: 'Textbox', left: 80, top: 264, width: 168, text: 'SERIES A', fontSize: 13, fontWeight: '700', fontFamily: 'DM Sans, system-ui, sans-serif', fill: '#a5b4fc', textAlign: 'center', charSpacing: 60, enterAnimation: { type: 'fadeIn', delay: 0, duration: 0.4 } },
            { type: 'Textbox', left: 80, top: 322, width: 1400, text: 'Acme AI', fontSize: 124, fontWeight: '800', fontFamily: 'DM Sans, system-ui, sans-serif', fill: '#ffffff', lineHeight: 1.0, enterAnimation: { type: 'fadeIn', delay: 0.25, duration: 0.85 } },
            { type: 'Textbox', left: 80, top: 564, width: 1060, text: 'The AI-native workflow platform that eliminates\nmanual ops — at scale.', fontSize: 34, fontWeight: '400', fontFamily: 'DM Sans, system-ui, sans-serif', fill: '#94a3b8', lineHeight: 1.5, enterAnimation: { type: 'slideUp', delay: 0.55, duration: 0.7 } },
            { type: 'Rect', left: 80, top: 714, width: 360, height: 2, fill: 'rgba(99,102,241,0.5)', enterAnimation: { type: 'slideLeft', delay: 0.8, duration: 0.5 } },
            { type: 'Textbox', left: 80, top: 744, width: 720, text: '$5M Seed  ·  Raising Now  ·  hello@acme.ai', fontSize: 18, fontWeight: '500', fontFamily: 'DM Sans, system-ui, sans-serif', fill: '#94a3b8', charSpacing: 20, enterAnimation: { type: 'fadeIn', delay: 1.0, duration: 0.6 } },
          ] },
        },
        // ── Slide 2: Problem ─────────────────────────────────────────────────
        {
          id: 's2', label: 'Problem', background: '#080c18', richObjects: [],
          fabricJSON: { version: '6.0.0', objects: [
            { type: 'Rect', left: 0, top: 0, width: 1920, height: 4, fill: '#6366f1' },
            { type: 'Textbox', left: 80, top: 68, width: 500, text: '01  /  THE PROBLEM', fontSize: 13, fontWeight: '600', fontFamily: 'DM Sans, system-ui, sans-serif', fill: '#818cf8', charSpacing: 60, enterAnimation: { type: 'fadeIn', delay: 0, duration: 0.4 } },
            { type: 'Textbox', left: 80, top: 116, width: 1400, text: 'Ops teams are drowning\nin manual, repetitive work.', fontSize: 72, fontWeight: '800', fontFamily: 'DM Sans, system-ui, sans-serif', fill: '#ffffff', lineHeight: 1.12, enterAnimation: { type: 'slideUp', delay: 0.2, duration: 0.65 } },
            { type: 'Rect', left: 80, top: 396, width: 540, height: 276, fill: 'rgba(239,68,68,0.10)', rx: 14, ry: 14, enterAnimation: { type: 'scaleIn', delay: 0.45, duration: 0.5 } },
            { type: 'Textbox', left: 116, top: 434, width: 480, text: '⚡  4.7 hrs/day', fontSize: 28, fontWeight: '700', fontFamily: 'DM Sans, system-ui, sans-serif', fill: '#fca5a5', enterAnimation: { type: 'scaleIn', delay: 0.45, duration: 0.5 } },
            { type: 'Textbox', left: 116, top: 488, width: 476, text: 'Average ops pro spends nearly half their day on tasks that don\'t require human judgment.', fontSize: 16, fontWeight: '400', fontFamily: 'DM Sans, system-ui, sans-serif', fill: '#94a3b8', lineHeight: 1.5, enterAnimation: { type: 'scaleIn', delay: 0.45, duration: 0.5 } },
            { type: 'Rect', left: 690, top: 396, width: 540, height: 276, fill: 'rgba(251,146,60,0.10)', rx: 14, ry: 14, enterAnimation: { type: 'scaleIn', delay: 0.65, duration: 0.5 } },
            { type: 'Textbox', left: 726, top: 434, width: 480, text: '💸  $42K/year', fontSize: 28, fontWeight: '700', fontFamily: 'DM Sans, system-ui, sans-serif', fill: '#fdba74', enterAnimation: { type: 'scaleIn', delay: 0.65, duration: 0.5 } },
            { type: 'Textbox', left: 726, top: 488, width: 476, text: 'Cost per ops hire just to handle workflow routing, data entry, and status reporting.', fontSize: 16, fontWeight: '400', fontFamily: 'DM Sans, system-ui, sans-serif', fill: '#94a3b8', lineHeight: 1.5, enterAnimation: { type: 'scaleIn', delay: 0.65, duration: 0.5 } },
            { type: 'Rect', left: 1300, top: 396, width: 540, height: 276, fill: 'rgba(250,204,21,0.08)', rx: 14, ry: 14, enterAnimation: { type: 'scaleIn', delay: 0.85, duration: 0.5 } },
            { type: 'Textbox', left: 1336, top: 434, width: 480, text: '🔁  3.2 tool switches', fontSize: 28, fontWeight: '700', fontFamily: 'DM Sans, system-ui, sans-serif', fill: '#fde047', enterAnimation: { type: 'scaleIn', delay: 0.85, duration: 0.5 } },
            { type: 'Textbox', left: 1336, top: 488, width: 476, text: 'Per task, on average. Context switching costs 23 minutes of focus per interruption.', fontSize: 16, fontWeight: '400', fontFamily: 'DM Sans, system-ui, sans-serif', fill: '#94a3b8', lineHeight: 1.5, enterAnimation: { type: 'scaleIn', delay: 0.85, duration: 0.5 } },
            { type: 'Textbox', left: 80, top: 728, width: 1640, text: '"We have 6 tools, 3 spreadsheets, and a Slack channel just to track one process." — Head of Ops, Fortune 500', fontSize: 19, fontWeight: '400', fontFamily: 'DM Sans, system-ui, sans-serif', fill: '#94a3b8', fontStyle: 'italic', enterAnimation: { type: 'fadeIn', delay: 1.1, duration: 0.7 } },
          ] },
        },
        // ── Slide 3: Solution ────────────────────────────────────────────────
        {
          id: 's3', label: 'Solution', background: '#080c18', richObjects: [],
          fabricJSON: { version: '6.0.0', objects: [
            { type: 'Rect', left: 0, top: 0, width: 1920, height: 4, fill: '#6366f1' },
            { type: 'Textbox', left: 80, top: 68, width: 500, text: '02  /  THE SOLUTION', fontSize: 13, fontWeight: '600', fontFamily: 'DM Sans, system-ui, sans-serif', fill: '#818cf8', charSpacing: 60, enterAnimation: { type: 'fadeIn', delay: 0, duration: 0.4 } },
            { type: 'Textbox', left: 80, top: 116, width: 780, text: 'One AI layer.\nZero manual ops.', fontSize: 72, fontWeight: '800', fontFamily: 'DM Sans, system-ui, sans-serif', fill: '#ffffff', lineHeight: 1.12, enterAnimation: { type: 'slideUp', delay: 0.2, duration: 0.65 } },
            { type: 'Rect', left: 940, top: 68, width: 900, height: 940, fill: 'rgba(99,102,241,0.10)', rx: 16, ry: 16, enterAnimation: { type: 'slideLeft', delay: 0.3, duration: 0.7 } },
            { type: 'Rect', left: 960, top: 88, width: 860, height: 52, fill: 'rgba(255,255,255,0.07)', rx: 8, ry: 8, enterAnimation: { type: 'slideLeft', delay: 0.3, duration: 0.7 } },
            { type: 'Circle', left: 974, top: 102, radius: 10, fill: '#ef4444', enterAnimation: { type: 'slideLeft', delay: 0.3, duration: 0.7 } },
            { type: 'Circle', left: 1002, top: 102, radius: 10, fill: '#f59e0b', enterAnimation: { type: 'slideLeft', delay: 0.3, duration: 0.7 } },
            { type: 'Circle', left: 1030, top: 102, radius: 10, fill: '#22c55e', enterAnimation: { type: 'slideLeft', delay: 0.3, duration: 0.7 } },
            { type: 'Textbox', left: 970, top: 160, width: 840, text: 'Acme AI  ·  Workflow Intelligence', fontSize: 14, fontWeight: '500', fontFamily: 'DM Sans, system-ui, sans-serif', fill: '#818cf8', enterAnimation: { type: 'slideLeft', delay: 0.3, duration: 0.7 } },
            { type: 'Rect', left: 970, top: 196, width: 840, height: 2, fill: 'rgba(99,102,241,0.3)', enterAnimation: { type: 'slideLeft', delay: 0.3, duration: 0.7 } },
            { type: 'Textbox', left: 970, top: 218, width: 840, text: '✅  Approve vendor invoice  —  auto-routed by AI\n✅  Update CRM after call  —  handled automatically\n✅  Weekly status report  —  generated + sent\n⏳  Q4 budget reforecast  —  in progress (ETA 3 min)\n🔵  Onboard new contractor  —  queued', fontSize: 17, fontWeight: '400', fontFamily: 'Courier New, monospace', fill: '#94a3b8', lineHeight: 1.9, enterAnimation: { type: 'slideLeft', delay: 0.3, duration: 0.7 } },
            { type: 'Textbox', left: 80, top: 378, width: 820, text: '→  Connects to 120+ tools in minutes', fontSize: 20, fontWeight: '500', fontFamily: 'DM Sans, system-ui, sans-serif', fill: '#e2e8f0', enterAnimation: { type: 'fadeIn', delay: 0.7, duration: 0.5 } },
            { type: 'Textbox', left: 80, top: 440, width: 820, text: '→  AI understands context, not just keywords', fontSize: 20, fontWeight: '500', fontFamily: 'DM Sans, system-ui, sans-serif', fill: '#e2e8f0', enterAnimation: { type: 'fadeIn', delay: 0.88, duration: 0.5 } },
            { type: 'Textbox', left: 80, top: 502, width: 820, text: '→  Every action is auditable and reversible', fontSize: 20, fontWeight: '500', fontFamily: 'DM Sans, system-ui, sans-serif', fill: '#e2e8f0', enterAnimation: { type: 'fadeIn', delay: 1.06, duration: 0.5 } },
            { type: 'Textbox', left: 80, top: 564, width: 820, text: '→  SOC 2 Type II certified, HIPAA-ready', fontSize: 20, fontWeight: '500', fontFamily: 'DM Sans, system-ui, sans-serif', fill: '#e2e8f0', enterAnimation: { type: 'fadeIn', delay: 1.24, duration: 0.5 } },
          ] },
        },
        // ── Slide 4: Market Size ─────────────────────────────────────────────
        {
          id: 's4', label: 'Market', background: '#080c18', richObjects: [],
          fabricJSON: { version: '6.0.0', objects: [
            { type: 'Rect', left: 0, top: 0, width: 1920, height: 4, fill: '#6366f1' },
            { type: 'Textbox', left: 80, top: 68, width: 500, text: '03  /  MARKET SIZE', fontSize: 13, fontWeight: '600', fontFamily: 'DM Sans, system-ui, sans-serif', fill: '#818cf8', charSpacing: 60, enterAnimation: { type: 'fadeIn', delay: 0, duration: 0.4 } },
            { type: 'Textbox', left: 80, top: 116, width: 1400, text: 'A $50B market still\nrunning on spreadsheets.', fontSize: 72, fontWeight: '800', fontFamily: 'DM Sans, system-ui, sans-serif', fill: '#ffffff', lineHeight: 1.12, enterAnimation: { type: 'slideUp', delay: 0.2, duration: 0.65 } },
            { type: 'Circle', left: 80, top: 370, radius: 290, fill: 'rgba(99,102,241,0.16)', stroke: 'rgba(99,102,241,0.40)', strokeWidth: 2, enterAnimation: { type: 'zoomIn', delay: 0.45, duration: 0.7 } },
            { type: 'Textbox', left: 80, top: 476, width: 580, text: '$50B', fontSize: 60, fontWeight: '800', fontFamily: 'DM Sans, system-ui, sans-serif', fill: '#a5b4fc', textAlign: 'center', enterAnimation: { type: 'fadeIn', delay: 0.55, duration: 0.5 } },
            { type: 'Textbox', left: 80, top: 550, width: 580, text: 'TAM', fontSize: 20, fontWeight: '700', fontFamily: 'DM Sans, system-ui, sans-serif', fill: '#c7d2fe', textAlign: 'center', enterAnimation: { type: 'fadeIn', delay: 0.55, duration: 0.5 } },
            { type: 'Textbox', left: 80, top: 580, width: 580, text: 'Enterprise ops software globally', fontSize: 14, fontWeight: '400', fontFamily: 'DM Sans, system-ui, sans-serif', fill: '#94a3b8', textAlign: 'center', enterAnimation: { type: 'fadeIn', delay: 0.55, duration: 0.5 } },
            { type: 'Circle', left: 760, top: 440, radius: 210, fill: 'rgba(6,182,212,0.14)', stroke: 'rgba(6,182,212,0.38)', strokeWidth: 2, enterAnimation: { type: 'zoomIn', delay: 0.7, duration: 0.6 } },
            { type: 'Textbox', left: 760, top: 520, width: 420, text: '$8B', fontSize: 46, fontWeight: '800', fontFamily: 'DM Sans, system-ui, sans-serif', fill: '#67e8f9', textAlign: 'center', enterAnimation: { type: 'fadeIn', delay: 0.8, duration: 0.5 } },
            { type: 'Textbox', left: 760, top: 578, width: 420, text: 'SAM', fontSize: 18, fontWeight: '700', fontFamily: 'DM Sans, system-ui, sans-serif', fill: '#a5f3fc', textAlign: 'center', enterAnimation: { type: 'fadeIn', delay: 0.8, duration: 0.5 } },
            { type: 'Textbox', left: 760, top: 606, width: 420, text: 'US + EU SMB & mid-market', fontSize: 13, fontWeight: '400', fontFamily: 'DM Sans, system-ui, sans-serif', fill: '#94a3b8', textAlign: 'center', enterAnimation: { type: 'fadeIn', delay: 0.8, duration: 0.5 } },
            { type: 'Circle', left: 1246, top: 492, radius: 148, fill: 'rgba(34,197,94,0.14)', stroke: 'rgba(34,197,94,0.38)', strokeWidth: 2, enterAnimation: { type: 'zoomIn', delay: 0.95, duration: 0.55 } },
            { type: 'Textbox', left: 1246, top: 552, width: 296, text: '$400M', fontSize: 34, fontWeight: '800', fontFamily: 'DM Sans, system-ui, sans-serif', fill: '#86efac', textAlign: 'center', enterAnimation: { type: 'fadeIn', delay: 1.05, duration: 0.45 } },
            { type: 'Textbox', left: 1246, top: 596, width: 296, text: 'SOM', fontSize: 16, fontWeight: '700', fontFamily: 'DM Sans, system-ui, sans-serif', fill: '#bbf7d0', textAlign: 'center', enterAnimation: { type: 'fadeIn', delay: 1.05, duration: 0.45 } },
            { type: 'Textbox', left: 1246, top: 622, width: 296, text: 'Reachable in 3 years', fontSize: 13, fontWeight: '400', fontFamily: 'DM Sans, system-ui, sans-serif', fill: '#94a3b8', textAlign: 'center', enterAnimation: { type: 'fadeIn', delay: 1.05, duration: 0.45 } },
            { type: 'Textbox', left: 1600, top: 500, width: 240, text: 'BVP Nasdaq Emerging Cloud Index: 40% CAGR in workflow automation through 2027.', fontSize: 13, fontWeight: '400', fontFamily: 'DM Sans, system-ui, sans-serif', fill: '#94a3b8', lineHeight: 1.5, enterAnimation: { type: 'fadeIn', delay: 1.2, duration: 0.6 } },
          ] },
        },
        // ── Slide 5: Traction ────────────────────────────────────────────────
        {
          id: 's5', label: 'Traction', background: '#080c18', richObjects: [],
          fabricJSON: { version: '6.0.0', objects: [
            { type: 'Rect', left: 0, top: 0, width: 1920, height: 4, fill: '#6366f1' },
            { type: 'Textbox', left: 80, top: 68, width: 500, text: '04  /  TRACTION', fontSize: 13, fontWeight: '600', fontFamily: 'DM Sans, system-ui, sans-serif', fill: '#818cf8', charSpacing: 60, enterAnimation: { type: 'fadeIn', delay: 0, duration: 0.4 } },
            { type: 'Textbox', left: 80, top: 116, width: 1200, text: '$2.4M ARR.\n18 months from zero.', fontSize: 72, fontWeight: '800', fontFamily: 'DM Sans, system-ui, sans-serif', fill: '#ffffff', lineHeight: 1.12, enterAnimation: { type: 'slideUp', delay: 0.2, duration: 0.65 } },
            { type: 'Rect', left: 80, top: 420, width: 540, height: 260, fill: 'rgba(99,102,241,0.14)', rx: 14, ry: 14, enterAnimation: { type: 'zoomIn', delay: 0.45, duration: 0.5 } },
            { type: 'Textbox', left: 80, top: 458, width: 540, text: '$2.4M', fontSize: 68, fontWeight: '800', fontFamily: 'DM Sans, system-ui, sans-serif', fill: '#a5b4fc', textAlign: 'center', enterAnimation: { type: 'zoomIn', delay: 0.45, duration: 0.5 } },
            { type: 'Textbox', left: 80, top: 546, width: 540, text: 'ARR  ↑ 3× YoY', fontSize: 20, fontWeight: '500', fontFamily: 'DM Sans, system-ui, sans-serif', fill: '#94a3b8', textAlign: 'center', enterAnimation: { type: 'zoomIn', delay: 0.45, duration: 0.5 } },
            { type: 'Rect', left: 690, top: 420, width: 540, height: 260, fill: 'rgba(6,182,212,0.12)', rx: 14, ry: 14, enterAnimation: { type: 'zoomIn', delay: 0.65, duration: 0.5 } },
            { type: 'Textbox', left: 690, top: 458, width: 540, text: '94%', fontSize: 68, fontWeight: '800', fontFamily: 'DM Sans, system-ui, sans-serif', fill: '#67e8f9', textAlign: 'center', enterAnimation: { type: 'zoomIn', delay: 0.65, duration: 0.5 } },
            { type: 'Textbox', left: 690, top: 546, width: 540, text: 'Net Revenue Retention', fontSize: 20, fontWeight: '500', fontFamily: 'DM Sans, system-ui, sans-serif', fill: '#94a3b8', textAlign: 'center', enterAnimation: { type: 'zoomIn', delay: 0.65, duration: 0.5 } },
            { type: 'Rect', left: 1300, top: 420, width: 540, height: 260, fill: 'rgba(34,197,94,0.12)', rx: 14, ry: 14, enterAnimation: { type: 'zoomIn', delay: 0.85, duration: 0.5 } },
            { type: 'Textbox', left: 1300, top: 458, width: 540, text: '47', fontSize: 68, fontWeight: '800', fontFamily: 'DM Sans, system-ui, sans-serif', fill: '#86efac', textAlign: 'center', enterAnimation: { type: 'zoomIn', delay: 0.85, duration: 0.5 } },
            { type: 'Textbox', left: 1300, top: 546, width: 540, text: 'Enterprise customers', fontSize: 20, fontWeight: '500', fontFamily: 'DM Sans, system-ui, sans-serif', fill: '#94a3b8', textAlign: 'center', enterAnimation: { type: 'zoomIn', delay: 0.85, duration: 0.5 } },
            { type: 'Textbox', left: 80, top: 742, width: 1760, text: 'Including: Stripe  ·  Notion  ·  Figma  ·  Shopify  ·  Vercel  ·  Linear  ·  Cloudflare', fontSize: 18, fontWeight: '500', fontFamily: 'DM Sans, system-ui, sans-serif', fill: '#94a3b8', textAlign: 'center', charSpacing: 10, enterAnimation: { type: 'fadeIn', delay: 1.1, duration: 0.7 } },
          ] },
        },
        // ── Slide 6: Team ────────────────────────────────────────────────────
        {
          id: 's6', label: 'Team', background: '#080c18', richObjects: [],
          fabricJSON: { version: '6.0.0', objects: [
            { type: 'Rect', left: 0, top: 0, width: 1920, height: 4, fill: '#6366f1' },
            { type: 'Textbox', left: 80, top: 68, width: 500, text: '05  /  THE TEAM', fontSize: 13, fontWeight: '600', fontFamily: 'DM Sans, system-ui, sans-serif', fill: '#818cf8', charSpacing: 60, enterAnimation: { type: 'fadeIn', delay: 0, duration: 0.4 } },
            { type: 'Textbox', left: 80, top: 116, width: 1200, text: 'Built this before.\nDoing it better.', fontSize: 72, fontWeight: '800', fontFamily: 'DM Sans, system-ui, sans-serif', fill: '#ffffff', lineHeight: 1.12, enterAnimation: { type: 'slideUp', delay: 0.2, duration: 0.65 } },
            { type: 'Rect', left: 80, top: 380, width: 400, height: 540, fill: 'rgba(255,255,255,0.07)', rx: 16, ry: 16, enterAnimation: { type: 'slideRight', delay: 0.4, duration: 0.6 } },
            { type: 'Circle', left: 200, top: 410, radius: 80, fill: '#1e1b4b', stroke: '#6366f1', strokeWidth: 3, enterAnimation: { type: 'slideRight', delay: 0.4, duration: 0.6 } },
            { type: 'Textbox', left: 80, top: 606, width: 400, text: 'Sarah Lin', fontSize: 26, fontWeight: '700', fontFamily: 'DM Sans, system-ui, sans-serif', fill: '#ffffff', textAlign: 'center', enterAnimation: { type: 'slideRight', delay: 0.4, duration: 0.6 } },
            { type: 'Textbox', left: 80, top: 644, width: 400, text: 'CEO & Co-Founder', fontSize: 16, fontWeight: '600', fontFamily: 'DM Sans, system-ui, sans-serif', fill: '#a5b4fc', textAlign: 'center', enterAnimation: { type: 'slideRight', delay: 0.4, duration: 0.6 } },
            { type: 'Textbox', left: 100, top: 682, width: 360, text: 'Ex-Head of Ops Product at Stripe. Built internal automation tools used by 1,200 employees.', fontSize: 14, fontWeight: '400', fontFamily: 'DM Sans, system-ui, sans-serif', fill: '#94a3b8', textAlign: 'center', lineHeight: 1.5, enterAnimation: { type: 'slideRight', delay: 0.4, duration: 0.6 } },
            { type: 'Rect', left: 560, top: 380, width: 400, height: 540, fill: 'rgba(255,255,255,0.07)', rx: 16, ry: 16, enterAnimation: { type: 'slideRight', delay: 0.6, duration: 0.6 } },
            { type: 'Circle', left: 680, top: 410, radius: 80, fill: '#0c1a2e', stroke: '#0ea5e9', strokeWidth: 3, enterAnimation: { type: 'slideRight', delay: 0.6, duration: 0.6 } },
            { type: 'Textbox', left: 560, top: 606, width: 400, text: 'Marcus Reyes', fontSize: 26, fontWeight: '700', fontFamily: 'DM Sans, system-ui, sans-serif', fill: '#ffffff', textAlign: 'center', enterAnimation: { type: 'slideRight', delay: 0.6, duration: 0.6 } },
            { type: 'Textbox', left: 560, top: 644, width: 400, text: 'CTO & Co-Founder', fontSize: 16, fontWeight: '600', fontFamily: 'DM Sans, system-ui, sans-serif', fill: '#67e8f9', textAlign: 'center', enterAnimation: { type: 'slideRight', delay: 0.6, duration: 0.6 } },
            { type: 'Textbox', left: 580, top: 682, width: 360, text: 'Ex-Staff Engineer, Google DeepMind. Led infra for 10B-parameter model serving pipeline.', fontSize: 14, fontWeight: '400', fontFamily: 'DM Sans, system-ui, sans-serif', fill: '#94a3b8', textAlign: 'center', lineHeight: 1.5, enterAnimation: { type: 'slideRight', delay: 0.6, duration: 0.6 } },
            { type: 'Rect', left: 1040, top: 380, width: 400, height: 540, fill: 'rgba(255,255,255,0.07)', rx: 16, ry: 16, enterAnimation: { type: 'slideRight', delay: 0.8, duration: 0.6 } },
            { type: 'Circle', left: 1160, top: 410, radius: 80, fill: '#1a1207', stroke: '#f59e0b', strokeWidth: 3, enterAnimation: { type: 'slideRight', delay: 0.8, duration: 0.6 } },
            { type: 'Textbox', left: 1040, top: 606, width: 400, text: 'Priya Mehta', fontSize: 26, fontWeight: '700', fontFamily: 'DM Sans, system-ui, sans-serif', fill: '#ffffff', textAlign: 'center', enterAnimation: { type: 'slideRight', delay: 0.8, duration: 0.6 } },
            { type: 'Textbox', left: 1040, top: 644, width: 400, text: 'Head of Growth', fontSize: 16, fontWeight: '600', fontFamily: 'DM Sans, system-ui, sans-serif', fill: '#fcd34d', textAlign: 'center', enterAnimation: { type: 'slideRight', delay: 0.8, duration: 0.6 } },
            { type: 'Textbox', left: 1060, top: 682, width: 360, text: 'Built 0→$10M ARR at Notion. Scaled enterprise motion from 3 to 300 accounts in 18 months.', fontSize: 14, fontWeight: '400', fontFamily: 'DM Sans, system-ui, sans-serif', fill: '#94a3b8', textAlign: 'center', lineHeight: 1.5, enterAnimation: { type: 'slideRight', delay: 0.8, duration: 0.6 } },
            { type: 'Rect', left: 1520, top: 380, width: 320, height: 540, fill: 'rgba(255,255,255,0.07)', rx: 16, ry: 16, enterAnimation: { type: 'slideRight', delay: 1.0, duration: 0.6 } },
            { type: 'Textbox', left: 1520, top: 478, width: 320, text: '+12', fontSize: 72, fontWeight: '800', fontFamily: 'DM Sans, system-ui, sans-serif', fill: '#818cf8', textAlign: 'center', enterAnimation: { type: 'slideRight', delay: 1.0, duration: 0.6 } },
            { type: 'Textbox', left: 1520, top: 572, width: 320, text: 'engineers,\ndesigners &\ncustomer success', fontSize: 18, fontWeight: '400', fontFamily: 'DM Sans, system-ui, sans-serif', fill: '#94a3b8', textAlign: 'center', lineHeight: 1.5, enterAnimation: { type: 'slideRight', delay: 1.0, duration: 0.6 } },
            { type: 'Textbox', left: 1520, top: 700, width: 320, text: '8 more open\nroles this round', fontSize: 15, fontWeight: '500', fontFamily: 'DM Sans, system-ui, sans-serif', fill: '#94a3b8', textAlign: 'center', enterAnimation: { type: 'slideRight', delay: 1.0, duration: 0.6 } },
          ] },
        },
        // ── Slide 7: The Ask ─────────────────────────────────────────────────
        {
          id: 's7', label: 'The Ask', background: '#080c18', richObjects: [],
          fabricJSON: { version: '6.0.0', objects: [
            { type: 'Rect', left: 0, top: 0, width: 1920, height: 4, fill: '#6366f1' },
            { type: 'Circle', left: 820, top: 60, radius: 480, fill: 'rgba(99,102,241,0.07)', stroke: 'rgba(99,102,241,0.12)', strokeWidth: 2 },
            { type: 'Textbox', left: 80, top: 68, width: 500, text: '06  /  THE ASK', fontSize: 13, fontWeight: '600', fontFamily: 'DM Sans, system-ui, sans-serif', fill: '#818cf8', charSpacing: 60, enterAnimation: { type: 'fadeIn', delay: 0, duration: 0.4 } },
            { type: 'Textbox', left: 80, top: 156, width: 1100, text: 'Raising $5M Seed', fontSize: 82, fontWeight: '800', fontFamily: 'DM Sans, system-ui, sans-serif', fill: '#ffffff', enterAnimation: { type: 'fadeIn', delay: 0.2, duration: 0.8 } },
            { type: 'Textbox', left: 80, top: 278, width: 900, text: 'Closing Q2 2025  ·  $1.5M committed  ·  Lead TBD', fontSize: 22, fontWeight: '400', fontFamily: 'DM Sans, system-ui, sans-serif', fill: '#94a3b8', enterAnimation: { type: 'slideUp', delay: 0.45, duration: 0.6 } },
            { type: 'Rect', left: 80, top: 358, width: 6, height: 52, fill: '#6366f1', enterAnimation: { type: 'slideUp', delay: 0.65, duration: 0.4 } },
            { type: 'Textbox', left: 110, top: 358, width: 700, text: '40%  Engineering', fontSize: 24, fontWeight: '700', fontFamily: 'DM Sans, system-ui, sans-serif', fill: '#e2e8f0', enterAnimation: { type: 'slideUp', delay: 0.65, duration: 0.4 } },
            { type: 'Textbox', left: 110, top: 396, width: 700, text: 'Core product, AI models, 120+ integrations', fontSize: 15, fontWeight: '400', fontFamily: 'DM Sans, system-ui, sans-serif', fill: '#94a3b8', enterAnimation: { type: 'slideUp', delay: 0.65, duration: 0.4 } },
            { type: 'Rect', left: 80, top: 468, width: 6, height: 52, fill: '#0ea5e9', enterAnimation: { type: 'slideUp', delay: 0.85, duration: 0.4 } },
            { type: 'Textbox', left: 110, top: 468, width: 700, text: '30%  Sales & Marketing', fontSize: 24, fontWeight: '700', fontFamily: 'DM Sans, system-ui, sans-serif', fill: '#e2e8f0', enterAnimation: { type: 'slideUp', delay: 0.85, duration: 0.4 } },
            { type: 'Textbox', left: 110, top: 506, width: 700, text: 'Enterprise AE team, content, SEO, conferences', fontSize: 15, fontWeight: '400', fontFamily: 'DM Sans, system-ui, sans-serif', fill: '#94a3b8', enterAnimation: { type: 'slideUp', delay: 0.85, duration: 0.4 } },
            { type: 'Rect', left: 80, top: 578, width: 6, height: 52, fill: '#22c55e', enterAnimation: { type: 'slideUp', delay: 1.05, duration: 0.4 } },
            { type: 'Textbox', left: 110, top: 578, width: 700, text: '20%  Customer Success', fontSize: 24, fontWeight: '700', fontFamily: 'DM Sans, system-ui, sans-serif', fill: '#e2e8f0', enterAnimation: { type: 'slideUp', delay: 1.05, duration: 0.4 } },
            { type: 'Textbox', left: 110, top: 616, width: 700, text: 'Onboarding, dedicated CSM for enterprise', fontSize: 15, fontWeight: '400', fontFamily: 'DM Sans, system-ui, sans-serif', fill: '#94a3b8', enterAnimation: { type: 'slideUp', delay: 1.05, duration: 0.4 } },
            { type: 'Rect', left: 80, top: 688, width: 6, height: 52, fill: '#f59e0b', enterAnimation: { type: 'slideUp', delay: 1.25, duration: 0.4 } },
            { type: 'Textbox', left: 110, top: 688, width: 700, text: '10%  Operations & Legal', fontSize: 24, fontWeight: '700', fontFamily: 'DM Sans, system-ui, sans-serif', fill: '#e2e8f0', enterAnimation: { type: 'slideUp', delay: 1.25, duration: 0.4 } },
            { type: 'Textbox', left: 110, top: 726, width: 700, text: 'Finance, compliance, SOC 2 renewal', fontSize: 15, fontWeight: '400', fontFamily: 'DM Sans, system-ui, sans-serif', fill: '#94a3b8', enterAnimation: { type: 'slideUp', delay: 1.25, duration: 0.4 } },
            { type: 'Rect', left: 1160, top: 356, width: 680, height: 440, fill: 'rgba(99,102,241,0.14)', rx: 20, ry: 20, enterAnimation: { type: 'zoomIn', delay: 0.5, duration: 0.7 } },
            { type: 'Textbox', left: 1160, top: 400, width: 680, text: "Let's talk.", fontSize: 48, fontWeight: '800', fontFamily: 'DM Sans, system-ui, sans-serif', fill: '#ffffff', textAlign: 'center', enterAnimation: { type: 'zoomIn', delay: 0.5, duration: 0.7 } },
            { type: 'Textbox', left: 1160, top: 476, width: 680, text: 'sarah@acme.ai', fontSize: 26, fontWeight: '500', fontFamily: 'DM Sans, system-ui, sans-serif', fill: '#a5b4fc', textAlign: 'center', enterAnimation: { type: 'zoomIn', delay: 0.5, duration: 0.7 } },
            { type: 'Textbox', left: 1160, top: 526, width: 680, text: 'acme.ai  ·  /company/acme-ai', fontSize: 17, fontWeight: '400', fontFamily: 'DM Sans, system-ui, sans-serif', fill: '#94a3b8', textAlign: 'center', enterAnimation: { type: 'zoomIn', delay: 0.5, duration: 0.7 } },
            { type: 'Rect', left: 1220, top: 602, width: 560, height: 56, fill: '#6366f1', rx: 28, ry: 28, enterAnimation: { type: 'zoomIn', delay: 0.72, duration: 0.5 } },
            { type: 'Textbox', left: 1220, top: 616, width: 560, text: 'Book a 30-min call  →', fontSize: 20, fontWeight: '600', fontFamily: 'DM Sans, system-ui, sans-serif', fill: '#ffffff', textAlign: 'center', enterAnimation: { type: 'zoomIn', delay: 0.72, duration: 0.5 } },
          ] },
        },
      ],
    }, null, 2),
  },
  {
    id: 'metrics-slides',
    icon: 'TrendingUp',
    title: 'Metrics Report',
    desc: 'Clean light-mode KPI deck — each stat card zooms in on click.',
    category: 'Animated Slides',
    accent: '#6366f1',
    filename: 'metrics-report.rslides',
    content: JSON.stringify({
      version: 1, width: 1920, height: 1080,
      slides: [
        {
          id: 's1', label: 'Cover', background: '#f8fafc', richObjects: [],
          fabricJSON: { version: '6.0.0', objects: [
            { type: 'Rect', left: 0, top: 0, width: 12, height: 1080, fill: '#6366f1' },
            { type: 'Textbox', left: 80, top: 80, width: 700, text: 'Q1 2025  ·  BUSINESS REVIEW', fontSize: 15, fontFamily: 'DM Sans, system-ui, sans-serif', fontWeight: '600', fill: '#6366f1', charSpacing: 60, enterAnimation: { type: 'fadeIn', delay: 0, duration: 0.5 } },
            { type: 'Textbox', left: 80, top: 196, width: 1080, text: 'Growth at a\nGlance.', fontSize: 116, fontFamily: 'DM Sans, system-ui, sans-serif', fontWeight: '800', fill: '#0f172a', lineHeight: 1.05, enterAnimation: { type: 'slideUp', delay: 0.2, duration: 0.7 } },
            { type: 'Rect', left: 80, top: 516, width: 560, height: 3, fill: '#6366f1', enterAnimation: { type: 'slideLeft', delay: 0.5, duration: 0.5 } },
            { type: 'Textbox', left: 80, top: 554, width: 960, text: 'Revenue  ·  Retention  ·  NPS  ·  Activation  ·  Churn', fontSize: 22, fontFamily: 'DM Sans, system-ui, sans-serif', fontWeight: '400', fill: '#64748b', charSpacing: 20, enterAnimation: { type: 'fadeIn', delay: 0.7, duration: 0.6 } },
            { type: 'Circle', left: 1100, top: 60, radius: 440, fill: 'rgba(99,102,241,0.07)', stroke: 'rgba(99,102,241,0.15)', strokeWidth: 2, enterAnimation: { type: 'zoomIn', delay: 0.3, duration: 0.8 } },
            { type: 'Circle', left: 1260, top: 200, radius: 280, fill: 'rgba(99,102,241,0.05)', stroke: 'rgba(99,102,241,0.10)', strokeWidth: 1 },
          ] },
        },
        {
          id: 's2', label: 'KPIs', background: '#f8fafc', richObjects: [],
          fabricJSON: { version: '6.0.0', objects: [
            { type: 'Rect', left: 0, top: 0, width: 12, height: 1080, fill: '#6366f1' },
            { type: 'Textbox', left: 80, top: 58, width: 600, text: 'KEY METRICS', fontSize: 15, fontFamily: 'DM Sans, system-ui, sans-serif', fontWeight: '600', fill: '#6366f1', charSpacing: 80, enterAnimation: { type: 'fadeIn', delay: 0, duration: 0.4 } },
            { type: 'Textbox', left: 80, top: 96, width: 860, text: 'Q1 at a Glance', fontSize: 56, fontFamily: 'DM Sans, system-ui, sans-serif', fontWeight: '700', fill: '#0f172a', enterAnimation: { type: 'slideUp', delay: 0.15, duration: 0.6 } },
            { type: 'Rect', left: 80, top: 236, width: 840, height: 330, fill: '#ffffff', rx: 16, ry: 16, enterAnimation: { type: 'zoomIn', delay: 0.3, duration: 0.5 } },
            { type: 'Textbox', left: 120, top: 274, width: 760, text: '$2.4M', fontSize: 80, fontFamily: 'DM Sans, system-ui, sans-serif', fontWeight: '800', fill: '#6366f1', enterAnimation: { type: 'zoomIn', delay: 0.3, duration: 0.5 } },
            { type: 'Textbox', left: 120, top: 386, width: 760, text: 'Total Revenue  ↑ 18% vs Q4', fontSize: 22, fontFamily: 'DM Sans, system-ui, sans-serif', fontWeight: '400', fill: '#64748b', enterAnimation: { type: 'zoomIn', delay: 0.3, duration: 0.5 } },
            { type: 'Rect', left: 1000, top: 236, width: 840, height: 330, fill: '#ffffff', rx: 16, ry: 16, enterAnimation: { type: 'zoomIn', delay: 0.45, duration: 0.5 } },
            { type: 'Textbox', left: 1040, top: 274, width: 760, text: '+72', fontSize: 80, fontFamily: 'DM Sans, system-ui, sans-serif', fontWeight: '800', fill: '#22c55e', enterAnimation: { type: 'zoomIn', delay: 0.45, duration: 0.5 } },
            { type: 'Textbox', left: 1040, top: 386, width: 760, text: 'Net Promoter Score  ↑ 9 pts', fontSize: 22, fontFamily: 'DM Sans, system-ui, sans-serif', fontWeight: '400', fill: '#64748b', enterAnimation: { type: 'zoomIn', delay: 0.45, duration: 0.5 } },
            { type: 'Rect', left: 80, top: 614, width: 840, height: 330, fill: '#ffffff', rx: 16, ry: 16, enterAnimation: { type: 'zoomIn', delay: 0.6, duration: 0.5 } },
            { type: 'Textbox', left: 120, top: 652, width: 760, text: '84%', fontSize: 80, fontFamily: 'DM Sans, system-ui, sans-serif', fontWeight: '800', fill: '#f59e0b', enterAnimation: { type: 'zoomIn', delay: 0.6, duration: 0.5 } },
            { type: 'Textbox', left: 120, top: 764, width: 760, text: 'Day-30 Retention  ↑ 6 pp', fontSize: 22, fontFamily: 'DM Sans, system-ui, sans-serif', fontWeight: '400', fill: '#64748b', enterAnimation: { type: 'zoomIn', delay: 0.6, duration: 0.5 } },
            { type: 'Rect', left: 1000, top: 614, width: 840, height: 330, fill: '#ffffff', rx: 16, ry: 16, enterAnimation: { type: 'zoomIn', delay: 0.75, duration: 0.5 } },
            { type: 'Textbox', left: 1040, top: 652, width: 760, text: '2.1%', fontSize: 80, fontFamily: 'DM Sans, system-ui, sans-serif', fontWeight: '800', fill: '#ef4444', enterAnimation: { type: 'zoomIn', delay: 0.75, duration: 0.5 } },
            { type: 'Textbox', left: 1040, top: 764, width: 760, text: 'Monthly Churn  ↓ 0.4 pp', fontSize: 22, fontFamily: 'DM Sans, system-ui, sans-serif', fontWeight: '400', fill: '#64748b', enterAnimation: { type: 'zoomIn', delay: 0.75, duration: 0.5 } },
          ] },
        },
      ],
    }, null, 2),
  },
  {
    id: 'product-demo-slides',
    icon: 'Clapperboard',
    title: 'Product Demo Deck',
    desc: '5-slide demo with annotated screen walkthrough — before/after, feature callouts, proof, and CTA.',
    category: 'Animated Slides',
    accent: '#0ea5e9',
    filename: 'product-demo.rslides',
    content: JSON.stringify({
      version: 1, width: 1920, height: 1080,
      slides: [
        // ── Slide 1: Hook ────────────────────────────────────────────────────
        {
          id: 's1', label: 'Hook', background: '#050d14', richObjects: [],
          fabricJSON: { version: '6.0.0', objects: [
            { type: 'Rect', left: 0, top: 0, width: 6, height: 1080, fill: '#0ea5e9' },
            { type: 'Circle', left: 1100, top: 100, radius: 520, fill: 'rgba(14,165,233,0.06)', stroke: 'rgba(14,165,233,0.10)', strokeWidth: 1 },
            { type: 'Textbox', left: 80, top: 80, width: 420, text: 'PRODUCT WALKTHROUGH', fontSize: 13, fontWeight: '600', fontFamily: 'DM Sans, system-ui, sans-serif', fill: '#0ea5e9', charSpacing: 60, enterAnimation: { type: 'fadeIn', delay: 0, duration: 0.4 } },
            { type: 'Textbox', left: 80, top: 200, width: 1200, text: 'How does your team\nactually know what\'s happening?', fontSize: 80, fontWeight: '800', fontFamily: 'DM Sans, system-ui, sans-serif', fill: '#ffffff', lineHeight: 1.1, enterAnimation: { type: 'fadeIn', delay: 0.3, duration: 0.9 } },
            { type: 'Textbox', left: 80, top: 500, width: 940, text: 'Most teams have the data. The problem is getting it to the right person at the right moment — without a weekly meeting to explain it.', fontSize: 28, fontWeight: '400', fontFamily: 'DM Sans, system-ui, sans-serif', fill: '#94a3b8', lineHeight: 1.5, enterAnimation: { type: 'slideUp', delay: 0.65, duration: 0.7 } },
            { type: 'Rect', left: 80, top: 680, width: 240, height: 3, fill: 'rgba(14,165,233,0.5)', enterAnimation: { type: 'slideLeft', delay: 0.9, duration: 0.5 } },
            { type: 'Textbox', left: 80, top: 716, width: 840, text: 'Clarity gives every stakeholder a live, personalized view — automatically.', fontSize: 22, fontWeight: '500', fontFamily: 'DM Sans, system-ui, sans-serif', fill: '#7dd3fc', enterAnimation: { type: 'fadeIn', delay: 1.1, duration: 0.6 } },
          ] },
        },
        // ── Slide 2: The Before ──────────────────────────────────────────────
        {
          id: 's2', label: 'Before', background: '#050d14', richObjects: [],
          fabricJSON: { version: '6.0.0', objects: [
            { type: 'Rect', left: 0, top: 0, width: 6, height: 1080, fill: '#0ea5e9' },
            { type: 'Textbox', left: 80, top: 68, width: 600, text: 'RIGHT NOW, YOU PROBABLY…', fontSize: 13, fontWeight: '600', fontFamily: 'DM Sans, system-ui, sans-serif', fill: '#0ea5e9', charSpacing: 60, enterAnimation: { type: 'fadeIn', delay: 0, duration: 0.4 } },
            { type: 'Textbox', left: 80, top: 116, width: 1200, text: 'Sound familiar?', fontSize: 80, fontWeight: '800', fontFamily: 'DM Sans, system-ui, sans-serif', fill: '#ffffff', enterAnimation: { type: 'slideUp', delay: 0.2, duration: 0.65 } },
            { type: 'Rect', left: 80, top: 302, width: 840, height: 156, fill: 'rgba(239,68,68,0.10)', rx: 12, ry: 12, enterAnimation: { type: 'slideLeft', delay: 0.4, duration: 0.55 } },
            { type: 'Textbox', left: 114, top: 326, width: 780, text: '🔴  Pull reports manually from 4 different tools every Monday morning', fontSize: 21, fontWeight: '500', fontFamily: 'DM Sans, system-ui, sans-serif', fill: '#fca5a5', lineHeight: 1.4, enterAnimation: { type: 'slideLeft', delay: 0.4, duration: 0.55 } },
            { type: 'Rect', left: 1000, top: 302, width: 840, height: 156, fill: 'rgba(239,68,68,0.10)', rx: 12, ry: 12, enterAnimation: { type: 'slideLeft', delay: 0.6, duration: 0.55 } },
            { type: 'Textbox', left: 1034, top: 326, width: 780, text: '🔴  Stakeholders ask "what\'s the status?" in Slack before you\'ve had coffee', fontSize: 21, fontWeight: '500', fontFamily: 'DM Sans, system-ui, sans-serif', fill: '#fca5a5', lineHeight: 1.4, enterAnimation: { type: 'slideLeft', delay: 0.6, duration: 0.55 } },
            { type: 'Rect', left: 80, top: 490, width: 840, height: 156, fill: 'rgba(239,68,68,0.10)', rx: 12, ry: 12, enterAnimation: { type: 'slideLeft', delay: 0.8, duration: 0.55 } },
            { type: 'Textbox', left: 114, top: 514, width: 780, text: '🔴  Numbers in the deck don\'t match the numbers in the spreadsheet', fontSize: 21, fontWeight: '500', fontFamily: 'DM Sans, system-ui, sans-serif', fill: '#fca5a5', lineHeight: 1.4, enterAnimation: { type: 'slideLeft', delay: 0.8, duration: 0.55 } },
            { type: 'Rect', left: 1000, top: 490, width: 840, height: 156, fill: 'rgba(239,68,68,0.10)', rx: 12, ry: 12, enterAnimation: { type: 'slideLeft', delay: 1.0, duration: 0.55 } },
            { type: 'Textbox', left: 1034, top: 514, width: 780, text: '🔴  Every quarterly review starts with 2 hours of data cleanup', fontSize: 21, fontWeight: '500', fontFamily: 'DM Sans, system-ui, sans-serif', fill: '#fca5a5', lineHeight: 1.4, enterAnimation: { type: 'slideLeft', delay: 1.0, duration: 0.55 } },
            { type: 'Textbox', left: 80, top: 720, width: 1760, text: 'This is the reporting tax. Clarity eliminates it.', fontSize: 26, fontWeight: '600', fontFamily: 'DM Sans, system-ui, sans-serif', fill: '#94a3b8', textAlign: 'center', enterAnimation: { type: 'fadeIn', delay: 1.25, duration: 0.7 } },
          ] },
        },
        // ── Slide 3: The Product (annotated walkthrough) ─────────────────────
        {
          id: 's3', label: 'Product', background: '#050d14', richObjects: [],
          fabricJSON: { version: '6.0.0', objects: [
            { type: 'Rect', left: 0, top: 0, width: 6, height: 1080, fill: '#0ea5e9' },
            { type: 'Textbox', left: 80, top: 68, width: 500, text: 'HOW CLARITY WORKS', fontSize: 13, fontWeight: '600', fontFamily: 'DM Sans, system-ui, sans-serif', fill: '#0ea5e9', charSpacing: 60, enterAnimation: { type: 'fadeIn', delay: 0, duration: 0.4 } },
            // Screen mock — always visible (no enterAnimation = always on)
            { type: 'Rect', left: 860, top: 60, width: 980, height: 960, fill: '#0a1628', rx: 12, ry: 12, stroke: 'rgba(14,165,233,0.22)', strokeWidth: 1 },
            { type: 'Rect', left: 860, top: 60, width: 980, height: 52, fill: 'rgba(14,165,233,0.10)', rx: 12, ry: 12 },
            { type: 'Textbox', left: 880, top: 74, width: 600, text: 'clarity.io  —  Revenue Dashboard', fontSize: 13, fontWeight: '500', fontFamily: 'DM Sans, system-ui, sans-serif', fill: '#94a3b8' },
            { type: 'Rect', left: 880, top: 132, width: 440, height: 110, fill: 'rgba(14,165,233,0.08)', rx: 8, ry: 8 },
            { type: 'Textbox', left: 900, top: 148, width: 400, text: '$847K MRR', fontSize: 36, fontWeight: '800', fontFamily: 'DM Sans, system-ui, sans-serif', fill: '#38bdf8' },
            { type: 'Textbox', left: 900, top: 198, width: 400, text: '↑ 14% vs last month', fontSize: 14, fontWeight: '500', fontFamily: 'DM Sans, system-ui, sans-serif', fill: '#22c55e' },
            { type: 'Rect', left: 1360, top: 132, width: 440, height: 110, fill: 'rgba(34,197,94,0.08)', rx: 8, ry: 8 },
            { type: 'Textbox', left: 1380, top: 148, width: 400, text: '1,247 active', fontSize: 36, fontWeight: '800', fontFamily: 'DM Sans, system-ui, sans-serif', fill: '#86efac' },
            { type: 'Textbox', left: 1380, top: 198, width: 400, text: '94% retention', fontSize: 14, fontWeight: '500', fontFamily: 'DM Sans, system-ui, sans-serif', fill: '#4ade80' },
            { type: 'Rect', left: 880, top: 264, width: 920, height: 340, fill: 'rgba(255,255,255,0.03)', rx: 8, ry: 8 },
            { type: 'Textbox', left: 900, top: 282, width: 400, text: 'Revenue trend (12 months)', fontSize: 13, fontWeight: '500', fontFamily: 'DM Sans, system-ui, sans-serif', fill: '#94a3b8' },
            { type: 'Rect', left: 892, top: 510, width: 60, height: 80, fill: 'rgba(14,165,233,0.4)', rx: 3, ry: 3 },
            { type: 'Rect', left: 972, top: 490, width: 60, height: 100, fill: 'rgba(14,165,233,0.5)', rx: 3, ry: 3 },
            { type: 'Rect', left: 1052, top: 470, width: 60, height: 120, fill: 'rgba(14,165,233,0.55)', rx: 3, ry: 3 },
            { type: 'Rect', left: 1132, top: 450, width: 60, height: 140, fill: 'rgba(14,165,233,0.65)', rx: 3, ry: 3 },
            { type: 'Rect', left: 1212, top: 420, width: 60, height: 170, fill: 'rgba(14,165,233,0.72)', rx: 3, ry: 3 },
            { type: 'Rect', left: 1292, top: 388, width: 60, height: 202, fill: 'rgba(14,165,233,0.80)', rx: 3, ry: 3 },
            { type: 'Rect', left: 1372, top: 356, width: 60, height: 234, fill: '#0ea5e9', rx: 3, ry: 3 },
            { type: 'Rect', left: 1452, top: 330, width: 60, height: 260, fill: '#38bdf8', rx: 3, ry: 3 },
            { type: 'Rect', left: 1532, top: 320, width: 60, height: 270, fill: '#7dd3fc', rx: 3, ry: 3 },
            // Annotations — slide in from left one by one
            { type: 'Rect', left: 80, top: 136, width: 730, height: 92, fill: 'rgba(14,165,233,0.12)', rx: 10, ry: 10, stroke: 'rgba(14,165,233,0.35)', strokeWidth: 1, enterAnimation: { type: 'slideLeft', delay: 0.3, duration: 0.55 } },
            { type: 'Textbox', left: 100, top: 148, width: 680, text: '① Live KPI tiles  —  auto-refresh every 5 min from your connected sources.', fontSize: 19, fontWeight: '500', fontFamily: 'DM Sans, system-ui, sans-serif', fill: '#e2e8f0', lineHeight: 1.4, enterAnimation: { type: 'slideLeft', delay: 0.3, duration: 0.55 } },
            { type: 'Rect', left: 80, top: 264, width: 730, height: 92, fill: 'rgba(34,197,94,0.10)', rx: 10, ry: 10, stroke: 'rgba(34,197,94,0.30)', strokeWidth: 1, enterAnimation: { type: 'slideLeft', delay: 0.6, duration: 0.55 } },
            { type: 'Textbox', left: 100, top: 276, width: 680, text: '② Smart alerts  —  Clarity notifies the right person when a KPI crosses a threshold.', fontSize: 19, fontWeight: '500', fontFamily: 'DM Sans, system-ui, sans-serif', fill: '#e2e8f0', lineHeight: 1.4, enterAnimation: { type: 'slideLeft', delay: 0.6, duration: 0.55 } },
            { type: 'Rect', left: 80, top: 392, width: 730, height: 92, fill: 'rgba(6,182,212,0.10)', rx: 10, ry: 10, stroke: 'rgba(6,182,212,0.30)', strokeWidth: 1, enterAnimation: { type: 'slideLeft', delay: 0.9, duration: 0.55 } },
            { type: 'Textbox', left: 100, top: 404, width: 680, text: '③ Trend charts  —  drag to compare any two time ranges side-by-side.', fontSize: 19, fontWeight: '500', fontFamily: 'DM Sans, system-ui, sans-serif', fill: '#e2e8f0', lineHeight: 1.4, enterAnimation: { type: 'slideLeft', delay: 0.9, duration: 0.55 } },
            { type: 'Rect', left: 80, top: 520, width: 730, height: 92, fill: 'rgba(245,158,11,0.10)', rx: 10, ry: 10, stroke: 'rgba(245,158,11,0.30)', strokeWidth: 1, enterAnimation: { type: 'slideLeft', delay: 1.2, duration: 0.55 } },
            { type: 'Textbox', left: 100, top: 532, width: 680, text: '④ One-click reports  —  export a board-ready PDF with your branding in seconds.', fontSize: 19, fontWeight: '500', fontFamily: 'DM Sans, system-ui, sans-serif', fill: '#e2e8f0', lineHeight: 1.4, enterAnimation: { type: 'slideLeft', delay: 1.2, duration: 0.55 } },
          ] },
        },
        // ── Slide 4: Proof ───────────────────────────────────────────────────
        {
          id: 's4', label: 'Results', background: '#050d14', richObjects: [],
          fabricJSON: { version: '6.0.0', objects: [
            { type: 'Rect', left: 0, top: 0, width: 6, height: 1080, fill: '#0ea5e9' },
            { type: 'Textbox', left: 80, top: 68, width: 500, text: 'CUSTOMER RESULTS', fontSize: 13, fontWeight: '600', fontFamily: 'DM Sans, system-ui, sans-serif', fill: '#0ea5e9', charSpacing: 60, enterAnimation: { type: 'fadeIn', delay: 0, duration: 0.4 } },
            { type: 'Textbox', left: 80, top: 116, width: 1400, text: 'Teams that switch to Clarity.', fontSize: 72, fontWeight: '800', fontFamily: 'DM Sans, system-ui, sans-serif', fill: '#ffffff', enterAnimation: { type: 'slideUp', delay: 0.2, duration: 0.65 } },
            // Quote card 1
            { type: 'Rect', left: 80, top: 360, width: 560, height: 440, fill: 'rgba(14,165,233,0.10)', rx: 16, ry: 16, stroke: 'rgba(14,165,233,0.20)', strokeWidth: 1, enterAnimation: { type: 'zoomIn', delay: 0.4, duration: 0.55 } },
            { type: 'Textbox', left: 80, top: 392, width: 560, text: '47%', fontSize: 80, fontWeight: '800', fontFamily: 'DM Sans, system-ui, sans-serif', fill: '#38bdf8', textAlign: 'center', enterAnimation: { type: 'zoomIn', delay: 0.4, duration: 0.55 } },
            { type: 'Textbox', left: 80, top: 490, width: 560, text: 'reduction in reporting\nprep time per week', fontSize: 22, fontWeight: '600', fontFamily: 'DM Sans, system-ui, sans-serif', fill: '#e2e8f0', textAlign: 'center', lineHeight: 1.3, enterAnimation: { type: 'zoomIn', delay: 0.4, duration: 0.55 } },
            { type: 'Textbox', left: 80, top: 600, width: 560, text: '"We went from 6-hour Monday data pulls to a dashboard that\'s just… there."', fontSize: 16, fontWeight: '400', fontFamily: 'DM Sans, system-ui, sans-serif', fill: '#7dd3fc', textAlign: 'center', fontStyle: 'italic', lineHeight: 1.4, enterAnimation: { type: 'zoomIn', delay: 0.4, duration: 0.55 } },
            { type: 'Textbox', left: 80, top: 716, width: 560, text: '— Ops Director, Series B SaaS', fontSize: 14, fontWeight: '500', fontFamily: 'DM Sans, system-ui, sans-serif', fill: '#94a3b8', textAlign: 'center', enterAnimation: { type: 'zoomIn', delay: 0.4, duration: 0.55 } },
            // Quote card 2
            { type: 'Rect', left: 700, top: 360, width: 560, height: 440, fill: 'rgba(34,197,94,0.10)', rx: 16, ry: 16, stroke: 'rgba(34,197,94,0.20)', strokeWidth: 1, enterAnimation: { type: 'zoomIn', delay: 0.62, duration: 0.55 } },
            { type: 'Textbox', left: 700, top: 392, width: 560, text: '3×', fontSize: 80, fontWeight: '800', fontFamily: 'DM Sans, system-ui, sans-serif', fill: '#4ade80', textAlign: 'center', enterAnimation: { type: 'zoomIn', delay: 0.62, duration: 0.55 } },
            { type: 'Textbox', left: 700, top: 490, width: 560, text: 'faster board decks\nwith zero data cleanup', fontSize: 22, fontWeight: '600', fontFamily: 'DM Sans, system-ui, sans-serif', fill: '#e2e8f0', textAlign: 'center', lineHeight: 1.3, enterAnimation: { type: 'zoomIn', delay: 0.62, duration: 0.55 } },
            { type: 'Textbox', left: 700, top: 600, width: 560, text: '"Our CFO asked why the slides looked so good this quarter. I just said Clarity."', fontSize: 16, fontWeight: '400', fontFamily: 'DM Sans, system-ui, sans-serif', fill: '#86efac', textAlign: 'center', fontStyle: 'italic', lineHeight: 1.4, enterAnimation: { type: 'zoomIn', delay: 0.62, duration: 0.55 } },
            { type: 'Textbox', left: 700, top: 716, width: 560, text: '— CEO, Growth-stage fintech', fontSize: 14, fontWeight: '500', fontFamily: 'DM Sans, system-ui, sans-serif', fill: '#94a3b8', textAlign: 'center', enterAnimation: { type: 'zoomIn', delay: 0.62, duration: 0.55 } },
            // Quote card 3
            { type: 'Rect', left: 1320, top: 360, width: 520, height: 440, fill: 'rgba(6,182,212,0.10)', rx: 16, ry: 16, stroke: 'rgba(6,182,212,0.20)', strokeWidth: 1, enterAnimation: { type: 'zoomIn', delay: 0.84, duration: 0.55 } },
            { type: 'Textbox', left: 1320, top: 392, width: 520, text: '89%', fontSize: 80, fontWeight: '800', fontFamily: 'DM Sans, system-ui, sans-serif', fill: '#d8b4fe', textAlign: 'center', enterAnimation: { type: 'zoomIn', delay: 0.84, duration: 0.55 } },
            { type: 'Textbox', left: 1320, top: 490, width: 520, text: 'of stakeholders report\nbetter visibility in week 1', fontSize: 22, fontWeight: '600', fontFamily: 'DM Sans, system-ui, sans-serif', fill: '#e2e8f0', textAlign: 'center', lineHeight: 1.3, enterAnimation: { type: 'zoomIn', delay: 0.84, duration: 0.55 } },
            { type: 'Textbox', left: 1320, top: 600, width: 520, text: '"First time our VP of Sales and VP of Finance agreed on a number in three years."', fontSize: 16, fontWeight: '400', fontFamily: 'DM Sans, system-ui, sans-serif', fill: '#e9d5ff', textAlign: 'center', fontStyle: 'italic', lineHeight: 1.4, enterAnimation: { type: 'zoomIn', delay: 0.84, duration: 0.55 } },
            { type: 'Textbox', left: 1320, top: 716, width: 520, text: '— RevOps Lead, Enterprise SaaS', fontSize: 14, fontWeight: '500', fontFamily: 'DM Sans, system-ui, sans-serif', fill: '#94a3b8', textAlign: 'center', enterAnimation: { type: 'zoomIn', delay: 0.84, duration: 0.55 } },
          ] },
        },
        // ── Slide 5: CTA ─────────────────────────────────────────────────────
        {
          id: 's5', label: 'Get Started', background: '#050d14', richObjects: [],
          fabricJSON: { version: '6.0.0', objects: [
            { type: 'Rect', left: 0, top: 0, width: 6, height: 1080, fill: '#0ea5e9' },
            { type: 'Circle', left: 800, top: -100, radius: 600, fill: 'rgba(14,165,233,0.06)', stroke: 'rgba(14,165,233,0.09)', strokeWidth: 1 },
            { type: 'Textbox', left: 80, top: 180, width: 1760, text: 'See Clarity in your stack\nin under 24 hours.', fontSize: 86, fontWeight: '800', fontFamily: 'DM Sans, system-ui, sans-serif', fill: '#ffffff', lineHeight: 1.1, textAlign: 'center', enterAnimation: { type: 'fadeIn', delay: 0, duration: 0.9 } },
            { type: 'Rect', left: 660, top: 460, width: 600, height: 3, fill: 'rgba(14,165,233,0.45)', enterAnimation: { type: 'slideLeft', delay: 0.65, duration: 0.5 } },
            { type: 'Textbox', left: 80, top: 500, width: 1760, text: 'No CSV exports. No engineer required. Connect your tools and go live today.', fontSize: 26, fontWeight: '400', fontFamily: 'DM Sans, system-ui, sans-serif', fill: '#94a3b8', textAlign: 'center', enterAnimation: { type: 'fadeIn', delay: 0.85, duration: 0.6 } },
            // Steps
            { type: 'Rect', left: 360, top: 620, width: 380, height: 120, fill: 'rgba(255,255,255,0.06)', rx: 12, ry: 12, enterAnimation: { type: 'slideUp', delay: 1.05, duration: 0.5 } },
            { type: 'Textbox', left: 360, top: 642, width: 380, text: '① Connect', fontSize: 22, fontWeight: '700', fontFamily: 'DM Sans, system-ui, sans-serif', fill: '#38bdf8', textAlign: 'center', enterAnimation: { type: 'slideUp', delay: 1.05, duration: 0.5 } },
            { type: 'Textbox', left: 360, top: 678, width: 380, text: 'Link Salesforce, HubSpot,\nor any CSV source', fontSize: 15, fontWeight: '400', fontFamily: 'DM Sans, system-ui, sans-serif', fill: '#94a3b8', textAlign: 'center', lineHeight: 1.4, enterAnimation: { type: 'slideUp', delay: 1.05, duration: 0.5 } },
            { type: 'Rect', left: 770, top: 620, width: 380, height: 120, fill: 'rgba(255,255,255,0.06)', rx: 12, ry: 12, enterAnimation: { type: 'slideUp', delay: 1.2, duration: 0.5 } },
            { type: 'Textbox', left: 770, top: 642, width: 380, text: '② Configure', fontSize: 22, fontWeight: '700', fontFamily: 'DM Sans, system-ui, sans-serif', fill: '#06b6d4', textAlign: 'center', enterAnimation: { type: 'slideUp', delay: 1.2, duration: 0.5 } },
            { type: 'Textbox', left: 770, top: 678, width: 380, text: 'Pick your KPIs and\nset alert thresholds', fontSize: 15, fontWeight: '400', fontFamily: 'DM Sans, system-ui, sans-serif', fill: '#94a3b8', textAlign: 'center', lineHeight: 1.4, enterAnimation: { type: 'slideUp', delay: 1.2, duration: 0.5 } },
            { type: 'Rect', left: 1180, top: 620, width: 380, height: 120, fill: 'rgba(255,255,255,0.06)', rx: 12, ry: 12, enterAnimation: { type: 'slideUp', delay: 1.35, duration: 0.5 } },
            { type: 'Textbox', left: 1180, top: 642, width: 380, text: '③ Go live', fontSize: 22, fontWeight: '700', fontFamily: 'DM Sans, system-ui, sans-serif', fill: '#4ade80', textAlign: 'center', enterAnimation: { type: 'slideUp', delay: 1.35, duration: 0.5 } },
            { type: 'Textbox', left: 1180, top: 678, width: 380, text: 'Share dashboards with\nyour whole team in minutes', fontSize: 15, fontWeight: '400', fontFamily: 'DM Sans, system-ui, sans-serif', fill: '#94a3b8', textAlign: 'center', lineHeight: 1.4, enterAnimation: { type: 'slideUp', delay: 1.35, duration: 0.5 } },
            { type: 'Rect', left: 660, top: 800, width: 600, height: 66, fill: '#0ea5e9', rx: 33, ry: 33, enterAnimation: { type: 'zoomIn', delay: 1.55, duration: 0.55 } },
            { type: 'Textbox', left: 660, top: 817, width: 600, text: 'Start free trial  →  clarity.io', fontSize: 24, fontWeight: '600', fontFamily: 'DM Sans, system-ui, sans-serif', fill: '#ffffff', textAlign: 'center', enterAnimation: { type: 'zoomIn', delay: 1.55, duration: 0.55 } },
          ] },
        },
      ],
    }, null, 2),
  },

  // ── Simulation starters ───────────────────────────────────────────────────
  {
    id: 'sim-queuing',
    icon: 'Users',
    title: 'Queue Theory Simulator',
    desc: 'M/M/c queue — adjust arrival rate, service rate & server count. Watch utilisation and wait times live.',
    category: 'Simulator',
    accent: '#10b981',
    filename: 'restaurant-queue.chart',
    content: JSON.stringify({
      type: 'queuing',
      title: 'Restaurant Queue Simulator',
      servers: 3,
      arrivalRate: 10,
      serviceRate: 5,
    }, null, 2),
  },
  {
    id: 'sim-montecarlo',
    icon: 'Circle',
    title: 'Monte Carlo: Estimate π',
    desc: 'Throw random darts at a circle. Converge on π using probability — classic Monte Carlo method.',
    category: 'Simulator',
    accent: '#6366f1',
    filename: 'montecarlo-pi.chart',
    content: JSON.stringify({
      type: 'montecarlo-pi',
      title: 'Estimating π with Monte Carlo',
      speed: 20,
    }, null, 2),
  },
  {
    id: 'sim-burnrate',
    icon: 'TrendingDown',
    title: 'Burn Rate & Runway',
    desc: 'Interactive startup cash projection — drag sliders to see how burn, revenue, and growth affect runway.',
    category: 'Simulator',
    accent: '#f59e0b',
    filename: 'startup-runway.chart',
    content: JSON.stringify({
      type: 'burnrate',
      title: 'Startup Runway Projection',
      startingCash: 1000000,
      monthlyBurn: 85000,
      monthlyRevenue: 20000,
      revenueGrowth: 0.08,
    }, null, 2),
  },
  {
    id: 'sim-sir',
    icon: 'Activity',
    title: 'SIR Epidemic Model',
    desc: 'Susceptible–Infected–Recovered dynamics. Tune β and γ to control R₀ and herd immunity threshold.',
    category: 'Simulator',
    accent: '#ef4444',
    filename: 'sir-epidemic.chart',
    content: JSON.stringify({
      type: 'sir',
      title: 'SIR Epidemic Model',
      population: 10000,
      infected0: 10,
      beta: 0.3,
      gamma: 0.1,
    }, null, 2),
  },

  // ── Theatre.js ──────────────────────────────────────────────────────────────
  {
    id: 'theatre-bounce',
    icon: 'Clapperboard',
    title: 'Bouncing Ball',
    desc: 'A circle with keyframed position and color — ready to animate in Theatre.js.',
    category: 'Animation',
    accent: '#0891b2',
    filename: 'bounce.theatre',
    content: JSON.stringify({
      version: 1, width: 960, height: 540, duration: 3,
      backgroundColor: '#ffffff', projectState: {},
      objects: [
        {
          id: 'ball1',
          type: 'circle',
          label: 'Ball',
          content: '',
          defaults: { x: 380, y: 80, width: 120, height: 120, rotation: 0, opacity: 1, fillHex: '#06b6d4' },
        },
      ],
    }, null, 2),
  },
  {
    id: 'theatre-title',
    icon: 'Clapperboard',
    title: 'Animated Title Card',
    desc: 'Text + rect shapes with opacity and position ready for keyframing.',
    category: 'Animation',
    accent: '#0891b2',
    filename: 'title-card.theatre',
    content: JSON.stringify({
      version: 1, width: 960, height: 540, duration: 4,
      backgroundColor: '#ffffff', projectState: {},
      objects: [
        {
          id: 'bg1',
          type: 'rect',
          label: 'Background Bar',
          content: '',
          defaults: { x: 0, y: 200, width: 960, height: 140, rotation: 0, opacity: 1, fillHex: '#1e3a5f' },
        },
        {
          id: 'txt1',
          type: 'text',
          label: 'Headline',
          content: 'Render Studio',
          defaults: { x: 60, y: 235, width: 700, height: 70, rotation: 0, opacity: 1, fillHex: '#e2e8f0', fontSize: 56 },
        },
        {
          id: 'sub1',
          type: 'text',
          label: 'Subtitle',
          content: 'Animate everything.',
          defaults: { x: 62, y: 305, width: 500, height: 44, rotation: 0, opacity: 1, fillHex: '#94a3b8', fontSize: 30 },
        },
      ],
    }, null, 2),
  },

  // ── Air Quality samples ────────────────────────────────────────────────
  // Three formats showing the same data (Metro Manila Breathe sensors,
  // PM2.5 µg/m³ → EPA AQI bands) so the user can see the trade-offs:
  //   • .infographic   static dashboard, ships as PNG/JPG to LinkedIn
  //   • .mapvideo      animated marker tour, exports as MP4/GIF
  //   • .theatre       smooth color time-series, exports as WebM/GIF
  // EPA AQI colors are the official published category palette — they
  // are content data, not brand chrome, so the visual gate exemption
  // for `color:` chart-data rows applies.

  {
    id: 'aqi-snapshot',
    icon: 'Wind',
    title: 'Metro Manila Air Quality',
    desc: 'Static dashboard: PM2.5 ranking + AQI legend. Wire to live Breathe sensors via the data binder.',
    category: 'Infographic',
    accent: '#0891b2',
    filename: 'aqi-snapshot.infographic',
    content: JSON.stringify({
      version: 1, title: 'Metro Manila Air Quality', width: 1200, height: 630,
      background: '#ffffff',
      elements: [
        { id: 'e1', type: 'text', x: 40, y: 24, w: 1120, h: 52,
          data: { content: 'Metro Manila — Air Quality', fontSize: 36, fontWeight: '700',
                  color: '#0f172a', align: 'left', fontFamily: 'DM Sans' } },
        { id: 'e2', type: 'text', x: 40, y: 78, w: 900, h: 26,
          data: { content: 'PM2.5 (µg/m³) · EPA AQI bands · Source: api.breathemetromanila.org',
                  fontSize: 13, fontWeight: '400',
                  color: '#64748b', align: 'left', fontFamily: 'DM Sans' } },

        // Map of NCR + neighbouring provinces (highlighted, but choropleth
        // values are placeholders — Breathe per-sensor data doesn't map to
        // ISO codes, so the map is decorative here. Use the chart below
        // for the actual ranking.)
        { id: 'e3', type: 'map', x: 40, y: 120, w: 540, h: 460,
          data: { map: 'philippines', colorScale: 'reds', nullColor: '#e2e8f0', unit: 'µg/m³',
                  values: { NCR: 42, R03: 28, R04A: 35, R04B: 18, R05: 12 },
                  dataSource: { type: 'manual' } } },

        // Bar chart of representative sensors. Colors are EPA AQI bands —
        // bind to live data via the data binder (right-rail → "Data
        // source" → "Breathe Metro Manila"; the panel will overwrite this
        // array with current sensor readings).
        { id: 'e4', type: 'chart', x: 600, y: 120, w: 560, h: 460,
          data: { chartType: 'bar', title: 'PM2.5 by Sensor (µg/m³)',
                  barColor: '#ff7e00', labelColor: '#374151',
                  data: [
                    { label: 'BGC',          value: 18, color: '#ffff00' },  // Moderate
                    { label: 'Makati CBD',   value: 22, color: '#ffff00' },  // Moderate
                    { label: 'Pasig',        value: 31, color: '#ffff00' },  // Moderate
                    { label: 'Quezon City',  value: 38, color: '#ff7e00' },  // USG
                    { label: 'Manila',       value: 47, color: '#ff7e00' },  // USG
                    { label: 'Caloocan',     value: 62, color: '#ff0000' },  // Unhealthy
                    { label: 'Valenzuela',   value: 71, color: '#ff0000' },  // Unhealthy
                    { label: 'Navotas',      value: 95, color: '#ff0000' },  // Unhealthy
                  ],
                  dataSource: { type: 'breathe', metric: 'pm25' } } },

        // EPA AQI legend
        { id: 'e5', type: 'legend', x: 40, y: 596, w: 1120, h: 22,
          data: { style: 'swatches', title: 'EPA AQI bands (PM2.5 µg/m³)',
                  items: [
                    { label: '0–12 Good',          color: '#00e400' },
                    { label: '12–35 Moderate',     color: '#ffff00' },
                    { label: '35–55 Sensitive',    color: '#ff7e00' },
                    { label: '55–150 Unhealthy',   color: '#ff0000' },
                    { label: '150–250 Very Unh.',  color: '#8f3f97' },
                    { label: '250+ Hazardous',     color: '#7e0023' },
                  ],
                  labelColor: '#475569' } },
      ],
    }, null, 2),
  },

  {
    id: 'aqi-mapvideo-tour',
    icon: 'Wind',
    title: 'Air Quality Tour (Animated)',
    desc: 'Animated map flyover: zoom to Metro Manila, drop a colored marker at each sensor, hold. Exports as MP4/GIF.',
    category: 'Map Video',
    accent: '#0891b2',
    filename: 'aqi-tour.mapvideo',
    content: JSON.stringify({
      version: 1, title: 'Metro Manila AQI Tour', map: 'philippines',
      // Light style — these export to social, dark backgrounds get the
      // dark-template-incident treatment. EPA AQI colors are vivid enough
      // to read on light land tones.
      style: {
        bgColor:        '#f8fafc',
        landColor:      '#e2e8f0',
        borderColor:    '#cbd5e1',
        highlightColor: '#0891b2',
        labelColor:     '#0f172a',
      },
      scenes: [
        { type: 'show_map', duration: 1 },
        { type: 'zoom', target: { lat: 14.58, lng: 121.02 }, scale: 0.18, duration: 1.5 },

        // Each marker = one sensor, color = EPA AQI band for the current
        // (sample) reading. Coordinates are real Metro Manila city centers.
        { type: 'marker', position: { lat: 14.55, lng: 121.05 }, icon: 'circle', label: 'BGC',         color: '#ffff00', duration: 0.3 },
        { type: 'marker', position: { lat: 14.56, lng: 121.02 }, icon: 'circle', label: 'Makati',      color: '#ffff00', duration: 0.3 },
        { type: 'marker', position: { lat: 14.58, lng: 121.06 }, icon: 'circle', label: 'Pasig',       color: '#ffff00', duration: 0.3 },
        { type: 'marker', position: { lat: 14.65, lng: 121.05 }, icon: 'circle', label: 'Q. City',     color: '#ff7e00', duration: 0.3 },
        { type: 'marker', position: { lat: 14.60, lng: 120.98 }, icon: 'circle', label: 'Manila',      color: '#ff7e00', duration: 0.3 },
        { type: 'marker', position: { lat: 14.66, lng: 120.97 }, icon: 'circle', label: 'Caloocan',    color: '#ff0000', duration: 0.3 },
        { type: 'marker', position: { lat: 14.70, lng: 120.98 }, icon: 'circle', label: 'Valenzuela',  color: '#ff0000', duration: 0.3 },
        { type: 'marker', position: { lat: 14.66, lng: 120.94 }, icon: 'circle', label: 'Navotas',     color: '#ff0000', duration: 0.3 },

        { type: 'pause', duration: 3 },
      ],
    }, null, 2),
  },

  {
    id: 'aqi-theatre-timelapse',
    icon: 'Wind',
    title: 'AQI 24-Hour Timelapse',
    desc: 'Smooth color time-series: 6 sensors animate through 24 hours of PM2.5 readings. Hypnotic ripple effect.',
    category: 'Animation',
    accent: '#0891b2',
    filename: 'aqi-24h.theatre',
    content: buildAqiTheatreDoc(),
  },

];

export function applyBrandToContent(item, brand) {
  if (!brand) return item.content;

  if (item.category === 'Map Video') {
    try {
      const doc = JSON.parse(item.content);
      doc.style = {
        bgColor: brand.background,
        landColor: brand.surface,
        borderColor: brand.border,
        highlightColor: brand.primary,
        labelColor: brand.text,
      };
      return JSON.stringify(doc, null, 2);
    } catch { return item.content; }
  }

  if (item.category === 'Chart') {
    try {
      const doc = JSON.parse(item.content);
      const palette = [brand.primary, brand.secondary, brand.accent, brand.surface, brand.border];
      if (doc.type === 'bar' && Array.isArray(doc.data)) {
        doc.data = doc.data.map((d, i) => ({ ...d, color: palette[i % palette.length] }));
      }
      return JSON.stringify(doc, null, 2);
    } catch { return item.content; }
  }

  if (item.category === 'Diagram' && item.filename.endsWith('.mermaid')) {
    const initBlock = `%%{init: {'theme': 'base', 'themeVariables': {
  'primaryColor': '${brand.primary}',
  'primaryTextColor': '${brand.text}',
  'primaryBorderColor': '${brand.border}',
  'lineColor': '${brand.secondary}',
  'secondaryColor': '${brand.secondary}',
  'tertiaryColor': '${brand.background}',
  'background': '${brand.background}',
  'mainBkg': '${brand.surface}',
  'fontFamily': '${brand.font}'
}}}%%`;
    return `${initBlock}\n${item.content}`;
  }

  return item.content;
}
