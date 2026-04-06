import { useCallback, useEffect, useState } from 'react';
import CodeMirror from '@uiw/react-codemirror';
import { python } from '@codemirror/lang-python';
import { dracula } from '@uiw/codemirror-theme-dracula';
import useStore from '../../store/index.js';
import { studioTheme, baseKeymap, lineWrap, useDebounce } from './editorTheme.js';
import AIGeneratePanel from './AIGeneratePanel.jsx';
import { useProjectAiContext } from './useProjectAiContext.js';
import TemplateDropdown from './TemplateDropdown.jsx';

const AI_SYSTEM_HINT = `You are generating a Manim Python animation script.
The output must define a single Scene subclass. Output ONLY valid Python code — no explanations, no markdown fences.
Always import Manim at the top: from manim import *
The Scene class name should match the animation concept.
Available packages: manim, numpy, math, pandas, matplotlib, scipy. Do NOT import any other external libraries.

AVAILABLE FONTS (installed on the render server — use only these in Text(font=...)):
- "Open Sans", "Roboto", "Lato", "Liberation Sans", "Liberation Serif", "Liberation Mono"
- "DejaVu Sans", "DejaVu Serif", "DejaVu Sans Mono"
- "FreeSans", "FreeSerif", "FreeMono"
- "Noto Sans", "Noto Serif", "Noto Mono"
- Default (omit font= parameter): DejaVu Sans
Do NOT use: Arial, Helvetica, Times New Roman, Verdana, Calibri, Futura, or any other system font not in this list.

IMPORTANT Manim API constraints (community edition v0.18):
- Table(): do NOT use col_widths or row_heights parameters — not supported. Scale the table instead: table.scale(0.7).
- TransformMatchingTex / TransformMatchingShapes: ONLY valid for Tex/MathTex objects. NEVER use on Table, VGroup, or other Mobjects — use ReplacementTransform or Transform instead.
- ShowCreation is REMOVED — use Create() instead.
- FadeInFromDown / FadeInFromUp / FadeInFromLeft / FadeInFromRight are REMOVED — use FadeIn(mob, shift=DOWN) etc. instead.
- TextMobject is REMOVED — use Text(). TexMobject is REMOVED — use Text() with Unicode.
- NEVER use axes.get_graph_label() — it internally calls Tex/MathTex (LaTeX). Instead position a Text() manually: Text("sin(x)", font_size=24, color=BLUE).next_to(axes.i2gp(2.5, curve), UP, buff=0.15)
- Use self.play() for animations; self.wait() for pauses.

LATEX RULES — THIS IS CRITICAL:
- NEVER use MathTex or Tex. LaTeX is NOT available in the render environment.
- For all mathematical symbols and formulas, use Text() with Unicode characters instead.
  Examples: Text("2σ"), Text("μ ± 3σ"), Text("x²"), Text("∑"), Text("√2"), Text("α + β")
- For subscripts/superscripts in labels, use Unicode directly: Text("H₂O"), Text("x²+y²")
- Use Text() for everything. There is no exception to this rule.

AXIS LABELS — THIS IS CRITICAL:
- NEVER use axes.get_axis_labels() — it is unreliable across Manim versions.
- NEVER pass Text() objects to get_axis_labels(), get_x_axis_label(), or get_y_axis_label().
- Instead, position labels manually:
    x_label = Text("x", font_size=28).next_to(axes.get_x_axis().get_end(), UR, buff=0.2)
    y_label = Text("y", font_size=28).next_to(axes.get_y_axis().get_end(), UR, buff=0.2)
    self.add(x_label, y_label)
- This works on all Manim versions. Use it every time.`;

// ── Manim scene templates ────────────────────────────────────────────────────
const TEMPLATES = {
  'Basic Shapes': `from manim import *


class BasicShapes(Scene):
    def construct(self):
        circle = Circle(color=BLUE)
        self.play(Create(circle))

        square = Square(color=GREEN)
        self.play(Transform(circle, square))

        text = Text("Hello, Manim!")
        self.play(Write(text))
        self.wait(1)`,

  'LaTeX Formula': `from manim import *


class LaTeXFormula(Scene):
    def construct(self):
        formula = MathTex(
            r"e^{i\\pi} + 1 = 0",
            font_size=72,
            color=WHITE,
        )
        self.play(Write(formula))
        self.wait(0.5)

        label = Text("Euler's Identity", font_size=28, color=YELLOW)
        label.next_to(formula, DOWN, buff=0.4)
        self.play(FadeIn(label))
        self.wait(1.5)

        full = VGroup(formula, label)
        self.play(full.animate.scale(1.2))
        self.wait(1)`,

  'Axes & Graph': `from manim import *
import numpy as np


class AxesAndGraph(Scene):
    def construct(self):
        axes = Axes(
            x_range=[-3, 3, 1],
            y_range=[-1.5, 1.5, 0.5],
            axis_config={"color": GREY},
        )

        # Manual axis labels — version-safe (no get_axis_labels)
        x_label = Text("x", font_size=28).next_to(axes.get_x_axis().get_end(), UR, buff=0.2)
        y_label = Text("y", font_size=28).next_to(axes.get_y_axis().get_end(), UR, buff=0.2)

        sine_curve = axes.plot(np.sin, color=BLUE, x_range=[-3, 3])
        cosine_curve = axes.plot(np.cos, color=GREEN, x_range=[-3, 3])

        # Manual curve labels — no get_graph_label (needs LaTeX)
        sine_label = Text("sin(x)", font_size=24, color=BLUE).next_to(
            axes.i2gp(2.5, sine_curve), UP, buff=0.15)
        cos_label = Text("cos(x)", font_size=24, color=GREEN).next_to(
            axes.i2gp(2.5, cosine_curve), DOWN, buff=0.15)

        self.play(Create(axes), Write(x_label), Write(y_label))
        self.play(Create(sine_curve), FadeIn(sine_label))
        self.play(Create(cosine_curve), FadeIn(cos_label))
        self.wait(1)`,

  'Text Animation': `from manim import *


class TextAnimation(Scene):
    def construct(self):
        title = Text("Render Studio", font_size=60, gradient=(BLUE, PURPLE))
        subtitle = Text("Animate anything.", font_size=28, color=GREY_A)
        subtitle.next_to(title, DOWN, buff=0.3)

        self.play(Write(title))
        self.play(FadeIn(subtitle, shift=UP * 0.2))
        self.wait(0.5)

        self.play(
            title.animate.to_edge(UP),
            subtitle.animate.next_to(title, DOWN, buff=0.3).to_edge(UP),
        )

        lines = [
            "Beautiful math animations",
            "Smooth transformations",
            "Export as GIF or MP4",
        ]
        for line in lines:
            t = Text(line, font_size=28)
            self.play(Write(t))
            self.wait(0.4)
            self.play(FadeOut(t))
        self.wait(0.5)`,

  'Transformation': `from manim import *


class Transformation(Scene):
    def construct(self):
        mob = Triangle(color=RED, fill_opacity=0.4)
        self.play(Create(mob))
        self.wait(0.3)

        self.play(mob.animate.rotate(PI / 3))
        self.play(mob.animate.scale(1.5).set_color(ORANGE))
        self.play(Transform(mob, Square(color=BLUE, fill_opacity=0.4)))
        self.play(Transform(mob, Circle(color=GREEN, fill_opacity=0.4)))
        self.play(mob.animate.shift(RIGHT * 2))
        self.play(mob.animate.shift(LEFT * 4))
        self.play(FadeOut(mob))
        self.wait(0.2)`,

  'Number Line': `from manim import *


class NumberLineCount(Scene):
    def construct(self):
        nl = NumberLine(x_range=[0, 10, 1], length=9, include_numbers=True)
        self.play(Create(nl))

        dot = Dot(color=YELLOW).move_to(nl.n2p(0))
        self.play(FadeIn(dot))

        for n in range(1, 11):
            label = Integer(n).next_to(dot, UP, buff=0.5)
            self.play(
                dot.animate.move_to(nl.n2p(n)),
                FadeIn(label),
                run_time=0.4,
            )
            self.play(FadeOut(label), run_time=0.15)

        self.wait(0.5)`,

  '3D Scene': `from manim import *


class ThreeDScene(ThreeDScene):
    def construct(self):
        self.set_camera_orientation(phi=75 * DEGREES, theta=-45 * DEGREES)

        axes = ThreeDAxes()
        sphere = Sphere(radius=1, color=BLUE, fill_opacity=0.6)
        cube = Cube(side_length=1.5, color=GREEN, fill_opacity=0.4)

        self.play(Create(axes))
        self.play(Create(sphere))
        self.begin_ambient_camera_rotation(rate=0.3)
        self.wait(1)
        self.play(Transform(sphere, cube))
        self.wait(2)
        self.stop_ambient_camera_rotation()`,

  'Updater / Clock': `from manim import *


class UpdaterClock(Scene):
    def construct(self):
        clock_face = Circle(radius=2, color=WHITE)
        center = Dot()

        # Minute hand
        minute_hand = Line(ORIGIN, UP * 1.8, color=WHITE, stroke_width=4)
        minute_hand.move_to(ORIGIN, aligned_edge=DOWN)

        # Second hand
        second_hand = Line(ORIGIN, UP * 1.6, color=RED, stroke_width=2)
        second_hand.move_to(ORIGIN, aligned_edge=DOWN)

        def update_minute(mob, dt):
            mob.rotate(-dt * TAU / 60, about_point=ORIGIN)

        def update_second(mob, dt):
            mob.rotate(-dt * TAU, about_point=ORIGIN)

        minute_hand.add_updater(update_minute)
        second_hand.add_updater(update_second)

        self.add(clock_face, center, minute_hand, second_hand)
        self.wait(3)`,
};


export default function ManimEditor({ fileId }) {
  const openFiles     = useStore(s => s.openFiles);
  const updateContent = useStore(s => s.updateFileContent);
  const saveFile      = useStore(s => s.saveFile);
  const appTheme      = useStore(s => s.theme);
  const file    = openFiles.find(f => f.id === fileId);
  const content = file?.content ?? '';
  const isDirty = file?.isDirty ?? false;

  const [aiOpen, setAiOpen] = useState(false);
  const extraContext = useProjectAiContext(fileId, aiOpen);

  const debouncedSave = useDebounce(() => saveFile(fileId), 1500);

  const onChange = useCallback((val) => {
    updateContent(fileId, val);
    debouncedSave();
  }, [fileId, updateContent, debouncedSave]);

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

  if (!file) return null;

  return (
    <div className="md-editor-wrap">
      <div className="md-editor-toolbar">
        <span className="editor-badge">
          <span className="badge-dot" style={{ background: 'var(--cyan)' }} />
          .manim
        </span>

        <span className="md-toolbar-sep" />

        {/* Template picker */}
        <TemplateDropdown
          templates={TEMPLATES}
          onApply={(content) => { updateContent(fileId, content); saveFile(fileId); }}
        />

        <span className="md-toolbar-sep" />

        {/* AI generate */}
        <button
          className={`editor-template-btn${aiOpen ? ' active' : ''}`}
          onClick={() => setAiOpen(v => !v)}
          title="Generate Manim scene with AI (Gemini)"
        >
          ✨ AI
        </button>

        <span className="md-toolbar-sep" />
        <span className={`md-save-indicator${isDirty ? ' dirty' : ''}`}>
          {isDirty ? '● unsaved' : '✓ saved'}
        </span>
        <span className="md-toolbar-spacer" />
        <span style={{ fontSize: '11px', color: 'var(--color-dim)' }}>{file.name}</span>
      </div>

      {/* AI panel */}
      {aiOpen && (
        <AIGeneratePanel
          docType="manim"
          systemHint={AI_SYSTEM_HINT}
          currentContent={content}
          extraContext={extraContext}
          onApply={handleAiApply}
          onClose={() => setAiOpen(false)}
        />
      )}

      <div className="md-codemirror">
        <CodeMirror
          value={content}
          onChange={onChange}
          theme={appTheme === 'light' ? 'light' : dracula}
          extensions={[python(), studioTheme, baseKeymap, lineWrap]}
          basicSetup={{ tabSize: 4 }}
        />
      </div>
    </div>
  );
}
